"""Negative evidence controls, long sessions and lifecycle probes. Synthetic records only."""
import asyncio
from contextlib import closing
from pathlib import Path
import tempfile
import unittest

from saig_core import Agent,Store,examples, Conflict
from saig_core.engine import public,check
from saig_core.memory import money_text

CONTROLS = [
    ("hotel","宠物不能入住 [S12]","宠物可以入住 [S12]"),
    ("hotel","公共区域有免费 Wi-Fi [S7]","早餐免费 [S5]"),
    ("hotel","退房时间是中午12点 [S2]","入住时间是中午12点 [S2]"),
    ("hotel","酒店停车费请向前台确认 [S10]","酒店提供免费停车 [S10]"),
    ("hotel","周末早餐10:30结束 [S5]","周末早餐10:00结束 [S5]"),
    ("hotel","行李寄存免费 [S4]","两个行李箱可以放 [S4]"),
    ("hotel","可使用健身房 [S8]","健身房免费 [S999]"),
    ("street","平和打包厂1905年建成，巴公房子1910年建成 [S2][S4]",
              "平和打包厂1910年建成，巴公房子1905年建成 [S2][S4]"),
    ("street","巴公房子1901年动工 [S2]","巴公房子1901年建成 [S2]"),
    ("street","平和打包厂比巴公房子早5年 [S2][S4]","平和打包厂比巴公房子早29年 [S2][S4]"),
    ("street","巴公房子1910年建成 [S2]","巴公房子建成年份无争议 [S2]"),
    ("street","巴公房子1910年建成 [S2]","巴公房子1910年建成 [S2] http://fake.invalid"),
    ("shop_paper","老街书签12元，江景明信片8元 [S2][S3]","老街书签8元，江景明信片12元 [S2][S3]"),
    ("shop_paper","书签12元 [S3]","书签8元 [S2]"),
    ("shop_paper","明信片8元 [S2]","明信片12元 [S2]"),
    ("shop_paper","明信片8元 [S2]","明信片8元"),
    ("shop_paper","明信片8元 [S2]","明信片8元 [S2][T9]"),
]


