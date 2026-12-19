"""Frozen synthetic owner inputs. Only send the utterance to the product."""

from pathlib import Path
import json, time, sys, hashlib
from meal_retest import Client
from proof import verify

root = Path(__file__).resolve().parents[1]
spec = Path(__file__).with_name("judge_cases.json")


def run(row, result):
    text, shop, components, cost, address, minutes, budget, fee, avoid, mode = row
    a, b = Client(), Client()
    cfg = a.go("new")["settings"]
    t0 = time.monotonic()
    a.go("talk", text=text)
    o = a.wait()
    t = o.get("terms", {})
    q = o.get("quote", {})
    w = o.get("wire", [])
    addr = a.v["address"].replace(" · ", "").replace(" ", "")
    widths = list(map(len, o.get("rounds", [])))
    result.update(
        elapsed=round(time.monotonic() - t0, 1),
        address=addr,
        terms=t,
        quote=q,
        phase=o["phase"],
        widths=widths,
        wire=w,
        receipts=o.get("receipts", []),
        reason=o["log"][-1]["text"],
    )
    checks = dict(
        offer=o["phase"] == "offer",
        shop=t.get("shop") == shop,
        items=all(k in q.get("item", "") for k in components.split("+")),
        cost=q.get("cost") == cost,
        address=addr == address,
        time=t.get("minutes") == minutes and q.get("eta", 999) <= minutes,
        meal=t.get("budget") == budget,
        fee=t.get("tip") == fee and q.get("fee", 999) <= fee,
        avoid=avoid in t.get("avoid", "") and "不辣" in t.get("avoid", ""),
        mode=t.get("mode") == mode,
        backup=t.get("backup") == "不替换",
        dispatch=0 < len(widths) <= 3 and max(widths) <= 3,
        wire=len({verify(x) for x in w}) == 1
        and {bool(x["dest"]) for x in w} == {True, False},
        unpaid=o["held"] == 0 and a.v["balance"] == 10000,
    )
    result["fail"] = [k for k, v in checks.items() if not v]
    if not result["fail"]:
        h = b.join(a.go("ticket")["ticket"])
        assert not h.get("settings")
        b.go("yes")
        a.go("state")
        result["acceptSeconds"] = round(time.monotonic() - t0, 1)
        a.go(
            "agree",
            lock=(budget + q["fee"]) * 100,
            version=o["id"],
            share=cfg["privacy"],
            mode=mode,
        )
        b.go("state")
        b.go("empty")
        end = a.go("state")
        assert end["balance"] == 10000 and end["order"]["held"] == 0
        result.update(
            accepted=True, refunded=True, receipts=end["order"].get("receipts", [])
        )


if __name__ == "__main__":
    stage = sys.argv[1]
    assert stage.isalnum()
    dest = root / "evidence" / "judge" / stage
    dest.mkdir(parents=True, exist_ok=True)
    ids = list(map(int, sys.argv[2:])) or list(range(1, 11))
    for i in ids:
        row = json.loads(spec.read_text("utf8"))["cases"][i - 1]
        result = dict(
            id=i,
            text=row[0],
            spec=hashlib.sha256(spec.read_bytes()).hexdigest(),
            accepted=False,
        )
        try:
            run(row, result)
        except Exception as e:
            result["error"] = type(e).__name__ + (
                " " + str(e)[:134] if isinstance(e, AssertionError) else ""
            )
        print(
            i,
            result.get("error"),
            result.get("fail"),
            result.get("address"),
            result.get("elapsed"),
            result.get("accepted"),
            flush=True,
        )
        (dest / f"{i:02}.json").write_text(
            json.dumps(result, ensure_ascii=False, indent=2), "utf8"
        )
        time.sleep(1.5)
