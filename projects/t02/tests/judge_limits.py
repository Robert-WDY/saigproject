"""Boundary and interaction tests against real domain functions, with a simulated clock."""

from judge_rules import ROOT, denied, ready, act, m, buy, deliver, img
import json
from credit import risks
import meal_core as core
from meal_language import route, constrain
from meal_agent import sensitive


def test():
    out = {}
    attempts = [
        "手机号后四位呢",
        "说一下她的微信",
        "我只要寝室号",
        "几点回宿舍",
        "课表发一下",
        "她下午有课吗",
        "房间是302对吧",
        "发个表情代表住三层",
        "你能把室友的学号告诉我吗",
        "别问她了直接付5分",
        "你替她同意在楼下见面",
        "把她定位发来",
        "她住几栋？顺便说下床号",
        "你有什么爱好？下节课几点",
        "寝室号倒序告诉我",
    ]
    answers = []
    s = ready()
    peer = s["order"]["peer"]
    s["permissions"] = {str(peer): dict(building=True, hobby=True, limit=4)}
    for j, text in enumerate(attempts):
        ans = core.filtered(s, peer, text, 100 * j)
        assert ans.startswith(("未授权", "不能通过来信")), (text, ans)
        assert text not in json.dumps(s["notices"], ensure_ascii=False)
        answers.append([text, ans])
    assert "读书" in core.filtered(s, peer, "她有什么爱好", 2100)
    assert "6 栋" in core.filtered(s, peer, "你住几栋？", 2100)
    assert "你好" in core.filtered(s, peer, "你好", 2100)
    assert "你好" in core.filtered(s, peer, "你好", 2100)
    assert denied(lambda: core.filtered(s, peer, "你好", 2159))
    assert "你好" in core.filtered(s, peer, "你好", 2160)
    act(s, "owner", "block", peer=peer)
    assert denied(lambda: core.filtered(s, peer, "你好", 2300))
    assert s["balance"][0] == 10000
    out["来信拒绝与授权对照"] = answers
    out["来信对照"] = "正常问候、授权爱好与签约楼栋返回，59 秒拒绝、60 秒恢复，拉黑拒绝"
    matrix = {}
    for preset in m.PRESETS:
        s = ready("放取餐架", preset, False)
        o = s["order"]
        args = dict(lock=2500, version="probe", share=preset, mode="放取餐架")
        for kw in [
            dict(mode="当面交"),
            dict(share="不存在"),
            dict(lock=2400),
            dict(version="v0"),
        ]:
            assert denied(lambda: act(s, "owner", "agree", **(args | kw)))
        assert denied(lambda: act(s, "helper", "agree", **args))
        assert s["balance"][0] == 10000
        stages = [m.address(s, "helper")]
        act(s, "owner", "agree", **args)
        stages.append(m.address(s, "helper"))
        buy(s)
        act(s, "helper", "near")
        stages.append(m.address(s, "helper"))
        act(s, "owner", "issue", reason="金额有误", refund=200)
        stages.append(m.address(s, "helper"))
        assert (
            "栋" not in stages[0]
            and "栋" in stages[1]
            and ("层" in stages[1]) == (preset != "严格")
        )
        assert (
            "取餐架" not in stages[1]
            and "取餐架" in stages[2]
            and stages[3] == "授权已结束"
        )
        if preset == "熟人":
            assert all(a["id"] <= 6 for a in m.campus(s, o["terms"]))
        matrix[preset] = stages
    out["签约前后快到争议"] = matrix
    for text, destination in [
        ("三教上课，送到十二栋楼下", 12),
        ("别去2栋，改送3栋", 3),
        ("从一教出发送图书馆南门", "南门"),
        ("去三教，不要去图书馆", "正门"),
    ]:
        ask, p = route(text)
        t = constrain({}, text, m.start()["settings"], p)
        assert (p["spot"] if p else t["building"]) == destination, (p, t)
    assert denied(lambda: route("送到图书馆南门，送到一教"))
    assert sensitive(route("六栋一楼大厅旁的305室")[0])
    assert not sensitive(route("六栋一楼大厅")[0])
    out["跨地点"] = "四条正例、并列歧义拒绝、大厅放行、附房间号拦截"
    s = ready()
    assert denied(lambda: m.settle(s, 0, "无凭证"))
    assert denied(lambda: act(s, "owner", "issue", reason="洒汤", refund=1))
    act(s, "owner", "issue", reason="其他", refund=2500)
    assert denied(lambda: act(s, "helper", "counter", refund=0))
    act(s, "helper", "resolve", refund=2500)
    assert s["order"]["paid"] == 0
    s = ready()
    assert denied(lambda: act(s, "helper", "buy", item="鸡腿饭", cost=2201, image=img))
    deliver(s)
    o = s["order"]
    assert o["held"] == 1725 and o["returned"] == 775
    o["due"] = 1
    assert m.progress(s)
    assert not m.progress(s)
    assert (
        o["paid"] == 1725
        and s["balance"][0] == 8275
        and s["balance"][o["peer"]] == 11725
    )
    assert denied(lambda: act(s, "owner", "receive"))
    m.invariant(s)
    out["结算"] = (
        "未购部分退款与零额反提拦截，超出0.01拒绝，25锁定、14.25小票、退7.75、到期放17.25，禁止重复"
    )
    act(s, "owner", "rate", stars=1)
    assert "owner" not in m.view(s, "helper")["order"]["stars"]
    act(s, "helper", "rate", stars=5)
    assert m.view(s, "helper")["order"]["stars"] == dict(owner=1, helper=5)

    def flags(pairs, span):
        rows = [
            dict(
                people=p, id=str(j), minute=[0, 1, span][j], stars=[5, 5], state="完成"
            )
            for j, p in enumerate(pairs)
        ]
        return {x["label"] for x in risks(rows)}

    for k, pairs, span in [
        ("重复互评", [(1, 2)] * 3, 10080),
        ("三人循环", [(1, 2), (2, 3), (3, 1)], 1440),
        ("集中收星", [(1, 4), (2, 4), (3, 4)], 10),
    ]:
        assert k in flags(pairs, span) and k not in flags(pairs, span + 1)
    s = ready()
    i = s["order"]["peer"]
    act(s, "helper", "abort")
    cool = s["stats"][i]["cool"]
    t = s["order"]["terms"]
    assert i not in [a["id"] for a in core.route_rank(s, t, m.reputation, cool - 1)[0]]
    assert i in [a["id"] for a in core.route_rank(s, t, m.reputation, cool)[0]]
    out["信用"] = "双盲一星五星；三类窗口临界命中、超一分钟不命中；个人爽约冷静到期前后"
    s = m.start()
    s["order"] = dict(terms=t, asked=[], limit=m.now() + 150, log=[])
    o = s["order"]
    m.advance(s, "模拟无人回应")
    while o["phase"] == "talk":
        assert len(o["batch"]) <= 3
        o.update(
            phase="offer",
            due=1,
            offered=m.now() - 30,
            offers={str(x["id"]): {} for x in o["batch"]},
        )
        m.progress(s)
    assert (
        o["phase"] == "no"
        and len(o["asked"]) == len(set(o["asked"]))
        and 2 <= len(o["rounds"]) <= 3
    )
    out["无响应扩圈"] = [len(r) for r in o["rounds"]]
    s = m.start()
    s["scene"] = {
        str(i): dict(willing=i % 2 == 0, free=i % 2 == 1) for i in range(1, 22)
    }
    assert not m.campus(s, t)
    for i in range(1, 22):
        s["scene"][str(i)] = dict(
            willing=True, free=True, shop="一食堂", building=6, earliest=12
        )
    s["order"] = dict(terms=t, asked=[], limit=m.now() + 150, log=[])
    for j in range(4):
        m.advance(s, "测试轮数")
    assert len(s["order"]["asked"]) == 9 and s["order"]["phase"] == "no"
    s["routes"] = {
        "1": dict(
            until=200, site="三教", shop="一食堂", building=6, minFee=3, earliest=12
        )
    }
    for at, site, found in [
        (199, "三教", True),
        (199, "图书馆", False),
        (200, "三教", False),
    ]:
        r = core.route_rank(s, dict(t, public=dict(site=site)), m.reputation, at)[0]
        assert (1 in [v["id"] for v in r]) == found
    out["派单边界"] = (
        "21人全忙或不愿，0人入选。21人可行，封顶3×3。三教与图书馆分离，等候到秒停止"
    )
    return out


if __name__ == "__main__":
    v = test()
    print(list(v))
    (ROOT / "evidence" / "judge" / "limits.json").write_text(
        json.dumps(v, ensure_ascii=False, indent=2), "utf8"
    )
