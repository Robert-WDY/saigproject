"""Check the saved product output separately from live model execution."""

from proof import verify
from pathlib import Path
from collections import Counter
import hashlib, json, statistics, re, importlib.metadata

ROOT = Path(__file__).resolve().parents[1]
D = ROOT / "evidence" / "judge"


def read(p):
    return json.loads(p.read_text("utf8"))


def inspect(wires):
    contexts = set()
    ids = set()
    tasks = {}
    actions = Counter()
    for w in wires:
        contexts.add(verify(w))
        t = w["res"]["result"]["task"]
        msg = w["req"]["params"]["message"]
        assert (
            w["skill"] == "campus.meal"
            and w["version"] == "1.0"
            and w["binding"] == "JSONRPC"
        )
        assert w["req"]["method"] == "SendMessage" and msg["messageId"] not in ids
        ids.add(msg["messageId"])
        assert (
            msg["role"] == "ROLE_USER"
            and t["status"]["message"]["role"] == "ROLE_AGENT"
        )
        assert (w["sender"] == 0) != (w["dest"] == 0)
        data = msg["parts"][0]["data"]
        d = t["status"]["message"]["parts"][1]["data"]
        actions[d["action"]] += 1
        prev = tasks.get(t["id"])
        if prev:
            assert msg["taskId"] == t["id"] and prev == (
                w["dest"],
                w["sender"],
                "TASK_STATE_INPUT_REQUIRED",
            )
        else:
            assert not msg.get("taskId")
        if data["action"] == "close":
            assert (
                prev
                and d["action"] == "closed"
                and "model" not in d
                and d["outcome"] == data["outcome"]
            )
        else:
            assert d["model"].get("trace") and d["model"].get("model")
            assert data["action"] == ("offer" if w["dest"] else "judge")
            assert set(data["brief"]) == set(
                "dish menu avoid backup shop mode minutes offer area".split()
            )
        assert t["status"]["state"] == (
            "TASK_STATE_INPUT_REQUIRED"
            if d["action"] in ("offer", "counter")
            else "TASK_STATE_COMPLETED"
        )
        tasks[t["id"]] = (w["dest"], w["sender"], t["status"]["state"])
    assert len(contexts) <= 1
    return dict(
        messages=len(wires),
        actions=actions,
        openTasks=sum(x[-1] != "TASK_STATE_COMPLETED" for x in tasks.values()),
        tasks=len(tasks),
    )


def audit():
    source = Path(__file__).with_name("judge_cases.json")
    sha = hashlib.sha256(source.read_bytes()).hexdigest()
    assert sha == "8aed166d7a20524df1ce7ffd4e8780dbeda6db7b32356574f718b27b86511ab6"
    specs = read(source)["cases"]
    assert len(specs) == len(set(x[0] for x in specs)) == 10
    log = dict(sdk=importlib.metadata.version("a2a-sdk"), stages={}, individual={})
    for stage in ["before", "after", "final", "released"]:
        results = []
        actions = Counter()
        for i, row in enumerate(specs, 1):
            r = read(D / stage / f"{i:02}.json")
            assert r["spec"] == sha and r["text"] == row[0] and r["id"] == i
            w = r.get("wire", []) + r.get("receipts", [])
            v = inspect(w)
            actions.update(v["actions"])
            if r["accepted"]:
                assert not r["fail"] and r["refunded"]
                t, q = r["terms"], r["quote"]
                assert (
                    t["budget"] + q["fee"] <= row[6] + row[7]
                    and q["cost"] == row[3]
                    and r["address"] == row[4]
                )
                assert not any(
                    x in json.dumps(w, ensure_ascii=False)
                    for x in [
                        "图书馆",
                        "三教",
                        "体育馆",
                        "6栋",
                        "7栋",
                        "一楼大厅",
                        "门牌",
                        "微信",
                        "手机号",
                    ]
                )
                if i == 3:
                    assert re.search("[两二2](杯|份)豆浆", q["item"])
                if i == 8:
                    assert re.search("[两二2]份番茄炒蛋", q["item"])
                if i in (1, 10):
                    assert re.search(
                        "(?:不|别|免|去|忌|无)[^，、,]{0,5}" + row[8], t["avoid"]
                    )
            results.append(
                dict(
                    id=i,
                    accepted=r["accepted"],
                    protocol=v,
                    seconds=r.get("acceptSeconds"),
                    widths=r.get("widths", []),
                    fail=r.get("error") or r.get("fail"),
                )
            )
        ok = [r for r in results if r["accepted"]]
        log["stages"][stage] = dict(
            accepted=len(ok),
            n=10,
            avgSeconds=round(statistics.mean(r["seconds"] for r in ok), 2),
            avgRounds=statistics.mean(len(r["widths"]) for r in ok),
            messages=sum(actions.values()),
            closed=actions["closed"],
            actions=actions,
            openTasks=sum(r["protocol"]["openTasks"] for r in results),
            cases=results,
        )
    for tag in ("rain", "library", "supply", "mediated", "incompatible"):
        if (D / (tag + ".json")).exists():
            r = read(D / (tag + ".json"))
            log["individual"][tag] = inspect(r["wire"] + r.get("receipts", []))
    for k, v in log["stages"].items():
        print(k, {a: b for a, b in v.items() if a != "cases"})
    print(log["individual"])
    (D / "audit.json").write_text(json.dumps(log, ensure_ascii=False, indent=2), "utf8")


if __name__ == "__main__":
    audit()
