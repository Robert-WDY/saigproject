"""Storage and shared validation. Each transaction changes exactly one shop."""

import calendar
import contextlib
import datetime as dt
import json
import re
import secrets
import sqlite3
from pathlib import Path

CN = dt.timezone(dt.timedelta(hours=8))
CHANNELS = {"web": "门店", "mt": "美团", "elm": "饿了么"}
ACTIVE = ("new", "cooking", "ready")
MODES = ("堂食", "打包", "外送", "当面收款")
ROLES = ("owner", "kitchen", "cashier", "guest")


class Problem(Exception):
    def __init__(self, msg, status=400):
        super().__init__(msg)
        self.status = status


def require(ok, msg, status=400):
    if not ok:
        raise Problem(msg, status)


def string(s, name, limit=60, optional=False):
    require(isinstance(s, str), f"请填写{name}")
    s = s.strip()
    require(
        (optional or s) and len(s) <= limit and all(c.isprintable() or c in "\n　" for c in s),
        f"请检查{name}，最多 {limit} 字",
    )
    return s


def number(n, name, lo=0, hi=1000000):
    require(type(n) is int and lo <= n <= hi, f"请检查{name}和填写范围")
    return n


def now():
    return dt.datetime.now(CN).isoformat(timespec="milliseconds")


def date(days=0, base=None):
    current = dt.date.fromisoformat(base[:10]) if base else dt.datetime.now(CN).date()
    return (current + dt.timedelta(days=days)).isoformat()


def endmonth(day):
    day = dt.date.fromisoformat(day)
    return day.replace(day=calendar.monthrange(day.year, day.month)[1]).isoformat()


def uid(n=20):
    return secrets.token_urlsafe(n)


def dump(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False, sort_keys=True)


def money(n):
    return f"¥{n / 100:.2f}"


def get(conn, sql, *args):
    r = conn.execute(sql, args).fetchone()
    return dict(r) if r is not None else None


def rows(conn, sql, *args):
    return [dict(r) for r in conn.execute(sql, args)]


def add(conn, table, **fields):
    cols = ",".join(fields)
    vals = ",".join("?" for _ in fields)
    return conn.execute(f"INSERT INTO {table} ({cols}) VALUES ({vals})", list(fields.values())).lastrowid


