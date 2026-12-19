"""Fictional input, real deployed endpoints, SDK parsing, separate simulated approvers."""

import sys, time, json, hashlib
from meal_retest import Client
from proof import verify
from judge_rules import ROOT, img

cases = ROOT / "tests" / "loop_cases.json"


def exercise(row, result):
    text, shop, item, place, minutes, fee, cap, avoid = row
    owner, peer = Client(), Client()
    owner.go("new")
    start = time.monotonic()
    owner.go("talk", text=text)
    o = owner.wait()
    t, q = o.get("terms", {}), o.get("quote", {})
    wires = o.get("wire", [])
    rounds = o.get("rounds", [])
    widths = list(map(len, rounds))
    asked = [a["id"] for group in rounds for a in group]
    result.update(
        seconds=round(time.monotonic() - start, 2),
        widths=widths,
        dispatch=rounds,
        skipped=sum(
            x["status"] in ("回复不可用，跳过", "响应超时，跳过")
            for g in rounds
            for x in g
        ),
        phase=o["phase"],
        terms=t,
        quote=q,
        wire=wires,
        reason=o["log"][-1]["text"],
    )
    target = (
        t["public"]["site"] + t["public"]["spot"]
        if t.get("public")
        else t.get("building")
    )
    checks = dict(
        phase=o["phase"] == "offer",
        shop=t.get("shop") == shop,
        destination=target == place,
        time=t.get("minutes") == minutes and q.get("eta", 999) <= minutes,
        price=t.get("budget") == cap and q.get("cost", 999) <= cap,
        fee=t.get("tip") == fee and q.get("fee", 999) <= fee,
        item=item in q.get("item", ""),
        avoid=avoid in t.get("avoid", ""),
        noSpend=owner.v["balance"] == 10000 and not o["held"],
        routing=0 < len(rounds) <= 3
        and max(widths) <= 3
        and len(set(asked)) == len(asked)
        and all(a["rank"] == sum(a["points"].values()) for g in rounds for a in g),
        a2a=len({verify(x) for x in wires}) == 1
        and {bool(x["dest"]) for x in wires} == {False, True},
    )
    result["fail"] = [k for k, v in checks.items() if not v]
    if result["fail"]:
        if o["phase"] == "offer":
            owner.go("cancel")
        return
    h = peer.join(owner.go("ticket")["ticket"])
    assert (
        "settings" not in h
        and "permission" not in h["order"]
        and "building" not in h["order"]["terms"]
    )
    peer.go("yes")
    result["acceptSeconds"] = round(time.monotonic() - start, 2)
    assert owner.go("state")["order"]["phase"] == "confirm"
    owner.go(
        "agree",
        version=o["id"],
        share="常规",
        mode=t["mode"],
        lock=(cap + q["fee"]) * 100,
    )
    result.update(accepted=True, ownerApprovals=1)
    peer.go("state")
    if cap:
        peer.go("buy", item=q["item"], cost=q["cost"] * 100, image=img)
    else:
        peer.go("collect")
    peer.go("near")
    peer.go("drop", image=img)
    owner.go("state")
    end = owner.go("receive")
    a = end["order"]
    assert a["paid"] == (q["cost"] + q["fee"]) * 100 and not a["held"]
    helper = peer.go("state")
    assert end["balance"] + helper["balance"] == 20000
    result.update(
        phase=a["phase"],
        paid=a["paid"],
        returned=a["returned"],
        journal=a["journal"],
        receipts=a.get("receipts", []),
        notifications=a.get("notifications", []),
        events=a.get("events", []),
    )
    assert len(result["notifications"]) == len(result["events"]) >= 6, (
        "missing A2A receipt"
    )
    assert all(
        verify(w) == o["id"] for w in result["notifications"] + result["receipts"]
    )
    assert all(
        w["req"]["id"] == x["eventId"]
        for w, x in zip(result["notifications"], result["events"])
    )
    result["stream"] = a.get("stream", [])
    assert len(result["stream"]) == len(result["wire"]) + len(result["receipts"]), (
        "missing live messages"
    )


def run(name, subset=None):
    assert name.isalnum()
    path = ROOT / "evidence" / "loop" / (name + ".json")
    output = dict(inputHash=hashlib.sha256(cases.read_bytes()).hexdigest(), cases=[])
    last = None
    for n, row in enumerate(json.loads(cases.read_text("utf8")), 1):
        if subset and n not in subset:
            continue
        # Keep ten synthetic classrooms within the provider's budget.
        # Spacing is outside the measured end-user interaction.
        if last is not None:
            time.sleep(max(0, 12 - (time.monotonic() - last)))
        last = time.monotonic()
        r = dict(n=n, ask=row[0])
        try:
            exercise(row, r)
        except Exception as exc:
            r["fail"] = [type(exc).__name__]
            if isinstance(exc, AssertionError):
                r["error"] = str(exc)[:140]
        print(
            n,
            r.get("phase"),
            r.get("widths"),
            r.get("acceptSeconds"),
            r.get("fail"),
            r.get("error", ""),
            flush=True,
        )
        output["cases"].append(r)
        path.write_text(json.dumps(output, ensure_ascii=False, indent=2), "utf8")
    good = [r for r in output["cases"] if r.get("phase") == "paid" and not r["fail"]]
    print(
        len(good),
        "settled",
        sum(len(r["widths"]) for r in good) / len(good) if good else None,
        "rounds",
    )
    return len(good) == len(output["cases"])


if __name__ == "__main__":
    sys.exit(0 if run(sys.argv[1], list(map(int, sys.argv[2:]))) else 1)
