"""Synthetic route boundaries and fee-only pickup in the main room."""

from judge_rules import ROOT, act, denied, img, m, ready
import meal_language as lang
import json


def run():
    s = m.start()
    assert len(m.view(s, "owner").get("campus", [])) == 21, (
        "Profiles must be inspectable in standalone sandbox"
    )
    tests = []
    for shop in m.SHOPS + list(lang.STATIONS):
        for dest in range(1, 25):
            d = dict(s["settings"], shop=shop, building=dest, minutes=35, tip=5)
            if shop not in m.SHOPS:
                d.update(
                    kind="pickup",
                    budget=0,
                    dish="1件小包裹",
                    backup="不替换",
                    avoid="无",
                )
            candidates = m.campus(s, d)
            assert candidates, (shop, dest)
            for c in candidates:
                assert (
                    c["willing"]
                    and c["free"]
                    and c["detour"] <= 6
                    and c["earliest"] <= c["latest"]
                )
                assert c["rank"] == sum(c["points"].values())
            tests.append([shop, dest, len(candidates)])
    assert not m.campus(s, dict(d, minutes=1))
    for x in ("校门口打个饭", "取餐送到图书馆"):
        assert not lang.parcel(x)
    for x in (
        "帮取快递，取件码是8-8-9",
        "去驿站取件并带鸡腿饭",
        "取个到付快递",
        "南门驿站和北门驿站各取一个包裹",
        "取个大件包裹",
    ):
        assert denied(lambda: lang.parcel(x)), x
    x = lang.parcel("帮从东门驿站拿两个小包裹给我，6栋楼下，跑腿3分")
    assert x["shop"] == "东门驿站" and x["count"] == 2
    assert lang.route(x["text"])[1] is None
    x = lang.parcel("取快递送至图书馆正门")
    assert x["shop"] == "校园驿站" and lang.route(x["text"])[1]["site"] == "图书馆"
    assert denied(lambda: act(ready(), "helper", "collect"))
    s = ready(sign=False)
    o = s["order"]
    o["terms"].update(
        kind="pickup",
        shop="校园驿站",
        budget=0,
        dish="1件小包裹",
        avoid="无",
        backup="不替换",
    )
    o["kind"] = "pickup"
    o["quote"].update(cost=0, item="1件小包裹")
    assert m.brief(s)["menu"]["dish"] == 0
    act(
        s,
        "owner",
        "agree",
        lock=300,
        mode="楼下自取",
        share="常规",
        version=o["id"],
        remember=True,
    )
    assert not s["settings"]["dish"]
    assert denied(
        lambda: act(s, "helper", "buy", cost=100, item=o["quote"]["item"], image=img)
    )
    assert denied(lambda: act(s, "owner", "collect"))
    act(s, "helper", "collect")
    assert denied(lambda: act(s, "owner", "issue", reason="其他", refund=100))
    act(s, "helper", "near")
    act(s, "helper", "drop", image=img)
    act(s, "owner", "issue", reason="破损", refund=100)
    act(s, "helper", "resolve", refund=100)
    assert o["paid"] == 200 and o["returned"] == 100 and "bill" not in o
    s = m.start()
    t = dict(s["settings"], shop="一食堂", dish="热干面", backup="不替换")
    o = s["order"] = dict(
        terms=t,
        id="batch",
        log=[],
        asked=[],
        ratings={},
        wire=[],
        ledger=[],
        held=0,
        paid=0,
        returned=0,
        limit=m.now() + 150,
    )
    m.advance(s, "批次")
    while o["phase"] == "talk":
        assert 1 <= len(o["rounds"][-1]) <= 3
        assert all("points" in a and "minFee" not in a for a in o["rounds"][-1])
        assert len(o["asked"]) == len(set(o["asked"]))
        o["due"] = 1
        m.progress(s)
    assert len(o["rounds"]) >= 2 and o["phase"] == "no"
    data = dict(
        profiles=21,
        combos=len(tests),
        minQualified=min(x[2] for x in tests),
        simulatedAssumptions="35分钟，5分，常规，楼栋1至24，未测试真人意愿",
        batch=[len(x) for x in o["rounds"]],
        pickupSettlement="3分预锁，退1付2，未录入取件码",
    )
    print(data)
    (ROOT / "evidence/loop/routes.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2), "utf8"
    )


if __name__ == "__main__":
    run()
