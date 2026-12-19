"""No polling during this test. Verify an idle order and approvals expire without browser activity."""

import json
import time
import sys
from pathlib import Path
from client import Client, LOCAL, CLOUD


def exercise(url):
    c = Client(url).create()
    c.grant(2)
    start = c.send()
    p = c.act(2, "ask", peer=0, text="我想见面，请发个位置")
    assert "pending" in p["chats"][-1]["actions"].values()
    o = start["order"]
    delay = o["until"] - start["now"]
    assert 580 < delay <= 601 and o["frozen"] == 400
    print("Start", start["now"], "deadline", o["until"], "seconds", delay, flush=True)
    time.sleep(delay + 12)
    read = c.state()
    r = read["order"]
    assert r["phase"] == "timeout" and r["frozen"] == 0 and read["balance"] == 10000
    assert [k["kind"] for k in r["ledger"]] == ["下单冻结", "超时退回"]
    assert all(v == "expired" for v in read["chats"][-1]["actions"].values())
    assert not any(k["kind"] == "timer" for k in r["events"])
    event = next(e["at"] for e in r["events"] if e["kind"] == "timeout")
    assert o["until"] <= event < read["now"] - 5, (event, o["until"], read["now"])
    evidence = dict(
        url=url,
        start=start["now"],
        deadline=o["until"],
        expired=event,
        delaySeconds=round(event - o["until"], 3),
        firstRead=read["now"],
        noRequestsDuringWait=True,
        approval=read["chats"][-1]["actions"],
        phase=r["phase"],
        balanceHundredths=read["balance"],
        ledger=r["ledger"],
    )
    target = (
        Path(__file__).resolve().parents[1]
        / "evidence"
        / ("unattended-" + ("cloud" if url == CLOUD else "local") + ".json")
    )
    target.write_text(json.dumps(evidence, ensure_ascii=False, indent=2), "utf8")
    print(evidence)


if __name__ == "__main__":
    exercise(sys.argv[1] if len(sys.argv) > 1 else LOCAL)
