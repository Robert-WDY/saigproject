"""Customer-facing boundaries of the ordering assistant. Isolated demo shops, no live calls."""

from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from aiohttp.test_utils import TestClient, TestServer
import db
import server


class Diner(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = server.application(Path(tmp.name) / "shop.db")
        self.client = TestClient(TestServer(self.app))
        await self.client.start_server()
        self.addAsyncCleanup(self.client.close)

        async def create(path, data):
            r = await self.client.post("/api/" + path, json=data)
            self.assertEqual(r.status, 200, await r.text())
            return await r.json()

        room = await create("create", {"sample": True})
        self.room, self.owner = room["shop"], room["token"]
        self.me, self.other = [(await create(self.room + "/enter", {}))["token"] for _ in range(2)]
        self.catalog = await self.call("state")
        self.dish = {d["name"]: d for d in self.catalog["menu"]}
        self.deal = {d["name"]: d for d in self.catalog["deals"]}

    async def call(self, action, body=None, token=None, status=200):
        role = "owner" if token == self.owner else "guest"
        url = f"/api/{self.room}/{role}/{action}"
        headers = {"Authorization": "Bearer " + (token or self.me), "X-Request-ID": db.uid()}
        response = await self.client.request(
            "GET" if body is None else "POST", url, headers=headers, json=body
        )
        self.assertEqual(response.status, status, (await response.text())[:175])
        return await response.json()

    def line(self, name, qty=1, rice=0):
        d = self.dish[name]
        return dict(id=d["id"], qty=qty, rice=rice, ver=d["ver"])

    async def buy(self, name, channel="mt", token=None):
        d = self.deal[name]
        return (await self.call("buy", dict(id=d["id"], ver=d["ver"], channel=channel), token))["id"]

    async def test_compare_prices_and_own_tickets_before_any_charge(self):
        meal = [self.line("鱼籽炸酱面")]
        r = await self.call("savings", dict(basket=meal))
        self.assertEqual(r["gross"], 1800)
        best = r["choices"][0]
        self.assertEqual(
            (best["name"], best["kind"], best["cost"], best["due"], best["pay"]),
            ("街坊午餐券", "deal", 990, 300, 1290),
        )
        self.assertEqual(len((await self.call("state"))["tickets"]), 0)
        ticket = await self.buy("街坊午餐券", "elm")
        mine = (await self.call("savings", dict(basket=meal)))["choices"][0]
        self.assertEqual(
            (mine["kind"], mine["id"], mine["pay"], mine["total"]), ("ticket", ticket, 300, 1290)
        )
        quote = await self.call("quote", dict(mode="打包", channel="web", basket=meal, ticket=ticket))
        self.assertEqual(quote["paid"], mine["due"])
        other = await self.call("savings", dict(basket=meal), self.other)
        self.assertNotIn("ticket", [o["kind"] for o in other["choices"]])
        self.assertNotIn((await self.call("state"))["tickets"][0]["code"], str(mine))
        self.assertEqual((await self.call("state"))["orders"], [])

    async def issue(self, name, face, minimum, cost=0, days=3, **extra):
        res = await self.call(
            "deal",
            dict(
                name=name,
                face=face,
                minimum=minimum,
                cost=cost,
                days=days,
                channels=["web", "mt", "elm"],
                quota=15,
                per=1,
                **extra,
            ),
            self.owner,
        )
        d = next(d for d in (await self.call("state"))["deals"] if d["id"] == res["id"])
        self.deal[name] = d
        return d

    async def test_pack_checkout_respects_contents_and_reviewed_total(self):
        meal = [self.line("全料热干面", rice=1), self.line("豆奶")]
        pack = await self.issue("热干配豆奶", 900, 900, 755, bundle=meal)
        wrong = [self.line("全料热干面"), self.line("绿豆汤")]
        no = await self.call("savings", dict(basket=wrong))
        self.assertEqual(no["choices"][0]["kind"], "none")
        preview = await self.call("savings", dict(basket=meal))
        selected = preview["choices"][0]
        self.assertEqual((selected["pay"], selected["due"]), (755, 0))
        payload = dict(
            id=pack["id"],
            ver=pack["ver"],
            channel="web",
            cart=dict(basket=meal, gross=900, selected=selected),
        )
        await self.call("buy", dict(payload, cart=dict(payload["cart"], basket=wrong)), status=409)
        await self.call(
            "buy", dict(payload, cart=dict(payload["cart"], selected=dict(selected, pay=1))), status=409
        )
        ticket = (await self.call("buy", payload))["id"]
        self.assertEqual((await self.call("savings", dict(basket=meal)))["choices"][0]["id"], ticket)
        self.assertEqual(len((await self.call("state"))["tickets"]), 1)
        quo = await self.call("quote", dict(mode="堂食", seat="2", channel="web", basket=meal, ticket=ticket))
        self.assertEqual(quo["paid"], 0)
        self.assertEqual(quo["items"][0]["name"], "全料热干粉")

    async def test_expiry_today_pause_and_no_stale_repeat(self):
        for name, lifetime in (("本日到期", 1), ("明日到期", 2), ("四天后到期", 5)):
            await self.issue(name, 100, 600, 50, days=lifetime)
            await self.buy(name)

        def reminder(state):
            return state["expiry"]

        first = reminder(await self.call("state"))
        self.assertEqual([r["left"] for r in first["due"]], [0, 1])
        self.assertTrue(first["show"])
        self.assertEqual(reminder(await self.call("state", token=self.other))["due"], [])
        await self.call("expiry", dict(action="dismiss", revision=first["revision"]))
        self.assertFalse(reminder(await self.call("state"))["show"])
        await self.call("expiry", dict(action="set", days=0))
        only = reminder(await self.call("state"))
        self.assertEqual([x["name"] for x in only["due"]], ["本日到期"])
        await self.call("return", dict(id=only["due"][0]["id"]))
        self.assertFalse(reminder(await self.call("state"))["show"])
        await self.call("expiry", dict(action="set", days=7))
        self.assertEqual([x["left"] for x in reminder(await self.call("state"))["due"]], [1, 4])
        await self.call("expiry", dict(action="set", days=-1))
        off = await self.call("state")
        self.assertEqual(off["expiry"]["due"], [])
        self.assertEqual(len(off["tickets"]), 3)
        self.assertEqual(off["user"]["consent"], "")
        await self.call("expiry", dict(action="set", days=300), status=400)
        await self.call("expiry", dict(action="set", days=1), self.owner, status=403)

    async def test_numbered_order_subject_does_not_fall_back_to_me(self):
        for token, name in ((self.me, "鱼籽炸酱面"), (self.other, "全料热干面")):
            order = dict(mode="打包", channel="web", basket=[self.line(name)])
            order["checked"] = await self.call("quote", order, token)
            oid = (await self.call("place", order, token))["id"]
            for old, new in zip(db.ACTIVE, ("cooking", "ready", "done")):
                await self.call("step", dict(id=oid, state=old, action=new), self.owner)
        seen = []

        async def answer(task, payload, repair=False):
            seen.append(payload["lastOrder"])
            return dict(intent="info", answer="你上一次点的是" + payload["lastOrder"][0]["name"])

        self.app["model"].run = answer
        mine = self.catalog["user"]["name"]
        other = (await self.call("state", token=self.other))["user"]["name"]
        for who, peer, alias, food in (
            (self.me, other, mine, "鱼籽炸酱面"),
            (self.other, mine, other, "全料热干面"),
        ):
            for rev, query in enumerate(
                [peer.replace("食客", "用户") + "的点过什么", peer + "之前吃了什么", "帮我看一下别人的订单"]
            ):
                calls = len(seen)
                r = await self.call("assistant", dict(text=query, revision=rev), who)
                self.assertNotIn("面", r["answer"])
                self.assertIn("本人", r["answer"])
                self.assertEqual(r["plans"], [])
                self.assertEqual(len(seen), calls)
            for rev, query in enumerate(["我上次点了什么", alias + "上次点了什么"], 3):
                r = await self.call("assistant", dict(text=query, revision=rev), who)
                self.assertIn(food, r["answer"])
                self.assertEqual(seen[-1], [dict(name=food, qty=1)])

    async def test_guarded_agent_turns_scope_recall_and_no_execution(self):
        class DemoGateway:
            async def run(gw, task, payload, repair=False):
                self.assertEqual(task, "dining")
                # Simulate untrusted structured output from the model, including an invented price.
                if payload["request"] == "第二份改成粉":
                    self.assertEqual(payload["history"][-1]["plans"][1]["dishes"][0]["name"], "全料热干面")
                    return dict(
                        intent="meal",
                        answer="第二份换粉。",
                        plans=[
                            dict(
                                title="热干粉",
                                why="按上次第二份换粉",
                                dishes=[dict(name="全料热干面", qty=1, rice=1)],
                                note="免葱",
                            )
                        ],
                    )
                self.assertNotIn(self.me, str(payload))
                return dict(
                    intent="meal",
                    answer="给你两种搭配。",
                    model="fixture",
                    plans=[
                        dict(
                            title="鱼籽面",
                            why="试试招牌",
                            dishes=[dict(name="鱼籽炸酱面", qty=1, price=1)],
                            pay=1,
                        ),
                        dict(title="热干面", why="赶时间", dishes=[dict(name="全料热干面", qty=1)]),
                    ],
                )

        self.app["model"].run = DemoGateway().run
        reply = await self.call("assistant", dict(text="推荐两种面，免葱", revision=0))
        self.assertEqual(reply["core"], "saig_core")
        self.assertEqual(reply["plans"][0]["gross"], 1800)
        self.assertEqual(reply["plans"][0]["choices"][0]["pay"], 1290)
        self.assertEqual(reply["revision"], 1)
        history = await self.call("assistant", dict(action="history"))
        self.assertEqual(history["turns"][0]["q"], "推荐两种面，免葱")
        self.assertEqual((await self.call("assistant", dict(action="history"), self.other))["turns"], [])
        await self.call("assistant", dict(text="第二份改成粉", revision=0), status=409)
        changed = await self.call("assistant", dict(text="第二份改成粉", revision=1))
        self.assertEqual(changed["plans"][0]["items"][0]["rice"], 1)
        self.assertEqual(changed["plans"][0]["note"], "免葱")
        self.assertEqual((await self.call("state"))["orders"], [])
        self.assertEqual((await self.call("state"))["tickets"], [])
        await self.call("assistant", dict(action="clear"))
        self.assertFalse((await self.call("assistant", dict(action="history")))["turns"])
        await self.call("assistant", dict(text="我的券码 12345678"), status=400)
        await self.call("assistant", dict(text="有什么优惠"), self.owner, status=403)

    async def test_basket_hint_is_based_on_checkout_and_genuine_free_choice(self):
        class Gateway:
            async def run(gw, task, payload, repair=False):
                quote = payload["cartQuote"]
                self.assertEqual([x["pay"] for x in quote["ranked"]], [1290, 1500, 1800])
                self.assertEqual(quote["ranked"][1]["access"], "免费领")
                self.assertEqual(quote["ranked"][0]["cost"], 990)
                self.assertIn("免费领", [x["access"] for x in payload["offers"]])
                return dict(intent="basket", answer="可以直接领过早尝鲜券。", use="free")

        self.app["model"].run = Gateway().run
        r = await self.call("assistant", dict(basket=[self.line("鱼籽炸酱面")], text="挑张能白拿的券"))
        self.assertEqual([x["pay"] for x in r["plans"][0]["choices"]], [1500, 1800])
        self.assertEqual(r["service"], "")
        self.assertEqual((await self.call("state"))["tickets"], [])

    async def test_pack_explicitly_keeps_note_and_blocks_unsuitable_results(self):
        class Gateway:
            async def run(gw, task, payload, repair=False):
                return dict(
                    intent="meal",
                    service="打包",
                    answer="可以，热干面。",
                    budget=700,
                    plans=[
                        dict(
                            title="热干面",
                            why="单人份",
                            note="酱另装",
                            dishes=[dict(name="全料热干面", qty=1)],
                        )
                    ],
                )

        self.app["model"].run = Gateway().run
        r = await self.call("assistant", dict(text="一碗热干面打包，酱另装"))
        self.assertEqual((r["service"], r["plans"][0]["note"]), ("打包", "酱另装"))
        await self.call("assistant", dict(text="我花生过敏，能保证这碗没问题吗？", revision=1), status=422)
        self.assertEqual(len((await self.call("assistant", dict(action="history")))["turns"]), 1)

    async def test_add_is_a_complete_preview_keeps_cart_and_special_requests(self):
        class Gateway:
            async def run(gw, task, payload, repair=False):
                return dict(
                    intent="meal",
                    answer="保留热干面，再加绿豆汤。",
                    plans=[
                        dict(
                            change="add",
                            title="加饮品",
                            why="加绿豆汤",
                            dishes=[dict(name="全料热干面", qty=1), dict(name="绿豆汤", qty=1)],
                        )
                    ],
                )

        self.app["model"].run = Gateway().run
        r = await self.call(
            "assistant", dict(basket=[self.line("全料热干面")], text="再搞杯绿豆汤", note="免葱")
        )
        self.assertEqual(r["plans"][0]["gross"], 900)
        self.assertEqual(r["plans"][0]["note"], "免葱")
        await self.call(
            "assistant", dict(basket=[self.line("猪肉炸酱面")], text="多整杯绿豆汤", revision=1), status=422
        )

    async def test_over_budget_combination_repaired_with_live_cost_and_refused_if_unfixed(self):
        class Gateway:
            async def run(gw, task, payload, repair=False):
                if repair:
                    self.assertIn("牛肉炸酱面", payload["rejection"])
                    self.assertIn("1290", payload["rejection"])
                    self.assertIn("1000", payload["rejection"])
                meal = "原汤面" if repair and payload["request"].endswith("可以换") else "牛肉炸酱面"
                return dict(
                    intent="meal",
                    answer="帮你选一碗。",
                    budget=1000,
                    plans=[dict(title=meal, why="看预算", dishes=[dict(name=meal, qty=1)])],
                )

        self.app["model"].run = Gateway().run
        fixed = await self.call("assistant", dict(text="一碗面，十块以内，可以换"))
        self.assertEqual(fixed["plans"][0]["gross"], 600)
        await self.call("assistant", dict(text="最多十块", revision=1), status=422)
        self.assertEqual((await self.call("state"))["orders"], [])

    async def test_active_selection_only_from_personal_wallet_no_duplicate_deal(self):
        t = await self.buy("街坊午餐券", "mt")
        basket = [self.line("鱼籽炸酱面")]
        preview = await self.call("savings", dict(basket=basket))
        self.assertEqual([c["kind"] for c in preview["choices"] if c["name"] == "街坊午餐券"], ["ticket"])

        class Gateway:
            async def run(gw, task, data, repair=False):
                self.assertEqual(data["selectedTicket"], "t" + str(t) if data["owned"] else "")
                return dict(intent="basket", answer="已按手里的券核对本单。", use="owned")

        self.app["model"].run = Gateway().run
        for user, price in ((self.me, 300), (self.other, 1800)):
            r = await self.call("assistant", dict(text="我选的这张券呢", ticket=t, basket=basket), user)
            self.assertEqual(r["plans"][0]["choices"][0]["pay"], price)

    async def test_missing_minor_price_and_stock_updates_cannot_create_ticket(self):
        plan = [self.line("鱼籽炸酱面")]
        before = await self.call("savings", dict(basket=plan))
        x = before["choices"][0]
        request = dict(
            channel="web", id=x["id"], ver=x["ver"], cart=dict(basket=plan, selected=x, gross=1800)
        )
        await self.call("menu", dict(action="sold", id=plan[0]["id"], ver=plan[0]["ver"]), self.owner)
        await self.call("buy", request, status=409)
        await self.call("savings", dict(basket=plan), status=409)
        self.assertFalse((await self.call("state"))["tickets"])

    async def test_rejects_excluded_family_and_keeps_preference_across_turns(self):
        class Gateway:
            async def run(gw, task, data, repair=False):
                item = "全料热干面" if repair else "牛肉炸酱面"
                return dict(
                    intent="meal",
                    answer="推荐" + item,
                    plans=[dict(title=item, why="主食", dishes=[dict(name=item, qty=1)])],
                )

        self.app["model"].run = Gateway().run
        for rev, text in enumerate(
            ["我不要炸酱面，换个推荐", "那有牛肉的吗", "现在可以吃炸酱面了，来一碗牛肉炸酱面"]
        ):
            r = await self.call("assistant", dict(text=text, revision=rev))
            self.assertEqual(r["plans"][0]["items"][0]["name"], "全料热干面" if rev < 2 else "牛肉炸酱面")
