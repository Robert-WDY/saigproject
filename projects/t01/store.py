"""SQLite 演练库。提示由原始记录和追加操作组成，当前状态从操作记录推导。"""

import hashlib
import json
import sqlite3
import threading
from contextlib import contextmanager
from datetime import timedelta
from pathlib import Path

from schema import (
    CHANNELS,
    NEXT,
    OPERATORS,
    TOPICS,
    Invalid,
    clean_text,
    entry,
    now,
    picture_bytes,
    review_fields,
    stamp,
)

SCHEMA = """
CREATE TABLE IF NOT EXISTS events (
 id INTEGER PRIMARY KEY, source TEXT NOT NULL, camera TEXT NOT NULL, created TEXT NOT NULL,
 origin TEXT NOT NULL, asset TEXT NOT NULL, picture BLOB, fingerprint TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS journal (
 seq INTEGER PRIMARY KEY, event INTEGER NOT NULL REFERENCES events(id), at TEXT NOT NULL,
 operator TEXT NOT NULL, action TEXT NOT NULL, status TEXT NOT NULL, note TEXT NOT NULL, digest TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS journal_event ON journal(event,seq);
"""


def digest(*parts):
    encoded = json.dumps(parts, ensure_ascii=False, separators=(",", ":")).encode(
        "utf8"
    )
    return hashlib.sha256(encoded).hexdigest()


def fingerprint(source, camera, at, origin, asset, picture, channel, urgent):
    base = (
        source,
        camera,
        at,
        origin,
        asset,
        hashlib.sha256(picture or b"").hexdigest(),
    )
    # 老版演练库均为总台普通提示，保留原摘要和追加链。
    if channel == "desk" and not urgent:
        return digest(*base)
    return digest(*base, channel, int(urgent))


