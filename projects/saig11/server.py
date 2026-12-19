"""Four loopback agents and one serialized, in-memory lunch order."""

import json
import secrets
import sys
import threading
from copy import deepcopy
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from lunch import EMPTY, PEOPLE, eligible, parse, reply, validate

ROOT = Path(__file__).parent
ROLES = "ABCD"


def key():
    return secrets.token_hex(16)


def check(condition, message="这一步还不能操作，请核对身份与订单进度。"):
    if not condition:
        raise ValueError(message)


class Peer:
    def __init__(self, role):
        self.role = role
        self.profile = PEOPLE[role]

    def handle(self, msg):
        check(
            set(msg)
            == {"v", "id", "order", "rev", "type", "from", "to", "terms", "stars"}
        )
        check(
            (
                msg["type"] == "rate"
                and type(msg["stars"]) is int
                and 1 <= msg["stars"] <= 5
            )
            or (msg["type"] != "rate" and msg["stars"] is None)
        )
        check(
            all(
                isinstance(msg[k], str) and 0 < len(msg[k]) <= 64
                for k in ("id", "order", "from", "to", "type")
            )
        )
        check(msg["from"] != msg["to"] and "A" in (msg["from"], msg["to"]))
        if msg["type"] in ("offer", "decline", "arrive"):
            check(msg["to"] == "A")
        elif msg["type"] != "rate":
            check(msg["from"] == "A")
        check(
            msg["v"] == "1.0"
            and msg["to"] == self.role
            and msg["from"] in ROLES
            and len(msg["from"]) == 1
        )
        check(
            msg["type"]
            in (
                "ask",
                "offer",
                "decline",
                "reject",
                "confirm",
                "arrive",
                "receive",
                "rate",
                "cancel",
            )
        )
        check(type(msg["rev"]) is int and msg["rev"] > 0)
        validate(msg["terms"])
        result = "ack"
        if msg["type"] == "ask":
            check(msg["from"] == "A" and self.role != "A")
            result = eligible(self.profile, msg["terms"])
        return {"id": msg["id"], "agent": self.role, "result": result}