def setup(file):
    Path(file).parent.mkdir(exist_ok=True, parents=True)
    with contextlib.closing(sqlite3.connect(file)) as c:
        c.executescript("""
        PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS shops(
          id TEXT PRIMARY KEY, owner TEXT NOT NULL, kitchen TEXT NOT NULL, cashier TEXT, created TEXT,
          rev INTEGER DEFAULT 1, sample INTEGER, title TEXT DEFAULT '陶仙居', paused INTEGER DEFAULT 0,
          wait INTEGER DEFAULT 12, notice TEXT DEFAULT '', weather TEXT DEFAULT '不调整',
          extra INTEGER DEFAULT 0, kitchen_note TEXT DEFAULT '', settings_ver INTEGER DEFAULT 1
        );
        CREATE TABLE IF NOT EXISTS table_carts(
          shop TEXT, seat TEXT, data TEXT NOT NULL, touched REAL NOT NULL, PRIMARY KEY(shop,seat)
        );
        CREATE TABLE IF NOT EXISTS guests(
          id INTEGER PRIMARY KEY, shop TEXT, token TEXT, name TEXT, joined TEXT, birth TEXT DEFAULT '',
          points INTEGER DEFAULT 0, consent TEXT DEFAULT '', cver INTEGER DEFAULT 0, sample INTEGER DEFAULT 0,
          UNIQUE(shop, token)
        );
        CREATE TABLE IF NOT EXISTS invitations(
          shop TEXT, code TEXT, guest INTEGER, expires TEXT, UNIQUE(shop,code)
        );
        CREATE TABLE IF NOT EXISTS menu(
          id INTEGER PRIMARY KEY, shop TEXT, name TEXT, category TEXT, details TEXT, taste TEXT, price INTEGER,
          art TEXT, stock INTEGER, sold INTEGER DEFAULT 0, archived INTEGER DEFAULT 0, ver INTEGER DEFAULT 1
        );
        CREATE UNIQUE INDEX IF NOT EXISTS dish_names ON menu(shop,name) WHERE archived=0;
        CREATE TABLE IF NOT EXISTS images(
          id TEXT PRIMARY KEY, shop TEXT, content BLOB
        );
        CREATE TABLE IF NOT EXISTS deals(
          id INTEGER PRIMARY KEY, shop TEXT, name TEXT, cost INTEGER, face INTEGER, minimum INTEGER,
          days INTEGER, quota INTEGER, per INTEGER, channels TEXT, active INTEGER DEFAULT 1, ver INTEGER DEFAULT 1,
          issued INTEGER DEFAULT 0, updated TEXT
        );
        CREATE TABLE IF NOT EXISTS tickets(
          id INTEGER PRIMARY KEY, shop TEXT, guest INTEGER, deal INTEGER, ver INTEGER, name TEXT,
          code TEXT, cost INTEGER, face INTEGER, minimum INTEGER, channel TEXT, issued TEXT,
          expires TEXT, used_by INTEGER, refunded TEXT, birth_year TEXT, source TEXT DEFAULT '',
          UNIQUE(shop,code), UNIQUE(shop,guest,birth_year)
        );
        CREATE TABLE IF NOT EXISTS orders(
          id INTEGER PRIMARY KEY, shop TEXT, guest INTEGER, channel TEXT, mode TEXT, seat TEXT, details TEXT,
          note TEXT, gross INTEGER, off INTEGER, paid INTEGER, ticket INTEGER, spent INTEGER, earned INTEGER,
          state TEXT, created TEXT, changed TEXT, finished TEXT, problem TEXT DEFAULT '', handled TEXT DEFAULT '',
          refund_reason TEXT DEFAULT '', sample INTEGER DEFAULT 0, serial INTEGER, member INTEGER, started TEXT,
          counter INTEGER DEFAULT 0, prep_ver INTEGER DEFAULT 0, UNIQUE(shop,serial,created)
        );
        CREATE TABLE IF NOT EXISTS remedies(
          id INTEGER PRIMARY KEY, shop TEXT NOT NULL, oid INTEGER NOT NULL,
          kind TEXT NOT NULL, details TEXT NOT NULL, state TEXT NOT NULL, created TEXT, changed TEXT
        );
        CREATE UNIQUE INDEX IF NOT EXISTS remedy_original ON remedies(shop,oid) WHERE state<>'cancelled';
        CREATE INDEX IF NOT EXISTS remedy_shop ON remedies(shop,oid,state);
        CREATE TABLE IF NOT EXISTS removed_reviews(id INTEGER PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS kitchen_notes(
          id INTEGER PRIMARY KEY, shop TEXT NOT NULL, created TEXT, content TEXT NOT NULL, source TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS kitchen_by_shop ON kitchen_notes(shop,id);
        INSERT INTO kitchen_notes(shop,created,content,source)
        SELECT id,NULL,kitchen_note,'原置顶' FROM shops WHERE kitchen_note<>'' AND NOT EXISTS
        (SELECT 1 FROM kitchen_notes WHERE kitchen_notes.shop=shops.id);
        CREATE TABLE IF NOT EXISTS reviews(
          id INTEGER PRIMARY KEY, shop TEXT, guest INTEGER, oid INTEGER, channel TEXT, stars INTEGER, text TEXT,
          kind TEXT, topic TEXT, draft TEXT, reply TEXT DEFAULT '', created TEXT, replied TEXT, seen TEXT, resolved TEXT,
          result TEXT DEFAULT '', ver INTEGER DEFAULT 1, sample INTEGER DEFAULT 0, risk INTEGER DEFAULT 0,
          UNIQUE(shop,oid)
        );
        CREATE TABLE IF NOT EXISTS replies(
          id INTEGER PRIMARY KEY, shop TEXT, review INTEGER, content TEXT, created TEXT
        );
        CREATE TABLE IF NOT EXISTS ledger(
          id INTEGER PRIMARY KEY, shop TEXT, kind TEXT, amount INTEGER, label TEXT, created TEXT, channel TEXT,
          oid INTEGER, ticket INTEGER, items TEXT, sample INTEGER DEFAULT 0, correction INTEGER, batch TEXT,
          UNIQUE(shop,correction)
        );
        CREATE TABLE IF NOT EXISTS materials(
          id INTEGER PRIMARY KEY, shop TEXT, name TEXT, dish INTEGER, grams INTEGER, stock INTEGER,
          reserve INTEGER, cost INTEGER, ver INTEGER DEFAULT 1, UNIQUE(shop,name)
        );
        CREATE TABLE IF NOT EXISTS messages(
          id INTEGER PRIMARY KEY, shop TEXT, guest INTEGER, method TEXT, content TEXT, created TEXT, day TEXT,
          UNIQUE(shop,guest,day)
        );
        CREATE TABLE IF NOT EXISTS authorizations(
          id INTEGER PRIMARY KEY, shop TEXT, guest INTEGER, method TEXT, created TEXT
        );
        CREATE TABLE IF NOT EXISTS ops(
          shop TEXT, actor TEXT, request_id TEXT, payload TEXT, answer TEXT, created TEXT,
          PRIMARY KEY(shop,actor,request_id)
        );
        CREATE TABLE IF NOT EXISTS trail(
          id INTEGER PRIMARY KEY, shop TEXT, at TEXT, actor TEXT, item TEXT, message TEXT
        );
        CREATE INDEX IF NOT EXISTS order_shop ON orders(shop,guest,created);
        CREATE INDEX IF NOT EXISTS tickets_shop ON tickets(shop,guest,deal);
        CREATE INDEX IF NOT EXISTS ledger_shop ON ledger(shop,created);
        CREATE INDEX IF NOT EXISTS review_shop ON reviews(shop,guest,created);
        CREATE INDEX IF NOT EXISTS log_shop ON trail(shop,id);
        CREATE INDEX IF NOT EXISTS chat_shop ON messages(shop,guest,day);
        """)
        c.executescript("""
          CREATE TABLE IF NOT EXISTS schedules(
            id INTEGER PRIMARY KEY, shop TEXT, name TEXT, next_day TEXT, period INTEGER, absent INTEGER,
            style TEXT, face INTEGER, minimum INTEGER, days INTEGER, note TEXT,
            active INTEGER DEFAULT 1, ver INTEGER DEFAULT 1, last_run TEXT, sent INTEGER DEFAULT 0);
          CREATE TABLE IF NOT EXISTS schedule_reviews(
            token TEXT PRIMARY KEY, shop TEXT NOT NULL, snapshot TEXT NOT NULL, expires INTEGER NOT NULL);
          CREATE INDEX IF NOT EXISTS schedules_due ON schedules(active,next_day);
          CREATE TABLE IF NOT EXISTS campaigns(
            id INTEGER PRIMARY KEY, shop TEXT NOT NULL, created TEXT, brief TEXT, plan TEXT, art TEXT, painted TEXT);
          CREATE INDEX IF NOT EXISTS campaign_shop ON campaigns(shop,id);
          CREATE TABLE IF NOT EXISTS posts(
            id INTEGER PRIMARY KEY, shop TEXT, platform TEXT, dish INTEGER, title TEXT, body TEXT,
            name TEXT, art TEXT, price INTEGER, brightness INTEGER, crop INTEGER, created TEXT, withdrawn TEXT);
          CREATE INDEX IF NOT EXISTS posts_room ON posts(shop,created);
          CREATE TABLE IF NOT EXISTS engagement(
            id INTEGER PRIMARY KEY, shop TEXT, post INTEGER, guest INTEGER, action TEXT, created TEXT,
            UNIQUE(shop,post,guest,action));
          CREATE TABLE IF NOT EXISTS conditions(
            shop TEXT, day TEXT, weather TEXT, scenario TEXT, PRIMARY KEY(shop,day));
          CREATE TABLE IF NOT EXISTS comparisons(
            shop TEXT, day TEXT, meals INTEGER, expense INTEGER, PRIMARY KEY(shop,day));
        """)
        for table, fields in {
            "orders": {
                "payment": "TEXT DEFAULT '模拟支付'",
                "parent": "INTEGER",
                "parent_no": "INTEGER",
                "stamped": "INTEGER DEFAULT 0",
                "diners": "INTEGER DEFAULT 0",
                "changes_json": "TEXT NOT NULL DEFAULT '[]'",
                "waived": "INTEGER NOT NULL DEFAULT 0",
            },
            "shops": {
                "menu_cover": "INTEGER DEFAULT 0",
                "tables_json": "TEXT DEFAULT '[1,2,3,4,5,6,7,8]'",
                "edition": "INTEGER DEFAULT 0",
                "scenario": "TEXT DEFAULT '自动'",
                "rules": "TEXT DEFAULT '{}'",
                "alerts": "TEXT DEFAULT '微信、QQ'",
            },
            "campaigns": {"job": "TEXT DEFAULT ''", "error": "TEXT DEFAULT ''"},
            "tickets": {"bundle": "TEXT DEFAULT '[]'"},
            "deals": {"bundle": "TEXT DEFAULT '[]'", "limit_mode": "TEXT NOT NULL DEFAULT 'total'"},
            "materials": {"life": "INTEGER DEFAULT 0", "counted": "TEXT"},
            "schedules": {"approved_at": "TEXT", "approved_terms": "TEXT"},
            "messages": {"coupon": "INTEGER DEFAULT 0", "relay_ver": "INTEGER DEFAULT -1"},
            "menu": {
                "featured": "INTEGER DEFAULT 0",
                "collectible": "INTEGER",
                "section": "TEXT",
                "variant": "INTEGER DEFAULT 0",
                "sku": "TEXT DEFAULT ''",
            },
            "posts": {"sample": "INTEGER DEFAULT 0"},
            "guests": {
                "stamps": "INTEGER DEFAULT 0",
                "auto_notice": "INTEGER DEFAULT 0",
                "welcomed": "INTEGER DEFAULT 0",
                "expiry_days": "INTEGER",
                "expiry_seen": "TEXT NOT NULL DEFAULT ''",
            },
            "reviews": {"inbox": "TEXT DEFAULT ''", "engine": "TEXT DEFAULT ''", "advice": "TEXT DEFAULT ''"},
        }.items():
            names = {r[1] for r in c.execute("PRAGMA table_info(" + table + ")")}
            for key, spec in fields.items():
                if key not in names:
                    c.execute(f"ALTER TABLE {table} ADD COLUMN {key} {spec}")
                    if key == "auto_notice":
                        c.execute("""UPDATE guests SET auto_notice=1 WHERE sample=0 AND cver=0 AND
                          (stamps>0 OR EXISTS (SELECT 1 FROM tickets WHERE guest=guests.id AND source='集章奖励' AND refunded IS NULL))""")
        # Existing installations have a table-level unique constraint, so rebuild atomically.
        if "manual_test" not in {r[1] for r in c.execute("PRAGMA table_info(messages)")}:
            with c:
                if not c.in_transaction:
                    c.execute("BEGIN IMMEDIATE")
                if "manual_test" not in {r[1] for r in c.execute("PRAGMA table_info(messages)")}:
                    c.execute("""CREATE TABLE messages_v2(
                        id INTEGER PRIMARY KEY, shop TEXT, guest INTEGER, method TEXT, content TEXT,
                        created TEXT, day TEXT, coupon INTEGER DEFAULT 0, relay_ver INTEGER DEFAULT -1,
                        manual_test INTEGER NOT NULL DEFAULT 0)""")
                    c.execute("""INSERT INTO messages_v2 SELECT id,shop,guest,method,content,created,day,
                                 coupon,relay_ver,0 FROM messages""")
                    c.execute("DROP TABLE messages")
                    c.execute("ALTER TABLE messages_v2 RENAME TO messages")
                    c.execute("CREATE INDEX chat_shop ON messages(shop,guest,day)")
                    c.execute("CREATE UNIQUE INDEX daily_notice ON messages(shop,guest,day) WHERE manual_test=0")
        # Never run legacy plans without a confirmed preview. Preserve drafts and issued tickets.
        c.execute("""UPDATE schedules SET active=0, ver=ver+1
                     WHERE active=1 AND (approved_at IS NULL OR approved_terms IS NULL)""")
        # Preserve shops created by the early three-role build.
        if "cashier" not in [r[1] for r in c.execute("PRAGMA table_info(shops)")]:
            c.execute("ALTER TABLE shops ADD COLUMN cashier TEXT")
        if "counter" not in [r[1] for r in c.execute("PRAGMA table_info(orders)")]:
            c.execute("ALTER TABLE orders ADD COLUMN counter INTEGER DEFAULT 0")
        if "prep_ver" not in [r[1] for r in c.execute("PRAGMA table_info(orders)")]:
            c.execute("ALTER TABLE orders ADD COLUMN prep_ver INTEGER DEFAULT 0")
        for (room,) in c.execute("SELECT id FROM shops WHERE cashier IS NULL").fetchall():
            c.execute("UPDATE shops SET cashier=? WHERE id=?", (uid(), room))
        import seed

        c.row_factory = sqlite3.Row
        c.execute("UPDATE menu SET sku=art WHERE sku='' AND length(art)=2")
        for room in rows(c, "SELECT id,owner FROM shops WHERE edition=0"):
            seed.upgrade(Store(c, room["id"], "owner", room["owner"]))
        c.commit()


