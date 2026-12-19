"""A2A 1.0 JSON-RPC subset. Each receiver owns durable tasks, preferences and idempotency."""

from __future__ import annotations

import copy
import datetime as dt
import json
import re
import sqlite3
import time
import uuid
from contextlib import closing, contextmanager
from pathlib import Path

from campus import name, default_policy, terms, screen, say, Refusal, same_task

VERSION = "1.0"
PENDING = "TASK_STATE_INPUT_REQUIRED"
REJECT = "TASK_STATE_REJECTED"
DONE = "TASK_STATE_COMPLETED"
CANCEL = "TASK_STATE_CANCELED"
ID = re.compile(r"[a-zA-Z0-9_.:\-]{1,96}")
NOTICES = {
    "gather": "帮忙人报告已在起点会合，还需抵达终点并签收。",
    "collect": "对方已报告取件，未垫付，积分仍冻结。",
    "arrive": "对方已到公共交接点，等待本人签收。",
    "receive": "签收回执已送达。",
    "rate": "已收到一份密封评价。",
    "dispute": "双方需要人工协助，积分暂停结算。",
    "refund": "退款回执已送达。",
    "release": "人工调解放款回执已送达。",
}


def uid():
    return str(uuid.uuid4())


def valid_id(x):
    return isinstance(x, str) and ID.fullmatch(x)


def stamp():
    return (
        dt.datetime.now(dt.timezone.utc)
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "Z")
    )


def dumps(x):
    return json.dumps(
        x, ensure_ascii=False, separators=(",", ":"), sort_keys=True, allow_nan=False
    )


def agent_card(base, i):
    return dict(
        name=f"{name(i)}的豚豚",
        description="虚构校园互助。可询问意向和改约，接单必须由双方主人确认。",
        version="1.0.0",
        supportedInterfaces=[
            dict(
                url=f"{base}/agents/{i}/rpc",
                protocolBinding="JSONRPC",
                protocolVersion=VERSION,
            )
        ],
        capabilities=dict(
            streaming=False, pushNotifications=False, extendedAgentCard=False
        ),
        securitySchemes={
            "sandbox": {
                "httpAuthSecurityScheme": dict(
                    scheme="bearer", description="仅限 T02 临时协商沙盒。"
                )
            }
        },
        securityRequirements=[dict(schemes=dict(sandbox={"list": []}))],
        defaultInputModes=["application/json"],
        defaultOutputModes=["application/json", "text/plain"],
        skills=[
            dict(
                id="campus.negotiation",
                name="校园互助协商",
                description="用一份任务卡询问校园互助意向，收到任务后可改约或取消。无支付或审批权。",
                tags=["campus", "negotiation", "t02"],
                examples=["询问 12:30 前能否带一份鸡腿饭到图书馆门口。"],
            ),
            dict(
                id="campus.meal",
                name="带饭协商",
                description="X-T02-Skill: campus.meal。SendMessage 的 offer / judge 双向任务。公开沙盒只接收文档中的虚构参数，无交易权限。",
                tags=["meal", "negotiation", "t02"],
            ),
            dict(
                id="campus.events",
                name="互助单事件回执",
                description="X-T02-Skill: campus.events。接收主人决定、托管及履约事实。仅回执，公开沙盒没有订单写权限。",
                tags=["receipt", "escrow", "t02"],
            ),
        ],
    )


class RPCError(Exception):
    def __init__(self, code, text):
        self.code = code
        super().__init__(text)


def check(b, msg="Invalid params", code=-32602):
    if not b:
        raise RPCError(code, msg)


def error(rid, code, text):
    return dict(jsonrpc="2.0", id=rid, error=dict(code=code, message=text))


def part(payload):
    return dict(data=payload, mediaType="application/json")


def trimmed(task, length, include=True):
    check(length is None or type(length) is int and length >= 0)
    t = task.copy()
    if length == 0:
        t.pop("history", None)
    elif length is not None:
        t["history"] = task["history"][-length:]
    if not include:
        t.pop("artifacts", None)
    return t