class Room:
    def __init__(self):
        self.lock = threading.RLock()
        self.tokens = {r: key() for r in ROLES}
        self.private = key()
        self.agents = {r: Peer(r) for r in ROLES}
        self.reset()

    def reset(self):
        self.order = key()[:12]
        self.rev = 0
        self.phase = "draft"
        self.card = EMPTY.copy()
        self.quote = None
        self.peer = ""
        self.invited = []
        self.decisions = {}
        self.ratings = {}
        self.points = {r: 100 for r in ROLES}
        self.events = []
        self.dialog = []
        self.wire = []
        self.ledger = []

    def talk(self, kind, sender, target, terms, stars=None):
        msg = {
            "v": "1.0",
            "id": key(),
            "order": self.order,
            "rev": self.rev + 1,
            "type": kind,
            "to": target,
            "terms": terms,
            "stars": stars,
        }
        msg["from"] = sender
        conn = HTTPConnection("127.0.0.1", self.port, timeout=2)
        try:
            conn.request(
                "POST",
                "/v1/inbox",
                json.dumps(msg).encode(),
                {
                    "Authorization": "Bearer " + self.private,
                    "Content-Type": "application/json",
                },
            )
            response = conn.getresponse()
            ack = json.load(response)
            check(
                response.status == 200
                and ack.get("id") == msg["id"]
                and ack.get("agent") == target,
                "豚豚没能确认消息，请重试。",
            )
            self.wire.append({"request": msg, "response": ack})
            return ack["result"]
        finally:
            conn.close()

    def view(self, r):
        owner = r == "A"
        involved = owner or r == self.peer
        allowed = involved or (
            r in self.invited and self.phase in ["asking", "offered"]
        )
        return deepcopy(
            {
                "order": self.order,
                "rev": self.rev,
                "role": r,
                "profile": PEOPLE[r],
                "people": PEOPLE,
                "phase": self.phase if allowed else "idle",
                "card": self.card if allowed else None,
                "quote": self.quote if involved else None,
                "peer": self.peer if involved else "",
                "points": self.points[r],
                "decisions": self.decisions if owner else {},
                "invited": self.invited if owner else [],
                "events": self.events
                if owner
                else [e for e in self.events if r in e["audience"]],
                "dialog": self.dialog if owner else [],
                "ratings": self.ratings if involved else {},
                "ledger": self.ledger if involved else [],
                "wire": [
                    x
                    for x in self.wire
                    if r in (x["request"]["from"], x["request"]["to"])
                    and (owner or allowed)
                ],
            }
        )

    def act(self, r, d):
        with self.lock:
            check(
                isinstance(d, dict)
                and d.get("order") == self.order
                and type(d.get("rev")) is int
                and d["rev"] == self.rev,
                "订单有更新，已经帮你刷新，请重新核对。",
            )
            op = d.get("op")
            check(isinstance(op, str))
            permitted = {
                "chat": {"text"},
                "search": {"terms"},
                "offer": {"fee"},
                "rate": {"stars"},
            }.get(op, set())
            check(set(d) - {"op", "rev", "order"} <= permitted, "请求有多余字段。")
            p = self.phase
            owner = r == "A"
            helper = self.peer == r
            name = PEOPLE[r]["name"]
            audience = [r]

            def event(line):
                self.events.append(
                    {
                        "actor": r,
                        "action": op,
                        "line": line,
                        "audience": audience,
                        "seq": self.rev + 1,
                    }
                )

            if op == "new":
                check(owner and p in ["done", "cancelled", "empty"])
                self.reset()
                return self.view(r)
            if op == "chat":
                check(owner and p == "draft" and isinstance(d.get("text"), str))
                self.card = parse(d["text"], self.card)
                message = reply(self.card)
                if self.card == EMPTY and any(
                    x in d["text"]
                    for x in (
                        "不需要",
                        "不用",
                        "取消",
                        "算了",
                        "别帮我",
                        "转述",
                        "举例",
                    )
                ):
                    message = "好，这条不会发出去。想带饭时再叫我。"
                self.dialog.append([d["text"], message])
            elif op == "search":
                check(owner and p == "draft")
                terms = d.get("terms", self.card)
                validate(terms)
                # No invitation is committed until all the local agents have replied.
                results = {}
                for role, agent in self.agents.items():
                    if role != "A":
                        screen = eligible(agent.profile, terms)
                        results[role] = (
                            screen
                            if screen in ("far", "offline")
                            else self.talk("ask", r, role, terms)
                        )
                self.card = terms
                self.decisions = results
                self.invited = [who for who, v in results.items() if v == "ask"]
                self.phase = "asking" if self.invited else "empty"
                audience += self.invited
                event(
                    f"问了 {len(self.invited)} 位顺路的同学，等他们自己决定。"
                    if self.invited
                    else "暂时没人符合条件。可以换个时间或地点，再发一单。"
                )
            elif op == "cancel":
                check(owner and p in ["draft", "asking", "offered"])
                for target in self.invited:
                    self.talk(op, r, target, self.card)
                self.phase = "cancelled"
                self.peer = ""
                self.quote = None
                self.invited = []
                event("这单已撤回，积分没动。")
            elif op in ["offer", "decline"]:
                check(p == "asking" and r in self.invited)
                if op == "decline":
                    self.talk(op, r, "A", self.card)
                    self.invited.remove(r)
                    self.phase = "asking" if self.invited else "empty"
                    event(name + " 这次不方便。")
                else:
                    terms = {**self.card, "fee": d.get("fee", self.card["fee"])}
                    validate(terms)
                    check(eligible(PEOPLE[r], terms) == "ask", "低于你设的最低积分。")
                    self.talk(op, r, "A", terms)
                    self.peer = r
                    self.quote = terms
                    self.phase = "offered"
                    event(
                        f"{name} 愿意带！{terms['time']} 前在{terms['place']}见，想要 {terms['fee']} 积分。等小禾确认。"
                    )
            elif op == "reject":
                check(owner and p == "offered")
                self.talk(op, r, self.peer, self.quote)
                self.invited.remove(self.peer)
                self.peer = ""
                self.quote = None
                self.phase = "asking" if self.invited else "empty"
                event("没接受这次报价，不会扣分。")
            elif op == "confirm":
                check(owner and p == "offered")
                self.talk(op, r, self.peer, self.quote)
                self.card = self.quote
                self.invited = [self.peer]
                self.phase = "agreed"
                audience.append(self.peer)
                event("双方都确认了。带饭同学到了再通知，收到餐后才结算。")
            elif op == "arrive":
                check(helper and p == "agreed")
                self.talk(op, r, "A", self.card)
                self.phase = "arrived"
                event(f"{name} 到{self.card['place']}啦。拿到餐再确认哦！")
            elif op == "receive":
                check(owner and p == "arrived")
                self.talk(op, r, self.peer, self.card)
                cost = self.card["fee"]
                self.points["A"] -= cost
                self.points[self.peer] += cost
                self.ledger.append(
                    {
                        "order": self.order,
                        "payer": "A",
                        "payee": self.peer,
                        "amount": cost,
                    }
                )
                self.phase = "paid"
                audience.append(self.peer)
                event(f"餐已收到，{cost} 积分已转给{PEOPLE[self.peer]['name']}。")
            elif op == "rate":
                check((owner or helper) and p == "paid" and r not in self.ratings)
                score = d.get("stars")
                check(type(score) is int and 1 <= score <= 5)
                self.talk(op, r, self.peer if owner else "A", self.card, score)
                self.ratings[r] = score
                if len(self.ratings) == 2:
                    self.phase = "done"
                audience = ["A", self.peer]
                event(name + f" 给了对方 {score} 星。")
            else:
                raise ValueError("没有这个操作。")
            self.rev += 1
            return self.view(r)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, status, obj, mime="application/json"):
        data = (
            obj
            if isinstance(obj, bytes)
            else json.dumps(obj, ensure_ascii=False).encode()
        )
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.end_headers()
        self.wfile.write(data)

    def route(self):
        room = self.server.room
        host = self.headers.get("Host")
        if (
            host not in (f"127.0.0.1:{room.port}", f"localhost:{room.port}")
            or self.headers.get("Origin", "http://" + host) != "http://" + host
        ):
            return self.send(403, {"error": "仅限本机演示"})
        path = urlsplit(self.path).path
        post = self.command == "POST"
        auth = self.headers.get("Authorization", "")
        if not post and path == "/":
            return self.send(200, (ROOT / "index.html").read_bytes(), "text/html")
        if not post and path == "/demo":
            return self.send(200, room.tokens)
        if post:
            length = int(self.headers.get("Content-Length", "0"))
            check(
                0 < length <= 4096
                and self.headers.get_content_type() == "application/json"
            )
            d = json.loads(self.rfile.read(length))
            check(isinstance(d, dict))
            if path == "/v1/inbox" and auth == "Bearer " + room.private:
                check(isinstance(d.get("to"), str) and d["to"] in room.agents)
                return self.send(200, room.agents[d["to"]].handle(d))
        role = next((r for r, t in room.tokens.items() if auth == "Bearer " + t), None)
        if not role:
            return self.send(403, {"error": "请重新进入演示。"})
        if not post and path == "/state":
            with room.lock:
                view = room.view(role)
            return self.send(200, view)
        if post and path == "/act":
            return self.send(200, room.act(role, d))
        self.send(404, {"error": "未找到"})

    def do_GET(self):
        try:
            self.route()
        except (ValueError, TypeError, KeyError) as e:
            self.send(409, {"error": str(e)[:100]})
        except OSError:
            self.send(503, {"error": "联络中断，请刷新后重试。"})

    do_POST = do_GET


def build(port=0):
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    srv.room = Room()
    srv.room.port = srv.server_port
    return srv


if __name__ == "__main__":
    import webbrowser

    srv = build(int(sys.argv[1]) if len(sys.argv) > 1 else 8811)
    url = f"http://127.0.0.1:{srv.server_port}/"
    print(url, flush=True)
    if "--open" in sys.argv:
        webbrowser.open(url)
    srv.serve_forever()
