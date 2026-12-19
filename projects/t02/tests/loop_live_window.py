"""Public clock test on a synthetic parcel. No polling or clock patches during the wait."""

from meal_retest import Client
from judge_rules import ROOT, img
from proof import verify
import json, time


def run():
    a, b = Client(), Client()
    a.go("new")
    msg = "帮忙从东门驿站取两个小包裹，送到图书馆南门，12:01 到 12:30 之间我能取，给5分跑腿费。"
    a.go("talk", text=msg)
    o = a.wait()
    assert o["phase"] == "offer", o["log"][-1]
    t, q = o["terms"], o["quote"]
    assert t.get("notBefore") == 1 and t["minutes"] == 30 and 1 <= q["eta"] <= 30, (
        t,
        q,
    )
    b.join(a.go("ticket")["ticket"])
    b.go("yes")
    a.go("state")
    v = a.go(
        "agree", share="常规", mode=t["mode"], lock=q["fee"] * 100, version=o["id"]
    )
    start = v["now"]
    b.go("state")
    b.go("collect")
    b.go("near")
    b.go("drop", image=img, expect=422)
    early = a.go("state")
    assert (
        early["order"]["phase"] == "near" and early["order"]["held"] == q["fee"] * 100
    )
    print("premature delivery rejected; real wait 62s", flush=True)
    time.sleep(62)
    b.go("drop", image=img)
    delivered = a.go("state")
    assert delivered["order"]["phase"] == "delivered" and delivered["now"] - start >= 60
    end = a.go("receive")
    w = end["order"]
    assert w["phase"] == "paid" and w["paid"] == q["fee"] * 100 and not w["held"]
    assert end["balance"] + b.go("state")["balance"] == 20000
    assert len(w["events"]) == len(w["notifications"]) and all(
        verify(x) == w["id"] for x in w["notifications"]
    )
    data = dict(
        virtual=True,
        ask=msg,
        terms=t,
        quote=q,
        started=start,
        earlyRejected=422,
        earlyPhase=early["order"]["phase"],
        lateSuccess=delivered["now"],
        elapsed=delivered["now"] - start,
        paid=w["paid"],
        events=w["events"],
        notifications=w["notifications"],
    )
    (ROOT / "evidence/loop/live-window.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=2), "utf8"
    )
    print(data["elapsed"], "elapsed, paid", data["paid"])


if __name__ == "__main__":
    run()
