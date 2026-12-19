import base64
import hashlib
import io
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from collections import deque
from contextlib import closing
from functools import lru_cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import qrcode
from PIL import Image

import illustrations
from market import DEMO_PHONE, SAMPLES, check, draft, shop
from core_chat import answer as chat
from shop_agent import Unavailable

BASE = "https://projects.wuduoyi.cn/saig30/"
DB = os.path.join(os.getenv("STATE_DIRECTORY", "."), "market.db")
lock = threading.Lock()
traffic = deque()


def permit(ip, op):
    with lock:
        now = time.monotonic()
        while traffic and traffic[0][0] < now - 60:
            traffic.popleft()
        bot = op in ("chat", "draft")
        if len(traffic) > 1200 or sum(1 for _, addr, kind in traffic if ip == addr and kind == op) >= dict(
            chat=28, draft=10, publish=10, update=12
        ).get(op, 130):
            return False
        if bot and sum(1 for _, addr, kind in traffic if kind in ("draft", "chat")) >= 70:
            return False
        traffic.append((now, ip, op))
        return True


def digest(token):
    return hashlib.sha256(str(token).encode()).hexdigest()


def lookup(key):
    if key in SAMPLES:
        return SAMPLES[key]
    with closing(sqlite3.connect(DB)) as db:
        row = db.execute("select data from shops where id=?", (key,)).fetchone()
    if not row:
        raise LookupError
    return json.loads(row[0])


@lru_cache(maxsize=96)
def qr_matrix(key):
    qr = qrcode.QRCode(border=4, error_correction=qrcode.constants.ERROR_CORRECT_M)
    qr.add_data(BASE + "?s=" + key)
    qr.make()
    return qr.get_matrix()


def photo(src):
    prefix = "data:image/jpeg;base64,"
    check(isinstance(src, str) and src.startswith(prefix) and len(src) <= 54000, "请上传压缩后的商品照片")
    try:
        raw = base64.b64decode(src[len(prefix) :], validate=True)
        with Image.open(io.BytesIO(raw), formats=["JPEG"]) as im:
            check(max(im.size) <= 720, "图片过大")
            # Re-encode pixels only, discarding EXIF, GPS and trailing bytes.
            out = io.BytesIO()
            pixels = im.convert("RGB")
            pixels.info.clear()
            pixels.save(out, "JPEG", quality=80, optimize=True)
            if out.tell() > 39000:
                out = io.BytesIO()
                pixels.thumbnail((320, 320))
                pixels.save(out, "JPEG", quality=70, optimize=True)
            check(out.tell() < 40000, "请换一张较小的照片")
            return prefix + base64.b64encode(out.getvalue()).decode("ascii")
    except (OSError, ValueError, Image.DecompressionBombError) as e:
        raise ValueError("商品照片无法读取，请换一张") from e


def published(data, old=None):
    check(data.get("confirmed") is True, "请先核对商品信息")
    source = data.get("shop")
    s = shop(source)
    check(s.get("phone"), "请填写联系电话，试用时可选择演示号")
    cover = source.get("cover")
    if cover:
        s["cover"] = cover if old and old.get("cover") == cover else photo(cover)
    known = {item["photo"] for item in (old or {}).get("items", []) if "photo" in item}
    for src, item in zip(source["items"], s["items"]):
        img = src.get("photo")
        if img:
            check(isinstance(img, str))
            item["photo"] = img if img in known else photo(img)
    s["revision"] = secrets.token_urlsafe(10)
    return s


def storefront(s):
    return {**s, "items": [item for item in s["items"] if not item.get("hidden")]}