class Desk:
    def __init__(self, folder):
        folder = Path(folder)
        folder.mkdir(parents=True, exist_ok=True)
        self.path = folder / "desk.sqlite3"
        self.until = None
        self.enabled_by = None
        self.lock = threading.RLock()
        with self.db() as conn:
            conn.executescript(SCHEMA)
            columns = {r["name"] for r in conn.execute("PRAGMA table_info(events)")}
            if "channel" not in columns:
                conn.execute(
                    "ALTER TABLE events ADD COLUMN channel TEXT NOT NULL DEFAULT 'desk'"
                )
            if "urgent" not in columns:
                conn.execute(
                    "ALTER TABLE events ADD COLUMN urgent INTEGER NOT NULL DEFAULT 0 CHECK(urgent IN (0,1))"
                )
            for table in ("events", "journal"):
                for op in ("UPDATE", "DELETE"):
                    conn.execute(f"""CREATE TRIGGER IF NOT EXISTS guard_{table}_{op}
                        BEFORE {op} ON {table} BEGIN SELECT RAISE(ABORT, 'append only'); END""")

    @contextmanager
    def db(self, write=False):
        with self.lock:
            conn = sqlite3.connect(self.path, timeout=5)
            conn.row_factory = sqlite3.Row
            try:
                conn.execute("PRAGMA foreign_keys=ON")
                with conn:
                    if write:
                        conn.execute("BEGIN IMMEDIATE")
                    yield conn
            finally:
                conn.close()

    @staticmethod
    def _append(conn, eid, at, operator, action, status, note):
        previous = conn.execute(
            "SELECT digest FROM journal ORDER BY seq DESC LIMIT 1"
        ).fetchone()
        record = conn.execute(
            "SELECT fingerprint FROM events WHERE id=?", (eid,)
        ).fetchone()[0]
        fields = (eid, at, operator, action, status, note)
        seal = digest(previous[0] if previous else "", record, *fields)
        conn.execute(
            "INSERT INTO journal(event,at,operator,action,status,note,digest) VALUES(?,?,?,?,?,?,?)",
            (*fields, seal),
        )

    @staticmethod
    def _rows(conn, eid=None, channel=None):
        items = {}
        clause, args = "", ()
        if eid:
            clause, args = " WHERE id=?", (eid,)
        elif channel:
            clause, args = " WHERE channel=?", (channel,)
        for row in conn.execute(
            """SELECT id,source,camera,created,origin,asset,fingerprint,channel,urgent
                                   FROM events"""
            + clause
            + " ORDER BY id DESC",
            args,
        ):
            items[row["id"]] = dict(
                row, logs=[], urgent=bool(row["urgent"]), title=TOPICS[row["source"]][0]
            )
        for row in conn.execute(
            "SELECT journal.* FROM journal JOIN events ON journal.event=events.id"
            + clause
            + " ORDER BY seq",
            args,
        ):
            e = items[row["event"]]
            e["logs"].append(dict(row))
            e.update(status=row["status"], revision=len(e["logs"]))
        return list(items.values())

    def board(self, channel=None):
        with self.db() as conn:
            return self._rows(conn, channel=channel)

    def seed(self):
        """首次空库才建立合成历史，时间按当日已经过去的长度压缩。"""
        examples = [
            ("09", "P07", "resolved", "已人工核对候选画面并归档"),
            ("02", "P05", "false", "回看为正常推行，已人工排除"),
            ("01", "P06", "resolved", "已复看出入口，通道畅通"),
            ("07", "P08", "resolved", "人工核对箱体外观后已记录"),
            ("05", "P03", "false", "现场为已登记的演出活动"),
            ("03", "P04", "resolved", "演练人员已到场核对并反馈"),
            ("06", "P06", "false", "人工复看为演出道具"),
            ("09", "P07", "confirmed", "已核对伞面颜色，等待交接"),
            ("07", "P08", "confirmed", "箱体外观相近，等待人工核对"),
            ("04", "P05", "pending", ""),
            ("06", "P06", "pending", ""),
            ("03", "P04", "pending", ""),
            ("05", "P03", "pending", ""),
            ("02", "P02", "pending", ""),
            ("01", "P01", "pending", ""),
        ]
        with self.db(True) as conn:
            if conn.execute("SELECT 1 FROM events LIMIT 1").fetchone():
                return
            end = now()
            seconds = (end - end.replace(hour=0, minute=0, second=0)).seconds
            step = min(29 * 60, seconds // (len(examples) - 1))
            for i, (topic, cam, state, text) in enumerate(examples):
                delta = len(examples) - 1 - i
                start = end - timedelta(seconds=delta * step)
                if delta < 6:
                    start = end - timedelta(seconds=delta * min(183, step))
                channel = ("hotline", "patrol", "sensor")[i % 3]
                eid = self._insert(
                    conn,
                    topic,
                    cam,
                    stamp(start),
                    "预置演练",
                    "演练器",
                    channel=channel,
                )
                if state == "pending":
                    continue
                at = stamp(start + timedelta(seconds=min(48, step // 3)))
                who = OPERATORS[i % 2]
                if state == "false":
                    self._append(conn, eid, at, who, "reject", "false", text)
                else:
                    self._append(
                        conn,
                        eid,
                        at,
                        who,
                        "confirm",
                        "confirmed",
                        text if state == "confirmed" else "已人工复看演练画面",
                    )
                    if state == "resolved":
                        done = stamp(start + timedelta(seconds=min(350, step // 2)))
                        self._append(conn, eid, done, who, "resolve", "resolved", text)

    def special(self, data=None):
        with self.lock:
            if data is not None:
                duration, who = data.get("minutes"), data.get("operator")
                if (
                    who not in OPERATORS
                    or type(duration) is not int
                    or duration not in (0, 1, 5, 15, 30)
                ):
                    raise Invalid("请选择席位和限定时长")
                self.until = now() + timedelta(minutes=duration) if duration else None
                self.enabled_by = who
            if self.until is not None and now() < self.until:
                return {"until": stamp(self.until), "operator": self.enabled_by}
            return {"until": None, "operator": None}

    def picture(self, eid):
        with self.db() as conn:
            row = conn.execute(
                "SELECT picture FROM events WHERE id=?", (eid,)
            ).fetchone()
            if not row or not row[0]:
                raise Invalid("该条没有本机配图", 404)
            return row[0]

    def create(self, data):
        source, cam = entry(data)
        picture = picture_bytes(data)
        op = data.get("operator", "演练器")
        if op not in (*OPERATORS, "演练器"):
            raise Invalid("请使用指定席位")
        channel, urgent = data.get("channel", "desk"), data.get("urgent", False)
        if (
            not isinstance(channel, str)
            or channel not in CHANNELS
            or type(urgent) is not bool
        ):
            raise Invalid("请选择已有平台和提示级别")
        message = clean_text(data.get("message", ""))
        if channel != "desk":
            op = CHANNELS[channel]
        with self.db(True) as conn:
            if source == "08" and not self.special()["until"]:
                raise Invalid("#08 提示已关闭，请先手动限时开启", 403)
            origin = "本机配图" if picture else "模拟推入"
            eid = self._insert(
                conn,
                source,
                cam,
                stamp(),
                origin,
                op,
                picture,
                channel,
                urgent,
                message,
            )
            return self._rows(conn, eid)[0]

    def _insert(
        self,
        conn,
        source,
        cam,
        at,
        origin,
        operator,
        picture=None,
        channel="desk",
        urgent=False,
        message="",
    ):
        asset = "upload" if picture else TOPICS[source][2]
        fields = (source, cam, at, origin, asset, picture, channel, int(urgent))
        eid = conn.execute(
            """INSERT INTO events(source,camera,created,origin,asset,picture,channel,urgent,fingerprint)
                              VALUES(?,?,?,?,?,?,?,?,?)""",
            (*fields, fingerprint(*fields)),
        ).lastrowid
        note = message or "等待人工核对画面"
        if source == "08":
            note += f"（{self.enabled_by} 限时开启至 {stamp(self.until)[11:]}）"
        self._append(conn, eid, at, operator, "create", "pending", note)
        return eid

    def review(self, data):
        eid, rev, op, action, note = review_fields(data)
        with self.db(True) as conn:
            matches = self._rows(conn, eid)
            if not matches:
                raise Invalid("没有这条提示", 404)
            e = matches[0]
            if rev != e["revision"]:
                raise Invalid("其他席位已更新本条，请查看最新记录后再操作", 409)
            status = e["status"]
            target = status if action == "note" else NEXT[status].get(action)
            if not target:
                raise Invalid("状态已变化，请先确认提示再登记处置", 409)
            self._append(conn, eid, stamp(), op, action, target, note)
            return self._rows(conn, eid)[0]

    def verify(self):
        previous, checks, seen = "", {}, set()
        count = 0
        with self.db() as conn:
            for e in conn.execute("SELECT * FROM events"):
                fp = fingerprint(
                    *(
                        e[k]
                        for k in (
                            "source",
                            "camera",
                            "created",
                            "origin",
                            "asset",
                            "picture",
                            "channel",
                            "urgent",
                        )
                    )
                )
                if fp != e["fingerprint"]:
                    raise Invalid("提示原始内容校验失败，请保留文件人工核查", 409)
                checks[e["id"]] = fp
            for row in conn.execute("SELECT * FROM journal ORDER BY seq"):
                fields = tuple(
                    row[k]
                    for k in ("event", "at", "operator", "action", "status", "note")
                )
                eid = row["event"]
                count += 1
                if (
                    eid not in checks
                    or (eid not in seen) != (row["action"] == "create")
                    or row["seq"] != count
                    or digest(previous, checks[eid], *fields) != row["digest"]
                ):
                    raise Invalid("操作记录校验失败，请保留文件人工核查", 409)
                previous = row["digest"]
                seen.add(eid)
        if len(seen) != len(checks):
            raise Invalid("有提示缺少接入记录", 409)
        return {
            "records": count,
            "events": len(checks),
            "head": previous,
            "at": stamp(),
        }
