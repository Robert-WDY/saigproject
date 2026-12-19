"""Read-only cross-checks with the SDK schema and the independently implemented #14 engine."""

from __future__ import annotations
from pathlib import Path
import importlib.metadata, sys, json, subprocess
from a2a import types
from google.protobuf.json_format import ParseDict

HERE = Path(__file__).resolve().parents[1]
E = HERE / "evidence"
sys.path.insert(0, str(HERE))
import credit


def earlier_engine():
    script = HERE.parent / "saig14/src/engine.js"
    if not script.is_file():
        return {"compared": False, "reason": "Optional legacy engine unavailable"}
    node = """const x=require(process.argv[1]),r=x.generate(),cases=x.detect(r),h=x.held(cases,[]);
    const ref=Date.UTC(2026,11,18,12,20)/60000 + 14400;
    const sorted=r.slice().sort((a,b)=>a.id.localeCompare(b.id)).map(({id,minute,state,people,stars})=>({id,minute:minute-ref,state,people,stars}));
    const users=x.names.map((_,i)=>{const v=x.credit(r,i,h);return {done:v.done,total:v.total,broken:v.broken,stars:v.sum,count:v.count,score:Number(v.score),held:v.frozen}});
    console.log(JSON.stringify({sorted,held:Array.from(h).sort(),users}));"""
    ref = json.loads(subprocess.check_output(["node", "-e", node, str(script)]))
    rows = credit.baseline()
    assert ref["sorted"] == rows
    data = credit.summary({"history": [], "released": []})
    ids = sorted({i for a in data["alerts"] for i in a["ids"]})
    assert ids == ref["held"]
    for i, u in enumerate(ref["users"]):
        assert {k: data["agents"][str(i)][k] for k in u} == u, (
            i,
            u,
            data["agents"][str(i)],
        )
    return dict(
        compared=True,
        orders=len(rows),
        baseline="saig14/src/engine.js",
        aligned="id, participants, relative time, state, stars; all initial credit metrics except presentation of ratios",
        profiles=len(ref["users"]),
        held=ids,
    )


def verify(transfer):
    req = transfer.get("req") or transfer["request"]
    res = transfer.get("res") or transfer["response"]
    assert (
        req["id"] == res["id"]
        and req["jsonrpc"] == res["jsonrpc"] == "2.0"
        and "error" not in res
    )
    rpctype = getattr(types, req["method"] + "Request")
    ParseDict(req["params"], rpctype(), ignore_unknown_fields=False)
    result = types.SendMessageResponse if req["method"] == "SendMessage" else types.Task
    ParseDict(res["result"], result(), ignore_unknown_fields=False)
    if req["method"] == "SendMessage":
        t = res["result"]["task"]
        msg = req["params"]["message"]
        assert (
            t["contextId"] == msg["contextId"]
            and t["status"]["message"]["taskId"] == t["id"]
        )
        if "taskId" in msg:
            assert msg["taskId"] == t["id"]
        return t["contextId"]
    return res["result"]["contextId"]


def main():
    report = {
        "credit": earlier_engine(),
        "sdk": importlib.metadata.version("a2a-sdk"),
        "streams": {},
    }
    for scope in ("local", "cloud"):
        capture = json.loads((E / scope / "order-wire.json").read_text("utf8"))
        x = json.loads((E / ("roleplay-" + scope + ".json")).read_text("utf8"))
        groups = {
            "order": capture["wire"],
            "pickup": x["success"]["protocol"],
            "refund": x["notReady"]["protocol"],
        }
        if (E / scope / "delegated-wire.json").is_file():
            groups["delegated"] = json.loads(
                (E / scope / "delegated-wire.json").read_text("utf8")
            )["wire"]
        if scope == "cloud" and (E / "live-actors-cloud.json").is_file():
            groups["live-actors"] = json.loads(
                (E / "live-actors-cloud.json").read_text("utf8")
            )["wire"]
        for label, stream in groups.items():
            contexts = {verify(w) for w in stream}
            assert len(contexts) == 1
            if label == "order":
                assert contexts == {capture["id"]}
            report["streams"][scope + "-" + label] = {
                "pairs": len(stream),
                "sameContext": True,
                "actions": [w["purpose"] for w in stream],
            }
    print(
        "OK",
        report["credit"].get("orders", "legacy comparison skipped"),
        report["credit"].get("profiles", ""),
        {k: v["pairs"] for k, v in report["streams"].items()},
    )
    (E / "crosscheck.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), "utf8"
    )


if __name__ == "__main__":
    main()
