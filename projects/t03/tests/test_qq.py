"""An isolated shop, with no external QQ or model traffic."""

import sys, tempfile, unittest, json, hashlib, secrets
from pathlib import Path
from aiohttp.test_utils import TestClient, TestServer

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server, db, seed


class NotificationTest(unittest.IsolatedAsyncioTestCase):
    async def test_repeat_021_only(self):
        import care
        with tempfile.TemporaryDirectory() as folder:
            f = Path(folder) / "shop.db"
            db.setup(f)
            with db.transaction(f, True) as c:
                info = seed.create(c, True)
                room = info["shop"]
                owner = db.Store(c, room, "owner", info["token"])
                targets = []
                for n in ("食客021", "食客022"):
                    g = db.Store(c, room, "guest", seed.guest(c, room, {})["token"])
                    self.assertEqual(g.user["name"], n)
                    g.save("guests", g.user["id"], joined=g.at, consent="站内信", cver=2)
                    targets.append(dict(id=g.user["id"], cver=2, method="站内信"))
                care.remind(owner, dict(confirmed=True, targets=targets, text="明天照常过早。"))
                for _ in range(2):
                    care.remind(owner, dict(confirmed=True, targets=targets[:1], text="明天照常过早。"))
                flags = {u["name"]:u["block"] for u in care.members(owner)}
                self.assertEqual(flags["食客021"], "")
                self.assertEqual(flags["食客022"], "今天已提醒")
                self.assertTrue(next(u["block"] for u in care.members(owner, manual=False) if u["name"]=="食客021"))
            db.setup(f)
            with db.transaction(f, True) as c:
                self.assertEqual(c.execute("SELECT COUNT(*) FROM messages WHERE guest=?", (targets[0]["id"],)).fetchone()[0], 3)

    async def test_unified_notice_queued_once_and_acknowledged(self):
        import care
        from unittest.mock import patch

        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
        import qq_alert

        with tempfile.TemporaryDirectory() as folder:
            f = Path(folder) / "shop.db"
            db.setup(f)
            with db.transaction(f, True) as c:
                info = seed.create(c, True)
                room = info["shop"]
                owner = db.Store(c, room, "owner", info["token"])
                targets = []
                for method in ["模拟短信", "站内信", "站内信"]:
                    guest = db.Store(c, room, "guest", seed.guest(c, room, {})["token"])
                    guest.save("guests", guest.user["id"], joined=guest.at, consent=method, cver=2)
                    targets.append(dict(id=guest.user["id"], cver=2, method=method))
                care.remind(owner, dict(confirmed=True, targets=targets, text="明天照常过早。"))
                guest.save("guests", guest.user["id"], consent="", cver=3)
            key = secrets.token_urlsafe(32)
            (f.parent / "notify.json").write_text(
                json.dumps({room: hashlib.sha256(key.encode()).hexdigest()})
            )
            app = server.application(f)
            async with TestClient(TestServer(app)) as client:
                ws = await client.ws_connect("/api/watch")
                await ws.send_json(dict(shop=room, role="alerts", token=key))
                rows = (await ws.receive_json(timeout=2))["notices"]
                self.assertEqual(len(rows), 2)
                self.assertEqual(set(rows[0]), {"id", "content", "created", "manual_test"})
                with (
                    patch.object(qq_alert, "SENT", f.parent / "receipt.json"),
                    patch.object(qq_alert, "bot", return_value="accepted") as bot,
                    patch.object(qq_alert, "status"),
                ):
                    history = {}
                    ids = await qq_alert.send_notices(room, rows, history)
                    self.assertEqual(ids, await qq_alert.send_notices(room, rows, history))
                    bot.assert_called_once()
                    self.assertIn("明天照常过早。", bot.call_args.args[0])
                await ws.send_json(dict(online=True, sent=[], delivered=ids))
                self.assertFalse((await ws.receive_json(timeout=2))["notices"])
                await ws.close()

    async def test_busy_minute_reserves_triage_and_cancels_withdrawn(self):
        import asyncio, time
        from unittest.mock import AsyncMock
        import shop

        with tempfile.TemporaryDirectory() as folder:
            f = Path(folder) / "shop.db"
            db.setup(f)
            with db.transaction(f, True) as c:
                room = seed.create(c, True)["shop"]
                key = seed.guest(c, room, {})["token"]
            app = server.application(f)
            model = app["model"]
            model.run = AsyncMock(
                return_value=dict(kind="bad", text="漏装", risk=0, model="test", topic="漏装", step="核对")
            )

            def act(action, **p):
                with db.transaction(f, True) as c:
                    actor = db.Store(c, room, "guest", key)
                    return shop.apply(actor, action, p, db.uid())[0]

            def submit():
                return act("simulate", stars=5, channel="mt", text="两个盒子才装了一份")["id"]

            rid = submit()
            model.calls.extend([time.monotonic() - 59.6] * 26)
            self.assertGreater(model.review_delay(), 0)
            self.assertEqual(model.review_delay(triage=True), 0)
            job = asyncio.create_task(server.analyze_feedback(app, room, rid))
            await asyncio.sleep(0.09)
            with db.transaction(f) as c:
                self.assertEqual(server.pending_rows(c, room)[0]["id"], rid)
            self.assertEqual(model.run.await_count, 1)
            act("delete-review", id=rid)
            await job
            self.assertEqual(model.run.await_count, 1)
            with db.transaction(f) as c:
                self.assertEqual(server.pending_rows(c, room), [])
            rid = submit()
            model.calls.clear()
            model.calls.extend([time.monotonic() - 59.8] * 32)
            self.assertGreater(model.review_delay(triage=True), 0)
            await server.analyze_feedback(app, room, rid)
            self.assertEqual(model.run.await_count, 3)
            with db.transaction(f) as c:
                self.assertEqual(server.pending_rows(c, room)[0]["id"], rid)
                self.assertEqual(
                    db.get(c, "SELECT draft,reply FROM reviews WHERE id=?", rid), dict(draft="漏装", reply="")
                )

    async def test_alerts_scoped_immediate_and_cancelled(self):
        with tempfile.TemporaryDirectory() as folder:
            f = Path(folder) / "shop.db"
            db.setup(f)
            with db.transaction(f, True) as c:
                s = seed.create(c, True)
                other = seed.create(c, True)["shop"]
                room = s["shop"]
                guest = seed.guest(c, room, {})["token"]
            key = secrets.token_urlsafe(32)
            (f.parent / "notify.json").write_text(
                json.dumps({room: hashlib.sha256(key.encode()).hexdigest()})
            )
            app = server.application(f)
            app["model"].key = None
            async with TestClient(TestServer(app)) as client:

                async def state():
                    r = await client.get(
                        "/api/" + room + "/owner/state", headers={"Authorization": "Bearer " + s["token"]}
                    )
                    return (await r.json())["info"]

                async def guest_op(action, **params):
                    r = await client.post(
                        "/api/" + room + "/guest/" + action,
                        json=params,
                        headers={"Authorization": "Bearer " + guest, "X-Request-ID": db.uid()},
                    )
                    self.assertEqual(r.status, 200)
                    return await r.json()

                async def listen(shop, token):
                    ws = await client.ws_connect("/api/watch")
                    await ws.send_json(dict(shop=shop, role="alerts", token=token))
                    return ws

                for name, k in [(other, key), (room, "invalid")]:
                    ws = await listen(name, k)
                    self.assertEqual((await ws.receive(timeout=1)).type, server.WSMsgType.CLOSE)
                ws = await listen(room, key)
                self.assertEqual((await ws.receive_json(timeout=1))["items"], [])
                await ws.send_json({"online": True, "sent": []})
                await ws.receive_json(timeout=1)
                self.assertTrue((await state())["relay"])
                rid = (await guest_op("simulate", channel="mt", stars=1, text="汤洒了"))["id"]
                row = dict(id=rid, channel="mt", stars=1)
                self.assertEqual((await ws.receive_json(timeout=1))["items"], [row])
                await ws.send_json({"online": True, "sent": [rid]})
                await ws.receive_json(timeout=1)
                self.assertIn(rid, (await state())["qq_sent"])
                await guest_op("delete-review", id=rid)
                for _ in range(5):
                    if not (await ws.receive_json(timeout=1))["items"]:
                        break
                else:
                    self.fail("deleted review still pending")
                from unittest.mock import AsyncMock

                model = client.server.app["model"]
                model.run = AsyncMock(
                    side_effect=[dict(kind="bad", text="等餐太久", risk=0), db.Problem("草稿暂不可用")]
                )
                high = (
                    await guest_op("simulate", channel="elm", stars=5, text="你家真快，我都赶上吃晚饭了")
                )["id"]
                for _ in range(4):
                    items = (await ws.receive_json(timeout=1))["items"]
                    if items:
                        break
                self.assertEqual(items, [dict(id=high, channel="elm", stars=5)])
                self.assertEqual(model.run.call_args_list[0].args[0], "tone")
                self.assertNotIn("stars", model.run.call_args_list[0].args[1])
                with db.transaction(f) as c:
                    self.assertEqual(server.pending_rows(c, room), items)
                await ws.close()
                self.assertFalse((await state())["relay"])