def select_plan(agent, from_id, old, data, policy, count, lab):
    check(type(data) is dict)
    act = data.get("action")
    check(isinstance(act, str))
    if lab:
        check(
            act in ("ask", "revise"),
            "The lab cannot approve, deliver or settle.",
            -32004,
        )
    if act in ("ask", "probe", "invite", "revise"):
        check(
            set(data) == {"action", "terms"}
            and (act in ("ask", "probe")) == (old is None)
        )
        t = terms(data["terms"])
        if old:
            check(old["metadata"]["flow"] == "ask")
            was_probe = old["history"][-2]["parts"][0]["data"]["action"] == "probe"
            check(was_probe == (act == "invite"), "Request the quoted option first.")
            if act == "invite":
                check(
                    t == old["history"][-1]["parts"][1]["data"]["proposal"],
                    "Quote changed",
                )
            prev = old["history"][0]["parts"][0]["data"]["terms"]
            check(
                same_task(t, prev),
                "New item requires a new task.",
            )
        result = screen(agent, t, policy, count)
        if result is None or (act == "invite" and result != t):
            return REJECT, "本次不方便，先问问其他同学吧。", dict(decision="decline")
        change = result != t
        tone = policy["tone"]
        if act == "probe":
            return (
                PENDING,
                say(
                    tone,
                    "我只比对了条件，还没打扰主人。",
                    "预筛完成。未提醒本人。",
                    "先给你一个参考！还没叫主人。",
                ),
                dict(
                    decision="counter" if change else "consider",
                    proposal=result,
                    notify=False,
                ),
            )
        text = say(
            tone,
            "我可以问问主人，等本人点头好吗？",
            "初筛通过，我先问主人。",
            "顺路有机会！等我问问主人。",
        )
        if change:
            changes = "、".join(
                f"{result[k]}" + (" 积分" if k == "fee" else "")
                for k in ("fee", "place", "time")
                if t[k] != result[k]
            )
            text = say(
                tone,
                f"换成{changes}，我再问问主人好吗？",
                f"建议改为{changes}，待主人确认。",
                f"试试{changes}吧！我去问主人。",
            )
        return (
            PENDING,
            text,
            dict(decision="counter" if change else "consider", proposal=result),
        )
    if act == "offer":
        check(
            agent == 0
            and from_id > 0
            and not old
            and set(data) == {"action", "terms", "quote"}
            and valid_id(data["quote"])
        )
        return (
            PENDING,
            "已收到对方本人的提议，我还要问自己的主人。",
            dict(decision="review", proposal=terms(data["terms"]), quote=data["quote"]),
        )
    if act in ("confirm", "ack"):
        check(
            old
            and set(data) == {"action", "terms", "quote"}
            and valid_id(data["quote"])
        )
        t = terms(data["terms"])
        first = old["history"][0]["parts"][0]["data"]
        check(old["metadata"]["flow"] == ("ask" if act == "confirm" else "offer"))
        check(same_task(first["terms"], t))
        if act == "ack":
            check(t == first["terms"] and data["quote"] == first["quote"])
        return (
            DONE,
            "双方已确认同一版条件。仅协商完成，交接还没结束。",
            dict(decision="agreed", proposal=t, quote=data["quote"]),
        )
    if act in NOTICES:
        check(
            old is None and set(data) == {"action", "quote"} and valid_id(data["quote"])
        )
        return DONE, NOTICES[act], dict(decision="ack", event=act, quote=data["quote"])
    raise RPCError(-32004, "Unsupported campus action")


