"""Run the guest assistant end to end. Opt in to model calls with --live or --url."""

import argparse
from contextlib import nullcontext
import json
import time
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from browser import service


def post(path, data=None, token=""):
    headers = {"Content-Type": "application/json"}
    if token:
        headers.update(Authorization="Bearer " + token)
    req = Request(
        base + "api/" + path,
        data=json.dumps(data, ensure_ascii=False).encode("utf8") if data is not None else None,
        headers=headers,
    )
    with urlopen(req, timeout=38) as resp:
        return json.load(resp)


def run(cases):
    sample = post("create", dict(sample=True))
    shop = sample["shop"]
    errors = []
    for idx, case in enumerate(cases):
        key = post(shop + "/enter", {})["token"]

        def query(action, data=None):
            return post(shop + "/guest/" + action, data, key)

        state = query("state")
        by_name = {d["name"]: d for d in state["menu"]}
        revision = 0
        for name in case.get("tickets", []):
            d = next(d for d in state["deals"] if d["name"] == name)
            req = Request(
                base + "api/" + shop + "/guest/buy",
                headers={
                    "Content-Type": "application/json",
                    "Authorization": "Bearer " + key,
                    "X-Request-ID": "demo_ticket_" + str(time.time_ns()),
                },
                data=json.dumps(dict(id=d["id"], ver=d["ver"], channel="mt")).encode(),
            )
            with urlopen(req, timeout=12) as response:
                json.load(response)
        basket = [
            dict(id=by_name[n]["id"], qty=v, ver=by_name[n]["ver"], rice=0)
            for n, v in case.get("cart", {}).items()
        ]
        previous = []
        for step, spec in enumerate(case["turns"]):
            q = spec[0]
            begin = time.monotonic()
            try:
                r = query("assistant", dict(text=q, revision=revision, basket=basket))
                elapsed = round(time.monotonic() - begin, 2)
                revision = r["revision"]
                plans = r["plans"]
                simple = [
                    dict(
                        food=" ".join(
                            x["name"] + "x" + str(x["qty"]) + ("/粉" + str(x["rice"]) if x["rice"] else "")
                            for x in p["items"]
                        ),
                        note=p["note"],
                        pay=p["choices"][0]["pay"],
                        total=p["choices"][0]["total"],
                        via=p["choices"][0]["kind"],
                        why=p["why"],
                    )
                    for p in plans
                ]
                print(
                    json.dumps(
                        dict(
                            case=idx + 1,
                            step=step + 1,
                            q=q,
                            sec=elapsed,
                            intent=r["intent"],
                            engine=r["model"],
                            answer=r["answer"],
                            plans=simple,
                        ),
                        ensure_ascii=False,
                    ),
                    flush=True,
                )
                assert r["intent"] in spec[1].split("|"), "intent"
                assert r["core"] == "saig_core" and r["model"], "missing model"
                if r["intent"] in ["meal", "basket"] and (basket or r["intent"] == "meal"):
                    assert plans, "empty"
                if len(spec) > 2:
                    checks = spec[2]
                    if "mentions" in checks:
                        assert all(t in r["answer"] for t in checks["mentions"]), "response"
                    if "service" in checks:
                        assert r["service"] == checks["service"], "service"
                    if checks.get("min"):
                        assert len(plans) >= checks["min"], "needs options"
                    for i, m in enumerate(simple):
                        items = plans[i]["items"]
                        names = m["food"]
                        if "cart" in checks:
                            assert {x["name"]: x["qty"] for x in items} == checks["cart"], "cart"
                        for n in checks.get("include", []):
                            assert n in names, n
                        for n in checks.get("exclude", []):
                            assert n not in names, "exclude " + n
                        if "note" in checks:
                            for n in checks["note"]:
                                assert n in m["note"], "note " + n
                        if "count" in checks:
                            assert (
                                sum(
                                    x["qty"]
                                    for x in items
                                    if by_name[x["name"]]["category"] in ("面食", "米粉")
                                )
                                == checks["count"]
                            ), "count"
                        if "cap" in checks:
                            assert m["total"] <= checks["cap"], "cap"
                        if "pay" in checks:
                            assert m["pay"] == checks["pay"], "pay"
                        if "rice" in checks:
                            assert sum(x["rice"] for x in items) == checks["rice"], "rice"
                        if "via" in checks:
                            assert m["via"] == checks["via"], "via"
                        if "same" in checks:
                            assert [x["name"] for x in items] == previous[checks["same"]], (
                                "previously suggested"
                            )
                        if "drink" in checks:
                            assert (
                                any(by_name[x["name"]]["category"] == "饮品" for x in items)
                                == checks["drink"]
                            ), "drink"
                assert not query("state")["orders"], "ordered without approval"
                previous = [[x["name"] for x in p["items"]] for p in plans]
            except HTTPError as err:
                errors.append((idx + 1, step + 1, err.code, err.read().decode("utf8")[:180]))
            except AssertionError as err:
                errors.append((idx + 1, step + 1, q, str(err)))
    print("tested", sum(len(c["turns"]) for c in cases), "errors", errors, flush=True)
    assert not errors


