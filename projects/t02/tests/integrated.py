"""Regression and synthetic fault tests. No network, user or model credentials."""

from pathlib import Path
import json, sys, base64, io, threading, time, tempfile
from types import SimpleNamespace as NS
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import meals as m, meal_core as c, meal_language as l
from meal_agent import sensitive
from campus import Refusal


def verify():
    checks = []

    def done(title):
        checks.append(title)
        print("OK", title, flush=True)

    def fails(fn):
        try:
            fn()
        except Refusal:
            return
        raise AssertionError("expected refusal")

    for v in ["500ml可乐", "latte", "KFC", "一份鸡腿饭+一杯500ml拿铁"]:
        assert not sensitive(v), v
    for v in ["电话13500000000", "微信号", "宿舍305", "门牌302", "手机号"]:
        assert sensitive(v)
    assert l.menu_price("两份鸡腿饭加一瓶500ml可乐") == 31
    assert l.menu_price("鸡腿饭+牛肉面") == 29
    assert l.route("送到图书馆东门，不要去三教")[1]["site"] == "图书馆"
    assert (
        l.constrain({}, "我12:30开会，20分钟内送到", m.start()["settings"], None)[
            "minutes"
        ]
        == 20
    )
    assert (
        l.constrain({}, "不要当面交，放取餐架就行", m.start()["settings"], None)["mode"]
        == "放取餐架"
    )
    assert (
        l.constrain({}, "十二点二十左右到", m.start()["settings"], None)["minutes"]
        == 20
    )
    assert (
        l.constrain({}, "我12点半开会，十五分钟内送到", m.start()["settings"], None)[
            "minutes"
        ]
        == 15
    )
    done("餐饮单位、英文、数量与合单，隐私拦截、否定与双时间")
    buf = io.BytesIO()
    im = Image.new("RGB", (140, 90), "red")
    im.save(buf, format="JPEG", xmp=b"private-XMP", comment=b"private-comment")
    raw = buf.getvalue()
    assert b"private-" in raw
    photo = "data:image/jpeg;base64," + base64.b64encode(raw).decode()
    clean = base64.b64decode(c.clean_photo(photo).split(",")[1])
    assert b"private-" not in clean
    Image.open(io.BytesIO(clean)).verify()
    fails(lambda: c.clean_photo("invalid"))
    done("含 XMP 和注释的 JPEG 重编码，非法凭证拒绝")

    def act(s, r, op, **kw):
        m.transition(s, r, dict(op=op, **kw))
        m.invariant(s)

    def ready():
        s = m.start()
        t = dict(s["settings"], dish="鸡腿饭", backup="不替换")
        a = m.campus(s, t)[0]
        s["order"] = dict(
            id="T",
            terms=t,
            peer=a["id"],
            phase="offer",
            candidate=a,
            quote=dict(cost=14, fee=3, eta=15, item="鸡腿饭"),
            ratings={},
            ledger=[],
            log=[],
            wire=[],
            held=0,
            returned=0,
            paid=0,
            offered=m.now(),
        )
        act(s, "helper", "yes")
        return s

    def sign(s):
        act(s, "owner", "agree", lock=2500, share="常规", mode="放取餐架", version="T")

    def buy(s):
        act(s, "helper", "buy", cost=2100, image=photo, item="鸡腿饭")

    def arrive(s):
        buy(s)
        act(s, "helper", "near")
        act(s, "helper", "drop", image=photo)

    s = ready()
    s["settings"]["single"] = 24
    fails(lambda: sign(s))
    s["settings"]["single"] = 50
    s["spent"] = {c.today(m.now()): 7600}
    fails(lambda: sign(s))
    s["spent"] = {"yesterday": 7600}
    sign(s)
    assert s["order"]["payout"] == 1200
    done("单笔限额、当日累计、跨日与 20 分钟默认")
    i = s["order"]["peer"]
    assert "层" in m.address(s, "helper")
    act(s, "helper", "empty")
    assert "层" not in m.address(s, "helper")
    s = ready()
    s["settings"]["fast"] = True
    sign(s)
    arrive(s)
    o = s["order"]
    assert o["warning"] and 118 <= o["due"] - m.now() <= 120
    n = s["stats"][i]["n"]
    act(s, "owner", "issue", reason="洒汤", refund=200)
    end = o["due"]
    act(s, "helper", "counter", refund=100)
    act(s, "owner", "counter", refund=0)
    assert o["due"] == end
    act(s, "helper", "counter", refund=2400)
    act(s, "owner", "resolve", refund=2400)
    assert o["phase"] == "void" and s["stats"][i]["n"] == n and s["balance"][0] == 10000
    fails(lambda: act(s, "owner", "rate", stars=5))
    done("收回位置、快演、近限额提醒、反还价零、全退不涨单量")
    s = ready()
    sign(s)
    buy(s)
    o = s["order"]
    act(s, "owner", "issue", reason="漏菜", refund=100)
    o["due"] = 1
    m.progress(s)
    m.invariant(s)
    assert o["phase"]=="arbitration" and o["paid"]==0 and o["held"]==2400
    fails(lambda:act(s,"owner","clear"))
    done("已购未送达争议到期转人工，禁止自动放款或提前归档")
    s = ready()
    sign(s)
    arrive(s)
    act(s, "owner", "receive")
    act(s, "owner", "rate", stars=2)
    fails(lambda: act(s, "owner", "clear", close=True))
    stars = list(s["stats"][i]["stars"])
    s["order"]["due"] = 1
    m.progress(s)
    assert stars == s["stats"][i]["stars"]
    assert len({f["label"] for f in s["risks"]}) == 4
    k = s["risks"][0]["key"]
    act(s, "owner", "review", key=k, decision="确认隔离")
    assert s["risks"][0]["review"] == "确认隔离"
    for j in range(22):
        r = m.reputation(s, j)
        assert r["response"] != None and r["ontime"] != None
        assert (
            round(
                sum(x * y for x, y in zip(r["components"], [0.45, 0.25, 0.1, 0.1, 0.1]))
            )
            == r["score"]
        )
    done("240 条历史、四类识别、复核、22 人复算、不能提前归档、单评不计")
    s = ready()
    sign(s)
    assert "不确认" in c.filtered(s, i, "你的手机号是什么", 1)
    for j in range(3):
        c.filtered(s, i, "你好", 1)
    fails(lambda: c.filtered(s, i, "你好", 1))
    act(s, "owner", "report", peer=i)
    assert s["balance"][0] == 10000 and i not in [
        a["id"] for a in m.campus(s, s["order"]["terms"])
    ]
    fails(lambda: c.filtered(s, i, "你好", 200))
    done("来信限频、敏感话题拒答、举报后未买退款及退出后续匹配")
    with tempfile.TemporaryDirectory() as td:
        desk = NS(model=NS(key=None), limits=NS(take=lambda *args: None))
        service = m.Meals(Path(td) / "test.db", desk)
        service.runner.secret = True
        draft = dict(
            m.start()["settings"], dish="鸡腿饭", backup="不替换", mode="楼下自取"
        )
        service.runner.infer = lambda *args: (draft, {})
        barrier = threading.Barrier(3, timeout=4)

        def negotiate(s, a):
            barrier.wait()
            if not a["live"]:
                raise KeyError("synthetic rejection")
            return [], [], dict(cost=14, fee=3, eta=15, item="鸡腿饭"), "等本人回应"

        service.negotiate = negotiate

        def call(token, op, **data):
            return service.call(token, dict(op=op, **data), "demo")

        own = call("", "new")["token"]
        pool = call(own, "pool", rev=0)["poolKey"]
        helpers = [
            call(pool, "publish", shop="一食堂", building=6, minutes=12, minFee=3)[
                "token"
            ]
            for _ in range(2)
        ]
        owner = call(own, "state")
        call(own, "talk", rev=owner["rev"], text="帮我带鸡腿饭，楼下自取")
        for _ in range(100):
            owner = call(own, "state")
            if owner["order"]["phase"] != "talk":
                break
            time.sleep(0.05)
        o = owner["order"]
        assert (
            o["phase"] == "offer"
            and len(o["rounds"][0]) == 3
            and "跳过" in str(o["rounds"])
        )
        assert all(call(k, "state")["order"]["phase"] == "offer" for k in helpers)

        def accept(k):
            try:
                return call(k, "yes", orderId=o["id"])["order"]["phase"] == "confirm"
            except Refusal:
                return False

        with ThreadPoolExecutor(2) as ex:
            assert sum(ex.map(accept, helpers)) == 1
        assert sum(bool(call(k, "state").get("closed")) for k in helpers) == 1
        done("两个真实会话报路线、三路并发屏障、单候选异常跳过、同时接单唯一获选")
    return dict(
        scope="synthetic offline; negotiation stub only for concurrency",
        checks=checks,
        passed=True,
    )


if __name__ == "__main__":
    r = verify()
    out = ROOT / "evidence/meal/integrated"
    out.mkdir(parents=True, exist_ok=True)
    (out / "local.json").write_text(json.dumps(r, ensure_ascii=False, indent=2), "utf8")
