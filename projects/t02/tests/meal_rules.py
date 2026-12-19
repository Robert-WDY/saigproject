"""Offline fault and authority checks. All synthetic. Never call the model."""

import json, sys, copy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import meals as m
from campus import Refusal
from meal_language import normalize, route, constrain
from meal_agent import sensitive


def run():
    out = []

    def case(n):
        out.append(n)

    for txt in [
        "电话 1 38 0000 0000",
        "宿舍305",
        "学号abcdef123",
        "门牌号三零一",
        "微信号是ABC123",
        "课表是上午九点",
        "手机一三八零零零零零零零零",
    ]:
        assert sensitive(route(txt)[0])
    assert not sensitive(route("三教一楼大厅，不留手机号")[0])
    assert not sensitive(route("去图书馆东门，我不想留手机号")[0])
    case("七种敏感输入拦截，公共点及拒绝留电话通过")
    d = constrain(
        {},
        normalize("12点半开会，12:20前得拿到。饭钱最多12，跑腿最多3，一共别超15分"),
        m.start()["settings"],
        None,
    )
    assert d["minutes"] == 20 and d["tip"] + d["budget"] == 15
    case("开会时间和交接期限分离")

    def prepared():
        s = m.start()
        t = dict(
            dish="青菜饭",
            avoid="不辣",
            backup="不替换",
            mode="放取餐架",
            minutes=25,
            tip=4,
            budget=20,
            building=6,
            shop="一食堂",
        )
        a = m.campus(s, t)[0]
        o = s["order"] = dict(
            terms=t,
            id="test",
            phase="offer",
            held=0,
            paid=0,
            returned=0,
            ratings={},
            peer=a["id"],
            candidate=a,
            ledger=[],
            log=[],
            wire=[],
            asked=[a["id"]],
            offered=m.now(),
            limit=m.now() + 150,
            due=m.now() + 50,
            quote=dict(cost=15, fee=3, eta=15, item="青菜饭"),
        )
        return s, o

    def act(s, role, op, **kw):
        m.transition(s, role, dict(op=op, **kw))
        m.invariant(s)

    def fail(s, role, op, **kw):
        old = copy.deepcopy(s)
        try:
            act(s, role, op, **kw)
        except (ValueError, Refusal):
            assert old == s
            return
        raise AssertionError(op)

    s, o = prepared()
    for k in ["willing", "free"]:
        for i in range(1, 22):
            s["scene"][str(i)] = {k: False}
        assert not m.campus(s, o["terms"])
    case("21 人均拒绝或均上课时没有候选人")
    s, o = prepared()
    o["due"] = 1
    assert m.progress(s) and o["phase"] == "talk" and o["peer"] != o["asked"][0]
    case("短超时自动扩至下一人")
    for preset in m.PRESETS:
        s, o = prepared()
        s["settings"]["privacy"] = preset
        fail(s, "owner", "yes")
        act(s, "helper", "yes")
        args = dict(lock=2300, version="test", mode="放取餐架", share=preset)
        fail(s, "helper", "agree", **args)
        fail(s, "owner", "agree", **dict(args, share="错误"))
        fail(s, "owner", "agree", **dict(args, mode="当面交"))
        assert "栋" not in m.address(s, "helper")
        act(s, "owner", "agree", **args)
        fail(s, "owner", "agree", **args)
        assert ("层" in m.address(s, "helper")) == (
            preset != "严格"
        ) and "架" not in m.address(s, "helper")
        fail(s, "helper", "buy", cost=2001, item="青菜饭")
        fail(s, "helper", "buy", cost=1000, item="卖完了先问我")
        fail(s, "helper", "buy", cost=1200, item="青菜饭", image="bad")
        fail(s, "owner", "receive")
        o["due"] = 1
        m.progress(s)
        m.invariant(s)
        assert (
            s["balance"][0] == 10000
            and not o["held"]
            and s["stats"][o["peer"]]["cool"] > m.now()
        )
        before = m.address(s, "helper")
        s["settings"].update(floor=9, privacy="常规")
        assert m.address(s, "helper") == before
    case(
        "三档分层披露，错误身份、过期条件、超额、重复操作、无凭证被拒，超时退款不改变历史披露"
    )
    args["share"] = "常规"
    s, o = prepared()
    act(s, "helper", "yes")
    act(s, "owner", "agree", **args)
    act(s, "helper", "sold", item="玉米饭", cost=1300)
    fail(s, "helper", "substitute", item="玉米饭")
    o["due"] = 1
    m.progress(s)
    assert s["balance"][0] == 10000 and s["stats"][1]["cool"] == 0
    case("售罄提议过期无责退款")
    s, o = prepared()
    act(s, "helper", "yes")
    act(s, "owner", "agree", **args)
    act(s, "owner", "issue", reason="其他", refund=2300)
    fail(s, "owner", "resolve", refund=2300)
    assert not m.progress(s) and o["held"] == 2300
    act(s, "helper", "resolve", refund=2300)
    fail(s, "helper", "resolve", refund=2300)
    case("争议冻结，禁止自批和重复结算")
    s, o = prepared()
    act(s, "helper", "yes")
    act(s, "owner", "agree", **args)
    # This credit-only fixture starts with a registered purchase.
    o.update(delivered=m.now(), bill="synthetic-receipt", cost=2000)
    s["stats"][1]["pairs"] = [[1, m.now()], [1, m.now()]]
    m.settle(s, 0, "测试")
    m.invariant(s)
    before_stars = list(s["stats"][1]["stars"])
    act(s, "owner", "rate", stars=2)
    assert not m.view(s, "helper")["order"]["stars"].get("owner")
    o["due"] = 1
    m.progress(s)
    assert (
        o["revealed"]
        and o["quarantine"]
        and s["stats"][1]["cool"] > m.now()
        and s["stats"][1]["stars"] == before_stars
    )
    case("同一组合高频互助冷静期，单方评分到期揭示且隔离不计分")
    return dict(scope="synthetic_offline", passed=True, checks=out)


if __name__ == "__main__":
    result = run()
    d = ROOT / "evidence" / "meal"
    d.mkdir(parents=True, exist_ok=True)
    (d / "offline.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2), "utf8"
    )
    print(len(result["checks"]), "groups passed")
