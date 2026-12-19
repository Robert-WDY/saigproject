"""SQLite snapshots with per-room serialization, hashed role capabilities and a durable outbox."""

from __future__ import annotations
from contextlib import closing, contextmanager
from collections import defaultdict, deque
import hashlib
import json
import secrets
import sqlite3
import threading
import time

import orders
import credit
from campus import NAMES, require
from protocol import dumps

ROOM_TTL = 86400
HOST = -2


def capability():
    return secrets.token_urlsafe(30)


def key(token):
    return hashlib.sha256(token.encode("utf8")).hexdigest()


class Limiter:
    def __init__(self):
        self.bins = defaultdict(deque)
        self.lock = threading.Lock()

    def take(self, id, n, period=60):
        now = time.monotonic()
        with self.lock:
            if len(self.bins) > 2500:
                for k in list(self.bins):
                    if not self.bins[k] or self.bins[k][-1] <= now - 3600:
                        del self.bins[k]
                require(len(self.bins) < 4000, "演示有点忙，请稍等。", 429)
            q = self.bins[id]
            while q and q[0] <= now - period:
                q.popleft()
            require(len(q) < n, "操作太密，请稍等再试。", 429)
            q.append(now)


def next_wakeup(s):
    o = s["order"]
    due = [float(j["next"]) for j in o["jobs"]]
    if o["phase"] in ("asking", "empty"):
        due.append(o["until"])
    if o["phase"] == "sealing":
        due.append(o["sealUntil"])
    due.extend(m["until"] for m in s["chats"] if "pending" in m["actions"].values())
    return min(due) if due else None


