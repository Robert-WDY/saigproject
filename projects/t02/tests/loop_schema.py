"""The T02 JSON profile narrows the A2A core for this sandbox. Validate with SDK and JSON Schema."""

from pathlib import Path
import json, sys, copy, importlib.metadata
from jsonschema import Draft202012Validator as Validator, FormatChecker
from a2a import types
from google.protobuf.json_format import ParseDict
from proof import verify
from meal_lab import post, base
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
OUT = ROOT / "evidence/loop"


def obj(*, extras=False, optional=(), **props):
    return {
        "type": "object",
        "properties": props,
        "required": [k for k in props if k not in optional],
        "additionalProperties": extras,
    }


def const(x):
    return {"const": x}


def choices(*v):
    return {"enum": list(v)}


def integer(lo, hi):
    return {"type": "integer", "minimum": lo, "maximum": hi}


def array(x):
    return {"type": "array", "minItems": 1, "items": x}


def ref(x):
    return {"$ref": "#/$defs/" + x}


def schema():
    text = {"type": "string", "minLength": 1}
    ident = dict(text, pattern=r"^[A-Za-z0-9_.:\-]{1,96}$")
    agent = obj(
        extras=True,
        name=text,
        description=text,
        version=text,
        supportedInterfaces=array(
            obj(
                extras=True,
                url=dict(text, format="uri"),
                protocolBinding=const("JSONRPC"),
                protocolVersion=const("1.0"),
            )
        ),
        capabilities=obj(
            extras=True, streaming=const(False), pushNotifications=const(False)
        ),
        skills=array(
            obj(extras=True, id=ident, name=text, description=text, tags=array(text))
        ),
        defaultInputModes=array(text),
        defaultOutputModes=array(text),
        securitySchemes={"type": "object"},
        securityRequirements=array({"type": "object"}),
    )
    msg = obj(
        extras=True,
        role=const("ROLE_AGENT"),
        messageId=ident,
        taskId=ident,
        contextId=ident,
        parts=array(
            {
                "oneOf": [
                    obj(text=text, extras=True),
                    obj(
                        mediaType=const("application/json"),
                        data={"type": "object"},
                        extras=True,
                    ),
                ]
            }
        ),
    )
    task = obj(
        extras=True,
        id=ident,
        contextId=ident,
        status=obj(
            extras=True,
            state=choices("TASK_STATE_INPUT_REQUIRED", "TASK_STATE_COMPLETED"),
            timestamp=dict(text, format="date-time"),
            message=msg,
        ),
    )
    shared = dict(
        contextId=ident, eventId=ident, peer=integer(1, 21), at=integer(0, 4102444799)
    )
    agentbase = dict(
        type=const("NegotiationMessage"), contextId=ident, scope=const("proposal")
    )
    priced = dict(eta=integer(1, 90), fee=integer(0, 15))
    human = dict(type=const("NegotiationMessage"), **shared)
    negotiation = dict(
        oneOf=[
            obj(
                **agentbase,
                **priced,
                action=const("offer"),
                actor=const("helperAgent"),
                cost=integer(0, 80),
                use=choices("原菜", "替代"),
            ),
            obj(
                **agentbase,
                **priced,
                action=const("counter"),
                actor=const("requesterAgent"),
            ),
            obj(
                **agentbase,
                action=const("reject"),
                actor=choices("helperAgent", "requesterAgent"),
            ),
            obj(
                **human,
                actor=const("helper"),
                action=choices("accept", "reject"),
                scope=const("proposal"),
            ),
            obj(
                **human,
                actor=const("owner"),
                action=const("accept"),
                scope=const("contract"),
            ),
            obj(
                **human,
                actor=const("owner"),
                action=const("reject"),
                scope=const("proposal"),
            ),
        ]
    )
    points = integer(0, 1000000)
    ledger = obj(
        **shared,
        type=const("EscrowEvent"),
        actor=const("ledger"),
        action=const("escrow"),
        kind=choices("lock", "adjust", "dispute", "split", "refund", "release"),
        unit=const("POINT_0.01"),
        entryId=ident,
        amount=integer(1, 1000000),
        held=points,
        returned=points,
        paid=points,
    )
    pg = dict(**shared, type=const("ProgressEvent"), action=const("progress"))
    progress = dict(
        oneOf=[
            obj(
                **pg,
                actor=const("helper"),
                stage=choices(
                    "purchased",
                    "collected",
                    "near",
                    "delivered",
                    "sealedReview",
                    "hint",
                ),
            ),
            obj(
                **pg,
                actor=const("owner"),
                stage=choices("sealedReview", "locate", "found"),
            ),
        ]
    )
    defs = dict(
        AgentCard=agent,
        Task=task,
        NegotiationMessage=negotiation,
        EscrowEvent=ledger,
        ProgressEvent=progress,
    )
    return {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "$id": base + "schema.json",
        "title": "T02 • A2A 1.0 校园互助应用约束",
        "description": "仅覆盖 campus.meal 和 campus.events 实际使用的子集。金额恒等式、阶段权限和时效另由服务端验证。",
        "$defs": defs,
        "oneOf": [ref(k) for k in defs],
    }


