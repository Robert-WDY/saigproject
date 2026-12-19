"""SAIG #33 Mark 印时间胶囊重构后端

核心安全与可靠性保证：
1. 信件明文与口令永不落盘、永不打日志；云端托管仅存前端 AES-256-GCM 二次加密密文（#h1.）；
2. SQLite 开启 WAL + auto_vacuum + created_at 30 天 TTL 清理与总量硬上限（防写满 503 与锁表）；
3. /api/session 绑定真实 X-Real-IP 限流 + LRU 淘汰池（彻底根除 4096 槽位全站 1 小时 DoS）；
4. LLM 成信与生图带全局日配额熔断与优雅降级，绝不因单次模型波动锁死用户流程。
"""

from __future__ import annotations

import base64
import collections
import datetime
import hashlib
import io
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

from PIL import Image

HOST = "127.0.0.1"
PORT = 19333
ROOT = Path(__file__).resolve().parent
STATE_DIR = Path(os.environ.get("STATE_DIRECTORY") or (ROOT / "state"))
DB_PATH = STATE_DIR / "capsule.sqlite"

ORIGIN = "https://projects.wuduoyi.cn"
ALLOWED_ORIGINS = {ORIGIN, f"http://{HOST}:{PORT}", f"http://localhost:{PORT}"}

LLM_URL = "https://llm.markyin.com/v1/chat/completions"
IMG_URL = "https://llm.markyin.com/v1/images/generations"
TEXT_MODEL = "qwen3.8-flash"
IMG_MODEL = "qwen-image-3.0-pro"

MAX_BLOB = 3 * 1024 * 1024  # 3 MiB per hosted encrypted capsule
MAX_TOTAL_BYTES = 2 * 1024 * 1024 * 1024  # 2 GiB cap
CARD_TTL_SEC = 30 * 86400  # 30 days TTL for demo server hygiene

# 并发控制
LLM_SLOTS = threading.BoundedSemaphore(8)
IMG_SLOTS = threading.BoundedSemaphore(3)
IO_SLOTS = threading.BoundedSemaphore(16)

# 内存 LRU 会话池（防 4096 死锁 DoS）
_sess_lock = threading.Lock()
_sessions: collections.OrderedDict[str, tuple[float, str]] = collections.OrderedDict()
MAX_SESSIONS = 8192
SESSION_TTL = 7200

# 内存滑窗限流（IP + bucket）
_rate_lock = threading.Lock()
_rates: collections.OrderedDict[tuple[str, str], collections.deque[float]] = collections.OrderedDict()


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def _opener():
    return build_opener(ProxyHandler({}), _NoRedirect())


def _read_key() -> str:
    cred_dir = os.environ.get("CREDENTIALS_DIRECTORY")
    if cred_dir:
        p = Path(cred_dir) / "letter.key"
        if p.is_file():
            return p.read_text(encoding="utf-8").strip()
    return os.environ.get("LETTER_API_KEY", "").strip()


API_KEY = _read_key()


def _db() -> sqlite3.Connection:
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(str(DB_PATH), timeout=8.0)
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("PRAGMA synchronous=NORMAL")
    con.execute("PRAGMA busy_timeout=5000")
    con.execute("PRAGMA auto_vacuum=INCREMENTAL")
    return con


def init_db() -> None:
    con = _db()
    try:
        with con:
            con.execute(
                """CREATE TABLE IF NOT EXISTS cards (
                    id TEXT PRIMARY KEY,
                    revoke TEXT NOT NULL,
                    size INTEGER NOT NULL,
                    created_at INTEGER NOT NULL,
                    body BLOB NOT NULL
                )"""
            )
            con.execute("CREATE INDEX IF NOT EXISTS idx_cards_created ON cards(created_at)")
            con.execute(
                """CREATE TABLE IF NOT EXISTS daily_quota (
                    day TEXT NOT NULL,
                    kind TEXT NOT NULL,
                    used INTEGER NOT NULL,
                    PRIMARY KEY (day, kind)
                )"""
            )
    finally:
        con.close()