def handle(op, data):
    if op == "list":
        return SAMPLES
    if op == "draft":
        d, mode = draft(data.get("text"))
        return dict(shop=d, mode=mode)
    if op == "publish":
        s = published(data)
        key = secrets.token_urlsafe(12)
        token = secrets.token_urlsafe(32)
        with closing(sqlite3.connect(DB)) as db, db:
            check(db.execute("select count(*) from shops").fetchone()[0] < 10000, "演示空间已满")
            db.execute(
                "insert into shops values(?,?,?,?)",
                (key, digest(token), json.dumps(s, ensure_ascii=False), int(time.time())),
            )
        illustrations.gallery(storefront(s))
        return dict(id=key, token=token)
    key = data.get("id")
    check(type(key) is str and re.fullmatch("[A-Za-z0-9_-]{1,32}", key))
    if op == "manage":
        owner = digest(data.get("token"))
        with closing(sqlite3.connect(DB)) as db:
            row = db.execute("select data from shops where id=? and owner=?", (key, owner)).fetchone()
        check(row, "请在发布店铺的浏览器中管理")
        full = json.loads(row[0])
        public = iter(illustrations.gallery(storefront(full)))
        return dict(
            shop=full,
            art=[{"kind": "hidden"} if item.get("hidden") else next(public) for item in full["items"]],
        )
    s = storefront(lookup(key))
    if op == "get":
        return dict(shop=s, sample=key in SAMPLES, art=illustrations.gallery(s))
    if op == "art":
        check(data.get("revision") == s.get("revision"), "店铺已更新，请刷新")
        return dict(art=illustrations.gallery(s))
    if op == "update":
        check(key not in SAMPLES, "不能修改样店")
        owner = digest(data.get("token"))
        with closing(sqlite3.connect(DB)) as db, db:
            row = db.execute("select data from shops where id=? and owner=?", (key, owner)).fetchone()
            check(row, "请在开店的浏览器中修改")
            old = json.loads(row[0])
            check(data.get("revision") == old.get("revision"), "店铺有新版本，请刷新后重新修改")
            updated = published(data, old)
            changed = db.execute(
                "update shops set data=? where id=? and owner=? and data=?",
                (json.dumps(updated, ensure_ascii=False), key, owner, row[0]),
            ).rowcount
            check(changed == 1, "店铺已变化，请刷新后重试")
        illustrations.gallery(storefront(updated))
        return dict(id=key)
    if op == "chat":
        if "revision" in data:
            check(data.get("revision") == s.get("revision"), "摊主更新了商品，请刷新店铺后再问")
        facts = {k: s[k] for k in ("name", "place", "stall", "hours", "intro", "note", "paused") if k in s}
        facts["contact"] = (
            ("店铺顶部可拨打电话" if s.get("phone") != DEMO_PHONE else "演示号码不可拨打")
            if s.get("phone")
            else "未登记电话"
        )
        facts["items"] = [
            {k: i[k] for k in ("name", "price", "unit", "spec", "description") if k in i} for i in s["items"]
        ]
        return chat(facts, data)
    if op == "qr":
        return dict(matrix=qr_matrix(key))
    if op == "remove":
        with closing(sqlite3.connect(DB)) as db, db:
            n = db.execute(
                "delete from shops where id=? and owner=?", (key, digest(data.get("token")))
            ).rowcount
            check(n == 1, "仅可下架本机发布的店铺")
        return dict(removed=True)
    raise LookupError


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = re.fullmatch(r"/picture/([a-f0-9]{64})-([a-f0-9]{20})\.webp", self.path)
        if path:
            data, _ = illustrations.read(*path.groups())
            if data:
                self.send_response(200)
                self.send_header("Content-Type", "image/webp")
                self.send_header("Cache-Control", "public, max-age=2592000, immutable")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
        self.send(404, dict(error="示意图暂无缓存"))

    def do_POST(self):
        try:
            check(self.headers.get_content_type() == "application/json")
            n = int(self.headers.get("Content-length", 0))
            op = self.path.strip("/")
            check(0 < n <= (500000 if op in ("publish", "update") else 24576), "提交内容过长，请精简后再试")
            if not permit(self.headers.get("X-Real-IP", "local"), op):
                return self.send(429, dict(error="有点忙，稍等一分钟再试"))
            data = json.loads(self.rfile.read(n))
            check(type(data) is dict)
            result = handle(op, data)
        except Unavailable:
            return self.send(503, dict(error="AI 店员暂时没能回答，问题已保留，请稍后重试"))
        except ValueError as e:
            return self.send(400, dict(error=str(e)[:90]))
        except LookupError:
            return self.send(404, dict(error="店铺不存在或已下架"))
        except Exception as e:
            print("request:", type(e).__name__, flush=True)
            return self.send(500, dict(error="暂时无法处理，请稍后重试"))
        self.send(200, result)


if __name__ == "__main__":
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute(
            "create table if not exists shops(id text primary key,owner text,data text,created integer)"
        )
    ThreadingHTTPServer(("127.0.0.1", 19330), Handler).serve_forever()
