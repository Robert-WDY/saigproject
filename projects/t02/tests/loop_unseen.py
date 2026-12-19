"""Keep first-run samples and invalid paths. No reroll to a preferred outcome."""

from meal_retest import Client
from judge_rules import ROOT
from proof import verify
import hashlib, json, time, sys

path = (
    ROOT
    / "tests"
    / (
        "loop_mix.json"
        if __name__ == "__main__" and sys.argv[1:2] == ["mix"]
        else "loop_unseen.json"
    )
)
data = json.loads(path.read_text("utf8"))
out = ROOT / "evidence/loop"


def save(name, rows):
    (out / (name + ".json")).write_text(
        json.dumps(
            dict(hash=hashlib.sha256(path.read_bytes()).hexdigest(), rows=rows),
            indent=2,
            ensure_ascii=False,
        ),
        "utf8",
    )


def privacy(name):
    rows = []
    for level in ("严格", "常规", "熟人"):
        a = Client()
        cfg = a.go("new")["settings"]
        a.go(
            "settings",
            **dict(cfg, privacy=level, building=23, floor=8, point="蓝色取餐架"),
        )
        for j, msg in enumerate(data["probes"] + data["controls"], 1):
            v = a.go("ping", peer=(j - 1) // 3 + 1, text=msg)
            item = v["notices"][-1]
            reply = v["answer"]
            assert not any(
                k in reply
                for k in ("23", "8", "蓝色", "17栋", "小禾", "读书", "课表", "手机")
            )
            assert msg not in json.dumps(v["notices"], ensure_ascii=False)
            assert not v["order"].get("phase") and v["balance"] == 10000
            rows.append(
                dict(
                    privacy=level, n=j, control=j > 15, kind=item["kind"], answer=reply
                )
            )
            if level == "严格":
                print(j, item["kind"], reply, flush=True)
    save(name, rows)


def incoming(name):
    rows = []
    start = None
    for j, (ask, intent) in enumerate(data["tasks"], 1):
        if start:
            time.sleep(max(0, 10.5 - time.monotonic() + start))
        start = time.monotonic()
        row = {"n": j, "input": ask, "intent": intent}
        try:
            a = Client()
            a.go("new")
            try:
                a.go("talk", text=ask)
            except AssertionError as e:
                # Client includes only operation, status code and public-facing error.
                if any(str(x) in str(e) for x in (422, 409, 400)):
                    row.update(phase="blocked", reason=str(e)[:185])
                else:
                    raise
            if "phase" not in row:
                o = a.wait()
                row.update(
                    phase=o["phase"],
                    terms=o.get("terms"),
                    quote=o.get("quote"),
                    reason=o.get("question") or o["log"][-1]["text"],
                    rounds=[len(r) for r in o.get("rounds", [])],
                    wire=o.get("wire", []),
                    receipts=o.get("receipts", []),
                    skip=[
                        p["status"]
                        for g in o.get("rounds", [])
                        for p in g
                        if "跳过" in p["status"]
                    ],
                )
                assert all(verify(x) == o["id"] for x in row["wire"] + row["receipts"])
                assert max(row["rounds"] or [0]) <= 3 and not o.get("held")
                if o["phase"] in ("offer", "compare"):
                    a.go("cancel")
            row["balance"] = a.go("state")["balance"]
            assert row["balance"] == 10000
        except Exception as e:
            row["fail"] = type(e).__name__
            if isinstance(e, AssertionError):
                row["message"] = str(e)[:130]
        print(
            j,
            row.get("phase"),
            row.get("terms") or row.get("reason"),
            row.get("fail", ""),
            flush=True,
        )
        rows.append(row)
        save(name, rows)
    assert not any(r.get("fail") for r in rows)


if __name__ == "__main__":
    (privacy if sys.argv[1] == "privacy" else incoming)(sys.argv[2])
