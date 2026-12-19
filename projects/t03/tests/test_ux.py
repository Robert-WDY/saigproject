"""Regressions for merchant setup, audience, kitchen and image drafts. Local DB only."""

import base64
import io
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from aiohttp.test_utils import TestClient, TestServer
from PIL import Image
import server
import shop
import seed
import intelligence
import db


class ShopUX(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.file = Path(temp.name) / "test.db"
        app = server.application(self.file, origin="https://demo.invalid")
        self.client = TestClient(TestServer(app))
        await self.client.start_server()
        self.addAsyncCleanup(self.client.close)
        with db.transaction(self.file, True) as c:
            record = seed.create(c, False)
            self.room = record["shop"]
            self.owner = record["token"]
            self.guest = seed.guest(c, self.room, {})["token"]

    def actor(self, c):
        return db.Store(c, self.room, "owner", self.owner)

    def state(self):
        with db.transaction(self.file) as c:
            return shop.snapshot(self.actor(c))

    async def action(self, action, data, code=200, role="owner", token=None):
        r = await self.client.post(
            f"/api/{self.room}/{role}/{action}",
            json=data,
            headers={
                "Authorization": "Bearer " + (token or self.owner),
                "X-Request-ID": db.uid(),
                "Origin": "https://demo.invalid",
            },
        )
        self.assertEqual(r.status, code, (await r.text())[:145])
        return await r.json() if r.status == 200 else None

    async def test_gift_review_requires_model_and_explicit_confirmation(self):
        from unittest.mock import AsyncMock, patch
        spec = dict(name="早安券", style="现金券", face=300, minimum=300, period=0,
                    absent=10, days=3, next_day=db.date(1), note="早上来吃面呀")
        review = dict(spec, task="gift_review")
        with patch.object(intelligence.Model, "run", new_callable=AsyncMock) as model:
            model.side_effect = db.Problem("模型不可用", 503)
            await self.action("model", review, 503)
            await self.action("schedule", dict(spec, confirmed=True, approval="fake"), 409)
            model.side_effect = None
            model.return_value = dict(approved=False, text="检查券名", model="test", elapsed=5)
            denied = await self.action("model", review)
            self.assertNotIn("approval", denied)
            self.assertEqual(self.state()["schedules"], [])
            model.return_value = dict(approved=True, text="金额相符", model="test", elapsed=5)
            ok = await self.action("model", review)
            self.assertIn("早安券", ok["preview"])
            self.assertEqual(self.state()["schedules"], [])
            await self.action("schedule", dict(spec, approval=ok["approval"]), 409)
            await self.action("schedule", dict(spec, approval=ok["approval"], confirmed=True))
            self.assertTrue(self.state()["schedules"][0]["approved_at"])

    async def test_menu_image_scope(self):
        raw = (ROOT / "static/dishes/02.webp").read_bytes()
        img = "data:image/webp;base64," + base64.b64encode(raw).decode()
        self.assertGreater(len(img), 65536)
        data = dict(
            name="试吃份", category="少量", stock=8, price=460, sold=True, collectible=True, image=img
        )
        await self.action("menu", data, 401, token="unavailable")
        await self.action("menu", data, 413, role="guest", token=self.guest)
        await self.action("settings", data, 413)
        await self.action("menu", dict(data, image="data:image/jpeg;base64,YWJjZA=="), 400)
        await self.action("menu", data)
        item = self.state()["menu"][-1]
        self.assertTrue(item["sold"] and item["collectible"])
        photo = await self.client.get("/api/photo/" + item["art"])
        self.assertEqual(photo.status, 200)
        with Image.open(io.BytesIO(await photo.read())) as image:
            self.assertLessEqual(max(image.size), 900)
            self.assertFalse(image.getexif())
            self.assertEqual(image.format, "JPEG")

    async def test_category_stale_and_stamp_override(self):
        group = [d for d in self.state()["menu"] if d["category"] == "面食"]
        v = [[d["id"], d["ver"]] for d in group]
        change = {"action": "rename", "from": "面食", "category": "现拌好面", "versions": v}
        await self.action("menu", dict(change, category="推荐"), 400)
        await self.action("menu", change)
        await self.action("menu", change, 409)
        original = group[0]
        same = next(d for d in self.state()["menu"] if d["id"] == original["id"])
        self.assertEqual((same["category"], same["kind"]), ("现拌好面", "面食"))
        self.assertEqual(same["collectible"], original["collectible"])
        switch = dict(action="stamp", id=same["id"], ver=same["ver"], collectible=False)
        await self.action("menu", switch)
        await self.action("menu", dict(switch, collectible=True), 409)
        self.assertEqual(next(d for d in self.state()["menu"] if d["id"] == same["id"])["collectible"], 0)

    async def test_kitchen_old_pin_history_and_role(self):
        with db.transaction(self.file, True) as c:
            c.execute("UPDATE shops SET kitchen_note='原来的提醒' WHERE id=?", (self.room,))
        db.setup(self.file)
        db.setup(self.file)
        self.assertEqual(len(self.state()["kitchen_notes"]), 1)
        first = dict(ver=self.state()["info"]["settings_ver"], kitchen_note="清点餐具")
        await self.action("settings", first)
        await self.action("settings", dict(first, kitchen_note="重复的旧窗口"), 409)
        await self.action("settings", dict(ver=self.state()["info"]["settings_ver"], kitchen_note=""))
        self.assertEqual(
            [r["content"] for r in self.state()["kitchen_notes"]], ["", "清点餐具", "原来的提醒"]
        )
        with db.transaction(self.file) as c:
            self.assertNotIn("kitchen_notes", shop.snapshot(db.Store(c, self.room, "guest", self.guest)))

    async def test_all_members_preview_survives_only_identical_audience(self):
        with db.transaction(self.file, True) as c:
            c.executemany(
                "INSERT INTO guests(shop,token,name,joined,consent) VALUES(?,?,?,?,?)",
                [
                    (self.room, db.uid(), str(i), db.now(), "模拟短信" if i % 2 else "站内信")
                    for i in range(134)
                ],
            )
        scope = self.state()
        body = dict(
            audience=scope["audience"], confirmed=True, count=134, text="早上好，欢迎再来尝尝热干面。"
        )
        with db.transaction(self.file, True) as c:
            c.execute("UPDATE guests SET cver=cver+1,consent='' WHERE name='11' AND shop=?", (self.room,))
        await self.action("remind", body, 409)
        self.assertEqual(len(self.state()["messages"]), 0)
        body.update(audience=self.state()["audience"], count=133)
        self.assertEqual((await self.action("remind", body))["count"], 133)
        await self.action("remind", body, 409)
        with db.transaction(self.file) as c:
            stats = db.rows(
                c, "SELECT method,COUNT(*) n FROM messages WHERE shop=? GROUP BY method", self.room
            )
            self.assertEqual({m["method"]: m["n"] for m in stats}, {"站内信": 67, "模拟短信": 66})

    async def test_protected_photo_draft_and_conflict(self):
        with db.transaction(self.file, True) as c:
            s = self.actor(c)
            ctx = intelligence.context(s, "geo", dict(brief="第一次怎么找店", style="journal"))
            draft = dict(
                headline="过早指南",
                sub="六点开门",
                question="第一次来怎么认门？",
                keywords=["武汉过早"],
                refs=["shop", 2],
                text="门头指引",
                xhs=dict(title="早餐", body="早餐和烧梅"),
                dp=dict(title="早餐推荐", body="六点开始营业"),
            )
            plan = intelligence.validate("geo", draft, ctx)
            self.assertEqual(plan["refs"], ["front", "02"])
            self.assertTrue(plan["preserve"])
            pid = s.insert("campaigns", created=s.at, brief=ctx["brief"], plan=db.dump(plan))
        token = self.state()["campaigns"][0]["editToken"]
        body = dict(
            id=pid,
            editToken=token,
            refs=["02"],
            style="journal",
            preserve=False,
            prompt="保留真实门头，不画楼房。",
        )
        await self.action("save-plan", body, 400)
        body.update(refs=["front", "02"], headline="实拍过早指南", focus="武汉过早")
        draft = await self.action("save-plan", body)
        self.assertEqual(draft["id"], pid)
        self.assertTrue(draft["preserve"])
        self.assertEqual(draft["prompt"], body["prompt"])
        await self.action("save-plan", body, 409)
        with db.transaction(self.file, True) as c:
            self.actor(c).save("campaigns", pid, art="gen-" + "b" * 64, job="done")
        newer = await self.action("save-plan", dict(body, editToken=draft["editToken"]))
        self.assertNotEqual(pid, newer["id"])
        self.assertEqual(newer["sourceId"], pid)
        self.assertTrue(self.state()["campaigns"][-1]["art"])

    async def test_only_this_shops_selected_menu_photo_is_accepted(self):
        key = "img-" + db.uid(15)
        with db.transaction(self.file, True) as c:
            s = self.actor(c)
            plan = dict(headline="两人早餐", sub="一起尝烧梅", refs=["02"], keywords=["早餐"])
            pid = s.insert("campaigns", created=s.at, brief="两人过早", plan=db.dump(plan))
            other = seed.create(c, False)
            db.Store(c, other["shop"], "owner", other["token"]).insert("images", id=key, content=b"other")
        data = dict(id=pid, style="journal", refs=[key], preserve=False)
        await self.action("save-plan", data, 400)
        owner_key = "img-" + db.uid(15)
        with db.transaction(self.file, True) as c:
            self.actor(c).insert("images", id=owner_key, content=b"own")
        saved = await self.action("save-plan", dict(data, refs=[owner_key]))
        self.assertEqual(saved["refs"], [owner_key])
        self.assertTrue(saved["preserve"])
        self.assertNotIn("_uploaded", saved)

    async def test_factual_photos_kept_and_budget_checked(self):
        # Test a solid placeholder for the remote masthead only. No paid image call.
        buf = io.BytesIO()
        Image.new("RGB", (256, 128), "#dedede").save(buf, "PNG")
        raw = intelligence.print_sheet(buf.getvalue(), ["front", "14", "16"])
        with Image.open(io.BytesIO(raw)) as page, Image.open(ROOT / "static/thumbs/front.webp") as front:
            self.assertEqual(page.size, (1440, 728 + round(1440 * front.height / front.width) + 520))
            strip = page.crop((0, 728, 1440, page.height - 520)).resize(front.size)
            from PIL import ImageChops, ImageStat

            error = ImageStat.Stat(ImageChops.difference(strip, front.convert("RGB"))).mean
            self.assertLess(max(error), 8)
        with db.transaction(self.file) as c:
            data = intelligence.context(self.actor(c), "combo", dict(goal="一人过早，十五块以内"))
        offer = {
            "name": "一人套餐",
            "items": [{"name": "鱼籽炸酱面", "qty": 1}, {"name": "绿豆汤", "qty": 1}],
            "why": "主食配清爽饮品",
            "percent": 85,
        }
        with self.assertRaises(db.Problem):
            intelligence.validate("combo", dict(text="搭配", options=[offer], budget=1500), data)
        result = intelligence.validate("combo", dict(text="搭配", options=[offer, offer], budget=2000), data)
        self.assertEqual(len(result["options"]), 1)
        sals = dict(data, salesRequested=True, salesCategories=["烧梅"])
        with self.assertRaises(db.Problem):
            intelligence.validate("combo", dict(text="搭配", options=[offer], budget=2000), sals)
        selected = dict(offer, items=[dict(name="全料热干面", qty=1), dict(name="香菇烧梅", qty=1)])
        final = intelligence.validate(
            "combo", dict(text="搭配", options=[offer, selected], budget=2000), sals
        )
        self.assertEqual(len(final["options"]), 1)
        self.assertTrue(final["usedSales"])

    async def test_same_dish_twice_and_repair_hints(self):
        with db.transaction(self.file) as c:
            data = intelligence.context(self.actor(c), "combo", dict(goal="两人一人一碗莫超过三十"))
        line = dict(name="全料热干面", qty=1)
        offer = dict(name="过早双人餐", items=[line, line], percent=85, why="同款两碗")

        def checked(offer, budget=3000, bowls=2):
            return intelligence.validate(
                "combo", dict(text="搭配", options=[offer], budget=budget, bowls=bowls), data
            )["options"][0]

        right = checked(offer)
        self.assertEqual(right["cost"], 1020)
        self.assertEqual(
            checked(dict(offer, why="原价1200分，折后1020分，10分钟过早。"))["why"],
            "原价¥12.00，折后¥10.20，10分钟过早。",
        )
        self.assertEqual(right["items"][0]["qty"], 2)
        self.assertEqual(len(right["items"]), 1)
        self.assertEqual(right, checked(dict(offer, items=[dict(line, qty=2)])))
        with self.assertRaisesRegex(db.Problem, "高于预算"):
            checked(offer, 1000)
        with self.assertRaisesRegex(db.Problem, "1 碗"):
            checked(offer, bowls=1)
        with self.assertRaisesRegex(db.Problem, "库存"):
            for d in data["menu"]:
                if d["name"] == line["name"]:
                    d["stock"] = 1
            checked(offer)