def sample(action):
    msgId = "example-1"
    brief = dict(
        dish="鸡腿饭",
        shop="一食堂",
        avoid="不辣",
        backup="不替换",
        menu=dict(dish=14, backup=0),
        mode="楼下自取",
        area="东区",
        minutes=30,
        offer=3,
    )
    data = (
        dict(action="offer", brief=brief, history=[])
        if action == "meal"
        else dict(
            type="EscrowEvent",
            contextId="sandbox-1",
            eventId="demo-event-1",
            peer=2,
            at=1797622800,
            actor="ledger",
            action="escrow",
            kind="split",
            entryId="sandbox-1:4",
            unit="POINT_0.01",
            amount=1700,
            held=0,
            returned=200,
            paid=1500,
        )
    )
    return dict(
        jsonrpc="2.0",
        method="SendMessage",
        id=msgId,
        params=dict(
            message=dict(
                role="ROLE_USER",
                messageId=msgId,
                contextId="sandbox-1",
                parts=[dict(mediaType="application/json", data=data)],
            )
        ),
    )


def save(p, data):
    p.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", "utf8")


def build():
    doc = schema()
    Validator.check_schema(doc)
    save(WEB / "schema.json", doc)
    for k in ["meal", "events"]:
        save(WEB / (k + "-request.json"), sample(k))


def check(stem):
    doc = json.loads((WEB / "schema.json").read_text("utf8"))
    assert doc == schema()
    Validator.check_schema(doc)
    schemas = {
        k: Validator(dict(doc, oneOf=[ref(k)]), format_checker=FormatChecker())
        for k in doc["$defs"]
    }
    stats = {k: 0 for k in schemas}

    def valid(k, v):
        schemas[k].validate(v)
        stats[k] += 1

    result = dict(
        sdk=importlib.metadata.version("a2a-sdk"),
        input=stem,
        validations=stats,
        actions={},
        escrow={},
        lab=[],
    )

    def wire(w):
        verify(w)
        task = w["res"]["result"]["task"]
        valid("Task", task)
        data = task["status"]["message"]["parts"][1]["data"]
        event = data.get("negotiation")
        if data["action"] == "ack":
            event = w["req"]["params"]["message"]["parts"][0]["data"]
            assert data["eventId"] == event["eventId"]
        if event:
            valid(event["type"], event)
            bucket = "escrow" if event["type"] == "EscrowEvent" else "actions"
            k = event.get("kind", event["action"])
            result[bucket][k] = result[bucket].get(k, 0) + 1

    for i in range(22):
        with urlopen(
            base + f"agents/{i}/.well-known/agent-card.json", timeout=10
        ) as handle:
            c = json.load(handle)
        ParseDict(c, types.AgentCard(), ignore_unknown_fields=False)
        valid("AgentCard", c)
        assert "campus.events" in {s["id"] for s in c["skills"]}
    for o in json.loads((OUT / (stem + ".json")).read_text("utf8"))["cases"]:
        if not o.get("fail"):
            assert len(o["notifications"]) == len(o["events"]) > 0
        for name in ("wire", "receipts", "notifications"):
            for w in o.get(name, []):
                wire(w)
    # Distinguish paths in the ten-order run from separate, named regressions.
    result["primary"] = {
        "actions": dict(result["actions"]),
        "escrow": dict(result["escrow"]),
        "tasks": stats["Task"],
    }
    result["supplements"] = {}
    for label in (
        "incompatible",
        "timer-refund",
        "timer-freeze",
        "timer-standard",
        "route-second",
        "route-unattended",
        "seen1",
        "find0",
        "find1",
        "duty-cloud",
        "mix-replay",
        "seen-replay",
        "fresh-diner",
        "fresh-helper",
        "fresh-shy",
        "fresh-package",
        "fresh-decline",
        "live-window",
    ):
        p = OUT / (label + ".json")
        if not p.is_file():
            continue
        obj = json.loads(p.read_text("utf8"))
        count = stats["Task"]
        for row in obj if isinstance(obj, list) else obj.get("rows", [obj]):
            for name in ("wire", "receipts", "notifications"):
                for w in row.get(name, []):
                    wire(w)
        result["supplements"][label] = stats["Task"] - count
    for event in json.loads((OUT / "relay.json").read_text("utf8"))["events"]:
        schemas[event["type"]].validate(event)
    # The same files that are sent by curl in the guide.
    auth = {
        "Authorization": "Bearer " + post("api/lab", {})["token"],
        "A2A-Version": "1.0",
    }
    for skill in ("meal", "events"):
        request = json.loads((WEB / (skill + "-request.json")).read_text("utf8"))
        assert request == sample(skill)
        hdr = {**auth, "X-T02-Skill": "campus." + skill}
        res = post("agents/2/rpc", request, hdr)
        assert not res.get("error"), res.get("error")
        w = dict(req=request, res=res)
        wire(w)
        assert res == post("agents/2/rpc", request, hdr)
        result["lab"].append(w)
        invalid = copy.deepcopy(request)
        invalid["params"]["message"]["parts"][0]["data"]["extra"] = "not permitted"
        err = post("agents/2/rpc", invalid, hdr)
        assert err.get("error", {}).get("code") == -32602
    print(stats, result["actions"], result["escrow"])
    assert {"offer", "reject", "counter", "accept"} <= set(result["actions"])
    save(OUT / "schema-check.json", result)


if __name__ == "__main__":
    if sys.argv[1] == "build":
        build()
    else:
        check(sys.argv[1])