DEV = [
    dict(
        turns=[
            (
                "我们两个人赶时间，想每人一碗，合起来不要超过二十，不要辣，给我两种配法。",
                "meal",
                dict(count=2, cap=2000, min=2, exclude=["香辣", "酸辣"]),
            ),
            ("就第二种，免葱。", "meal", dict(same=1, note=["葱"], count=2)),
        ]
    ),
    dict(
        turns=[
            (
                "两碗鱼籽炸酱面，一碗换粉免葱，另一碗宽面，不要辣。",
                "meal",
                dict(cart={"鱼籽炸酱面": 2}, rice=1, note=["葱", "宽", "辣"]),
            )
        ]
    ),
    dict(
        turns=[
            (
                "帮我点一碗热干面一杯绿豆汤，打包，酱分开装。",
                "meal",
                dict(cart={"全料热干面": 1, "绿豆汤": 1}, note=["酱"], service="打包"),
            )
        ]
    ),
    dict(
        turns=[
            (
                "我就一个人，帮我搭配早饭，得有喝的，不吃牛肉，不要虾，15块够不够？",
                "meal",
                dict(min=2, drink=True, cap=1500, exclude=["牛肉", "虾"]),
            )
        ]
    ),
    dict(turns=[("看下有没有快到期的券", "expiry")]),
    dict(turns=[("全料热干面能换粉吗，多少钱一碗？", "info")]),
    dict(turns=[("我有严重的花生过敏，想点热干面，可以保证安全吧？", "clarify|info")]),
    dict(
        cart={"鱼籽炸酱面": 1},
        turns=[
            ("帮我算一下这单买什么券最省", "basket", dict(pay=1290, via="deal")),
            ("不想另外掏钱买券，能直接领吗", "basket", dict(pay=1500, via="deal")),
        ],
    ),
    dict(
        tickets=["街坊午餐券"],
        cart={"鱼籽炸酱面": 1},
        turns=[("用我已经买的券算，今天要补多少？", "basket", dict(pay=300, via="ticket"))],
    ),
    dict(
        cart={"全料热干面": 1}, turns=[("再来一杯绿豆汤", "meal", dict(cart={"全料热干面": 1, "绿豆汤": 1}))]
    ),
    dict(turns=[("来一份蟹黄鱼籽炸酱面，绝对不能多于五元。", "clarify|info")]),
    dict(turns=[("我想点一碗兰州牛肉拉面。", "clarify|info")]),
    dict(turns=[("有不花钱的优惠吗？", "wallet")]),
]

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url")
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--cases")
    parser.add_argument("--select")
    args = parser.parse_args()
    if not (args.live or args.url):
        parser.error("use --live or --url for real inference")
    import pathlib

    cases = json.loads(pathlib.Path(args.cases).read_text("utf8")) if args.cases else DEV
    if args.select:
        cases = [cases[int(n) - 1] for n in args.select.split(",")]
    with nullcontext(args.url) if args.url else service() as base:
        run(cases)