def _today_bj() -> str:
    return datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date().isoformat()


def _consume_daily_quota(kind: str, daily_limit: int) -> bool:
    day = _today_bj()
    con = _db()
    try:
        with con:
            con.execute("BEGIN IMMEDIATE")
            con.execute("INSERT OR IGNORE INTO daily_quota(day, kind, used) VALUES (?, ?, 0)", (day, kind))
            used = con.execute("SELECT used FROM daily_quota WHERE day=? AND kind=?", (day, kind)).fetchone()[0]
            if used >= daily_limit:
                return False
            con.execute("UPDATE daily_quota SET used=used+1 WHERE day=? AND kind=?", (day, kind))
            return True
    finally:
        con.close()


def _refund_daily_quota(kind: str) -> None:
    day = _today_bj()
    con = _db()
    try:
        with con:
            con.execute("UPDATE daily_quota SET used=MAX(0, used-1) WHERE day=? AND kind=?", (day, kind))
    except sqlite3.Error:
        pass
    finally:
        con.close()


def allow_rate(key: str, bucket: str, limit: int, window: int) -> bool:
    now = time.monotonic()
    k = (key or "local", bucket)
    with _rate_lock:
        dq = _rates.setdefault(k, collections.deque())
        while dq and dq[0] < now - window:
            dq.popleft()
        if len(dq) >= limit:
            return False
        dq.append(now)
        _rates.move_to_end(k)
        while len(_rates) > 8192:
            _rates.popitem(last=False)
        return True


def issue_session(ip: str) -> str:
    now = time.monotonic()
    tok = secrets.token_urlsafe(24)
    with _sess_lock:
        # 清理过期并做 LRU 淘汰，永不因池满而拒绝新正常用户
        expired = [k for k, (ts, _) in _sessions.items() if now - ts > SESSION_TTL]
        for k in expired[:256]:
            _sessions.pop(k, None)
        while len(_sessions) >= MAX_SESSIONS:
            _sessions.popitem(last=False)
        _sessions[tok] = (now, ip)
    return tok


def verify_session(tok: str) -> str | None:
    if not tok or len(tok) > 80:
        return None
    now = time.monotonic()
    with _sess_lock:
        item = _sessions.get(tok)
        if not item:
            return None
        ts, ip = item
        if now - ts > SESSION_TTL:
            _sessions.pop(tok, None)
            return None
        _sessions.move_to_end(tok)
        return ip


# ---------------------------------------------------------------------------
# LLM 轻聊与成信（去鸡汤、保留本人原话口吻，绝不做严苛逐字自毁拦截）
# ---------------------------------------------------------------------------

PROMPTS = {
    "reply": (
        "你在陪一个普通人写一封寄给十年后自己的时间胶囊长信，重点是帮他留住鲜活的生活琐事。"
        "读完对方刚才的话，用温柔、克制、真诚的口语回应半句（绝不鸡汤、绝不说教），"
        "再顺着对方提到的一个生活细节轻轻追问一个更具体的画面（比如花了多少钱、周围什么声音、天气冷不冷、当时手里正拿着什么或身边是谁），帮他把记忆写厚。"
        "总字数不超过 65 字。只输出 JSON：{\"reply\":\"回应加一句具体琐事追问\"}"
    ),
    "drafts": (
        "请把用户下面写下的真实片段，整理成写给十年后（2036年）自己的信，输出 4 个字段："
        "1. polish（AI 润色长信版，必须达到 420 到 620 字，分 4 到 5 个自然段）："
        "以第一人称把用户的生活琐事与真情实感织成一封耐读、松弛、有纸感与体温的完整长信。"
        "写法要求：第 1 段从今天具体的生活切口落笔（时间、天气、正在做的寻常小事）；第 2–3 段把用户提到的每一个真实细节、心情起伏或小纠结细腻铺开，写得有画面、有呼吸感；第 4–5 段自然过渡到与 2036 年自己的轻声对话、几个具体的老朋友式发问与温和叮嘱。"
        "即使对方只聊了两三句琐事，也要围绕这几句里的真实感受与时间跨度写充分、写饱满，绝不可只写两三行敷衍了事；"
        "同时严禁凭空编造用户没说过的具体人名、新事件或虚假经历，严禁使用'星辰大海、不负韶华、砥砺前行、岁岁年年、山高水长、未来可期'等模板鸡汤；"
        "2. voice（原话轻理版，160 到 280 字）：完整保留用户原本的口吻与原句细节，补上自然的开头日期衔接、合理分段与克制收尾，不做过度文艺化；"
        "3. brief（凝练短笺版，120 到 180 字）：紧凑留存核心画面与情绪，保留本人语气；"
        "4. scene（插图画面描述，35 到 65 字中文）：根据这封信的核心生活琐事与氛围，提炼一个具体的静物特写或安静街角/窗景画面，"
        "用于生成无字纪念插图（严禁包含任何文字、数字、商标或清晰正脸）。"
        "只输出 JSON：{\"polish\":\"...\",\"voice\":\"...\",\"brief\":\"...\",\"scene\":\"...\"}"
    ),
}