class Audit(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.db=Path(self.tmp.name)/"audit.db"
        self.scenes=examples()
        self.bot=Agent(self.scenes,Store(self.db))

    async def say(self,q,sid="synthetic",scene="hotel"):
        return await self.bot.chat(scene,sid,q,mode="local")

    def test_controls(self):
        for domain,ok,bad in CONTROLS:
            pool={k:public(d) for k,d in self.scenes[domain].docs.items()}
            with self.subTest(bad=bad):
                self.assertTrue(check(ok,pool),ok)
                self.assertFalse(check(bad,pool),bad)

    async def test_identity(self):
        await self.say("嗨，以后喊我海燕就好")
        await self.say("小孩叫琳琳")
        await self.say("如果我叫林林呢？")
        self.assertIn("海燕",(await self.say("你好"))["answer"])
        await self.say("改叫我小周吧")
        self.assertIn("小周",(await self.say("我是谁？"))["answer"])
        self.assertNotIn("小周",(await self.say("你好","other"))["answer"])
        self.assertNotIn("小周",(await self.say("你好",scene="street"))["answer"])

    async def test_field_isolation(self):
        await self.say("我叫小程，平时喜欢听戏，预算三百二十元")
        await self.say("朋友预算900元")
        await self.say("假如我预算40元呢？")
        self.assertIn("320 元",(await self.say("我原来的预算是多少"))["answer"])
        r=await self.say("我偏好什么")
        self.assertIn("听戏",r["answer"])
        self.assertNotIn("320",r["answer"])
        self.assertEqual(r["sources"][0]["text"],"我叫小程，平时喜欢听戏，预算三百二十元")

    async def test_long_quote_full(self):
        q="记住"+"备注说明="+"春"*60
        await self.say(q)
        self.assertEqual((await self.say("第1轮我说了什么"))["sources"][0]["text"],q)

    async def test_atomic_clear(self):
        await self.say("我叫星星")
        scope=self.bot.scope("hotel","synthetic")
        rev,state=self.bot.store.read(scope)
        self.bot.clear("hotel","synthetic")
        with self.assertRaises(Conflict):
            self.bot.store.save(scope,rev,state)
        self.assertIsNone(self.bot.store.original(scope,1))
        self.assertFalse(self.bot.history("hotel","synthetic")["facts"])

    async def test_refresh_old_database(self):
        await self.say("我叫小宇")
        scope=self.bot.scope("hotel","synthetic")
        with closing(self.bot.store.connect()) as db, db:
            db.execute("DELETE FROM originals")
        await self.say("早餐几点")
        self.assertEqual(self.bot.store.original(scope,1),"我叫小宇")

    async def test_long_320(self):
        original={1:"我叫晓舟",2:"我们这次带着外公同行",3:"我的预算是八十元",
                  97:"我会在樱花广场碰头，集合暗号是绿萝",152:"换个名字，以后叫我雨辰吧",
                  205:"预算改成150元",266:"我喜欢步行"}
        for t in range(1,321):
            if t==170:
                self.bot=Agent(self.scenes,Store(self.db))
            q=original.get(t, f"记住行程{t}=景点{t}" if 5<=t<=90 else
                           ("早餐几点","我能带狗吗","能寄放行李吗","退房时间","这里有健身房吗")[t%5])
            await self.say(q)
            if t%25==0:
                await asyncio.sleep(.001)
        self.bot=Agent(self.scenes,Store(self.db))
        for q,needle,n in [("我最开始说了什么","晓舟",1),("我叫什么","雨辰",152),
                           ("和谁一起出门","外公",2),("我喜欢什么","步行",266),
                           ("预算多少","150",205),("第97轮我说了啥","绿萝",97),
                           ("我之前说过的集合暗号是啥？","绿萝",97)]:
            with self.subTest(q=q):
                r=await self.say(q)
                self.assertIn(needle,r["answer"])
                self.assertEqual(r["sources"][0]["text"],original[n])
        self.assertNotIn("晓舟",(await self.say("你好"))["answer"])
        self.assertNotIn("绿萝",(await self.say("我之前说过的集合暗号是啥？","other"))["answer"])
        self.bot.clear("hotel","synthetic")
        self.assertNotIn("绿萝",(await self.say("我之前说过的集合暗号是啥？"))["answer"])

    async def test_two_sources(self):
        await self.say("预算20块","one","shop_paper")
        r=await self.say("这些钱能买什么","one","shop_paper")
        self.assertEqual({d["id"] for d in r["sources"]},{"S2","S3","M1"})

    async def test_long_messages(self):
        messages=[]
        for i in range(55):
            opening = f"这是出差第{i+1}次行程调整，我们从武汉坐车去参观附近的场馆。"
            details = "。".join(f"分组{j}由同事安排车辆和用餐，负责人会带齐本组所有人的参观资料和一份备用地图" for j in range(10))
            extra = "。展板交接点是云杉长廊。" if i==16 else ""
            question = opening+details+extra
            messages.append(question)
            await self.say(question)
            if i%10==0:
                await asyncio.sleep(.001)
        self.assertGreater(sum(map(len,messages)),20000)
        row=await self.say("我之前说过的展板交接点在哪儿来着？")
        self.assertIn("云杉长廊",row["answer"])
        self.assertEqual(row["sources"][0]["text"],messages[16])
        self.assertEqual((await self.say("第26轮我说了什么"))["sources"][0]["text"],messages[25])

    async def test_unanswerable(self):
        for q in ("今天还有几间空房","今晚房价是多少"):
            r=await self.say(q)
            self.assertFalse(r["sources"])
            self.assertIn("没有实时",r["answer"])

    def test_chinese_numbers(self):
        self.assertEqual(money_text("二十元和两百零五块"),"20元和205块")
