"""Live language tests. No coupons are created or messages sent. Uses one disposable sample shop."""

from urllib.request import urlopen, Request
from urllib.error import HTTPError
import json, time, argparse

ap = argparse.ArgumentParser()
ap.add_argument("--url", required=True)
base = ap.parse_args().url.rstrip("/") + "/api/"


def post(path, data, token=""):
    headers = {"Content-Type": "application/json"}
    if token:
        headers.update(Authorization="Bearer " + token)
    req = Request(base + path, data=json.dumps(data, ensure_ascii=False).encode(), headers=headers)
    with urlopen(req, timeout=65) as r:
        return json.load(r)


store = post("create", dict(sample=True))
scenarios = [
    ("我们俩赶着去江边，一人一碗，拢共莫超过三十块钱。", 3000, 2, []),
    ("我跟同事两个人来过早，兜里就30，想每人有碗面，咋搭？", 3000, 2, []),
    ("一人份，赶地铁带走，别配饮料，想吃面点加一份烧梅。", None, 1, ["绿豆汤", "豆奶", "蛋酒", "清酒"]),
    ("就我一个人，想试试鱼籽炸酱面，想再来点喝的，20元以内搭个套餐。", 2000, 1, []),
    ("饭量小，两样够了，不吃牛肉也不要虾仁。", None, None, ["牛肉", "虾仁"]),
    ("最近哪款小吃有点坐冷板凳？能不能和店里的主食打个组合，让更多人试试？", None, None, []),
    ("看看近30天的销量，把卖得不太好的饮品跟人气主食搭一下。", None, None, []),
    ("我俩只要两碗全料热干面，别的都不要，做一张双人团购券。", None, 2, []),
]
errors = []
for n, (phrase, cap, bowls, avoid) in enumerate(scenarios):
    start = time.monotonic()
    try:
        r = post(store["shop"] + "/owner/model", dict(task="combo", goal=phrase), store["token"])
        print(
            n,
            phrase,
            round(time.monotonic() - start, 2),
            r["model"],
            "budget",
            r.get("budget"),
            "sales",
            r.get("usedSales"),
            r.get("text"),
        )
        assert r["options"], "no offers"
        assert r.get("usedSales") == (n in (5, 6)), "sales intent"
        for option in r["options"]:
            lines = option["items"]
            names = " ".join(i["name"] + "x" + str(i["qty"]) for i in lines)
            print(option["name"], names, option["cost"], option["why"])
            assert option["why"] and sum(i["price"] * i["qty"] for i in lines) == option["gross"]
            if cap:
                assert option["cost"] <= cap, "budget"
            if bowls:
                assert sum(x["qty"] for x in lines if x["name"].endswith(("面", "粉"))) == bowls, "portions"
            if n == 2:
                assert "烧梅" in names, "missing"
            if n == 3:
                assert "鱼籽炸酱面" in names and any(
                    item in names for item in ("绿豆汤", "豆奶", "蛋酒", "清酒")
                ), "missing"
            if n == 4:
                assert len(lines) == 2, "size"
            if n == 5:
                assert "烧梅" in names, "no snack"
            if n == 6:
                assert any(x in names for x in ("蛋酒", "豆奶", "清酒", "绿豆汤")), "no drink"
            if n == 7:
                assert names == "全料热干面x2", "double of the requested noodle"
            assert not any(x in names for x in avoid), "excluded"
    except HTTPError as ex:
        errors.append((n, ex.code, ex.read().decode("utf-8", errors="replace")[:235]))
    except AssertionError as ex:
        errors.append((n, str(ex)))
print("scenarios", len(scenarios), "errors", errors)
assert not errors