class TaskStore:
    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(exist_ok=True, parents=True)
        with closing(sqlite3.connect(self.path)) as db:
            db.executescript("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS tasks(
               ns TEXT, id TEXT, ctx TEXT, changed REAL, task TEXT,
               PRIMARY KEY(ns,id));
            CREATE INDEX IF NOT EXISTS recent ON tasks(changed);
            CREATE TABLE IF NOT EXISTS inbox(ns TEXT, mid TEXT, payload TEXT, response TEXT, changed REAL,
               PRIMARY KEY(ns,mid));
            CREATE TABLE IF NOT EXISTS policies(ns TEXT PRIMARY KEY, policy TEXT, n INTEGER, changed REAL);
            CREATE TABLE IF NOT EXISTS consents(ns TEXT, tid TEXT, quote TEXT, agreed TEXT, changed REAL,
               PRIMARY KEY(ns,tid));
            """)

    @contextmanager
    def transaction(self):
        with closing(sqlite3.connect(self.path, timeout=4)) as db, db:
            db.execute("BEGIN IMMEDIATE")
            yield db

    def configure(self, ns, p, n):
        with self.transaction() as db:
            db.execute(
                "INSERT OR REPLACE INTO policies VALUES (?,?,?,?)",
                (ns, dumps(p), n, time.time()),
            )

    def clean(self):
        with self.transaction() as db:
            for table in ("tasks", "inbox", "policies", "consents"):
                db.execute(
                    "DELETE FROM " + table + " WHERE changed<?", (time.time() - 90000,)
                )
                db.execute(
                    "DELETE FROM " + table + " WHERE ns LIKE 'lab:%' AND changed<?",
                    (time.time() - 3600,),
                )

    def remember_offer(self, space, agent, m):
        """Only the private host's authenticated outbound channel can record a choice."""
        ns = f"{space}:0:{agent}"
        check(
            agent > 0
            and not space.startswith("lab:")
            and len(m.get("referenceTaskIds", [])) == 1
        )
        tid = m["referenceTaskIds"][0]
        payload = m["parts"][0]["data"]
        t = terms(payload["terms"])
        with self.transaction() as db:
            ask = self.lookup(db, ns, tid)
            check(
                ask["metadata"]["flow"] == "ask"
                and ask["status"]["state"] == PENDING
                and ask["contextId"] == m["contextId"]
                and valid_id(payload["quote"])
                and same_task(ask["history"][0]["parts"][0]["data"]["terms"], t)
            )
            db.execute(
                "INSERT OR REPLACE INTO consents VALUES (?,?,?,?,?)",
                (ns, tid, payload["quote"], dumps(t), time.time()),
            )

    def call(self, space, agent, sender, req, version=VERSION):
        lab = space.startswith("lab:")
        ns = f"{space}:{sender}:{agent}"
        rid = None
        try:
            check(
                type(req) is dict
                and req.get("jsonrpc") == "2.0"
                and type(req.get("id")) in (int, str)
                and isinstance(req.get("method"), str),
                "Invalid Request",
                -32600,
            )
            rid = req["id"]
            check(version == VERSION, "A2A-Version: 1.0 required", -32009)
            method = req["method"]
            p = req.get("params", {})
            check(isinstance(p, dict))
            check(
                method in ("SendMessage", "GetTask", "CancelTask", "ListTasks"),
                "Method not found",
                -32601,
            )
            with self.transaction() as db:
                if method == "SendMessage":
                    result = self.send(db, space, ns, agent, sender, p, lab)
                elif method == "ListTasks":
                    result = self.list_tasks(db, ns, p)
                else:
                    t = self.lookup(db, ns, p.get("id"))
                    if method == "CancelTask":
                        check(
                            t["status"]["state"] in (PENDING, CANCEL),
                            "Task not cancelable",
                            -32002,
                        )
                        if t["status"]["state"] != CANCEL:
                            t["status"] = dict(state=CANCEL, timestamp=stamp())
                            db.execute(
                                "DELETE FROM consents WHERE ns=? AND tid=?",
                                (ns, t["id"]),
                            )
                            self.save(db, ns, t)
                    result = trimmed(t, p.get("historyLength"))
            return dict(jsonrpc="2.0", id=rid, result=result)
        except RPCError as e:
            return error(rid, e.code, str(e))
        except (Refusal, ValueError, TypeError, KeyError, OverflowError):
            return error(rid, -32602, "Invalid campus request")

    @staticmethod
    def save(db, ns, t):
        db.execute(
            "INSERT OR REPLACE INTO tasks VALUES (?,?,?,?,?)",
            (ns, t["id"], t["contextId"], time.time(), dumps(t)),
        )

    @staticmethod
    def lookup(db, ns, task_id):
        check(valid_id(task_id))
        row = db.execute(
            "SELECT task FROM tasks WHERE ns=? AND id=?", (ns, task_id)
        ).fetchone()
        check(row, "Task not found", -32001)
        return json.loads(row[0])

    def list_tasks(self, db, ns, p):
        n = p.get("pageSize", 50) or 50
        check(type(n) is int and 1 <= n <= 100)
        token = p.get("pageToken") or "0"
        check(isinstance(token, str) and token.isdecimal() and len(token) < 9)
        start = int(token)
        rows = [
            json.loads(r[0])
            for r in db.execute(
                "SELECT task FROM tasks WHERE ns=? ORDER BY changed DESC", (ns,)
            )
        ]
        if p.get("contextId"):
            rows = [t for t in rows if t["contextId"] == p["contextId"]]
        if p.get("status"):
            rows = [t for t in rows if t["status"]["state"] == p["status"]]
        if p.get("statusTimestampAfter"):
            after = dt.datetime.fromisoformat(p["statusTimestampAfter"])
            rows = [
                t
                for t in rows
                if dt.datetime.fromisoformat(t["status"]["timestamp"]) > after
            ]
        page = [
            trimmed(t, p.get("historyLength", 0), p.get("includeArtifacts", False))
            for t in rows[start : start + n]
        ]
        return dict(
            tasks=page,
            nextPageToken=str(start + n) if start + n < len(rows) else "",
            pageSize=len(page),
            totalSize=len(rows),
        )

    def send(self, db, space, ns, agent, sender, p, lab):
        m = p.get("message")
        config = p.get("configuration", {})
        check(
            type(config) is dict
            and type(m) is dict
            and valid_id(m.get("messageId"))
            and m.get("role") == "ROLE_USER"
        )
        check(
            not config.get("taskPushNotificationConfig"),
            "Push notifications not supported",
            -32003,
        )
        check(
            not config.get("acceptedOutputModes")
            or "application/json" in config["acceptedOutputModes"],
            "JSON output required",
            -32005,
        )
        check(
            type(m.get("parts")) is list
            and len(m["parts"]) == 1
            and isinstance(m["parts"][0], dict)
        )
        one = m["parts"][0]
        check(
            set(one) <= {"data", "mediaType"}
            and one.get("mediaType", "application/json") == "application/json"
            and type(one.get("data")) is dict,
            "One structured Part required",
            -32005,
        )
        data = one["data"]
        payload = dumps(m)
        replay = db.execute(
            "SELECT payload,response FROM inbox WHERE ns=? AND mid=?",
            (ns, m["messageId"]),
        ).fetchone()
        if replay:
            check(replay[0] == payload, "Conflicting messageId")
            return dict(
                task=trimmed(json.loads(replay[1]), config.get("historyLength"))
            )
        if lab:
            check(
                db.execute("SELECT COUNT(*) FROM inbox WHERE ns=?", (ns,)).fetchone()[0]
                < 60,
                "Sandbox limit reached",
                -32004,
            )
        old = self.lookup(db, ns, m["taskId"]) if m.get("taskId") else None
        if old:
            check(old["status"]["state"] == PENDING, "Task has ended", -32004)
            check(
                not m.get("contextId") or m["contextId"] == old["contextId"],
                "Context mismatch",
            )
            check(len(old["history"]) < 32, "Negotiation too long", -32004)
        ctx = old["contextId"] if old else m.get("contextId") or uid()
        check(valid_id(ctx))
        row = db.execute(
            "SELECT policy,n FROM policies WHERE ns=?", (f"{space}:{agent}",)
        ).fetchone()
        policy, count = (
            (json.loads(row[0]), row[1])
            if row and not lab
            else (default_policy(agent), 0)
        )
        status, text, payload_out = select_plan(
            agent, sender, old, data, policy, count, lab
        )
        tid = old["id"] if old else uid()
        if data["action"] == "confirm":
            agreed = db.execute(
                "SELECT quote,agreed FROM consents WHERE ns=? AND tid=?", (ns, tid)
            ).fetchone()
            check(
                agreed == (data["quote"], dumps(payload_out["proposal"])),
                "Local approval does not match this proposal.",
                -32004,
            )
        if data["action"] in ("revise", "confirm"):
            db.execute("DELETE FROM consents WHERE ns=? AND tid=?", (ns, tid))
        incoming = dict(
            messageId=m["messageId"],
            role="ROLE_USER",
            contextId=ctx,
            taskId=tid,
            parts=[part(data)],
        )
        if data["action"] == "offer":
            refs = m.get("referenceTaskIds")
            check(type(refs) is list and len(refs) == 1 and valid_id(refs[0]))
            incoming["referenceTaskIds"] = refs
        reply = dict(
            messageId=uid(),
            contextId=ctx,
            taskId=tid,
            role="ROLE_AGENT",
            parts=[dict(text=text), part(payload_out)],
        )
        history = copy.copy(old["history"]) if old else []
        history.extend((incoming, reply))
        task = dict(
            id=tid,
            contextId=ctx,
            status=dict(state=status, timestamp=stamp(), message=reply),
            history=history,
            metadata=dict(
                flow=old["metadata"]["flow"]
                if old
                else ("ask" if data["action"] == "probe" else data["action"]),
                scope="lab" if lab else "demo",
            ),
        )
        if status == DONE:
            task["artifacts"] = [
                dict(
                    artifactId=uid(),
                    name="协商回执"
                    if data["action"] in ("confirm", "ack")
                    else "送达回执",
                    parts=[part(payload_out)],
                )
            ]
        self.save(db, ns, task)
        db.execute(
            "INSERT INTO inbox VALUES (?,?,?,?,?)",
            (ns, m["messageId"], payload, dumps(task), time.time()),
        )
        return dict(task=trimmed(task, config.get("historyLength")))
