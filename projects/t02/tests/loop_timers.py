"""Exercise real elapsed time in three isolated public rooms with no browser polling."""

from meal_retest import Client
from judge_rules import ROOT, img
from proof import verify
import json, time, sys
from concurrent.futures import ThreadPoolExecutor


def test(tag):
    a, b = Client(), Client()
    a.go("new")
    msg = "帮带份鸡腿饭，一食堂，餐费最多22，跑腿最多4分，半小时送到6栋楼下。"
    a.go("talk", text=msg, reserve=tag == "refund")
    if tag == "refund":
        o = a.v["order"]
        assert o["phase"] == "preview"
        a.go("fund", lock=2600, version=o["id"])
    o = a.wait()
    assert o["phase"] == "offer", o["log"][-1]
    q = o["quote"]
    b.join(a.go("ticket")["ticket"])
    b.go("yes")
    a.go("state")
    a.go(
        "agree",
        version=o["id"],
        lock=(22 + q["fee"]) * 100,
        share="常规",
        mode="楼下自取",
    )
    b.go("state")
    if tag != "refund":
        b.go("buy", item=q["item"], cost=1425, image=img)
        b.go("near")
        b.go("drop", image=img)
        a.go("state")
        if tag == "freeze":
            a.go("issue", reason="漏菜", refund=300)
    v = a.v
    before = v["order"]
    t0 = time.monotonic()
    secs = before["due"] - v["now"]
    expected = {"standard": 1200, "refund": 300, "freeze": 600}[tag]
    assert expected - 10 <= secs <= expected
    data = dict(
        virtual=True,
        mode=tag,
        phase=before["phase"],
        start=v["now"],
        secondsToDue=secs,
        due=before["due"],
        held=before["held"],
        initialBalance=v["balance"],
    )
    print(tag, "waiting", secs, "seconds", flush=True)
    time.sleep(secs + 6)
    after = a.go("state")
    w = after["order"]
    data.update(
        noPollingSeconds=round(time.monotonic() - t0, 1),
        end=after["now"],
        auto=w["phase"],
        log=w["log"][-1],
    )
    assert w["log"][-1]["at"] >= before["due"]
    if tag == "freeze":
        assert (
            w["phase"] == "arbitration"
            and w["held"] == before["held"]
            and w["paid"] == 0
        )
        seat = a.go("court")["court"]
        b.go("state")
        code = b.go("court")["code"]
        c = Client()
        c.token = seat
        fact = c.go("docket", code=code)
        c.go(
            "rule",
            code=code,
            basis="部分履约",
            held=fact["held"],
            case=fact["case"],
            refund=300,
        )
        after = a.go("state")
        w = after["order"]
        assert w["paid"] == before["held"] - 300
    elif tag == "refund":
        assert (
            w["phase"] == "void"
            and after["balance"] == 10000
            and w["paid"] == 0
            and w["returned"] == 2600
        )
    else:
        assert w["phase"] == "paid" and w["paid"] == before["held"]
    assert not w["held"] and b.go("state")["balance"] + after["balance"] == 20000
    assert len(w["events"]) == len(w["notifications"])
    assert all(verify(x) == w["id"] for x in w["notifications"])
    data.update(
        final=w["phase"],
        balance=after["balance"],
        paid=w["paid"],
        returned=w["returned"],
        proof=w["journal"],
        events=w["events"],
        notifications=w["notifications"],
    )
    (ROOT / "evidence/loop" / ("timer-" + tag + ".json")).write_text(
        json.dumps(data, ensure_ascii=False, indent=2), "utf8"
    )
    print(tag, "OK", data["auto"], data["paid"], data["returned"], flush=True)


if __name__ == "__main__":
    with ThreadPoolExecutor(3) as exe:
        jobs = [
            exe.submit(test, x)
            for x in (sys.argv[1:] or ["refund", "freeze", "standard"])
        ]
        for job in jobs:
            job.result()
