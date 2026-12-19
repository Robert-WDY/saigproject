"""Wuhan colloquial TEXT probes only. No real speech or account writes."""

import argparse, urllib.request, json

ap = argparse.ArgumentParser()
ap.add_argument("--url", required=True)
base = ap.parse_args().url.rstrip("/") + "/api/"


def req(path, p, t=None):
    headers = {"Content-Type": "application/json"}
    if t:
        headers["Authorization"] = "Bearer " + t
    with urllib.request.urlopen(
        urllib.request.Request(base + path, json.dumps(p).encode(), headers), timeout=50
    ) as r:
        return json.load(r)


v = req("create", dict(sample=True))
cases = [
    ("今儿个出了三碗牛肉炸酱面，收哒五十四块。又称哒十斤面条三十块。", [("sale", 5400), ("buy", 3000)]),
    (
        "搞哒五斤鱼籽一百五十块钱，另付哒临时工八十，卖哒四碗全料热干面。",
        [("buy", 15000), ("expense", 8000), ("sale", 2400)],
    ),
    (
        "过早卖哒两碗鱼籽炸酱面，进哒面条八斤二十四块，房租三百。",
        [("sale", 3600), ("buy", 2400), ("expense", 30000)],
    ),
    (
        "小程序收哒的两碗面已经记过了，另外现金收哒四十块，买哒面条十斤三十块。",
        [("sale", 4000), ("buy", 3000)],
    ),
]
passed = 0
for text, want in cases:
    try:
        reply = req(v["shop"] + "/owner/model", dict(task="ledger", text=text), v["token"])
        got = [(x["kind"], x["cents"]) for x in reply["lines"]]
        ok = sorted(got) == sorted(want)
        print(text, ok, reply["lines"], flush=True)
        passed += int(ok)
    except Exception as err:
        print(text, type(err).__name__)
print("matched directions and amounts", passed, len(cases))
assert passed == len(cases)
