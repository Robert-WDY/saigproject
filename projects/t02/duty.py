"""Local, operator-only issuance for outstanding virtual escrow cases.

Requires OS access to the SQLite database. No network listener, remote issuance,
or generic administrator credential. Redeem the ticket on the ordinary restricted
review screen. It cannot open a room or read receipts, routes, and messages.
"""

from pathlib import Path
import secrets, sqlite3, time
from contextlib import closing
from store import capability, key

DDL = """CREATE TABLE IF NOT EXISTS court_duty(
    ticket TEXT PRIMARY KEY,proof TEXT NOT NULL,room TEXT NOT NULL UNIQUE,
    order_id TEXT NOT NULL,expires INTEGER NOT NULL);"""
CASES = """SELECT json_extract(data,'$.order.id'), json_extract(data,'$.order.held'), id
         FROM meals WHERE json_extract(data,'$.order.phase')='arbitration'
         AND json_extract(data,'$.order.held')>0 AND touched>=?"""


def queue(path):
    with closing(sqlite3.connect(path)) as db:
        return [
            (oid, n) for oid, n, _ in db.execute(CASES, (int(time.time()) - 86400,))
        ]


def issue(path, oid):
    ticket = capability()
    proof = secrets.token_hex(5).upper()
    t = int(time.time())
    with closing(sqlite3.connect(path)) as db, db:
        db.execute("BEGIN IMMEDIATE")
        rows = db.execute(
            CASES + " AND json_extract(data,'$.order.id')=?", (t - 86400, oid)
        ).fetchall()
        if len(rows) != 1:
            raise ValueError("需要唯一且正在争议冻结的订单号。")
        db.execute("delete from court_duty where room=?", (rows[0][2],))
        db.execute(
            "insert into court_duty values(?,?,?,?,?)",
            (key(ticket), key(ticket + ":" + proof), rows[0][2], oid, t + 900),
        )
    return ticket, proof


def valid(db, ticket, code, room, order_id, ts):
    if not isinstance(code, str) or len(code.strip()) != 10:
        return False
    row = db.execute(
        "select proof from court_duty where ticket=? and room=? and order_id=? and expires>?",
        (key(ticket), room, order_id, ts),
    ).fetchone()
    return bool(
        row and secrets.compare_digest(row[0], key(ticket + ":" + code.strip().upper()))
    )


def main():
    import argparse

    p = argparse.ArgumentParser(
        description="本机值班席，仅用于处理已转人工的虚拟积分争议。"
    )
    p.add_argument("db", type=Path)
    p.add_argument(
        "--case", help="为已转人工的一笔签发 15 分钟临时凭据。重复签发会注销上次授权。"
    )
    args = p.parse_args()
    if not args.db.is_file():
        p.error("找不到服务数据库。")
    if not args.case:
        for oid, n in queue(args.db):
            print(oid, f"{n / 100:.2f} 虚拟积分冻结中")
        return
    token, code = issue(args.db, args.case)
    print(
        "仅供值班裁决人使用，勿录屏或转发。请在互助单的独立窗口使用以下页面片段，替换地址栏的 meal.html 及其后内容。"
    )
    print("meal.html#court=" + token)
    print("值班授权码", code)


if __name__ == "__main__":
    main()
