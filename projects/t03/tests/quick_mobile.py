"""Use a disposable browser with no store cookies to exercise a QQ review link."""

import asyncio, secrets, json, hashlib, tempfile, sys
from pathlib import Path
from playwright.async_api import async_playwright
from aiohttp import ClientSession

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import db, seed, server
from aiohttp.test_utils import TestServer


async def test():
    with tempfile.TemporaryDirectory() as folder:
        f = Path(folder) / "demo.db"
        db.setup(f)
        with db.transaction(f, True) as c:
            s = seed.create(c, True)
            room = s["shop"]
            guest = seed.guest(c, room, {})["token"]
        key = secrets.token_urlsafe(32)
        (f.parent / "notify.json").write_text(json.dumps({room: hashlib.sha256(key.encode()).hexdigest()}))
        app = server.application(f)
        app["model"].key = None
        async with TestServer(app) as http, ClientSession() as client, async_playwright() as pw:
            base = str(http.make_url("/"))
            async with client.post(
                base + "api/" + room + "/guest/simulate",
                json=dict(stars=1, text="汤全洒了", channel="mt"),
                headers={"Authorization": "Bearer " + guest, "X-Request-ID": db.uid()},
            ) as resp:
                rid = (await resp.json())["id"]
            b = await pw.chromium.launch()
            page = await b.new_page(viewport={"width": 375, "height": 790})
            page.set_default_timeout(3700)
            await page.goto(base + "#owner/" + room + "/reviews?focus=" + str(rid))
            await page.get_by_text("需要专属入口", exact=False).first.wait_for()
            print("Old link rejected in a fresh mobile session")
            async with client.ws_connect(base + "api/watch") as ws:
                await ws.send_json(dict(role="alerts", token=key, shop=room))
                frame = await ws.receive_json()
                code = frame["links"][str(rid)]

            async def submit(token, action="read"):
                async with client.post(
                    base + "api/quick",
                    json={"action": action, "id": rid + 1},
                    headers={"Authorization": "Bearer " + token},
                ) as r:
                    return r.status, await r.json()

            assert (await submit(code[:-1] + ("1" if code[-1] == "0" else "0")))[0] == 403
            assert (await submit(server.reply_code(app["notify_keys"][room], rid, 1)))[0] == 403
            assert (await submit(code, "settings"))[0] == 400
            status, data = await submit(code)
            assert (
                status == 200
                and data["text"] == "汤全洒了"
                and not {"shop", "guest", "owner", "token", "oid"}.intersection(data)
            )
            print("Tamper, expiry, role restriction and data minimization passed")
            url = base + "api/r/" + code
            await page.goto(url)
            await page.get_by_text("汤全洒了", exact=True).wait_for()
            assert not await page.evaluate("localStorage.length")
            assert await page.evaluate("document.body.scrollWidth<=innerWidth")
            await page.reload()
            await page.get_by_text("汤全洒了", exact=True).wait_for()
            await page.locator("textarea").fill("汤洒了真抱歉，我们会检查封口。")
            await page.get_by_role("button", name="一键发布到美团").click()
            await page.get_by_text("已发布到美团", exact=False).first.wait_for()
            await page.goto(url)
            await page.get_by_text("已处理", exact=False).first.wait_for()
            with db.transaction(f) as c:
                assert db.get(c, "select reply from reviews where id=?", rid)["reply"].startswith("汤洒了")
            print("Scoped link, refresh, manual reply, replay protection passed")
            await b.close()


asyncio.run(test())
