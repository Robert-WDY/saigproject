"""Wall-clock no takers, a later willing household, and an empty supply pool."""

import time, json, sys
from meal_retest import Client
from judge_rules import ROOT
from proof import verify


def run(mode):
    a = Client()
    a.go("new")
    a.go("scene", id=0, free=mode != "busy", willing=True, soldOut=False, minFee=2)
    t0 = time.monotonic()
    x = a.go(
        "talk",
        text="一食堂带一份鸡腿饭，6栋楼下，饭钱22分，跑腿4分，30分钟内到。",
        reserve=True,
    )
    o = x["order"]
    assert o["phase"] == "preview" and x["balance"] == 10000
    a.go("fund", version=o["id"], lock=2600)
    o = a.wait()
    if mode == "busy":
        assert (
            o["phase"] == "void"
            and not o["asked"]
            and a.v["balance"] == 10000
            and o["returned"] == 2600
        )
    else:
        assert o["phase"] == "offer" and len(o["asked"]) == 3
        print(mode, "first batch", o["asked"], flush=True)
        if mode == "second":
            time.sleep(32)
            o = a.wait()
            assert o["phase"] == "offer" and len(o["rounds"]) == 2
            b = Client()
            b.join(a.go("ticket")["ticket"])
            b.go("yes")
            x = a.go("state")
            assert x["order"]["phase"] == "confirm"
            a.go(
                "agree",
                lock=(22 + o["quote"]["fee"]) * 100,
                share="常规",
                version=o["id"],
                mode="楼下自取",
            )
            b.go("state")
            b.go("empty")
            o = a.go("state")["order"]
            assert o["phase"] == "void"
        else:
            time.sleep(155)
            o = a.go("state")["order"]
            assert (
                o["phase"] == "void"
                and 2 <= len(o["rounds"]) <= 3
                and not o.get("agreed")
            )
    assert (
        not o["held"]
        and not o["paid"]
        and o["returned"] == 2600
        and a.v["balance"] == 10000
    )
    assert len(o["asked"]) == len(set(o["asked"])) and all(
        0 < len(g) <= 3 for g in o.get("rounds", [])
    )
    assert all(
        verify(w) == o["id"]
        for w in o["wire"] + o.get("receipts", []) + o.get("notifications", [])
    )
    data = {
        k: v
        for k, v in o.items()
        if k
        in "id phase held events notifications log wire asked rounds cuts receipts stream journal returned paid".split()
    }
    data.update(
        mode=mode, elapsed=round(time.monotonic() - t0, 1), balance=a.v["balance"]
    )
    (ROOT / "evidence/loop" / ("route-" + mode + ".json")).write_text(
        json.dumps(data, ensure_ascii=False, indent=2), "utf8"
    )
    print(mode, "OK", list(map(len, o.get("rounds", []))), o["log"][-1], flush=True)


if __name__ == "__main__":
    run(sys.argv[1])
