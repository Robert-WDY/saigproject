import sys
import tempfile
import unittest
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import db
import shop
import seed
import care


class ShopTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "shop.db"
        db.setup(self.path)
        with db.transaction(self.path, True) as c:
            out = seed.create(c, False)
            self.room = out["shop"]
            self.o = ("owner", out["token"])
            self.k = (
                "kitchen",
                db.get(c, "SELECT kitchen FROM shops WHERE id=?", self.room)["kitchen"],
            )
            self.cash = (
                "cashier",
                db.get(c, "SELECT cashier FROM shops WHERE id=?", self.room)["cashier"],
            )
            self.a, self.b = [("guest", seed.guest(c, self.room, {})["token"]) for _ in range(2)]
        self.at = db.now()
        self.deal = dict(
            name="上班族早餐",
            cost=1000,
            face=1500,
            minimum=1800,
            days=3,
            quota=10,
            per=5,
            channels=["web", "mt", "elm"],
        )
        self.item = self.state(self.a)["menu"][0]

    def call(self, actor, action, p, key=None):
        with db.transaction(self.path, True) as c:
            store = db.Store(c, self.room, *actor, self.at)
            return shop.apply(store, action, p, key or db.uid())[0]

    def state(self, actor):
        with db.transaction(self.path) as c:
            return shop.snapshot(db.Store(c, self.room, *actor, self.at))

    def issue(self, **kw):
        i = self.call(self.o, "deal", self.deal | kw)["id"]
        return dict(id=i, ver=1, channel="mt")

    def cart(self, actor, ticket=None, spent=0, **kw):
        p = (
            dict(
                mode="堂食",
                seat="6",
                channel="web",
                ticket=ticket,
                spent=spent,
                basket=[dict(qty=1, id=self.item["id"], ver=self.item["ver"])],
            )
            | kw
        )
        return p | {"checked": self.call(actor, "quote", p)}

    def test_table_cart_single_payment(self):
        import commerce

        def edit(actor, **change):
            with db.transaction(self.path, True) as c:
                s = db.Store(c, self.room, *actor, self.at)
                return commerce.table_edit(s, dict(seat="6", round=0, **change))

        line = dict(id=self.item["id"], ver=self.item["ver"], delta=1, rice=0)
        with ThreadPoolExecutor(max_workers=2) as pool:
            list(pool.map(lambda a: edit(a, edit=db.uid(), lines=[line]), (self.a, self.b)))
        current = edit(self.a)
        self.assertEqual(current["basket"][str(line["id"])]["qty"], 2)
        basket = [dict(id=line["id"], ver=line["ver"], qty=2)]
        old = self.cart(self.a, tableRev=current["rev"], basket=basket)
        key = db.uid()
        changed = edit(self.b, edit=key, note="免葱", wasNote="")
        self.assertEqual(changed, edit(self.b, edit=key, note="免葱", wasNote=""))
        with self.assertRaises(db.Problem):
            self.call(self.a, "place", old)
        guests = [self.a, self.b]
        bills = [self.cart(a, tableRev=changed["rev"], note="免葱", basket=basket) for a in guests]
        self.race(lambda i: self.call(guests[i % 2], "place", bills[i % 2]))
        self.assertEqual(len(self.state(self.k)["orders"]), 1)
        paid = edit(self.a)
        self.assertFalse(paid["basket"])
        self.assertFalse(paid["note"])
        with self.assertRaises(db.Problem):
            edit(self.b, edit=db.uid(), lines=[line])

    def forward(self, oid):
        for x, y in zip(db.ACTIVE, ("cooking", "ready", "done")):
            self.call(self.k, "step", dict(id=oid, action=y, state=x))

    def race(self, fn):
        def run(n):
            try:
                return fn(n)
            except db.Problem:
                return None

        with ThreadPoolExecutor(max_workers=6) as ex:
            results = list(ex.map(run, range(6)))
        self.assertEqual(sum(r is not None for r in results), 1)
        return next(r for r in results if r is not None)

    def test_combo_advice_validates_each_option(self):
        import intelligence

        with db.transaction(self.path) as c:
            data = intelligence.context(
                db.Store(c, self.room, *self.o, self.at), "combo", dict(goal="招牌配小吃")
            )
        items = [dict(name="鱼籽炸酱面", qty=1), dict(name="绿豆汤", qty=1)]
        valid = dict(name="早安单人餐", items=items, percent=85, why="一份面配一杯汤")
        checked = intelligence.validate(
            "combo", dict(text="建议", options=[dict(valid, items=[dict(name="不存在", qty=1)]), valid]), data
        )
        self.assertEqual([x["cost"] for x in checked["options"]], [1785])
        with self.assertRaises(db.Problem):
            intelligence.validate(
                "combo", dict(text="搭配", options=[dict(valid, name="低销带动单人券")]), data
            )
        with self.assertRaises(db.Problem):
            intelligence.validate("combo", dict(text="建议", options=[dict(valid, percent=150)]), data)

    def test_group_snapshot_and_redemption(self):
        meal = self.item
        drink = next(x for x in self.state(self.o)["menu"] if x["name"] == "绿豆汤")
        gross = meal["price"] + drink["price"]
        bundle = [dict(id=d["id"], qty=1, ver=d["ver"]) for d in [meal, drink]]
        d = self.issue(bundle=bundle, minimum=gross, face=gross, cost=gross - 300)
        t = self.call(self.a, "buy", d)["id"]
        self.call(self.o, "deal", dict(self.deal, id=d["id"], ver=1, name="改券"))
        with self.assertRaises(db.Problem):
            self.cart(self.a, t, basket=[dict(bundle[0], qty=2)])
        pack = self.cart(self.a, t, basket=bundle)
        self.assertEqual(pack["checked"]["paid"], 0)
        code = self.state(self.a)["tickets"][0]["code"]
        self.assertIn("绿豆汤", self.call(self.cash, "verify", dict(code=code))["bundle"])
        with self.assertRaises(db.Problem):
            self.call(self.cash, "quote", dict(mode="当面收款", amount=gross, code=code))
        q = self.cart(self.cash, code=code, basket=bundle)
        oid = self.call(self.cash, "place", q)["id"]
        with self.assertRaises(db.Problem):
            self.call(self.a, "place", pack)
        self.forward(oid)
        self.assertEqual(self.state(self.a)["user"]["stamps"], 1)

    def approved_schedule(self, spec):
        with db.transaction(self.path, True) as c:
            owner = db.Store(c, self.room, *self.o, self.at)
            snap = care.review_snapshot(owner, spec)
            key = care.record_review(owner, spec, snap)
        return dict(spec, confirmed=True, approval=key)

    def test_schedule_approval(self):
        import intelligence
        spec = dict(name="街坊券", style="满减券", face=300, minimum=1500, period=7,
                    absent=8, days=3, next_day=self.at[:10], note="明早来过早吧")
        with self.assertRaises(db.Problem):
            self.call(self.o, "schedule", spec)
        with self.assertRaises(db.Problem):
            self.approved_schedule(dict(spec, name="微信加我"))
        with self.assertRaises(db.Problem):
            self.approved_schedule(dict(spec, note="面"*121))
        with self.assertRaises(db.Problem):
            intelligence.validate("gift_review", dict(text="ok",approved="true"), {})
        with db.transaction(self.path) as c:
            with self.assertRaises(db.Problem):
                care.review_snapshot(db.Store(c, self.room, *self.a), spec)
        checked = self.approved_schedule(spec)
        for change in [dict(confirmed=False), dict(face=400), dict(name="免单券"),
                       dict(absent=2), dict(period=0), dict(days=2), dict(minimum=1200),
                       dict(next_day=db.date(1,self.at)), dict(note="送你两碗面")]:
            with self.assertRaises(db.Problem):
                self.call(self.o, "schedule", dict(checked, **change))
        self.call(self.o, "schedule", checked)
        with self.assertRaises(db.Problem):
            self.call(self.o, "schedule", checked)
        plan = self.state(self.o)["schedules"][0]
        with self.assertRaises(db.Problem):
            self.call(self.o, "schedule", dict(checked, id=plan["id"], ver=plan["ver"]))
        with db.transaction(self.path, True) as c:
            owner = db.Store(c, self.room, *self.o, self.at)
            owner.save("schedules",plan["id"], note="意外改动")
            self.assertEqual(care.run_schedule(owner, owner.row("schedules",plan["id"])),0)
            self.assertFalse(owner.row("schedules",plan["id"])["active"])
            owner.save("schedules",plan["id"],active=1,approved_at=None)
        db.setup(self.path)
        self.assertFalse(self.state(self.o)["schedules"][0]["active"])
        expired = self.approved_schedule(spec)
        with db.transaction(self.path, True) as c:
            c.execute("UPDATE schedule_reviews SET expires=0")
        with self.assertRaises(db.Problem):
            self.call(self.o, "schedule", expired)

    def test_scheduled_visit_gifts_and_optout(self):
        for u in (self.a, self.b):
            self.forward(self.call(u, "place", self.cart(u))["id"])
            self.assertEqual(self.state(u)["user"]["auto_notice"], 1)
        self.call(self.b, "account", dict(action="notice", enabled=False, cver=0))
        self.forward(self.call(self.b, "place", self.cart(self.b))["id"])
        self.assertEqual(self.state(self.b)["user"]["auto_notice"], -1)
        date = db.date(2, self.at)
        spec = dict(
            name="常来坐坐",
            next_day=date,
            period=3,
            style="满减券",
            face=300,
            minimum=1800,
            days=6,
            absent=2,
            note="最近降温，来吃碗热面呀",
        )
        sid = self.call(self.o, "schedule", self.approved_schedule(spec))["id"]

        def dispatch(n):
            with db.transaction(self.path, True) as c:
                shop = db.Store(c, self.room, *self.o, db.date(n, self.at) + self.at[10:])
                return care.run_schedule(shop, shop.row("schedules", sid))

        self.assertEqual([dispatch(n) for n in (1, 2, 2, 5, 8)], [0, 1, 0, 0, 1])
        self.assertEqual(len(self.state(self.a)["messages"]), 2)
        for msg, day in zip(self.state(self.a)["messages"], [8, 2]):
            self.assertEqual(msg["content"], care.gift_message(spec, db.date(day, self.at)))
        self.assertFalse(self.state(self.b)["messages"])
        self.assertEqual(self.state(self.a)["tickets"][0]["face"], 300)
        plan = self.state(self.o)["schedules"][0]
        self.call(self.o, "schedule", dict(id=sid, action="pause", ver=plan["ver"]))
        self.assertEqual(dispatch(15), 0)

    def test_limit_across_channels_and_held_only(self):
        d = self.issue(per=2)
        self.call(self.a, "buy", d)
        code = self.state(self.a)["tickets"][0]["code"]
        self.call(self.o, "place", self.cart(self.o, mode="当面收款", amount=1800, code=code))
        second = self.call(self.a, "buy", d | dict(channel="elm"))["id"]
        self.assertEqual(self.state(self.a)["deals"][0]["mine"], 2)
        with self.assertRaises(db.Problem):
            self.call(self.a, "buy", d)
        self.call(self.o, "deal", self.deal | d | dict(per=2, limit_mode="held"))
        self.assertEqual(self.state(self.a)["deals"][0]["mine"], 1)
        self.assertEqual(self.state(self.b)["deals"][0]["mine"], 0)
        self.race(lambda _: self.call(self.a, "buy", d | dict(ver=2, channel="web")))
        self.assertEqual(self.state(self.a)["deals"][0]["mine"], 2)
        self.call(self.a, "return", dict(id=second))
        self.assertEqual(self.state(self.a)["deals"][0]["mine"], 1)
        with db.transaction(self.path, True) as c:
            c.execute("UPDATE tickets SET expires='2000-01-01' WHERE shop=?", (self.room,))
        self.assertEqual(self.state(self.a)["deals"][0]["mine"], 0)
        self.call(self.a, "buy", d | dict(ver=2))

    def test_freeze_refund_and_cash_flow(self):
        buy = self.issue()
        token = db.uid()
        t = self.call(self.a, "buy", buy, token)["id"]
        self.assertEqual(self.call(self.a, "buy", buy, token)["id"], t)
        with self.assertRaises(db.Problem):
            self.call(self.a, "buy", dict(buy, channel="web"), token)
        self.call(
            self.o,
            "deal",
            dict(self.deal, id=buy["id"], ver=1, face=1200, minimum=2300, cost=500),
        )
        with self.assertRaises(db.Problem):
            self.call(self.b, "buy", buy)
        self.call(self.o, "deal", dict(id=buy["id"], ver=2, action="pause"))
        w = self.state(self.a)
        self.assertFalse(w["deals"])
        self.assertEqual(w["tickets"][0]["face"], 1500)
        self.assertFalse(self.state(self.b)["tickets"])
        with self.assertRaises(db.Problem):
            self.cart(self.b, t)
        code = w["tickets"][0]["code"]
        for _ in range(2):
            self.assertEqual(self.call(self.o, "verify", {"code": code})["face"], 1500)
        with self.assertRaises(db.Problem):
            self.cart(self.o, mode="当面收款", amount=1799, code=code)
        payload = self.cart(self.o, mode="当面收款", amount=1800, code=code)
        self.assertEqual(payload["checked"]["paid"], 300)
        oid = self.race(lambda _: self.call(self.o, "place", payload))["id"]
        self.assertEqual(self.state(self.o)["daily"][0]["net"], 1300)
        today = self.state(self.o)["daily"][0]["channels"]
        self.assertEqual(
            (today["web"]["meals"], today["mt"]["prepaid"], today["elm"]["net"]),
            (300, 1000, 0),
        )
        self.assertEqual(self.state(self.o)["wallet"]["openCount"], 0)
        self.assertEqual(self.state(self.a)["tickets"][0]["used_by"], oid)
        self.assertFalse(self.state(self.k)["orders"])
        with self.assertRaises(db.Problem):
            self.call(self.a, "return", {"id": t})
        self.call(
            self.o,
            "step",
            dict(id=oid, state="done", action="refund", reason="退错单重开"),
        )
        self.assertEqual(self.state(self.o)["daily"][0]["net"], 1000)
        self.assertEqual(self.state(self.o)["wallet"]["openCash"], 1000)
        self.assertIsNone(self.state(self.a)["tickets"][0]["used_by"])
        self.call(self.a, "return", {"id": t})
        self.assertEqual(self.state(self.o)["daily"][0]["net"], 0)
        self.assertEqual(self.state(self.o)["deals"][0]["issued"], 0)
        with self.assertRaises(db.Problem):
            self.call(self.a, "return", {"id": t})

    def test_amend_before_cooking(self):
        oid = self.call(self.a, "place", self.cart(self.a))["id"]
        proposed = dict(
            id=oid,
            state="new",
            action="amend",
            seat="18",
            note="少葱，香菜另放",
            prep_ver=0,
        )
        prep = dict(id=oid, state="new", action="cooking")
        for actor in [self.b, self.cash]:
            with self.assertRaises(db.Problem):
                self.call(actor, "step", proposed)
        for change in [
            {"seat": "0"},
            {"seat": "A"},
            {"seat": "101"},
            {"note": "请打 137 2222 1111"},
        ]:
            with self.assertRaises(db.Problem):
                self.call(self.a, "step", proposed | change)
        self.call(self.a, "step", proposed)
        with self.assertRaises(db.Problem):
            self.call(self.o, "step", proposed | dict(seat="33"))
        with self.assertRaises(db.Problem):
            self.call(self.k, "step", prep)
        order = self.state(self.k)["orders"][0]
        self.assertEqual(
            (order["seat"], order["note"], order["prep_ver"]),
            ("18", proposed["note"], 1),
        )
        self.call(self.k, "step", prep | {"prep_ver": 1})
        with self.assertRaises(db.Problem):
            self.call(self.a, "step", proposed | dict(state="cooking", prep_ver=1))
        self.assertEqual(len(self.state(self.o)["ledger"]), 1)

    def test_replace_or_resend_no_rebilling(self):
        oid = self.call(self.a, "place", self.cart(self.a))["id"]
        self.forward(oid)
        self.call(self.a, "step", dict(id=oid, action="help", reason="少了面", state="done"))

        def totals():
            owner = self.state(self.o)
            return (
                owner["menu"][0]["stock"],
                owner["prep"]["supplies"][0]["stock"],
                owner["daily"][0]["net"],
                len(owner["ledger"]),
                self.state(self.a)["user"]["points"],
            )

        start = totals()
        extra = dict(
            action="create",
            oid=oid,
            kind="重新制作",
            items=[dict(id=self.item["id"], qty=1)],
        )
        for who in [self.a, self.k, self.cash, self.b]:
            with self.assertRaises(db.Problem):
                self.call(who, "remedy", extra)
        with self.assertRaises(db.Problem):
            self.call(self.o, "remedy", dict(extra, items=[dict(id=self.item["id"], qty=2)]))
        with self.assertRaises(db.Problem):
            self.call(
                self.o,
                "remedy",
                dict(extra, items=[dict(id=self.item["id"] + 1, qty=1)]),
            )
        rid = self.race(lambda _: self.call(self.o, "remedy", extra))["id"]
        self.assertEqual(totals()[0], start[0] - 1)
        self.assertFalse(self.state(self.b)["orders"])
        with self.assertRaises(db.Problem):
            self.call(self.k, "remedy", dict(id=rid, state="new", action="cancelled"))
        with self.assertRaises(db.Problem):
            self.call(
                self.o,
                "step",
                dict(id=oid, action="refund", state="done", reason="退回"),
            )
        self.call(self.o, "remedy", dict(id=rid, state="new", action="cancelled"))
        self.assertEqual(totals(), start)
        rid = self.call(self.o, "remedy", extra | dict(kind="补送漏装"))["id"]
        self.assertNotIn("price", self.state(self.k)["orders"][0]["remedy"]["items"][0])
        for state, action in zip(db.ACTIVE, ["cooking", "ready", "done"]):
            self.call(self.k, "remedy", dict(id=rid, state=state, action=action))
        order = self.state(self.a)["orders"][0]
        self.assertEqual(order["remedy"]["state"], "done")
        self.assertIn("补送漏装已交付", order["handled"])
        self.assertEqual(totals(), start)
        with self.assertRaises(db.Problem):
            self.call(self.o, "remedy", extra)
        two = self.call(self.a, "place", self.cart(self.a))["id"]
        self.forward(two)
        before = totals()
        second = self.call(self.o, "remedy", extra | dict(oid=two))["id"]
        self.call(self.k, "remedy", dict(id=second, state="new", action="cooking"))
        self.call(self.o, "remedy", dict(id=second, state="cooking", action="cancelled"))
        self.assertEqual(totals(), (before[0] - 1, before[1] - 150, *before[2:]))

    def test_request_survives_kitchen_change(self):
        oid = self.call(self.a, "place", self.cart(self.a))["id"]
        self.call(self.k, "step", dict(id=oid, state="new", action="cooking"))
        msg = dict(id=oid, state="new", action="help", reason="多带一双筷子")
        self.call(self.a, "step", msg)
        self.assertEqual(self.state(self.o)["orders"][0]["problem"], msg["reason"])
        with self.assertRaises(db.Problem):
            self.call(self.a, "step", msg)
        self.call(self.k, "step", dict(id=oid, state="cooking", action="ready"))
        self.call(
            self.o,
            "step",
            dict(id=oid, state="cooking", action="resolve", reason="已经加上了"),
        )
        self.assertEqual(self.state(self.a)["orders"][0]["handled"], "已经加上了")
        self.assertEqual(self.state(self.a)["orders"][0]["state"], "ready")

    def test_checkout_deal_rechecks_the_current_cart(self):
        d = self.issue()
        basket = self.cart(self.a)["basket"]
        with self.assertRaises(db.Problem):
            self.call(self.a, "buy", d | dict(cart=dict(gross=1, basket=basket)))
        self.assertEqual(len(self.state(self.o)["ledger"]), 0)
        self.call(
            self.o,
            "menu",
            dict(id=self.item["id"], ver=self.item["ver"], action="sold"),
        )
        with self.assertRaises(db.Problem):
            self.call(self.a, "buy", d | dict(cart=dict(gross=1800, basket=basket)))
        self.assertEqual(self.state(self.o)["deals"][0]["issued"], 0)
        self.assertFalse(self.state(self.a)["tickets"])

    def test_last_coupon_and_expiry(self):
        data = self.issue(quota=1)
        self.race(
            lambda n: self.call(
                [self.a, self.b][n % 2],
                "buy",
                dict(data, channel="elm" if n % 2 else "mt"),
            )
        )
        self.assertEqual(self.state(self.o)["deals"][0]["issued"], 1)
        user = self.a if self.state(self.a)["tickets"] else self.b
        t = self.state(user)["tickets"][0]
        self.at = db.date(2, self.at) + "T23:59:59.999+08:00"
        self.assertEqual(self.cart(user, t["id"])["checked"]["paid"], 300)
        self.at = db.date(1, self.at) + "T00:00:00.000+08:00"
        with self.assertRaises(db.Problem):
            self.cart(user, t["id"])
        self.call(user, "return", {"id": t["id"]})

    def test_menu_concurrency_and_order_ownership(self):
        old = self.cart(self.a)
        item = dict(self.item, price=1900, stock=1, originalStock=self.item["stock"])
        self.call(self.o, "menu", item)
        with self.assertRaises(db.Problem):
            self.call(self.a, "place", old)
        self.item = self.state(self.a)["menu"][0]
        current = self.cart(self.a)
        with self.assertRaises(db.Problem):
            self.call(self.a, "place", dict(current, checked=dict(current["checked"], paid=1)))
        result = self.race(lambda _: self.call(self.a, "place", current))
        self.assertFalse(self.state(self.b)["orders"])
        self.assertEqual(self.state(self.b)["menu"][0]["stock"], 0)
        step = dict(id=result["id"], state="new", action="refund", reason="临时取消")
        with self.assertRaises(db.Problem):
            self.call(self.b, "step", step)
        self.call(self.a, "step", step)
        self.assertEqual(self.state(self.a)["menu"][0]["stock"], 1)
        self.assertEqual(self.state(self.o)["daily"][0]["net"], 0)

    def test_store_review_confirmation_history_privacy(self):
        with self.assertRaises(db.Problem):
            self.cart(self.a, mode="外送", seat="校园东门", channel="elm")
        oid = self.call(
            self.a,
            "place",
            self.cart(self.a, mode="打包", seat="", channel="web"),
        )["id"]
        review = dict(id=oid, stars=1, text="忘了装卤蛋，少送一份，电话 138 0000 0000")
        with self.assertRaises(db.Problem):
            self.call(self.a, "feedback", review)
        self.forward(oid)
        self.call(self.a, "feedback", review)
        with self.assertRaises(db.Problem):
            self.call(self.a, "feedback", review)
        r = self.state(self.o)["reviews"][0]
        self.assertEqual(r["kind"], "bad")
        self.assertNotIn("138", r["text"])
        self.assertFalse(self.state(self.b)["reviews"])
        p = dict(id=r["id"], ver=1, action="confirm", text="实在抱歉，店里会核对打包记录。")
        for role in (self.k, self.a):
            with self.assertRaises(db.Problem):
                self.call(role, "reply", dict(p, confirmed=True))
        with self.assertRaises(db.Problem):
            self.call(self.o, "reply", p)
        with self.assertRaises(db.Problem):
            self.call(self.o, "reply", dict(p, text="联系我 13800001234", confirmed=True))
        self.assertFalse(self.state(self.a)["reviews"][0]["reply"])
        self.call(self.o, "reply", dict(p, confirmed=True))
        self.assertEqual(self.state(self.a)["reviews"][0]["reply"], p["text"])
        with self.assertRaises(db.Problem):
            self.call(self.o, "reply", dict(p, confirmed=True))
        self.call(
            self.o,
            "reply",
            dict(p, ver=2, confirmed=True, text="抱歉少给了一份，正在核对。"),
        )
        self.assertEqual(len(self.state(self.o)["versions"]), 2)
        self.call(
            self.o,
            "reply",
            dict(id=r["id"], ver=3, action="resolve", result="已复核", pin="餐具请检查"),
        )
        self.assertEqual(self.state(self.k)["info"]["kitchen_note"], "餐具请检查")

    def test_consent_previews_and_member_credits(self):
        for user in (self.a, self.b):
            self.call(user, "account", dict(action="join"))
            self.assertFalse(self.state(user)["user"]["consent"])
            self.call(user, "account", dict(action="consent", method="站内信", cver=0))
        targets = [
            dict(id=i["id"], method=i["consent"], cver=i["cver"]) for i in self.state(self.o)["people"]
        ]
        send = dict(text="这周上了新面，欢迎有空过来尝尝。", targets=targets, confirmed=True)
        self.call(self.a, "account", dict(action="consent", method="", cver=1))
        with self.assertRaises(db.Problem):
            self.call(self.o, "remind", send)
        self.assertFalse(self.state(self.o)["messages"])
        send["targets"] = [x for x in targets if x["id"] == self.state(self.b)["user"]["id"]]
        self.call(self.o, "remind", send)
        self.assertEqual(len(self.state(self.b)["messages"]), 1)
        with self.assertRaises(db.Problem):
            self.call(self.o, "remind", send)
        for d in ["01", "02"]:
            self.call(self.a, "account", dict(action="profile", birth=self.at[5:8] + d))
        self.assertCountEqual([t["source"] for t in self.state(self.a)["tickets"]], ["会员", "订阅礼"])
        ticket = self.state(self.a)["tickets"][0]
        self.forward(self.call(self.a, "place", self.cart(self.a, ticket["id"]))["id"])
        self.assertEqual(self.state(self.a)["user"]["points"], 13)
        order = self.call(self.a, "place", self.cart(self.a, spent=10))
        self.forward(order["id"])
        self.assertEqual(self.state(self.a)["user"]["points"], 20)
        self.assertEqual(sum(x["visits"] for x in self.state(self.o)["people"]), 1)
        self.at = db.date(1, self.at) + "T10:00:00.000+08:00"
        oid = self.call(self.a, "place", self.cart(self.a))["id"]
        self.forward(oid)
        self.assertEqual(sum(x["visits"] for x in self.state(self.o)["people"]), 2)
        self.call(self.o, "step", dict(id=oid, state="done", action="refund", reason="调整"))
        self.assertEqual(sum(x["visits"] for x in self.state(self.o)["people"]), 1)
        self.assertEqual(self.state(self.a)["user"]["points"], 20)

    def test_visits_rolling_window_same_guest_before_signup(self):
        def shift(n):
            self.at = db.date(n, self.at) + self.at[10:]

        def visits():
            return sorted(p["visits"] for p in self.state(self.o)["people"])

        for _ in range(2):
            self.forward(self.call(self.a, "place", self.cart(self.a))["id"])
        self.assertEqual(visits(), [1])
        shift(29)
        self.call(self.a, "account", dict(action="join"))
        for u in (self.a, self.b):
            self.forward(self.call(u, "place", self.cart(u))["id"])
        self.assertEqual(visits(), [1, 2])
        shift(1)
        self.assertEqual(visits(), [1, 1])
        shift(29)
        self.assertEqual(visits(), [0, 0])

    def test_stock_and_corrections(self):
        sale = dict(name="鱼籽炸酱面", qty=7, unit="碗", kind="sale", cents=12600)
        expense = dict(name="面条", qty=20, unit="斤", kind="buy", cents=6000)
        self.call(self.o, "manual", dict(lines=[sale, expense]))
        state = self.state(self.o)
        self.assertEqual(state["daily"][0]["net"], 6600)
        self.assertEqual(state["prep"]["supplies"][0]["stock"], 8950)
        self.assertEqual(state["prep"]["target"], 7)
        with self.assertRaises(db.Problem):
            self.call(self.o, "manual", dict(lines=[sale]))
        self.call(self.o, "correct", {"id": state["ledger"][1]["id"]})
        self.assertEqual(self.state(self.o)["prep"]["target"], 0)
        self.assertEqual(self.state(self.o)["prep"]["supplies"][0]["stock"], 10000)
        self.assertEqual(self.state(self.o)["daily"][0]["net"], -6000)

    def test_preview_single_stock_mapping_and_exact_reversal(self):
        expense = dict(kind="buy", name="面条", qty=2, unit="斤", cents=800)
        payload = dict(lines=[expense])
        with self.assertRaises(db.Problem):
            self.call(self.k, "plan-ledger", payload)
        plan = self.call(self.o, "plan-ledger", payload)["lines"]
        m = self.state(self.o)["prep"]["supplies"][0]
        self.assertEqual(m["stock"], 0)
        self.assertEqual(plan[0]["effects"], [dict(id=m["id"], name="鲜面条", grams=1000)])
        self.call(
            self.o,
            "stock",
            dict(name="面条", dish=0, grams=50, cost=400, stock=0, reserve=0),
        )
        with self.assertRaises(db.Problem):
            self.call(self.o, "manual", dict(**payload, checked=plan))
        plan = self.call(self.o, "plan-ledger", payload)["lines"]
        self.assertEqual(plan[0]["effects"][0]["name"], "面条")
        self.call(self.o, "manual", dict(**payload, checked=plan))
        state = self.state(self.o)
        supplies = state["prep"]["supplies"]
        self.assertEqual(supplies[0]["stock"], 0)
        self.assertEqual(supplies[-1]["stock"], 1000)
        self.call(self.o, "stock", dict(supplies[-1], name="手擀面"))
        self.call(self.o, "correct", dict(id=state["ledger"][0]["id"]))
        supplies = self.state(self.o)["prep"]["supplies"]
        self.assertEqual(supplies[-1]["stock"], 0)
        self.assertEqual(supplies[0]["stock"], 0)
        self.assertEqual(self.state(self.o)["daily"][0]["net"], 0)

    def test_reversal_keeps_original_recipe_and_unmatched_purchase(self):
        sale = dict(kind="sale", name="鱼籽炸酱面", qty=2, unit="碗", cents=3600)
        unknown = dict(kind="buy", name="小店面条", qty=5, unit="kg", cents=1200, expenseOnly=True)
        payload = dict(lines=[sale, unknown])
        before = self.call(self.o, "plan-ledger", payload)["lines"]
        self.assertEqual(before[0]["effects"][0]["grams"], -300)
        self.assertEqual(before[1]["effects"], [])
        self.call(self.o, "manual", dict(**payload, checked=before))
        state = self.state(self.o)
        m = state["prep"]["supplies"][0]
        self.call(self.o, "stock", dict(m, stock=3000, grams=200, name="小店面条"))
        for item in state["ledger"]:
            self.call(self.o, "correct", dict(id=item["id"]))
        self.assertEqual(self.state(self.o)["prep"]["supplies"][0]["stock"], 3300)

    def test_views_and_pairing(self):
        for role in (self.a, self.b, self.k, self.cash):
            state = self.state(role)
            for key in (
                "people",
                "ledger",
                "daily",
                "sales",
                "versions",
                "trail",
                "prep",
            ):
                self.assertNotIn(key, state)
            with self.assertRaises(db.Problem):
                self.call(role, "deal", self.deal)
        with self.assertRaises(db.Problem):
            self.state(("owner", self.a[1]))
        pair = self.call(self.a, "pair", {})
        with db.transaction(self.path, True) as c:
            self.assertEqual(seed.guest(c, self.room, pair)["token"], self.a[1])
            with self.assertRaises(db.Problem):
                seed.guest(c, self.room, pair)
            another = seed.create(c, False)["shop"]
            with self.assertRaises(db.Problem):
                db.Store(c, another, *self.o)

    def test_counter_cannot_read_the_book_or_refund(self):
        self.call(self.a, "buy", self.issue())
        self.call(self.b, "place", self.cart(self.b))
        code = self.state(self.a)["tickets"][0]["code"]
        self.assertEqual(self.call(self.cash, "verify", {"code": code})["face"], 1500)
        order = self.call(
            self.cash,
            "place",
            self.cart(self.cash, mode="当面收款", amount=2000, code=code),
        )
        view = self.state(self.cash)
        self.assertEqual(len(view["orders"]), 1)
        self.assertEqual(view["orders"][0]["paid"], 500)
        self.assertFalse(set(view) & {"ledger", "daily", "sales", "trail", "reviews", "people"})
        self.assertFalse(set(view["info"]) & {"cashier", "kitchen", "owner"})
        self.assertNotIn("guest", view["orders"][0])
        for action, p in [
            (
                "step",
                {
                    "action": "refund",
                    "id": order["id"],
                    "reason": "退餐",
                    "state": "done",
                },
            ),
            ("menu", self.item),
            ("manual", {}),
            ("remind", {}),
            ("reply", {}),
        ]:
            with self.assertRaises(db.Problem):
                self.call(self.cash, action, p)

    def test_model_classification_and_alerts(self):
        import intelligence

        self.assertEqual(care.received(1)["kind"], "bad")
        self.assertEqual(care.received(5)["draft"], "")
        self.assertEqual(care.received(2)["engine"], "pending")
        payload = dict(
            kind="bad",
            text="对不起让您费心了，我们会复核打包。",
            topic="包装撒漏",
            step="检查封盖。",
            risk=False,
        )
        validated = intelligence.validate("review", payload, dict(text="好吃是好吃，但包装洒了一袋", stars=5))
        self.assertEqual(validated["kind"], "bad")
        self.assertEqual(
            intelligence.validate("review", payload | dict(kind="good"), dict(text="谢谢", stars=1))["kind"],
            "bad",
        )
        with self.assertRaises(db.Problem):
            intelligence.validate("review", payload | dict(text="爱吃不吃嘛"), dict(text="谢谢", stars=2))

    def test_menu_specs_and_stock(self):
        menu = self.state(self.a)["menu"]
        self.assertEqual(len(menu), 21)
        self.assertEqual(sum(x["variant"] for x in menu), 9)
        self.assertEqual({x["price"] for x in menu if x["category"] == "速冻外带"}, {8000, 12000, 15000})
        line = dict(qty=2, rice=1, id=self.item["id"], ver=self.item["ver"])
        bill = self.cart(self.a, basket=[line])
        self.assertEqual([i["name"] for i in bill["checked"]["items"]], ["鱼籽炸酱面", "鱼籽炸酱粉"])
        oid = self.call(self.a, "place", bill)["id"]
        self.assertEqual(self.state(self.a)["menu"][0]["stock"], self.item["stock"] - 2)
        self.forward(oid)
        self.assertEqual(self.state(self.o)["prep"]["today"], 2)
        self.call(
            self.o,
            "remedy",
            dict(oid=oid, action="create", kind="重新制作", items=[dict(id=line["id"], qty=1, rice=True)]),
        )
        self.assertEqual(self.state(self.a)["menu"][0]["stock"], self.item["stock"] - 3)
        with self.assertRaises(db.Problem):
            self.cart(self.a, basket=[line | dict(id=menu[4]["id"])])

    def test_ledger_does_not_upgrade_dish_or_borrow_purchase_amount(self):
        import intelligence

        data = dict(
            request="今天卖了30碗鱼子炸酱面，今天进了20斤面条，一共花了60元。",
            menu=[["鱼籽炸酱面", 1800], ["蟹黄鱼籽炸酱面", 2800]],
        )
        sale = dict(kind="sale", qty=30, unit="碗", name="鱼籽炸酱面", cents=54000)

        def check(entry, source=data):
            return intelligence.validate("ledger", dict(text="", lines=[entry]), source)["lines"][0]

        premium = sale | dict(name="蟹黄鱼籽炸酱面", cents=84000)
        for line in [premium, sale | dict(cents=84000), sale | dict(cents=6000)]:
            with self.assertRaises(db.Problem):
                check(line)
        self.assertEqual(check(sale), sale)
        self.assertEqual(check(premium, data | dict(request="卖了30碗蟹黄鱼子炸酱面")), premium)
        self.assertEqual(
            check(
                sale | dict(cents=50000, paidQuote="实收五百元"),
                data | dict(request="卖了30碗鱼籽炸酱面，实收五百元"),
            )["cents"],
            50000,
        )

    def test_off_menu_sale_requires_price_or_clarification(self):
        import intelligence

        ctx = dict(request="卖了五个糯米包", menu=[["肉包", 250]])
        entry = dict(kind="sale", name="糯米包", qty=5, unit="个", cents=1500)
        for extra in ({}, {"paidQuote": "五个"}, {"paidQuote": "卖了五个糯米包"}, {"paidQuote": "十五元"}):
            with self.assertRaises(db.Problem):
                intelligence.validate("ledger", dict(lines=[entry | extra]), ctx)
        result = intelligence.validate("ledger", dict(lines=[entry | {"cents": 0}]), ctx)
        self.assertIn("糯米包", result["text"])
        with self.assertRaises(db.Problem):
            self.call(self.o, "plan-ledger", {"lines": result["lines"]})
        ctx["request"] += "，共收十五元"
        with self.assertRaises(db.Problem):
            intelligence.validate("ledger", dict(lines=[entry | {"cents": 0}]), ctx)
        result = intelligence.validate("ledger", dict(lines=[entry | dict(paidQuote="共收十五元")]), ctx)
        self.assertEqual(result["lines"], [entry])

    def test_campaign_suggestions_use_facts(self):
        import intelligence

        valid = dict(title="第一次来怎么点", brief="拍摄现蒸烧梅")
        for label in ("早餐性价比之王", "武汉第一", "销量第1"):
            with self.assertRaises(db.Problem):
                intelligence.validate(
                    "impact", dict(text="这里是周报", xhs=valid, dp=valid | dict(title=label)), {}
                )
        self.assertEqual(
            intelligence.validate("impact", dict(text="本周", xhs=valid, dp=valid), {})["dp"], valid
        )

    def test_cash_is_not_full_day(self):
        import intelligence

        with self.assertRaises(db.Problem):
            intelligence.validate(
                "ledger",
                dict(
                    lines=[
                        dict(kind="sale", name="现金", qty=1, unit="笔", cents=0),
                        dict(kind="buy", name="黄瓜", qty=2, unit="斤", cents=500),
                    ]
                ),
                dict(request="现金收哒六十块，黄瓜两斤五块"),
            )
        payload = dict(text="", lines=[dict(kind="sale", name="流水", qty=1, unit="笔", cents=50000)])
        with self.assertRaises(db.Problem):
            intelligence.validate("ledger", payload, dict(request="现金收哒五百块"))
        self.assertEqual(
            intelligence.validate("ledger", payload, dict(request="全天流水五百"))["lines"][0]["cents"], 50000
        )

    def test_model_task_scopes(self):
        import intelligence

        with db.transaction(self.path) as c:
            s = db.Store(c, self.room, *self.o, self.at)
            user = db.Store(c, self.room, *self.a, self.at)
            with self.assertRaises(db.Problem):
                intelligence.context(user, "report", dict(period=7))
            for k in (
                "order",
                "ask",
                "ledger",
                "prep",
                "report",
                "campaign",
                "recall",
                "impact",
                "weekly",
                "promo",
            ):
                ctx = intelligence.context(
                    user if k in ("order", "ask") else s,
                    k,
                    dict(text="早饭", period=7, id=self.item["id"] if k == "promo" else 0, count=2),
                )
                self.assertNotIn(self.o[1], str(ctx))

    def test_stamp_and_repeat_order(self):
        self.call(self.o, "settings", {"ver": 1, "rules": self.state(self.o)["rules"] | dict(goal=2)})
        first = self.call(self.a, "place", self.cart(self.a, payment="支付宝"))["id"]
        with self.assertRaises(db.Problem):
            self.cart(self.b, parent=first)
        with self.assertRaises(db.Problem):
            self.cart(self.a, parent=first, seat="2")
        second = self.call(self.a, "place", self.cart(self.a, parent=first, payment="银行卡"))["id"]
        self.assertIn("原单", self.state(self.k)["orders"][0]["note"])
        for o in (first, second):
            self.forward(o)
        customer = self.state(self.a)
        self.assertEqual(customer["tickets"][0]["face"], 300)
        self.assertEqual(customer["user"]["stamps"], 0)
        self.assertFalse(customer["user"]["joined"])
        self.assertEqual(customer["orders"][0]["payment"], "银行卡")
        self.call(self.o, "step", dict(id=second, action="refund", state="done", reason="顾客取消加菜"))
        customer = self.state(self.a)
        self.assertEqual(customer["user"]["stamps"], 1)
        self.assertTrue(customer["tickets"][0]["refunded"])
        self.assertEqual(customer["orders"][1]["state"], "done")
        self.assertEqual(customer["menu"][0]["volume"], 1)

    def test_gifts_reactivation_suffix(self):
        self.call(self.a, "account", dict(action="join"))
        for n, m in enumerate(("站内信", "", "站内信")):
            self.call(self.a, "account", dict(action="consent", method=m, cver=n))
        self.assertEqual(len(self.state(self.a)["tickets"]), 1)
        self.forward(self.call(self.a, "place", self.cart(self.a))["id"])
        data = self.state(self.o)
        u = data["people"][0]
        p = dict(
            confirmed=True,
            text="街坊好，想吃面可以用券包里的小福利。",
            coupon=data["rules"],
            targets=[dict(id=u["id"], method=u["consent"], cver=u["cver"])],
        )
        self.at = db.date(19, self.at[:10]) + self.at[10:]
        with self.assertRaises(db.Problem):
            self.call(self.o, "remind", p)
        self.at = db.date(1, self.at[:10]) + self.at[10:]
        self.call(self.o, "remind", p)
        self.at = db.date(1, self.at[:10]) + self.at[10:]
        with self.assertRaises(db.Problem):
            self.call(self.o, "remind", p)
        coupon = self.state(self.a)["tickets"][0]
        self.assertEqual(coupon["source"], "回访金")
        code = coupon["code"][-4:]
        self.assertEqual(self.call(self.cash, "verify", dict(code=code))["face"], 500)
        self.call(
            self.cash, "place", self.cart(self.cash, code=code, mode="当面收款", amount=1800, payment="现金")
        )
        with self.assertRaises(db.Problem):
            self.call(self.cash, "verify", dict(code=code))
        self.assertTrue(self.state(self.a)["tickets"][0]["used_by"])
        self.assertFalse(self.state(self.b)["tickets"])

    def test_post_visibility_and_scope(self):
        p = dict(
            dish=self.item["id"],
            ver=1,
            brightness=102,
            crop=110,
            parts={"小红书": dict(title="一碗面", body="过早吃碗面")},
        )
        with self.assertRaises(db.Problem):
            self.call(self.a, "publish", p)
        post = self.call(self.o, "publish", p)["ids"][0]
        for x in ["read", "like", "like", "visit"]:
            self.call(self.a, "engage", dict(post=post, action=x))
        self.assertEqual(self.state(self.b)["posts"][0]["likes"], 1)
        self.assertNotIn("impact", self.state(self.b))
        self.assertEqual(len(self.state(self.o)["impact"]), 3)
        with db.transaction(self.path, True) as c:
            r = seed.create(c, False)
            store = db.Store(c, r["shop"], "guest", seed.guest(c, r["shop"], {})["token"])
            self.assertFalse(shop.snapshot(store)["posts"])
            with self.assertRaises(db.Problem):
                shop.apply(store, "engage", dict(post=post, action="read"), db.uid())
        self.call(self.o, "publish", dict(withdraw=post))
        self.assertFalse(self.state(self.a)["posts"])
        self.assertEqual(len(self.state(self.o)["impact"]), 3)

    def test_prep_and_overhead(self):
        self.call(self.o, "settings", dict(ver=1, weather="下雨", scenario="节假日", extra=7))
        self.call(
            self.o, "manual", dict(lines=[dict(kind="expense", name="房租", qty=1, unit="笔", cents=30000)])
        )
        data = self.state(self.o)
        self.assertEqual(data["daily"][0]["overhead"], 30000)
        self.assertIsNone(data["daily"][0]["prior"])
        self.assertEqual(data["prep"]["target"], 7)
        self.assertEqual("", data["prep"]["reason"])
        m = data["prep"]["supplies"][0]
        self.call(self.o, "stock", dict(m, stock=2500))
        self.assertEqual(self.state(self.o)["prep"]["supplies"][0]["buy"], 1100)
        self.call(self.o, "correct", dict(id=data["ledger"][0]["id"]))
        self.assertEqual(self.state(self.o)["daily"][0]["net"], 0)
        self.at = db.date(1, self.at[:10]) + self.at[10:]
        self.assertEqual(self.state(self.o)["prep"]["target"], 0)

    def test_total_does_not_duplicate_recorded_meals(self):
        self.call(self.a, "place", self.cart(self.a))
        p = dict(
            lines=[
                dict(kind="sale", name="流水", qty=1, unit="笔", cents=6000),
                dict(kind="sale", name="现金", qty=1, unit="笔", cents=900),
            ]
        )
        plan = self.call(self.o, "plan-ledger", p)["lines"]
        self.assertEqual(plan[0]["missing"], 3300)
        self.call(self.a, "place", self.cart(self.a))
        with self.assertRaises(db.Problem):
            self.call(self.o, "manual", dict(p, checked=plan))
        plan = self.call(self.o, "plan-ledger", p)["lines"]
        self.call(self.o, "manual", dict(p, checked=plan))
        self.assertEqual(self.state(self.o)["daily"][0]["meals"], 6000)

    def test_table_creation_and_privileges(self):
        change = dict(addTable=23, ver=self.state(self.o)["info"]["settings_ver"])
        for user in (self.a, self.k, self.cash):
            with self.assertRaises(db.Problem):
                self.call(user, "settings", change)
        self.call(self.o, "settings", change)
        for user in (self.a, self.k, self.cash, self.o):
            self.assertEqual(self.state(user)["info"]["tables"], list(range(1, 9)) + [23])
        with self.assertRaises(db.Problem):
            self.call(self.o, "settings", change | dict(ver=change["ver"] + 1))

    def test_equal_swap_once_and_restock(self):
        oid = self.call(self.a, "place", self.cart(self.a))["id"]
        options = self.state(self.k)["supply"]
        equal = next(i for i in options if i["name"] == "牛肉炸酱面")
        other = next(i for i in options if i["price"] != self.item["price"])
        op = dict(id=oid, dish=equal["id"], index=0, ver=equal["ver"], prep_ver=0)
        for user in (self.a, self.cash):
            with self.assertRaises(db.Problem):
                self.call(user, "swap", op)
        with self.assertRaises(db.Problem):
            self.call(self.k, "swap", op | dict(dish=other["id"]))
        with self.assertRaises(db.Problem):
            self.call(self.k, "menu", dict(id=equal["id"], ver=equal["ver"], action="archive"))
        self.call(
            self.k, "step", dict(id=oid, state="new", action="amend", seat="7", note="免蒜", prep_ver=0)
        )
        with self.assertRaises(db.Problem):
            self.call(self.k, "swap", op)
        op["prep_ver"] = 1
        self.call(self.k, "swap", op)
        with self.assertRaises(db.Problem):
            self.call(self.k, "swap", op)
        info = self.state(self.a)
        self.assertEqual(info["orders"][0]["items"][0]["name"], equal["name"])
        self.assertEqual(info["orders"][0]["note"], "免蒜")
        self.assertEqual(info["menu"][0]["stock"], self.item["stock"])
        self.assertEqual(len(self.state(self.o)["ledger"]), 1)
        self.assertIn(equal["name"], self.state(self.o)["ledger"][0]["label"])

    def test_review_delete_scope_and_stale_reply(self):
        oid = self.call(self.a, "place", self.cart(self.a))["id"]
        self.forward(oid)
        data = dict(id=oid, text="盒子漏汤", stars=1)
        rid = self.call(self.a, "feedback", data)["id"]
        self.assertTrue(self.state(self.a)["feed"][0]["mine"])
        self.assertFalse(self.state(self.b)["feed"][0]["mine"])
        for who in (self.b, self.k, self.o):
            with self.assertRaises(db.Problem):
                self.call(who, "delete-review", dict(id=rid))
        self.call(self.a, "delete-review", dict(id=rid))
        self.assertFalse(self.state(self.o)["reviews"])
        self.assertFalse(self.state(self.b)["feed"])
        fresh = self.call(self.a, "feedback", data)["id"]
        self.assertGreater(fresh, rid)
        with self.assertRaises(db.Problem):
            self.call(
                self.o,
                "reply",
                dict(id=rid, ver=1, action="confirm", text="抱歉，我们会仔细检查。", confirmed=True),
            )

    def refund_cart(self, qty, ticket=None, **kw):
        return self.call(
            self.a,
            "place",
            self.cart(self.a, ticket, basket=[dict(id=self.item["id"], qty=qty, ver=self.item["ver"])], **kw),
        )["id"]

    def return_request(self, oid, state="new", qty=1, version=0):
        p = dict(id=oid, state=state, action="refund-items", qty=[qty], prep_ver=version, reason="售罄")
        return dict(p, checked=self.call(self.o, "return-quote", p))

    def test_return_with_coupon_kept_then_returned(self):
        t = self.call(self.a, "buy", self.issue())["id"]
        oid = self.refund_cart(2, t)
        p = self.return_request(oid)
        self.assertEqual(p["checked"]["cash"], 1800)
        for who in (self.k, self.a, self.cash, self.b):
            with self.assertRaises(db.Problem):
                self.call(who, "step", p)
        with self.assertRaises(db.Problem):
            self.call(self.o, "step", dict(p, checked=p["checked"] | dict(cash=1801)))
        self.race(lambda _: self.call(self.o, "step", p))
        result = self.state(self.a)
        self.assertEqual(result["tickets"][0]["used_by"], oid)
        self.assertEqual(result["orders"][0]["paid"], 300)
        self.assertEqual(self.state(self.k)["orders"][0]["items"][0]["qty"], 1)
        self.assertEqual(result["menu"][0]["volume"], 1)
        self.assertEqual(result["menu"][0]["stock"], self.item["stock"] - 1)
        step = dict(id=oid, state="new", action="refund", reason="其他也不要了")
        with self.assertRaises(db.Problem):
            self.call(self.o, "step", step)
        self.call(self.o, "step", step | dict(prep_ver=1))
        self.assertIsNone(self.state(self.a)["tickets"][0]["used_by"])
        self.assertEqual(self.state(self.o)["daily"][0]["net"], 1000)
        self.call(self.a, "return", dict(id=t))
        self.assertEqual(self.state(self.o)["daily"][0]["net"], 0)
        with self.assertRaises(db.Problem):
            self.call(self.a, "return", dict(id=t))

    def test_partial_below_threshold_waiver_and_reuse(self):
        t = self.call(self.a, "buy", self.issue(minimum=3600, face=3000, cost=1980))["id"]
        oid = self.refund_cart(2, t)
        p = self.return_request(oid)
        self.assertEqual(p["checked"]["concession"], 1200)
        self.assertEqual(p["checked"]["cash"], 0)
        with self.assertRaises(db.Problem):
            self.call(self.o, "step", p)
        self.assertEqual(self.state(self.a)["tickets"][0]["used_by"], oid)
        self.call(self.o, "step", dict(p, waive=True))
        a = self.state(self.a)
        self.assertIsNone(a["tickets"][0]["used_by"])
        self.assertIsNone(a["orders"][0]["ticket"])
        self.assertEqual(a["orders"][0]["waived"], 1200)
        new = self.refund_cart(2, t)
        self.call(self.o, "step", dict(id=oid, action="refund", state="new", prep_ver=1, reason="取消"))
        self.assertEqual(self.state(self.a)["tickets"][0]["used_by"], new)
        self.assertEqual(self.state(self.o)["daily"][0]["net"], 2580)

    def test_below_threshold_returns_cash_and_ticket(self):
        t = self.call(self.a, "buy", self.issue(minimum=3600))["id"]
        oid = self.refund_cart(2, t)
        p = self.return_request(oid)
        self.assertEqual(p["checked"]["cash"], 300)
        self.call(self.o, "step", p)
        self.assertIsNone(self.state(self.a)["tickets"][0]["used_by"])
        self.assertEqual(self.state(self.o)["daily"][0]["meals"], 1800)

    def test_no_ticket_after_completion_points_and_stamps(self):
        self.call(self.a, "account", dict(action="join"))
        oid = self.refund_cart(2)
        self.forward(oid)
        old = self.state(self.a)
        self.call(self.o, "step", self.return_request(oid, "done"))
        a = self.state(self.a)
        self.assertEqual(a["user"]["stamps"], 1)
        self.assertEqual(a["user"]["points"], old["user"]["points"] - 18)
        self.assertEqual(a["menu"][0]["stock"], old["menu"][0]["stock"])
        self.assertEqual(self.state(self.o)["daily"][0]["net"], 1800)

    def test_split_rice_and_sold_out(self):
        d = self.item
        oid = self.call(
            self.a, "place", self.cart(self.a, basket=[dict(id=d["id"], ver=d["ver"], qty=3, rice=2)])
        )["id"]
        self.call(self.k, "menu", dict(id=d["id"], action="sold", ver=d["ver"]))
        p = dict(id=oid, action="refund-items", state="new", prep_ver=0, reason="售罄")
        for qty in [[0, 0], [1, 2], [0, 3], [-1, 1], [1], [True, 0]]:
            with self.assertRaises(db.Problem):
                self.call(self.o, "return-quote", p | dict(qty=qty))
        p["qty"] = [0, 1]
        p["checked"] = self.call(self.o, "return-quote", p)
        self.call(self.o, "step", p)
        a = self.state(self.a)
        self.assertTrue(a["menu"][0]["sold"])
        self.assertEqual(a["orders"][0]["items"][1]["rice"], 1)
        self.assertEqual(a["orders"][0]["paid"], 3600)

    def test_guest_021_scope_and_five(self):
        drink = next(d for d in self.state(self.a)["menu"] if d["name"] == "绿豆汤")

        def order(d, n):
            return self.call(
                self.a, "place", self.cart(self.a, basket=[dict(id=d["id"], qty=n, ver=d["ver"])])
            )["id"]

        self.forward(order(self.item, 1))
        self.forward(order(drink, 5))
        self.assertEqual(self.state(self.a)["user"]["stamps"], 1)
        self.assertFalse(self.state(self.a)["tickets"])
        last = order(self.item, 4)
        self.assertFalse(self.state(self.a)["tickets"])
        self.forward(last)
        a = self.state(self.a)
        self.assertEqual(a["user"]["stamps"], 0)
        self.assertEqual(len(a["tickets"]), 1)
        self.assertEqual((a["tickets"][0]["face"], a["tickets"][0]["minimum"]), (300, 300))
        self.assertFalse(self.state(self.b)["tickets"])
        self.assertEqual(self.state(self.o)["stamp_accounts"][0]["stamps"], 0)

    def test_opt_drink_into_new_orders_only(self):
        old = next(d for d in self.state(self.a)["menu"] if d["name"] == "绿豆汤")

        def buy(d):
            return self.call(
                self.a, "place", self.cart(self.a, basket=[dict(id=d["id"], qty=5, ver=d["ver"])])
            )["id"]

        old_oid = buy(old)
        d = next(d for d in self.state(self.a)["menu"] if d["id"] == old["id"])
        self.call(self.o, "menu", dict(d, collectible=True, originalStock=d["stock"]))
        self.forward(old_oid)
        self.assertFalse(self.state(self.a)["tickets"])
        new_oid = buy(next(d for d in self.state(self.a)["menu"] if d["id"] == old["id"]))
        self.forward(new_oid)
        self.assertEqual(self.state(self.a)["tickets"][0]["face"], 300)
        self.call(self.o, "step", self.return_request(new_oid, "done"))
        self.assertTrue(self.state(self.a)["tickets"][0]["refunded"])
        self.assertEqual(self.state(self.a)["user"]["stamps"], 4)