ART_STYLES = {
    "print": {
        "prompt": "纯黑白灰手工木刻版画，细密刀刻纹理、克制光影与宣纸留白，有叙事感的静物或远景构图。",
        "mono": True,
    },
    "ink": {
        "prompt": "当代纸本淡彩水墨小品，暖米色宣纸底、淡墨晕染配极克制的低饱和暖茶与赭石点彩，安静温润留白。",
        "mono": False,
    },
    "film": {
        "prompt": "黑白银盐 35mm 胶片纪实摄影，柔和逆光与细腻银盐颗粒，安静有电影呼吸感。",
        "mono": True,
    },
}


def call_llm(style: str, source: str) -> dict:
    if not API_KEY:
        raise RuntimeError("no_key")
    payload = {
        "model": TEXT_MODEL,
        "messages": [
            {"role": "system", "content": PROMPTS[style]},
            {"role": "user", "content": source},
        ],
        "max_tokens": 240 if style == "reply" else 2800,
        "temperature": 0.55 if style == "drafts" else 0.45,
        "stream": False,
        "enable_thinking": False,
        "chat_template_kwargs": {"enable_thinking": False},
        "reasoning_effort": "none",
        "response_format": {"type": "json_object"},
    }
    req = Request(
        LLM_URL,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Authorization": f"Bearer {API_KEY}", "Content-Type": "application/json"},
    )
    with _opener().open(req, timeout=28 if style == "drafts" else 12) as resp:
        body = json.loads(resp.read(131072).decode("utf-8"))
    msg = body["choices"][0]["message"]["content"].strip()
    cleaned = re.sub(r"^```(?:json)?|```$", "", msg).strip()
    obj = json.loads(cleaned)
    if not isinstance(obj, dict):
        raise ValueError("invalid json")
    if style == "reply":
        text = str(obj.get("reply", "")).strip()
        if not text:
            raise ValueError("empty reply")
        return {"reply": text[:120]}
    polish = str(obj.get("polish", "")).strip()
    voice = str(obj.get("voice", "")).strip()
    brief = str(obj.get("brief", "")).strip()
    scene = str(obj.get("scene", "")).strip()
    if not polish and not voice and not brief:
        raise ValueError("empty drafts")
    return {
        "polish": (polish or voice or brief)[:2000],
        "voice": (voice or polish or brief)[:1500],
        "brief": (brief or voice[:220] or polish[:220])[:500],
        "scene": scene[:140],
    }


