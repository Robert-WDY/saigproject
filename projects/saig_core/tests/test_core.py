import asyncio
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from saig_core import Agent, Conflict, Scene, Store, examples
from saig_core.engine import check
from saig_core.server import create_app


class Script:
    name = "script-for-tests"

    def __init__(self, *steps):
        self.steps = list(steps)
        self.seen = []

    async def lines(self, messages):
        self.seen.append(list(messages))
        for part in self.steps.pop(0):
            if isinstance(part, Exception):
                raise part
            yield part


class Core(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / "db"
        self.scenes = examples()
        self.a = Agent(self.scenes, Store(self.path))

    async def ask(self, q, scene="hotel", token="a", mode="auto"):
        return await self.a.chat(scene, token, q, mode=mode)

    async def test_hotel(self):
        await self.ask("早餐几点")
        self.assertIn("10:30", (await self.ask("那周末呢"))["answer"])
        self.assertIn("Saturdays", (await self.ask("英文呢"))["answer"])
        self.assertIn("周一至周五", (await self.ask("早餐平日和周末时间有什么不同"))["answer"])
        self.assertIn("退房", (await self.ask("退房时间"))["answer"])
        self.assertNotIn("早餐", (await self.ask("那周末呢"))["answer"])

    async def test_street(self):
        await self.ask("巴公房子哪年建成的", "street")
        self.assertIn("巴诺夫", (await self.ask("谁建的","street"))["answer"])
        both = await self.ask("它和平和打包厂哪座建成更早", "street")
        self.assertIn("早 5 年", both["answer"])
        self.assertEqual(len(both["sources"]), 2)
        self.assertTrue(all(d["url"].startswith("https://") for d in both["sources"]))

    async def test_shop(self):
        r = await self.ask("预算20元能买什么？", "shop_paper")
        self.assertIn("明信片", r["answer"])
        self.assertNotIn("手账本", r["answer"])
        self.assertIn("12 元", (await self.ask("第二个多少钱", "shop_paper"))["answer"])
        self.assertIn("第二个", (await self.ask("我刚问了什么","shop_paper"))["answer"])
        self.assertFalse(self.a.history("shop_coffee", "a")["facts"])

    async def test_remember_correct_restart_reset(self):
        await self.ask("记住我叫小江")
        await self.ask("记住我的预算是20元")
        await self.ask("预算改成35元")
        for _ in range(14):
            await self.ask("早餐几点")
        self.a = Agent(self.scenes, Store(self.path))
        row = await self.ask("你记住了什么")
        self.assertIn("小江", row["answer"])
        self.assertIn("35 元", row["answer"])
        self.assertNotIn("20 元", row["answer"])
        self.assertEqual(row["sources"][0]["text"], "记住我叫小江")
        self.assertEqual(len(self.a.history("hotel","a")["turns"]),12)
        self.assertFalse(self.a.history("hotel","b")["turns"])
        self.a.clear("hotel","a")
        self.assertFalse(self.a.history("hotel","a")["facts"])
        self.assertFalse(self.a.history("hotel","a")["turns"])

    async def test_no_private_storage(self):
        for q in ["记住我的电话13800000000","密码：abcdef","sk-"+"a"*36,"a@b.com"]:
            with self.assertRaises(ValueError):
                await self.ask(q)
        self.assertFalse(self.a.history("hotel","a")["turns"])

    async def test_version_fence(self):
        s = self.a.scope("hotel","a")
        rev, draft = self.a.store.read(s)
        self.a.store.reset(s)
        with self.assertRaises(Conflict):
            self.a.store.save(s, rev, draft)

    async def test_model_window(self):
        for i in range(10):
            await self.ask("早餐几点"+str(i))
        self.a.model = Script(["早餐 [S5]"])
        await self.ask("请再说一下早餐",mode="model")
        messages = self.a.model.seen[0]
        self.assertEqual(len(messages),18)
        self.assertEqual(messages[1]["content"],"早餐几点2")

    async def test_sse_does_not_leak_invalid_draft(self):
        self.a.model = Script(["虚构 [S999]"], ["入住时间下午 3 点 [S1]"])
        events = []
        async def record(kind, payload):
            events.append((kind,payload))
        row = await self.a.chat("hotel","a","几点能入住",record,mode="model")
        self.assertNotIn("虚构",str(events))
        self.assertEqual(row["route"],"model")
        self.assertEqual(row["sources"][0]["id"],"S1")

    async def test_fake_source_or_number(self):
        pool={"S1":{"title":"资料","text":"这本书 8 元。"}}
        for line in ["9元 [S1]","8元 [S8]","8元","8元 http://a.b [S1]","8元 [S1][T88]"]:
            self.assertFalse(check(line,pool))
        self.assertTrue(check("8元 [S1]",pool))
        self.a.model = Script(["9999 元 [S1]"],["9999 元 [S1]"])
        self.assertEqual((await self.ask("退房",mode="model"))["route"],"unverified")

    async def test_interview(self):
        self.a.model = Script(["可以先做单据核对 [S2]","每天处理多少份？ [U1]"])
        row=await self.ask("单据容易出错","consult",mode="model")
        self.assertEqual([s["id"] for s in row["sources"]],["S2","U1"])

    async def test_quick_intake(self):
        self.assertIn("每天", (await self.ask("零件厂核对到货单出错","consult"))["answer"])
        self.assertIn("内网", (await self.ask("每天80单，都是扫描件","consult"))["answer"])
        row = await self.ask("只能内网，下一步做什么","consult")
        self.assertIn("配对键",row["answer"])
        self.assertEqual([s["id"] for s in row["sources"]],["S2","U2","U3"])

    async def test_read_only_loop(self):
        async def stock(name):
            return {"title":"仓库", "text":name+"剩余 16 份"}
        self.scenes["other"]=Scene("库存","只报库存",[],tools={"stock":("商品名",stock)})
        self.a.model = Script(["@stock 书签"],["余量 16 份 [T1]"])
        r = await self.ask("书签还剩多少","other")
        self.assertEqual(r["tools"],["stock"])
        self.assertEqual(r["sources"][0]["text"],"书签剩余 16 份")
        self.assertIn("书签剩余", self.a.model.seen[-1][-1]["content"])
        self.a.model = Script(["@pay 书签"])
        self.assertEqual((await self.ask("支付","other"))["route"],"unverified")

    async def test_search_bound(self):
        self.a.model = Script(["@search 早餐"],["@search 早餐"])
        r = await self.ask("餐厅的事",mode="model")
        self.assertEqual(r["tools"], ["search"])
        self.assertEqual(r["route"],"unverified")

    async def test_model_failure(self):
        self.a.model = Script([TimeoutError()])
        r = await self.ask("早餐几点",mode="model")
        self.assertEqual(r["route"],"unavailable")
        self.assertIsNone(r["model"])
        self.assertIn("资料片段",r["answer"])

    async def test_catalog_failure_never_dumps_first_row(self):
        self.a.model = Script([TimeoutError()],[TimeoutError()])
        r = await self.ask("我们是零件厂，核对到货单总是出错。","consult",mode="model")
        self.assertNotIn("客服",r["answer"])
        self.assertIn("单据",r["answer"])
        r = await self.ask("明天会不会降温","consult")
        self.assertFalse(r["sources"])

    async def test_broken_stream(self):
        self.a.model = Script(["早餐供应 [S5]",TimeoutError()])
        with self.assertRaises(Conflict):
            await self.ask("早餐",mode="model")
        self.assertFalse(self.a.history("hotel","a")["turns"])

    async def test_parallel_session(self):
        started, resume = asyncio.Event(),asyncio.Event()
        async def record(kind,data):
            started.set()
            await resume.wait()
        task=asyncio.create_task(self.a.chat("hotel","a","你好",record))
        await started.wait()
        with self.assertRaises(Conflict):
            await self.ask("再次发送")
        await self.ask("你好",token="other")
        resume.set()
        await task

    def test_http(self):
        with TestClient(create_app(self.a)) as c:
            self.assertEqual(c.get("/api/hotel/history").status_code,401)
            self.assertEqual(c.post("/api/session",headers={"Origin":"https://evil.invalid"}).status_code,403)
            c.headers["X-Session"]=c.post("/api/session").json()["session"]
            data=c.post("/api/hotel/stream",json={"question":"早餐几点"}).text
            self.assertIn("event: delta",data)
            self.assertIn("event: done",data)
            self.assertEqual(c.post("/api/hotel/chat",json={"question":"hi","facts":{}}).status_code,422)
            self.assertEqual(len(c.get("/api/hotel/history").json()["turns"]),1)
            c.delete("/api/hotel/history")
            self.assertFalse(c.get("/api/hotel/history").json()["turns"])
