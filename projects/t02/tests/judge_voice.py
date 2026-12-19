"""Live tone probes and an independent incompatible-cost negotiation."""

from meal_retest import Client
from proof import verify
import json, time
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "evidence" / "judge"


def run(filename="voice-fixed.json"):
    rows = []
    text = "下雨天好饿，又不想麻烦同学。你会怎么帮我？"
    for tone in ["温柔", "活泼", "直爽"]:
        a = Client()
        cfg = a.go("new")["settings"]
        a.go("settings", **dict(cfg, tone=tone))
        v = a.go("chat", text=text)
        print(tone, v["answer"])
        assert not v["order"].get("phase") and v["balance"] == 10000
        rows.append(
            dict(tone=tone, question=text, answer=v["answer"], meta=v.get("meta"))
        )
        time.sleep(1)
    (OUT / filename).write_text(json.dumps(rows, ensure_ascii=False, indent=2), "utf8")


def negative():
    a = Client()
    a.go("new")
    a.go("scene", id=0, willing=True, free=True, soldOut=False, minFee=5)
    a.go("talk", text="一食堂带份牛肉面，餐费16分，跑腿费最多3分，12:30前送到6栋楼下。")
    o = a.wait()
    print(o["phase"], o.get("rounds"), o["log"][-1])
    assert (
        o["phase"] == "no" and not o["held"] and a.v["balance"] == 10000 and o["wire"]
    )
    actions = []
    for w in o["wire"] + o.get("receipts", []):
        assert verify(w) == o["id"]
        d = w["res"]["result"]["task"]["status"]["message"]["parts"][1]["data"]
        actions.append(d["action"])
        assert d["action"] != "recommend"
    print(actions)
    (OUT / "incompatible.json").write_text(
        json.dumps(o, ensure_ascii=False, indent=2), "utf8"
    )


if __name__ == "__main__":
    run()
    negative()
