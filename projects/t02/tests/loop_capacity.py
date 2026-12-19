"""Concurrent synthetic negotiations should queue briefly without duplicating any action."""

from pathlib import Path
import sys, time, json, threading
from unittest.mock import MagicMock, patch
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from meal_agent import Runner, Offline


def local():
    runner = Runner("simulation")
    peak = [0]
    active = [0]
    mutex = threading.Lock()

    def net(*args, **kwargs):
        with mutex:
            active[0] += 1
            peak[0] = max(peak[0], active[0])
        time.sleep(0.08)
        resp = MagicMock()
        resp.__enter__.return_value.read.return_value = (
            b'{"id":"test","choices":[{"message":{"content":"{}"}}]}'
        )
        with mutex:
            active[0] -= 1
        return resp

    mock = MagicMock()
    mock.open.side_effect = net
    with patch("meal_agent.urllib.request.build_opener", return_value=mock):
        with ThreadPoolExecutor(9) as team:
            jobs = [team.submit(runner.infer, "offer", {}) for _ in range(9)]
            for job in jobs:
                assert job.result()[0] == {}
        assert peak[0] == 6 and len(runner.count) == 9
        runner.count.extend([time.monotonic()] * 11)
        try:
            runner.infer("offer", {})
        except Offline:
            pass
        else:
            raise AssertionError("minute limit bypassed")
        assert mock.open.call_count == 9
    from meals import Meals

    m = Meals.__new__(Meals)
    m.model_slots = threading.BoundedSemaphore(4)
    peak[0] = 0
    with ThreadPoolExecutor(9) as team:
        jobs = [team.submit(m._with_slot, 2, net) for _ in range(9)]
        for job in jobs:
            job.result()
    assert peak[0] == 4
    print("9 callers • peak 6 • no upstream call beyond limit")


def public():
    from meal_retest import Client
    from proof import verify
    from judge_rules import ROOT

    def go(n):
        a = Client()
        a.go("new")
        start = time.monotonic()
        a.go(
            "talk",
            text="帮带份鸡腿饭，一食堂，餐费最多22，跑腿最多4分，半小时送到6栋楼下。",
        )
        o = a.wait()
        w = o.get("wire", []) + o.get("receipts", [])
        row = dict(
            room=n,
            phase=o["phase"],
            elapsed=round(time.monotonic() - start, 2),
            asked=len(o.get("asked", [])),
            stream=len(o.get("stream", [])),
            states=[x["status"] for g in o.get("rounds", []) for x in g],
            messages=len(w),
            models=sum(
                "model"
                in x["res"]["result"]["task"]["status"]["message"]["parts"][1]["data"]
                for x in w
            ),
        )
        assert all(verify(x) == o["id"] for x in w)
        if o["phase"] == "offer":
            a.go("cancel")
        row.update(held=a.v["order"]["held"], balance=a.v["balance"])
        return row

    with ThreadPoolExecutor(3) as team:
        report = list(team.map(go, range(1, 4)))
    print(report)
    (ROOT / "evidence/loop/capacity.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), "utf8"
    )
    assert all(
        r["phase"] == "offer"
        and r["models"] >= 2
        and r["messages"] == r["stream"]
        and not r["held"]
        and r["balance"] == 10000
        for r in report
    )


if __name__ == "__main__":
    local()
    if "cloud" in sys.argv:
        public()