class Desk:
    def __init__(self, dbfile, cluster, model=None, ttl=600, clock=time.time):
        self.file = dbfile
        self.cluster = cluster
        self.model = model
        self.ttl = ttl
        self.clock = clock
        self.stripes = [threading.Lock() for _ in range(163)]
        self.limits = Limiter()
        with closing(sqlite3.connect(self.file)) as db:
            db.executescript("""
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, rev INTEGER, touched REAL, due REAL, body TEXT);
                CREATE INDEX IF NOT EXISTS timer ON rooms(due);
                CREATE TABLE IF NOT EXISTS access(hash TEXT PRIMARY KEY, room TEXT REFERENCES rooms(id) ON DELETE CASCADE,actor INTEGER, mode TEXT, expires REAL);
                CREATE INDEX IF NOT EXISTS byroom ON access(room,actor);
                CREATE TABLE IF NOT EXISTS labs(hash TEXT PRIMARY KEY,expires REAL);
            """)

    @contextmanager
    def db(self):
        with closing(sqlite3.connect(self.file, timeout=6)) as db, db:
            db.execute("PRAGMA foreign_keys=ON")
            yield db

    def stripe(self, room):
        return self.stripes[int(room[:8], 16) % len(self.stripes)]

    @staticmethod
    def issue(db, room, actor, mode, expires=0):
        token = capability()
        db.execute(
            "INSERT INTO access VALUES(?,?,?,?,?)",
            (key(token), room, actor, mode, expires),
        )
        return token

    def create(self):
        now = self.clock()
        state = orders.initial(now, self.ttl)
        room = state["space"]
        with self.db() as db:
            db.execute("BEGIN IMMEDIATE")
            require(
                db.execute("SELECT COUNT(*) FROM rooms").fetchone()[0] < 900,
                "演示房间已满，请稍后再开一场。",
                503,
            )
            db.execute(
                "INSERT INTO rooms VALUES(?,?,?,?,?)",
                (room, 0, now, None, dumps(state)),
            )
            return dict(
                token=self.issue(db, room, 0, "owner"),
                host=self.issue(db, room, HOST, "host"),
            )

    def auth(self, token, allow_ticket=False):
        require(type(token) is str and len(token) == 40, "请使用本场的专属入口。", 401)
        with self.db() as db:
            r = db.execute(
                "SELECT room,actor,mode,expires FROM access WHERE hash=?", (key(token),)
            ).fetchone()
        require(
            r
            and (r[3] == 0 or r[3] > self.clock())
            and (allow_ticket or r[2] != "ticket"),
            "入口已过期或被使用。",
            401,
        )
        return r[:3]

    def relatives(self, room):
        with self.db() as db:
            return [
                r[0]
                for r in db.execute(
                    "SELECT actor FROM access WHERE room=? AND mode='phone'", (room,)
                )
            ]

    def grant(self, host, actor, mode):
        room, i, scope = self.auth(host)
        require(
            scope == "host"
            and i == HOST
            and type(actor) is int
            and actor in (-1, *range(1, len(NAMES)))
            and mode in ("demo", "ticket", "revoke"),
            "只有演示发起设备可以邀请。",
            403,
        )
        with self.stripe(room), self.db() as db:
            db.execute("BEGIN IMMEDIATE")
            old = db.execute(
                "SELECT mode FROM access WHERE room=? AND actor=?", (room, actor)
            ).fetchone()
            require(
                not old or old[0] != "phone",
                "这位同学正由另一台设备操作，演示台不能代替本人。",
                403,
            )
            db.execute("DELETE FROM access WHERE room=? AND actor=?", (room, actor))
            if mode == "revoke":
                return dict(revoked=True)
            return dict(
                token=self.issue(
                    db, room, actor, mode, self.clock() + 300 if mode == "ticket" else 0
                )
            )

    def join(self, ticket):
        room, i, mode = self.auth(ticket, True)
        require(mode == "ticket", "这不是有效的邀请。", 403)
        with self.stripe(room), self.db() as db:
            db.execute("BEGIN IMMEDIATE")
            changed = db.execute(
                "DELETE FROM access WHERE hash=? AND mode='ticket' AND expires>?",
                (key(ticket), self.clock()),
            ).rowcount
            require(changed == 1, "该码已经用过，请重新邀请。", 401)
            device = self.issue(db, room, i, "phone")
            self.bump(db, room)
            return dict(token=device, actor=i)

    def bump(self, db, room):
        # Also invalidate stale forms after control moves between devices.
        s = json.loads(
            db.execute("SELECT body FROM rooms WHERE id=?", (room,)).fetchone()[0]
        )
        s["rev"] += 1
        db.execute(
            "UPDATE rooms SET rev=?,body=?,touched=? WHERE id=?",
            (s["rev"], dumps(s), self.clock(), room),
        )

    def leave(self, token):
        room, i, mode = self.auth(token)
        require(mode == "phone", "仅受邀设备可退出。", 403)
        with self.stripe(room), self.db() as db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("DELETE FROM access WHERE hash=?", (key(token),))
            self.bump(db, room)
        return {"left": True}

    def lab(self):
        token = capability()
        with self.db() as db:
            db.execute(
                "INSERT INTO labs VALUES(?,?)", (key(token), self.clock() + 1800)
            )
        return dict(token=token, expiresIn=1800)

    def sandbox(self, token):
        require(type(token) is str and len(token) == 40, "需提供试接令牌。", 401)
        with self.db() as db:
            ok = db.execute(
                "SELECT 1 FROM labs WHERE hash=? AND expires>?",
                (key(token), self.clock()),
            ).fetchone()
        require(ok, "请新建协议沙盒。", 401)
        return "lab:" + key(token)

    def store(self, s):
        orders.invariant(s)
        prev = s["rev"]
        s["rev"] += 1
        with self.db() as db:
            n = db.execute(
                "UPDATE rooms SET rev=?,touched=?,due=?,body=? WHERE id=? AND rev=?",
                (s["rev"], self.clock(), next_wakeup(s), dumps(s), s["space"], prev),
            ).rowcount
            require(n == 1, "进度有更新，请重新核对。")

    def load(self, room):
        with self.db() as db:
            row = db.execute("SELECT body FROM rooms WHERE id=?", (room,)).fetchone()
        require(row is not None, "演示房间已过期。", 401)
        return json.loads(row[0])

    def refresh(self, s):
        now = self.clock()
        if orders.expire(s, now):
            self.store(s)
        # Persist each wave before the next one. A new invitation may depend on
        # all individual probe replies. Failed deliveries retain their delay.
        for _ in range(5):
            if not orders.drain(s, self.cluster, self.clock()):
                break
            self.store(s)
            if orders.expire(s, self.clock()):
                self.store(s)
        if orders.expire(s, self.clock()):
            self.store(s)

    def handle(self, token, body=None, kind="state", since=None):
        room, actor, mode = self.auth(token)
        require(mode in ("owner", "phone", "demo"), "此入口不具备本人权限。", 403)
        with self.stripe(room):
            self.auth(token)
            if body is None and since is not None and kind == "state":
                with self.db() as db:
                    row = db.execute(
                        "SELECT rev,due,touched FROM rooms WHERE id=?", (room,)
                    ).fetchone()
                if (
                    row
                    and str(row[0]) == str(since)
                    and orders.day(row[2]) == orders.day(self.clock())
                    and (row[1] is None or row[1] > self.clock())
                ):
                    return dict(same=True, now=self.clock())
            s = self.load(room)
            self.refresh(s)
            if body is not None:
                orders.action(s, body, actor, self.clock(), self.model)
                self.store(s)
                self.refresh(s)
            if kind == "wire":
                return dict(
                    id=s["order"]["id"],
                    wire=orders.public_order(s, actor, True)["wire"],
                )
            if kind == "records":
                return dict(rows=credit.snapshot(s, actor))
            view = orders.view(
                s,
                actor,
                self.clock(),
                bool(self.model and self.model.key),
                self.relatives(room) if mode != "phone" else [],
            )
            view["mode"] = mode
            return view

    def tick(self):
        now = self.clock()
        with self.db() as db:
            ids = [
                r[0]
                for r in db.execute(
                    "SELECT id FROM rooms WHERE due<=? ORDER BY due LIMIT 40", (now,)
                )
            ]
        for room in ids:
            lock = self.stripe(room)
            if not lock.acquire(False):
                continue
            try:
                self.refresh(self.load(room))
            finally:
                lock.release()

    def purge(self):
        now = self.clock()
        with self.db() as db:
            db.execute("DELETE FROM rooms WHERE touched<?", (now - ROOM_TTL,))
            db.execute("DELETE FROM access WHERE expires>0 AND expires<=?", (now,))
            db.execute("DELETE FROM labs WHERE expires<=?", (now,))