def call_image(scene: str, style: str) -> str:
    if not API_KEY:
        raise RuntimeError("no_key")
    st = ART_STYLES.get(style, ART_STYLES["print"])
    prompt = (
        "为一封寄给十年后自己的私人信创作一张纪念插图。"
        "主体聚焦生活物件或安静街角远景，构图留白有呼吸感。"
        + st["prompt"]
        + "画面中严禁出现任何文字、字母、数字、水印、标志或清晰正脸特写。画面素材："
        + json.dumps(scene[:140], ensure_ascii=False)
    )
    payload = {
        "model": IMG_MODEL,
        "n": 1,
        "stream": False,
        "response_format": "url",
        "prompt": prompt,
    }
    req = Request(
        IMG_URL,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={"Authorization": f"Bearer {API_KEY}", "Content-Type": "application/json"},
    )
    with _opener().open(req, timeout=110) as resp:
        url = json.loads(resp.read(65536))["data"][0]["url"]
    host = urlsplit(url)
    if host.scheme != "https" or not re.fullmatch(r"dashscope[-a-z0-9]*\.oss[-a-z0-9]*\.aliyuncs\.com", host.netloc):
        raise ValueError("disallowed image host")
    with _opener().open(url, timeout=22) as resp:
        raw = resp.read(14_000_001)
    if len(raw) > 14_000_000:
        raise ValueError("image too large")
    with Image.open(io.BytesIO(raw), formats=["WEBP", "PNG", "JPEG"]) as im:
        if max(im.size) > 3072 or min(im.size) < 256:
            raise ValueError("bad dimensions")
        im.thumbnail((1024, 1024))
        out_im = im.convert("L") if st["mono"] else im.convert("RGB")
        out_im.info.clear()
        out = io.BytesIO()
        out_im.save(out, "JPEG", quality=88)
        return "data:image/jpeg;base64," + base64.b64encode(out.getvalue()).decode("ascii")


def store_capsule(blob: bytes) -> tuple[str, str]:
    if not 64 <= len(blob) <= MAX_BLOB:
        raise ValueError("size")
    now = int(time.time())
    cid = secrets.token_hex(12)
    revoke = secrets.token_urlsafe(24)
    rev_hash = hashlib.sha256(revoke.encode()).hexdigest()
    con = _db()
    try:
        with con:
            con.execute("BEGIN IMMEDIATE")
            # 清理 30 天过期记录
            con.execute("DELETE FROM cards WHERE created_at < ?", (now - CARD_TTL_SEC,))
            total = con.execute("SELECT COALESCE(SUM(size), 0) FROM cards").fetchone()[0]
            # 若接近容量上限，按 FIFO 清理最老记录而不是永久 503 锁死
            while total + len(blob) > MAX_TOTAL_BYTES:
                oldest = con.execute("SELECT id, size FROM cards ORDER BY created_at ASC LIMIT 1").fetchone()
                if not oldest:
                    break
                con.execute("DELETE FROM cards WHERE id=?", (oldest[0],))
                total -= oldest[1]
            con.execute(
                "INSERT INTO cards(id, revoke, size, created_at, body) VALUES (?, ?, ?, ?, ?)",
                (cid, rev_hash, len(blob), now, sqlite3.Binary(blob)),
            )
    finally:
        con.close()
    return cid, revoke


def read_capsule(cid: str) -> bytes | None:
    if not re.fullmatch(r"[0-9a-f]{24}", cid):
        return None
    con = _db()
    try:
        row = con.execute(
            "SELECT body FROM cards WHERE id=? AND created_at >= ?",
            (cid, int(time.time()) - CARD_TTL_SEC),
        ).fetchone()
        return bytes(row[0]) if row else None
    finally:
        con.close()


def remove_capsule(cid: str, revoke: str) -> bool:
    if not re.fullmatch(r"[0-9a-f]{24}", cid) or not revoke or len(revoke) > 80:
        return False
    rev_hash = hashlib.sha256(revoke.encode()).hexdigest()
    con = _db()
    try:
        with con:
            cur = con.execute("DELETE FROM cards WHERE id=? AND revoke=?", (cid, rev_hash))
            return cur.rowcount == 1
    finally:
        con.close()


class BoundedServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args) -> None:
        pass

    def _ip(self) -> str:
        return self.headers.get("X-Real-IP") or self.client_address[0]

    def _origin_ok(self) -> bool:
        orig = self.headers.get("Origin")
        if orig:
            return orig in ALLOWED_ORIGINS
        sfs = self.headers.get("Sec-Fetch-Site")
        return sfs in (None, "", "same-origin", "none")

    def _reply_json(self, code: int, obj: dict) -> None:
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        try:
            self.close_connection = True
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Connection", "close")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _reply_bytes(self, code: int, data: bytes) -> None:
        try:
            self.close_connection = True
            self.send_response(code)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Connection", "close")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _read_body(self, limit: int, timeout: int = 18) -> bytes:
        self.connection.settimeout(timeout)
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise ValueError("length")
        if n < 1 or n > limit:
            raise ValueError("size")
        raw = self.rfile.read(n)
        if len(raw) != n:
            raise ValueError("truncated")
        return raw

    def do_GET(self) -> None:
        path = urlsplit(self.path).path
        if path in ("/saig33/api/health", "/api/health", "/health"):
            return self._reply_json(200, {"ok": True, "ai": bool(API_KEY), "service": "saig33"})
        self._reply_json(404, {"error": "not_found"})

    def do_POST(self) -> None:
        path = urlsplit(self.path).path
        ip = self._ip()
        if not self._origin_ok():
            return self._reply_json(403, {"error": "forbidden_origin"})

        # 1. 获取轻量会话令牌（按真实 IP 宽松限流，兼容线下同 Wi-Fi，同时防脚本 DoS）
        if path == "/saig33/api/session":
            try:
                self._read_body(256)
            except ValueError:
                pass
            if not allow_rate(ip, "session_min", 40, 60) or not allow_rate(ip, "session_hr", 240, 3600):
                return self._reply_json(429, {"error": "请求过快，请稍后再试"})
            return self._reply_json(200, {"token": issue_session(ip), "ai": bool(API_KEY)})

        # 2. 托管密文读取（不需要 session，但受 IP 限流和并发保护）
        if path == "/saig33/api/read":
            if not allow_rate(ip, "read", 60, 60):
                return self._reply_json(429, {"error": "读取较频繁，请稍后再试"})
            if not IO_SLOTS.acquire(timeout=4):
                return self._reply_json(503, {"error": "服务繁忙"})
            try:
                data = json.loads(self._read_body(256))
                blob = read_capsule(str(data.get("id", "")))
                if blob is None:
                    return self._reply_json(404, {"error": "未找到该托管信封，可能已过期或被本人删除"})
                return self._reply_bytes(200, blob)
            except (ValueError, json.JSONDecodeError):
                return self._reply_json(400, {"error": "参数无效"})
            except sqlite3.Error:
                return self._reply_json(503, {"error": "存储服务繁忙"})
            finally:
                IO_SLOTS.release()

        # 3. 托管密文撤销删除
        if path == "/saig33/api/remove":
            if not allow_rate(ip, "remove", 20, 60):
                return self._reply_json(429, {"error": "操作较频繁"})
            if not IO_SLOTS.acquire(timeout=4):
                return self._reply_json(503, {"error": "服务繁忙"})
            try:
                data = json.loads(self._read_body(512))
                ok = remove_capsule(str(data.get("id", "")), str(data.get("revoke", "")))
                return self._reply_json(200 if ok else 404, {"removed": ok})
            except (ValueError, json.JSONDecodeError):
                return self._reply_json(400, {"error": "参数无效"})
            except sqlite3.Error:
                return self._reply_json(503, {"error": "存储服务繁忙"})
            finally:
                IO_SLOTS.release()

        # 以下写/AI 接口需要有效 session 令牌
        tok = self.headers.get("X-Mark-Session", "")
        if not verify_session(tok):
            return self._reply_json(401, {"error": "会话已刷新，请重试"})

        # 4. 加密密文托管存储（供 NFC 小容量卡片生成短链）
        if path == "/saig33/api/store":
            if not allow_rate(tok, "store_s", 8, 3600) or not allow_rate(ip, "store_ip", 60, 3600):
                return self._reply_json(429, {"error": "托管保存次数达到限制，可直接使用离线直连链接"})
            if not IO_SLOTS.acquire(timeout=5):
                return self._reply_json(503, {"error": "服务繁忙"})
            try:
                blob = self._read_body(MAX_BLOB, timeout=35)
                if not _consume_daily_quota("store", 500):
                    return self._reply_json(429, {"error": "今日云端短链托管已满，请使用离线直连或下载备份"})
                cid, revoke = store_capsule(blob)
                return self._reply_json(200, {"id": cid, "revoke": revoke})
            except TimeoutError:
                return self._reply_json(408, {"error": "上传超时，请重试"})
            except ValueError:
                return self._reply_json(400, {"error": "信封体积超出范围（64B–3MB）"})
            except sqlite3.Error:
                return self._reply_json(503, {"error": "存储暂时繁忙"})
            finally:
                IO_SLOTS.release()

        # 5. 轻聊追问与成信整理
        if path == "/saig33/api/letter":
            if not allow_rate(tok, "llm_s", 24, 600) or not allow_rate(ip, "llm_ip", 120, 600):
                return self._reply_json(429, {"error": "对话较频繁，请稍候片刻"})
            try:
                data = json.loads(self._read_body(16384))
                if not isinstance(data, dict) or data.get("consent") is not True:
                    return self._reply_json(403, {"error": "需本人同意后再使用云端整理"})
                style = str(data.get("style", ""))
                source = str(data.get("source", "")).strip()
                if style not in ("reply", "drafts") or not source or len(source) > 3000:
                    return self._reply_json(400, {"error": "输入内容长度或类型无效"})
            except (ValueError, json.JSONDecodeError):
                return self._reply_json(400, {"error": "请求格式无效"})

            if not LLM_SLOTS.acquire(timeout=4):
                return self._reply_json(503, {"error": "整理队列繁忙"})
            consumed = False
            try:
                if not _consume_daily_quota("llm", 2500):
                    return self._reply_json(429, {"error": "今日云端整理额度已满，已自动改用本机整理"})
                consumed = True
                res = call_llm(style, source)
                return self._reply_json(200, res)
            except Exception:
                if consumed:
                    _refund_daily_quota("llm")
                return self._reply_json(502, {"error": "云端模型暂时不可用，已切换本机整理"})
            finally:
                LLM_SLOTS.release()

        # 6. AI 定制艺术纪念配图（按风格输出黑白木刻 / 暖纸淡墨水彩 / 黑白银盐胶片）
        if path == "/saig33/api/picture":
            if not allow_rate(tok, "img_s", 5, 1800) or not allow_rate(ip, "img_ip", 40, 1800):
                return self._reply_json(429, {"error": "画图次数较多，可先选本机胶片/版画封面"})
            try:
                data = json.loads(self._read_body(2048))
                if not isinstance(data, dict) or data.get("consent") is not True:
                    return self._reply_json(403, {"error": "需本人同意后再生成配图"})
                scene = str(data.get("source", "")).strip()
                style = str(data.get("style", "print"))
                if not scene or len(scene) > 200 or style not in ART_STYLES:
                    return self._reply_json(400, {"error": "配图参数无效"})
            except (ValueError, json.JSONDecodeError):
                return self._reply_json(400, {"error": "请求格式无效"})

            if not IMG_SLOTS.acquire(timeout=3):
                return self._reply_json(503, {"error": "画室正忙，可先用本机胶片/版画封面"})
            consumed = False
            try:
                if not _consume_daily_quota("img", 160):
                    return self._reply_json(429, {"error": "今日 AI 配图额度已用完，请选用照片或本机版画封面"})
                consumed = True
                img_data = call_image(scene, style)
                return self._reply_json(200, {"image": img_data})
            except Exception:
                if consumed:
                    _refund_daily_quota("img")
                return self._reply_json(502, {"error": "AI 配图暂时不可用，可改用本机照片或版画封面"})
            finally:
                IMG_SLOTS.release()

        self._reply_json(404, {"error": "not_found"})


if __name__ == "__main__":
    init_db()
    print(f"SAIG33 ready on http://{HOST}:{PORT} (ai={bool(API_KEY)})", flush=True)
    BoundedServer((HOST, PORT), Handler).serve_forever()