@contextlib.contextmanager
def transaction(file, write=False):
    with contextlib.closing(sqlite3.connect(file, timeout=8)) as conn:
        conn.row_factory = sqlite3.Row
        with conn:
            conn.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield conn


class Store:
    def __init__(self, conn, shop, role, token, at=None):
        self.c = conn
        self.id = shop
        self.role = role
        self.at = at or now()
        self.day = self.at[:10]
        self.info = get(conn, "SELECT * FROM shops WHERE id=?", shop)
        require(self.info, "门店不存在，请重新扫码", 404)
        require(
            role in ROLES and type(token) is str and re.fullmatch(r"[a-zA-Z0-9_-]{20,100}", token),
            "请使用有效的身份入口",
            401,
        )
        self.user = None
        if role == "guest":
            self.user = get(conn, "SELECT * FROM guests WHERE shop=? AND token=?", shop, token)
            require(self.user, "此浏览器没有该顾客的凭证，请重新进入", 401)
            self.actor = "guest/" + str(self.user["id"])
        else:
            require(
                secrets.compare_digest(token, self.info[role]),
                "这个入口没有对应权限，请用店主或后厨专属码",
                403,
            )
            self.actor = role

    def require_role(self, *roles):
        require(self.role in roles, "当前身份没有操作权限", 403)

    def serving_again(self, oid):
        return get(
            self.c,
            """SELECT id FROM remedies WHERE shop=? AND oid=?
                AND state IN ('new','cooking','ready')""",
            self.id,
            oid,
        )

    def row(self, table, item, missing="找不到这条记录"):
        number(item, "编号", 1, 2**53 - 1)
        r = get(self.c, f"SELECT * FROM {table} WHERE id=? AND shop=?", item, self.id)
        require(r, missing, 404)
        return r

    def save(self, table, item, **fields):
        names = ",".join(f"{col}=?" for col in fields)
        require(
            self.c.execute(
                f"UPDATE {table} SET {names} WHERE shop=? AND id=?",
                [*fields.values(), self.id, item],
            ).rowcount
            == 1,
            "记录不在本店",
            404,
        )

    def insert(self, table, **fields):
        return add(self.c, table, shop=self.id, **fields)

    def trail(self, item, message):
        self.insert("trail", at=self.at, actor=self.role, item=item, message=message)

    def unique_code(self, table, digits):
        for _ in range(40):
            code = str(secrets.randbelow(9 * 10 ** (digits - 1)) + 10 ** (digits - 1))
            if not get(self.c, f"SELECT 1 FROM {table} WHERE shop=? AND code=?", self.id, code):
                return code
        raise Problem("暂时无法生成新码，请稍后重试", 503)

    def entry(self, kind, amount, label, channel="web", **kw):
        return self.insert(
            "ledger",
            kind=kind,
            label=label,
            amount=amount,
            channel=channel,
            created=self.at,
            **kw,
        )


def unchanged(row, payload):
    require(row["ver"] == payload.get("ver"), "内容刚刚更新了，请重新核对再操作", 409)
