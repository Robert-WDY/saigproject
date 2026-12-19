import tempfile, unittest, sqlite3
from pathlib import Path
from unittest.mock import patch
import server
import market


class StorageTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        path = str(Path(temp.name) / "market.db")
        db = sqlite3.connect(path)
        db.execute("create table shops(id text primary key,owner text,data text,created integer)")
        db.close()
        self.enterContext(patch.object(server, "DB", path))
        self.shop = {**market.SAMPLES["paper"], "note": "雨天搬到长廊。可以带宠物。"}
        self.owner = server.handle("publish", {"confirmed": True, "shop": self.shop})
        self.key = self.owner["id"]

    def test_update_permissions_and_stale_writes(self):
        s = server.lookup(self.key)
        req = {**self.owner, "revision": s["revision"], "shop": self.shop, "confirmed": True}
        with self.assertRaises(ValueError):
            server.handle("update", {**req, "token": "wrong"})
        code = server.handle("qr", self.owner)
        server.handle("update", req)
        self.assertEqual(code, server.handle("qr", self.owner))
        with self.assertRaises(ValueError):
            server.handle("update", req)
        with self.assertRaises(ValueError):
            server.handle("chat", dict(id=self.key, revision=s["revision"], q="现在呢"))
        server.handle("remove", self.owner)
        with self.assertRaises(LookupError):
            server.handle("qr", self.owner)

    def test_manage_and_public_surfaces(self):
        updated = {
            **self.shop,
            "phone": "027-0000-0000",
            "stall": "二楼东侧",
            "paused": True,
            "items": [dict(self.shop["items"][0], hidden=True), self.shop["items"][1]],
        }
        old = server.lookup(self.key)
        server.handle("update", dict(self.owner, revision=old["revision"], shop=updated, confirmed=True))
        for token in [None, "invalid", self.key]:
            with self.assertRaises(ValueError):
                server.handle("manage", {"id": self.key, "token": token})
        admin = server.handle("manage", self.owner)
        self.assertTrue(admin["shop"]["items"][0]["hidden"])
        self.assertEqual(len(admin["art"]), 2)
        public = server.handle("get", dict(id=self.key))
        self.assertEqual(len(public["shop"]["items"]), 1)
        self.assertEqual(len(public["art"]), 1)
        self.assertTrue(public["shop"]["paused"])
        self.assertEqual(public["shop"]["phone"], updated["phone"])
        with patch("server.chat") as chat:
            server.handle("chat", dict(id=self.key, q="材质是什么？"))
            facts = chat.call_args.args[0]
            self.assertTrue(facts["paused"])
            self.assertEqual(facts["stall"], updated["stall"])
            self.assertNotIn(updated["phone"], str(facts))
            self.assertNotIn("江景明信片", str(facts))
            self.assertIn("厚卡纸", facts["items"][0]["spec"])
            self.assertTrue(facts["items"][0]["description"])

    def test_phone_and_fields(self):
        for bad in ["", "12345", "tel:02700000000", "027-0000-0000#9", "x<script>"]:
            with self.assertRaises(ValueError):
                server.published({"shop": dict(self.shop, phone=bad), "confirmed": True})
        for bad in [
            dict(place=""),
            dict(name=""),
            dict(hours=""),
            dict(items=[dict(name="纸", price="2", unit="")]),
        ]:
            with self.assertRaises(ValueError):
                server.published({"shop": dict(self.shop, **bad), "confirmed": True})
        with self.assertRaises(ValueError):
            server.published(
                {"shop": {k: v for k, v in self.shop.items() if k != "phone"}, "confirmed": True}
            )

    def test_images(self):
        with self.assertRaises(ValueError):
            server.photo("data:image/jpeg;base64,aGk=")
        with (
            patch(
                "server.lookup",
                return_value={**self.shop, "items": [dict(name="茶", price="1", photo="private")]},
            ),
            patch("server.chat") as chat,
        ):
            server.handle("chat", dict(id=self.key, q="有茶吗"))
            self.assertNotIn("photo", chat.call_args.args[0]["items"][0])

    def test_extra(self):
        answer = dict(
            tool="finish",
            lang="zh",
            summary="问雨天安排",
            reply="下雨就来长廊找我们。",
            evidence="雨天搬到长廊",
        )
        with patch(
            "market.model", side_effect=[dict(answer, evidence="地铁站", reply="去地铁站"), answer]
        ) as model:
            self.assertIn("长廊", market.chat(self.shop, dict(q="雨天去哪"))["a"])
            self.assertEqual(model.call_count, 2)
            self.assertIn("error", model.call_args.args[1]["observations"][0])
