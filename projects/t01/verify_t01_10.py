"""#10 对外 HTTP 接口验收。每例单独建临时库，不触碰演练记录。"""

import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

import server


class Board(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.boot()

    def boot(self, **kw):
        app = server.make_server(self.folder, port=0, **kw)
        self.app = app
        self.addCleanup(app.server_close)
        threading.Thread(
            target=app.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True
        ).start()
        self.addCleanup(app.shutdown)
        self.host = f"http://127.0.0.1:{app.server_port}"
        self.token = self.request("/api/session", token="")["token"]

    def request(self, path, data=None, code=200, token=None, raw=False):
        headers = {
            "Content-Type": "application/json",
            "X-Desk-Token": self.token if token is None else token,
        }
        body = None if data is None else json.dumps(data).encode()
        req = urllib.request.Request(self.host + path, body, headers)
        try:
            res = urllib.request.build_opener(urllib.request.ProxyHandler({})).open(
                req, timeout=10
            )
        except urllib.error.HTTPError as error:
            res = error
        with res:
            payload = res.read()
            self.assertEqual(res.status, code, payload[:220])
            return payload if raw else json.loads(payload)

    def test_01_manual_entry_is_pending_and_excludes_untrusted_fields(self):
        e = self.request(
            "/api/events",
            {
                "source": "02",
                "camera": "P02",
                "status": "resolved",
                "name": "演示甲",
                "face_id": "abc",
                "confidence": 99,
            },
        )
        self.assertEqual((e["status"], e["revision"]), ("pending", 1))
        self.assertEqual(e["origin"], "模拟推入")
        self.assertNotIn("name", e)
        self.assertNotIn("face_id", e)
        self.assertNotIn("confidence", e)
        self.assertEqual(e["logs"][0]["action"], "create")
        self.assertEqual(self.request("/api/board")["events"][0]["id"], e["id"])

    def test_02_review_trace_survives_restart_and_conflicts(self):
        eid = self.request("/api/events", {"source": "05", "camera": "P03"})["id"]

        def review(rev, op, msg, code=200):
            return self.request(
                "/api/review",
                {
                    "id": eid,
                    "revision": rev,
                    "operator": "值班员 B",
                    "action": op,
                    "note": msg,
                },
                code,
            )

        review(1, "resolve", "越过复核", 409)
        e = review(1, "confirm", "已核对，回拨 13800138000")
        self.assertEqual(e["status"], "confirmed")
        self.assertNotIn("13800138000", str(e))
        review(1, "reject", "第二台设备仍是旧版本", 409)
        review(2, "resolve", "", 400)
        review(2, "resolve", "已人工核实通道恢复畅通")
        self.app.shutdown()
        self.boot()
        e = self.request("/api/board")["events"][0]
        self.assertEqual(e["status"], "resolved")
        self.assertEqual(
            [row["action"] for row in e["logs"]], ["create", "confirm", "resolve"]
        )
        self.assertEqual(e["logs"][2]["operator"], "值班员 B")
        review(3, "reopen", "补充核对现场活动")
        e = review(4, "reject", "活动时段内的正常演出")
        self.assertEqual((e["revision"], e["status"]), (5, "false"))
        self.assertEqual(self.request("/api/verify")["records"], 5)

    def test_03_only_local_static_picture_and_temporary_eight(self):
        import base64
        import struct
        import zlib

        def chunk(name, data):
            return (
                struct.pack(">I", len(data))
                + name
                + data
                + struct.pack(">I", zlib.crc32(name + data))
            )

        raw = b"\x89PNG\r\n\x1a\n" + chunk(
            b"IHDR", struct.pack(">IIBBBBB", 2, 2, 8, 2, 0, 0, 0)
        )
        raw += chunk(b"IDAT", zlib.compress(b"\0" * 14)) + chunk(b"IEND", b"")
        base = {"source": "08", "camera": "P04"}
        self.request("/api/events", base, 403)
        self.request("/api/special", {"minutes": 1, "operator": "值班员 A"})
        e = self.request("/api/events", base)
        self.assertIn("值班员 A", e["logs"][0]["note"])
        self.request("/api/special", {"minutes": 0, "operator": "值班员 A"})
        self.request("/api/events", base, 403)
        base["source"] = "09"
        self.request("/api/events", dict(base, url="https://example.invalid/x"), 400)
        self.request("/api/events", dict(base, image="https://example.invalid/x"), 400)
        self.request(
            "/api/events",
            dict(base, image=base64.b64encode(raw + b"malformed").decode()),
            400,
        )
        self.request(
            "/api/events", dict(base, image=base64.b64encode(raw).decode()), 400
        )
        e = self.request(
            "/api/events",
            dict(base, image=base64.b64encode(raw).decode(), approved=True),
        )
        self.assertEqual(e["origin"], "本机配图")
        path = f"/api/picture/{e['id']}"
        self.assertEqual(self.request(path, raw=True), raw)
        self.request(path, token="bad", code=403)
        self.assertEqual(self.request("/api/verify")["events"], 2)

    def test_04_report_counts_status_once_and_safe_exports(self):
        import csv
        import io

        day = self.request("/api/board")["now"][:10]

        def push(source, camera, actions):
            e = self.request("/api/events", {"source": source, "camera": camera})
            for action in actions:
                e = self.request(
                    "/api/review",
                    {
                        "operator": "值班长",
                        "action": action,
                        "revision": e["revision"],
                        "id": e["id"],
                        "note": "=演练,完成",
                    },
                )

        push("01", "P02", [])
        push("03", "P02", ["confirm", "resolve", "note"])
        push("02", "P04", ["confirm"])
        push("09", "P01", ["reject"])
        url = "/api/report?date=" + day
        r = self.request(url)
        self.assertEqual(r["total"], 4)
        self.assertEqual(
            r["counts"], {"pending": 1, "confirmed": 1, "resolved": 1, "false": 1}
        )
        self.assertEqual(r["reviews"], 3)
        self.assertEqual(r["falsePercent"], 33.3)
        self.assertEqual(len(r["open"]), 2)
        self.assertEqual(r["byCamera"]["P02"], 2)
        self.assertEqual(r["operations"], 5)
        self.assertEqual(
            sum(
                self.request(url + "&shift=" + shift)["total"]
                for shift in ("night", "day", "evening")
            ),
            4,
        )
        self.assertIn("巴公房子北口", r["markdown"])
        empty = self.request("/api/report?date=2001-01-01")
        self.assertIsNone(empty["falsePercent"])
        self.assertEqual(len(empty["open"]), 0)
        self.request("/api/report?date=2026-13-01", code=400)
        self.request(url + "&shift=no", code=400)
        text = self.request("/api/ledger.csv", raw=True).decode("utf-8-sig")
        rows = list(csv.reader(io.StringIO(text)))
        self.assertEqual(len(rows), 10)
        self.assertIn("'=演练,完成", rows[-1])
        self.assertNotIn("=演练,完成", rows[-1])

    def test_05_demo_has_eight_linked_places_and_never_reseeds(self):
        self.app.shutdown()
        self.boot(demo=True)
        b = self.request("/api/board")
        self.assertEqual(
            {e["camera"] for e in b["events"]}, {f"P{i:02}" for i in range(1, 9)}
        )
        self.assertEqual(
            {e["source"] for e in b["events"]},
            {"01", "02", "03", "04", "05", "06", "07", "09"},
        )
        self.assertEqual(b["events"][0]["status"], "pending")
        self.assertFalse(b["special"]["until"])
        self.assertTrue(
            all(l["at"] <= b["now"] for e in b["events"] for l in e["logs"])
        )
        self.assertEqual(self.request("/api/verify")["events"], len(b["events"]))
        self.app.shutdown()
        self.boot(demo=True)
        self.assertEqual(self.request("/api/board")["events"], b["events"])
        self.request("/api/board", token="x", code=403)
        self.request("/api/session", token="")  # 本机网页引导

    def test_06_phone_pairing_required_and_local_paths_only(self):
        self.app.shutdown()
        # 仅用回环端口模拟手机请求，流程走与局域网入口相同的口令校验。
        phone = server.make_server(self.folder, port=0, require_code=True)
        self.addCleanup(phone.server_close)
        threading.Thread(
            target=phone.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True
        ).start()
        self.addCleanup(phone.shutdown)
        self.host = f"http://127.0.0.1:{phone.server_port}"
        self.request("/api/session", code=401, token="")
        self.request("/api/pair", {"pin": "x"}, code=403, token="")
        self.token = self.request("/api/pair", {"pin": phone.pin}, token="")["token"]
        self.assertTrue(self.token)
        self.request("/t01-10/scenes/street-scenes.png", token="stale", code=403)
        self.request("/api/board", code=403, token="stale")
        for bad in (
            "/data/desk.sqlite3",
            "/t01-10/../store.py",
            "/t01-10/%2e%2e/server.py",
        ):
            self.request(bad, code=404, raw=True)
        self.assertIn("江岸".encode(), self.request("/t01-10/", raw=True))
        self.assertTrue(
            self.request("/t01-10/scenes/street-scenes.png", raw=True).startswith(
                b"\x89PNG"
            )
        )

    def test_07_every_topic_enters_pending_and_special_stops_on_restart(self):
        self.request("/api/special", {"minutes": 1, "operator": "值班长"})
        for n in range(1, 10):
            e = self.request(
                "/api/events",
                {
                    "source": f"{n:02}",
                    "camera": "P01",
                    "id": 9,
                    "operator": "值班员 A",
                    "review": "approved",
                    "face": [123],
                },
            )
            self.assertEqual(e["status"], "pending")
            self.assertNotIn("face", e)
        self.assertEqual(self.request("/api/verify")["events"], 9)
        self.app.shutdown()
        self.boot()
        self.assertIsNone(self.request("/api/board")["special"]["until"])
        self.request("/api/events", {"source": "08", "camera": "P01"}, 403)
        self.assertEqual(self.request("/api/report")["bySource"]["08"], 1)

    def test_08_two_seats_cannot_commit_the_same_revision(self):
        from concurrent.futures import ThreadPoolExecutor

        e = self.request("/api/events", {"source": "09", "camera": "P01"})
        race = threading.Barrier(2)

        def work(op):
            race.wait(timeout=3)
            values = {
                "action": "confirm",
                "id": e["id"],
                "operator": op,
                "revision": 1,
                "note": "已查看",
            }
            req = urllib.request.Request(
                self.host + "/api/review",
                json.dumps(values).encode(),
                {"X-Desk-Token": self.token, "Content-Type": "application/json"},
            )
            try:
                with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(
                    req, timeout=3
                ) as res:
                    return res.status
            except urllib.error.HTTPError as exc:
                exc.close()
                return exc.code

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(
                sorted(pool.map(work, ["值班员 A", "值班员 B"])), [200, 409]
            )
        self.assertEqual(self.request("/api/verify")["records"], 2)

    def test_09_shift_handoff_and_next_day_do_not_rewrite_history(self):
        from report_gen import report

        logs = [
            {"at": "2026-12-18T07:59:59", "status": "pending", "action": "create"},
            {"at": "2026-12-18T08:00:00", "status": "confirmed", "action": "confirm"},
            {"at": "2026-12-19T00:00:00", "status": "resolved", "action": "resolve"},
        ]
        rows = [
            {
                "id": 10,
                "created": logs[0]["at"],
                "title": "跨班样例",
                "camera": "P03",
                "source": "05",
                "logs": logs,
            }
        ]

        def calc(shift, day="2026-12-18"):
            return report(rows, day, shift, "2026-12-19T01:00:00")

        self.assertEqual(calc("night")["counts"]["pending"], 1)
        self.assertEqual(calc("day")["total"], 0)
        self.assertEqual(calc("day")["operations"], 1)
        self.assertEqual(calc("day")["carried"], 1)
        self.assertEqual(calc("all")["counts"]["confirmed"], 1)
        self.assertEqual(calc("night", "2026-12-19")["operations"], 1)
        self.assertEqual(calc("night", "2026-12-19")["open"], [])

    def test_10_input_checks_and_numeric_redaction(self):
        event = {"source": "06", "camera": "P02"}
        for bogus in [
            {"camera": "X"},
            {"source": "10"},
            {"imageUrl": "http://example.invalid"},
            {"camera": None},
            {"source": ["01"]},
            {"image": "bad", "approved": True},
        ]:
            self.request("/api/events", event | bogus, 400)
        e = self.request("/api/events", event)
        state = {"id": e["id"], "revision": 1, "operator": "值班员 A", "action": "note"}
        for text in [
            "",
            "人脸比对",
            "自动处置",
            "https://example.invalid/image",
            "长" * 161,
        ]:
            self.request("/api/review", state | {"note": text}, 400)
        value = "证件号 42010219990101000X，电话 138 0013 8000，test@example.invalid"
        new = self.request("/api/review", state | {"note": value})
        for s in ("420102", "138", "test@"):
            self.assertNotIn(s, new["logs"][-1]["note"])

    def test_11_log_check_detects_altered_copy(self):
        # 仅在隔离的临时库中模拟绕开应用修改记录，不写入工作库。
        import sqlite3

        self.request("/api/events", {"source": "01", "camera": "P05"})
        db = self.folder / "desk.sqlite3"
        with sqlite3.connect(db) as conn:
            with self.assertRaises(sqlite3.IntegrityError):
                conn.execute("UPDATE journal SET note='测试修改'")
            conn.execute("DROP TRIGGER guard_journal_UPDATE")
            conn.execute("UPDATE journal SET note='测试修改'")
        conn.close()
        self.request("/api/verify", code=409)

    def test_12_invalid_origin_and_demo_scope(self):
        for header, value in [
            ("Origin", "https://example.invalid"),
            ("Host", "example.invalid"),
            ("Sec-Fetch-Site", "cross-site"),
        ]:
            q = urllib.request.Request(
                self.host + "/api/session", headers={header: value}
            )
            with self.assertRaises(urllib.error.HTTPError) as result:
                urllib.request.build_opener(urllib.request.ProxyHandler({})).open(
                    q, timeout=3
                )
            self.assertEqual(result.exception.code, 403)
            result.exception.close()
        with self.assertRaises(ValueError):
            server.make_server(self.folder, 0, "0.0.0.0")
        with self.assertRaises(ValueError):
            server.make_server(self.folder, 0, "192.168.1.2", require_code=False)

    def test_13_platform_receipts_and_priority(self):
        body = {
            "source": "03",
            "camera": "P04",
            "urgent": True,
            "channel": "patrol",
            "message": "步道需要核对 13812345678",
        }
        event = self.request("/api/events", body)
        self.assertTrue(event["urgent"])
        self.assertNotIn("13812345678", str(event))
        self.assertIn("步道需要核对", event["logs"][0]["note"])
        self.assertEqual(self.request("/api/channel/hotline")["events"], [])
        for action, state in (
            ("confirm", "confirmed"),
            ("resolve", "resolved"),
            ("reopen", "pending"),
            ("reject", "false"),
        ):
            event = self.request(
                "/api/review",
                {
                    "id": event["id"],
                    "revision": event["revision"],
                    "action": action,
                    "operator": "值班员 B",
                    "note": "演练回执" + action,
                },
            )
            receipt = self.request("/api/channel/patrol")["events"]
            self.assertEqual(receipt, [event])
            self.assertEqual(event["status"], state)
            report = self.request("/api/report")
            self.assertEqual(report["byChannel"]["patrol"], 1)
            self.assertEqual(bool(report["open"]), state in ("pending", "confirmed"))
        self.boot()
        self.assertEqual(self.request("/api/channel/patrol")["events"], [event])
        self.assertEqual(self.request("/api/verify")["records"], 5)
        self.assertIn(
            "现场巡查,重要", self.request("/api/ledger.csv", raw=True).decode("utf8")
        )

    def test_14_platform_input_checks(self):
        for patch in [
            {"urgent": "true"},
            {"channel": "bogus"},
            {"message": "详情 www.test.cn"},
            {"message": "姓名"},
            {"message": 1},
        ]:
            self.request("/api/events", {"source": "01", "camera": "P01", **patch}, 400)
        self.request("/api/channel/bogus", code=404)


if __name__ == "__main__":
    unittest.main(verbosity=2)
