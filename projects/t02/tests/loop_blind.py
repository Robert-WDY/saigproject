"""Regression after simulated student observation. These are no longer unseen requests."""

from judge_rules import m, ready, act, denied
import meal_language as lang

cases = [
    "我中午在图书馆赶作业，12:40 就得去上课，能不能帮我从一食堂带份不辣的鸡腿饭到图书馆南门？饭钱最多 16 块，跑腿 3 分，别放香菜。没人顺路就算了，别给我加价。",
    "我在图书馆赶小组作业，走不开，能帮我从东门驿站拿两个小快递吗？12点25前送到图书馆东门，两个加起来最多给3分，到了我下来当面拿，别放门口。",
    "送到图书馆东门，当面交。麻烦去东门驿站取2件小快递，12:25前到，跑腿费总共最多3分。",
    "想吃鸡腿饭，不要辣，带到图书馆东门就行，饭钱加跑腿别超20。别告诉别人我住哪，卖完就算了，先问个价，等我点头再下单。",
]


def test():
    for j, x in enumerate(cases):
        raw = lang.normalize(x)
        source = lang.parcel(raw)
        d = lang.route(source["text"] if source else raw)[1]
        assert d == dict(site="图书馆", spot="南门" if not j else "东门"), d
        if j in (1, 2):
            assert source["shop"] == "东门驿站" and source["count"] == 2
    assert denied(lambda: lang.route("送到图书馆西门或送到图书馆东门"))
    assert denied(lambda: lang.route("放图书馆正门，或者送到图书馆北门"))
    assert (
        lang.estimate_only(cases[-1])
        and not lang.estimate_only("先问我能不能换菜")
        and not lang.estimate_only("不用比价，直接帮我带饭")
    )
    assert (
        m.valid(
            dict(
                m.start()["settings"],
                dish="鸡腿饭",
                backup="不替换",
                avoid="不要辣、隐私保护：不透露住址",
            )
        )["avoid"]
        == "不要辣"
    )
    s = ready(sign=False)
    o = s["order"]
    o.update(
        phase="compare",
        compareOnly=True,
        limit=m.now() + 100,
        offers={str(o["peer"]): dict(quote=o["quote"], candidate=o["candidate"])},
    )
    o.pop("offered")
    assert denied(lambda: act(s, "helper", "yes"))
    assert denied(lambda: act(s, "owner", "agree"))
    act(s, "owner", "requestOne", peer=o["peer"])
    assert o["phase"] == "offer" and o["held"] == 0
    act(s, "helper", "pass")
    assert o["phase"] == "no"
    print("OK 4语句 / 两处冲突拒绝 / 先比价再指定 / 拒绝后不扩圈")


if __name__ == "__main__":
    test()
