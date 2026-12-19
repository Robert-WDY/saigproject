"""Regression cases from fresh, independent UI sessions plus neighboring constraints."""

from judge_rules import m, ready, act, deliver, denied
import meal_language as lang
import json

DINE = "我在图书馆赶小组汇报，能帮我带份鸡腿饭吗？一点辣都不要，别放香菜。能在12点20前送到图书馆东门吗？饭钱加跑腿一共最多20分，跑腿最多3分。没鸡腿饭的话番茄炒蛋盖饭也行。"
ASK = "我在一食堂，等会儿回6栋，能顺路带一份饭。没加群，也没有同学的链接，我能在哪看谁需要帮忙呀？"
ASK2 = "你理解反了，我想接单帮别人带饭，不是要别人帮我买。没有邀请链接也能接单吗？"
SHY = "刚来还不太认路，能帮我从东门驿站取一个小快递吗？半小时内放在图书馆东门就行，不用见面。跑腿最多3分，别告诉别人我住哪栋，也别打电话。"
ROUTE = dict(
    shop="一食堂", building=6, wait=8, minutes=15, minFee=2, site="", tone="温柔"
)


def test_food():
    s = m.start()
    d = dict(s["settings"], dish="1份鸡腿饭", avoid="不辣、不放香菜", backup="不替换")
    for text, model, expected in [
        (DINE, "不替换", "番茄炒蛋盖饭"),
        ("要鸡腿饭，如果没了，牛肉面也可以", "不替换", "牛肉面"),
        ("鸡腿饭没了的话，炒饭就行。", "不替换", "炒饭"),
        ("鸡腿饭没有就换热干面", "热干面", "热干面"),
        ("鸡腿饭，卖完先问我，牛肉面也行", "牛肉面", "不替换"),
        ("鸡腿饭，要是没有就算了", "2份牛肉面", "不替换"),
        ("有没有鸡腿饭，没香菜也行", "牛肉面", "不替换"),
        ("带鸡腿饭，不要换别的", "鸡腿饭", "不替换"),
        ("要鸡腿饭，不吃辣", "牛肉面", "不替换"),
        ("鸡腿饭，备选番茄炒蛋盖饭", "1份番茄炒蛋盖饭", "1份番茄炒蛋盖饭"),
    ]:
        x = lang.constrain(dict(d, backup=model), text, s["settings"], None)
        assert x["backup"] == expected, (text, x)
    assert denied(
        lambda: lang.backup_choice("鸡腿饭没了的话炒饭或牛肉面也行", "鸡腿饭", "不替换")
    )
    assert denied(
        lambda: lang.backup_choice(
            "鸡腿饭没了的话黄瓜炒肉也行", "鸡腿饭", "3份黄瓜炒肉"
        )
    )
    assert denied(
        lambda: lang.backup_choice(
            "要三份鸡腿饭，没鸡腿饭的话炒饭也行", "3份鸡腿饭", "不替换"
        )
    )
    print("OK grounded alternatives, approval, competing choices and quantities")


def test_supply():
    for q in (ASK, ASK2, "没链接能帮别人顺路取快递吗？", "我想当接单的", "我愿意接单"):
        assert lang.wants_to_help(q), q
    for q in (
        "有人愿意接单吗？",
        "我想找人帮忙带饭",
        "能不能帮我买鸡腿饭",
        "接单的人能看到电话吗",
        "我不想接单",
        "我在图书馆，能顺路帮我带份饭吗",
        "我在实验室，希望有人能顺路带东西",
    ):
        assert not lang.wants_to_help(q), q
    for shop in [*m.SHOPS, *m.STATIONS]:
        for site in ("", "图书馆", "三教"):
            data = dict(ROUTE, site=site, shop=shop)
            s = m.start()
            orders = m.board(s, data)
            assert all(
                x["eligible"]
                and not ({"building", "minFee", "floor", "spot"} & x.keys())
                for x in orders
            )
            assert len(orders) == 2
            m.volunteer(s, dict(data, slot=0))
            o = s["order"]
            assert o["asked"] == [1] and len(o["batch"]) == 1 and o["phase"] == "talk"
            assert o["terms"]["shop"] == shop
            assert "minFee" not in str(m.brief(s)) and o["candidate"]["earliest"] == 15
            assert not any(
                k in json.dumps(m.view(s, "owner"))
                for k in ["volunteerRoute", "privateFloor"]
            )
            m.advance(s, "拒绝后")
            assert o["phase"] == "no" and len(o["asked"]) == 1
    for kw in [dict(minFee=15), dict(minutes=90), dict(wait=0), dict(site="私人地址")]:
        assert denied(lambda: m.volunteer(m.start(), dict(ROUTE, slot=0, **kw)))
    assert denied(lambda: m.volunteer(ready(), dict(ROUTE, slot=0)))
    print("OK 24 demand filters, bounded route, no forced match")


def test_route_privacy():
    for privacy in m.PRESETS:
        s = ready(privacy=privacy, sign=False)
        s["order"]["phase"] = "offer"
        for label in ("offer", "confirm"):
            v = m.view(s, "helper")
            fit = v["order"]["fit"]
            assert "same" not in fit and "detour" not in fit
            assert "building" not in v["order"]["terms"]
            assert fit["range"] in ("3 分钟内", "4 至 6 分钟")
            if label == "offer":
                act(s, "helper", "yes")
        o = s["order"]
        act(
            s,
            "owner",
            "agree",
            version=o["id"],
            lock=(o["terms"]["budget"] + o["quote"]["fee"]) * 100,
            share=privacy,
            mode=o["terms"]["mode"],
        )
        assert "detour" in m.view(s, "helper")["order"]["fit"]
        act(s, "owner", "block", peer=o["peer"])
        v = m.view(s, "helper")
        assert v["address"] == "授权已结束" and not v["order"]["fit"]
        assert "area" not in v["order"]["terms"]
    print(
        "OK all presets hide same-building and exact detour until agreement, revoke after block"
    )


def test_location():
    s = ready()
    deliver(s)
    act(s, "owner", "locate")
    o = s["order"]
    until = o["due"]
    assert denied(lambda: act(s, "owner", "clarify", question="inside"))
    act(s, "helper", "hint", spot="面对约定入口的左侧")
    assert denied(lambda: act(s, "owner", "clarify", question="请报手机号"))
    assert denied(lambda: act(s, "helper", "clarify", question="inside"))
    for key, answer in [
        ("inside", "约定入口外的台阶边"),
        ("side", "面对约定入口的左侧"),
    ]:
        act(s, "owner", "clarify", question=key)
        assert denied(lambda: act(s, "owner", "clarify", question="shelf"))
        act(s, "helper", "hint", spot=answer)
        assert o["due"] == until and o["held"] == 1725 and not o["paid"]
    assert denied(lambda: act(s, "owner", "clarify", question="shelf"))
    assert (
        len(o["checks"]) == 3
        and len([x for x in o["events"] if x.get("stage") == "locate"]) == 3
    )
    assert "台阶" not in json.dumps(o["events"], ensure_ascii=False)
    act(s, "owner", "found", held=1725)
    assert o["paid"] == 1725 and not o["held"]
    print(
        "OK follow-up requires reply, masked notices, 3 rounds, no deadline extension"
    )


if __name__ == "__main__":
    test_food()
    test_supply()
    test_route_privacy()
    test_location()
