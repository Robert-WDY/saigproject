"""SAIG #25 HTTP 服务（纯离线本地执行，含限流、CSP 与安全头、流式静态托管）"""

from __future__ import annotations

import base64
import collections
import json
import mimetypes
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

from engine25 import MAX_UPLOAD_BYTES, inspect_image, write_compliant_copy

ROOT = Path(__file__).resolve().parent
WEB_DIR = ROOT.parent / "frontend"
if not WEB_DIR.is_dir():
    WEB_DIR = ROOT / "web"
from review import summarize

HOST = "127.0.0.1"
PORT = 19325

_rate_lock = threading.Lock()
_rate_buckets: collections.OrderedDict[tuple[str, str], collections.deque[float]] = collections.OrderedDict()
_infer_slots = threading.BoundedSemaphore(3)


def allow_rate(ip: str, bucket: str, limit: int, window: int = 60) -> bool:
    now = time.monotonic()
    key = (ip or "local", bucket)
    with _rate_lock:
        dq = _rate_buckets.setdefault(key, collections.deque())
        while dq and dq[0] < now - window:
            dq.popleft()
        if len(dq) >= limit:
            return False
        dq.append(now)
        _rate_buckets.move_to_end(key)
        while len(_rate_buckets) > 2048:
            _rate_buckets.popitem(last=False)
        return True


def _safe_static(base: Path, rel: str) -> Path | None:
    clean = unquote(rel).lstrip("/")
    if not clean:
        clean = "index.html"
    if ".." in clean or "\\" in clean or "\x00" in clean:
        return None
    target = (base / clean).resolve()
    try:
        target.relative_to(base.resolve())
    except ValueError:
        return None
    return target if target.is_file() else None


class BoundedThreadingServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args) -> None:
        pass

    def _client_ip(self) -> str:
        return self.headers.get("X-Real-IP") or self.client_address[0]

    def _send_bytes(self, status: int, body: bytes, content_type: str, extra: dict[str, str] | None = None) -> None:
        try:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                "img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; "
                "frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'",
            )
            if extra:
                for k, v in extra.items():
                    self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _json(self, status: int, obj: dict) -> None:
        raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self._send_bytes(status, raw, "application/json; charset=utf-8", {"Cache-Control": "no-store"})

    def do_HEAD(self) -> None:
        path = urlsplit(self.path).path
        if path in ("/api/health", "/health"):
            self._send_bytes(200, b"", "application/json; charset=utf-8")
            return
        target = _safe_static(WEB_DIR, path)
        if not target:
            self._send_bytes(404, b"", "text/plain; charset=utf-8")
            return
        ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        self._send_bytes(200, b"", ctype)

    def do_GET(self) -> None:
        self.connection.settimeout(20)
        path = urlsplit(self.path).path
        if path in ("/api/health", "/health"):
            return self._json(200, {"ok": True, "service": "saig25", "standard": "GB 45438-2025", "offline": True})

        target = _safe_static(WEB_DIR, path)
        if not target:
            return self._json(404, {"error": "页面不存在"})
        ctype = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        if ctype.startswith(("text/", "application/javascript")):
            ctype += "; charset=utf-8"
        cache = "no-cache" if target.suffix in (".html", ".js", ".css") else "public, max-age=3600"
        self._send_bytes(200, target.read_bytes(), ctype, {"Cache-Control": cache})

    def _read_body(self, max_len: int) -> bytes:
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise ValueError("无效的请求长度")
        if n <= 0 or n > max_len:
            raise ValueError(f"上传文件大小需在 1 字节至 {max_len // (1024 * 1024)} MB 之间")
        self.connection.settimeout(45)
        raw = self.rfile.read(n)
        if len(raw) != n:
            raise ValueError("文件上传不完整，请重试")
        return raw

    def do_POST(self) -> None:
        path = urlsplit(self.path).path
        ip = self._client_ip()
        if path not in ("/api/check", "/api/mark", "/api/review"):
            return self._json(404, {"error": "接口不存在"})

        if not allow_rate(ip, path, 60 if path == "/api/check" else 30, 60):
            return self._json(429, {"error": "请求过于频繁，请稍后再试"})

        if path == "/api/review":
            try:
                rows = json.loads(self._read_body(1024 * 1024))
                return self._json(200, summarize(rows))
            except (ValueError, RecursionError):
                return self._json(400, {"error": "无效的复核数据"})

        if not _infer_slots.acquire(timeout=8):
            return self._json(503, {"error": "识别队列繁忙，请稍后重试"})
        try:
            t0 = time.monotonic()
            if path == "/api/check":
                raw = self._read_body(MAX_UPLOAD_BYTES)
                res = inspect_image(raw)
                res["elapsed_ms"] = round((time.monotonic() - t0) * 1000)
                return self._json(200, res)

            # /api/mark: 接收二进制图片，参数通过 Base64/UTF-8 Header 传递，避免 JSON 膨胀
            raw = self._read_body(MAX_UPLOAD_BYTES)
            meta_b64 = self.headers.get("X-Mark-Options", "")
            if not meta_b64 or len(meta_b64) > 2048:
                raise ValueError("缺少写入参数")
            opts = json.loads(base64.b64decode(meta_b64).decode("utf-8"))
            if not isinstance(opts, dict):
                raise ValueError("写入参数格式无效")

            result = write_compliant_copy(
                raw,
                actor_name=str(opts.get("actor", "")),
                label_code=str(opts.get("label", "1")),
                add_visible=bool(opts.get("add_visible", False)),
                visible_text=str(opts.get("visible_text", "AI生成")),
                visible_pos=str(opts.get("visible_pos", "br")),
                reserved_note=str(opts.get("note", "")),
            )
            out_bytes = result.pop("bytes")
            result["bytes_b64"] = base64.b64encode(out_bytes).decode("ascii")
            result["elapsed_ms"] = round((time.monotonic() - t0) * 1000)
            return self._json(200, result)
        except ValueError as exc:
            return self._json(400, {"error": str(exc)})
        except Exception:
            return self._json(500, {"error": "图片处理异常，请检查文件完整性后重试"})
        finally:
            _infer_slots.release()


if __name__ == "__main__":
    # 启动前预热 OCR 引擎，避免首包冷启动抖动
    from PIL import Image
    import io

    buf = io.BytesIO()
    Image.new("RGB", (64, 64), "white").save(buf, format="PNG")
    inspect_image(buf.getvalue())
    print(f"SAIG25 ready on http://{HOST}:{PORT}", flush=True)
    BoundedThreadingServer((HOST, PORT), Handler).serve_forever()
