"""Replay five student-agent prompts after inspecting the original cloud results.
Regression evidence, no claim of a fresh holdout.
"""

from pathlib import Path
import sys, json
from client import Client, CLOUD, LOCAL, fail

HERE = Path(__file__).resolve().parents[1]


def suite(base):
    inputs = json.loads((HERE / "tests/field.json").read_text("utf8"))
    log = []
    for i, text in enumerate(inputs):
        c = Client(base).create()
        s = c.act(0, "draft", text=text, model=base == CLOUD)
        o = s["order"]
        t = o["draft"]
        row = dict(
            source=text, draft=t, route=o["texts"][-1]["route"], prompt=s["prompt"]
        )
        log.append(row)
        print(i + 1, row, flush=True)
        if i in (0, 2, 3):
            assert not t["time"]
            fail(lambda: c.send(t), 422)
            assert not c.wire()
        if i == 0:
            assert not t["item"] and not t["place"] and not t["fee"]
            continue
        if i == 1:
            assert (
                t["item"] == "蓝色长柄伞"
                and t["pickup"]["place"] == "图书馆门口"
                and t["pickup"]["counter"] == "二楼服务台"
            )
            assert t["place"] == "南门" and t["time"] == "21:00" and t["fee"] == "5"
        if i == 2:
            assert (
                t["place"] == "活动中心门口"
                and "画纸" in t["item"]
                and t["fee"] == "10"
                and "上午还是晚上" in row["prompt"]
            )
            t = c.act(0, "draft", text="是晚上九点。", card=t)["order"]["draft"]
            assert t["time"] == "21:00"
        if i == 3:
            assert (
                t["pickup"]["together"]
                and t["pickup"]["by"] == "20:50"
                and "终点" in row["prompt"]
            )
            t = c.act(0, "draft", text="最晚晚上九点半到终点。", card=t)["order"][
                "draft"
            ]
            assert t["time"] == "21:30" and t["pickup"]["by"] == "20:50"
        if i == 4:
            assert t["pickup"] == dict(
                place="东门", counter="修车铺", prepaid=True, by=""
            )
            assert (
                t["place"] == "西门"
                and "自行车坐垫" in t["item"]
                and t["time"] == "21:30"
            )
        row["resolved"] = t
        s = c.send(t)
        assert len(s["order"]["candidates"]) <= 3
        row["firstRound"] = [p["state"] for p in s["order"]["candidates"]]
        if i != 3:
            c.act(0, "cancel")
            continue
        while not any(p["state"] == "waiting" for p in s["order"]["candidates"]):
            assert s["order"]["more"]
            s = c.act(0, "next", share=True)
        j = next(p["peer"] for p in s["order"]["candidates"] if p["state"] == "waiting")
        c.grant(j)
        c.offer(j)
        c.choose(j)
        fail(lambda: c.act(j, "arrive", present=True), 409)
        c.act(j, "collect", collected=True, noAdvance=True)
        assert c.wire()[-1]["purpose"] == "gather"
        c.act(j, "arrive", present=True)
        s = c.act(0, "receive", received=True, release=True)
        assert s["balance"] == 8500
        row["scriptedFlow"] = [w["purpose"] for w in c.wire()]
    return log


if __name__ == "__main__":
    url = sys.argv[1] if len(sys.argv) > 1 else LOCAL
    report = suite(url)
    (
        HERE
        / "evidence"
        / ("five-retest-" + ("cloud" if url == CLOUD else "local") + ".json")
    ).write_text(json.dumps(report, ensure_ascii=False, indent=2), "utf8")
