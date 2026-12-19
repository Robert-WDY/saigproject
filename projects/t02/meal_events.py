"""Read-only A2A notifications. The ledger and approvals commit before network I/O."""

from __future__ import annotations
import datetime as dt
import hashlib
import uuid
from protocol import valid_id, error, uid, dumps


def proposal(action, context, data, helper):
    verb = {
        "pass": "reject",
        "decline": "reject",
        "offer": "offer",
        "counter": "counter",
    }.get(action)
    if not verb:
        return None
    item = dict(
        type="NegotiationMessage",
        contextId=context,
        action=verb,
        scope="proposal",
        actor="helperAgent" if helper else "requesterAgent",
    )
    if verb in ("offer", "counter"):
        item.update(fee=data["fee"], eta=data["eta"])
    if verb == "offer":
        item.update(cost=data["cost"], use=data["use"])
    return item


def add(o, peer, at, event):
    if not peer or not o.get("id"):
        return
    event.update(eventId=uid(), contextId=o["id"], peer=peer, at=at)
    o.setdefault("events", []).append(event)


def decision(o, peer, actor, action, at):
    add(
        o,
        peer,
        at,
        dict(
            type="NegotiationMessage",
            action=action,
            actor=actor,
            scope="contract" if action == "accept" and actor == "owner" else "proposal",
        ),
    )


def progress(o, actor, stage, at):
    if o.get("agreed"):
        prepare(o)
        add(
            o,
            o["peer"],
            at,
            dict(type="ProgressEvent", action="progress", actor=actor, stage=stage),
        )


def prepare(o):
    """Derive snapshots from debit/credit lines, including a two-credit partial refund."""
    if not o.get("agreed") or not o.get("peer"):
        return
    done = o.get("projected", 0)
    held = 0
    for j, row in enumerate(o.get("journal", []), 1):
        lines = row["lines"]
        held += sum(
            a["credit"] - a["debit"]
            for a in lines
            if a["account"] in ("escrow", "dispute")
        )
        if done >= j:
            continue
        if not row.get("legacy"):
            values = {a["account"]: a["credit"] for a in lines}
            add(
                o,
                o["peer"],
                row["at"],
                dict(
                    type="EscrowEvent",
                    action="escrow",
                    actor="ledger",
                    kind=row["kind"],
                    entryId=row["id"],
                    unit="POINT_0.01",
                    amount=lines[0]["debit"],
                    held=held,
                    returned=values.get("owner", 0),
                    paid=values.get("helper", 0),
                ),
            )
        o["projected"] = j


def sides(event):
    return (event["peer"], 0) if event["actor"] == "helper" else (0, event["peer"])


def integer(x):
    return type(x) is int and 0 <= x <= 1000000


def valid(event):
    base = set("type eventId action actor contextId peer at".split())
    if not (
        type(event) is dict
        and base <= set(event)
        and type(event["at"]) is int
        and 0 <= event["at"] < 4102444800
        and valid_id(event["eventId"])
        and valid_id(event["contextId"])
        and type(event["peer"]) is int
        and 1 <= event["peer"] <= 21
    ):
        return False
    actor = event["actor"]
    if event["type"] == "NegotiationMessage":
        return (
            set(event) == base | {"scope"}
            and actor in ("helper", "owner")
            and event["action"] in ("accept", "reject")
            and event["scope"]
            == (
                "contract"
                if actor == "owner" and event["action"] == "accept"
                else "proposal"
            )
        )
    if event["type"] == "ProgressEvent":
        return (
            set(event) == base | {"stage"}
            and event["action"] == "progress"
            and actor in ("helper", "owner")
            and (
                event["stage"] == "sealedReview"
                or (actor == "owner" and event["stage"] in ("locate", "found"))
                or (
                    actor == "helper"
                    and event["stage"]
                    in ("purchased", "collected", "near", "delivered", "hint")
                )
            )
        )
    if event["type"] != "EscrowEvent" or set(event) != base | set(
        "kind entryId unit amount held returned paid".split()
    ):
        return False
    v = event
    if (
        actor != "ledger"
        or v["action"] != "escrow"
        or v["unit"] != "POINT_0.01"
        or not valid_id(v["entryId"])
        or not all(integer(v[k]) for k in ("amount", "held", "returned", "paid"))
        or not v["amount"]
    ):
        return False
    n, b, r, p = v["amount"], v["held"], v["returned"], v["paid"]
    return {
        "lock": n == b and not r + p,
        "adjust": b > 0 and n == r and not p,
        "dispute": n == b and not r + p,
        "refund": not b + p and r == n,
        "release": not b + r and p == n,
        "split": not b and r > 0 and p > 0 and r + p == n,
    }.get(v["kind"], False)


def ack(req, dest, sender):
    """Independent stateless receipt on the recipient host. Never execute the supplied fact."""
    try:
        if not (
            req["jsonrpc"] == "2.0"
            and req["method"] == "SendMessage"
            and valid_id(req["id"])
        ):
            raise ValueError()
        m = req["params"]["message"]
        if not (
            m["role"] == "ROLE_USER"
            and "taskId" not in m
            and len(m["parts"]) == 1
            and valid_id(m["messageId"])
        ):
            raise ValueError()
        v = m["parts"][0]["data"]
        if not (
            valid(v) and sides(v) == (sender, dest) and v["contextId"] == m["contextId"]
        ):
            raise ValueError()
        digest = hashlib.sha256(dumps(v).encode()).hexdigest()
        task = str(uuid.uuid5(uuid.NAMESPACE_URL, "urn:t02:ack:" + digest))
        msg = dict(
            messageId=str(uuid.uuid5(uuid.NAMESPACE_URL, "urn:t02:message:" + digest)),
            role="ROLE_AGENT",
            taskId=task,
            contextId=m["contextId"],
            parts=[
                dict(text="已收到事件，仅作记录。"),
                dict(
                    mediaType="application/json",
                    data=dict(action="ack", eventId=v["eventId"], digest=digest),
                ),
            ],
        )
        stamp = (
            dt.datetime.fromtimestamp(v["at"], dt.timezone.utc)
            .isoformat()
            .replace("+00:00", "Z")
        )
        return dict(
            id=req["id"],
            jsonrpc="2.0",
            result=dict(
                task=dict(
                    id=task,
                    contextId=m["contextId"],
                    status=dict(
                        state="TASK_STATE_COMPLETED", timestamp=stamp, message=msg
                    ),
                )
            ),
        )
    except (
        AssertionError,
        AttributeError,
        ValueError,
        TypeError,
        IndexError,
        KeyError,
    ):
        return error(
            req.get("id") if isinstance(req, dict) else None,
            -32602,
            "Invalid room event",
        )


def send(o, cluster, t):
    from peers import message

    replies = o.setdefault("notifications", [])
    for v in o.get("events", [])[len(replies) :]:
        sender, dest = sides(v)
        job = message(sender, dest, v["contextId"], v)
        req = job["req"]
        req["id"] = req["params"]["message"]["messageId"] = v["eventId"]
        try:
            w = cluster.emit_event("meal:event:" + v["contextId"], job)
            expected = ack(req, dest, sender)
            if "error" in expected or w["res"] != expected:
                raise ValueError()
            replies.append(w)
            o.pop("attempts", None)
        except Exception:
            # Status messages are retried in order with the same ID, never the underlying transaction.
            o["attempts"] = o.get("attempts", 0) + 1
            o["retryAt"] = (
                t + min(60, 2 ** min(o["attempts"], 6)) if o["attempts"] < 5 else 0
            )
            return
    o.pop("retryAt", None)
