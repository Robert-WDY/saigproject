"""#10 离线值守台，只依赖 Python 标准库。"""

import argparse
import errno
import hmac
import ipaddress
import json
import re
import secrets
import socket
import sqlite3
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from report_gen import csv_bytes, report
from schema import ACTIONS, CAMERAS, CHANNELS, OPERATORS, STATES, TOPICS, Invalid, stamp
from store import Desk

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
STATIC = {
    "": "text/html; charset=utf-8",
    "style.css": "text/css; charset=utf-8",
    "app.js": "text/javascript; charset=utf-8",
    "source.html": "text/html; charset=utf-8",
    "source.js": "text/javascript; charset=utf-8",
    "channels.css": "text/css; charset=utf-8",
    "map.js": "text/javascript; charset=utf-8",
    "icons.js": "text/javascript; charset=utf-8",
    "qr.js": "text/javascript; charset=utf-8",
    "logo.svg": "image/svg+xml",
}
ASSETS = {
    f"scenes/{s}.png"
    for s in ("street-scenes", "bike", "case", "parcel", "prop", "umbrella")
}
PRIVATE = [
    ipaddress.ip_network(net)
    for net in ("192.168.0.0/16", "172.16.0.0/12", "10.0.0.0/8")
]


def local_address(ip):
    a = ipaddress.ip_address(ip)
    return a.is_loopback or any(a in net for net in PRIVATE)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "Desk/1"
    sys_version = ""

    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(12)

    def session(self):
        return self.send(
            {
                "token": self.server.token,
                "cameras": CAMERAS,
                "channels": CHANNELS,
                "topics": TOPICS,
                "phone": self.server.require_code,
                "links": [] if self.server.require_code else self.server.links,
                "states": STATES,
                "actions": ACTIONS,
                "operators": OPERATORS,
            }
        )

    def pair(self, data):
        addr = self.client_address[0]
        with self.server.pair_lock:
            now = time.monotonic()
            failed = [t for t in self.server.failures.get(addr, []) if t > now - 60]
            if len(failed) >= 6:
                raise Invalid("尝试过多，请稍后再试", 429)
            if not hmac.compare_digest(
                str(data.get("pin", "")).encode(), self.server.pin.encode()
            ):
                self.server.failures[addr] = failed + [now]
                raise Invalid("连接码不匹配，请核对电脑启动窗口", 403)
            self.server.failures.pop(addr, None)
        return self.session()

    def send(self, obj, code=200, mime="application/json; charset=utf-8", extra=None):
        body = (
            obj
            if isinstance(obj, bytes)
            else json.dumps(obj, ensure_ascii=False).encode("utf8")
        )
        self.send_response(code)
        if code >= 400:
            self.close_connection = True
            self.send_header("Connection", "close")
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' blob: data:; "
            "style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; "
            "form-action 'self'; frame-ancestors 'none'; connect-src 'self'",
        )
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def dispatch(self):
        host = self.headers.get("Host", "")
        if not local_address(self.client_address[0]):
            raise Invalid("仅限本机或同一局域网", 403)
        if (
            host not in self.server.hosts
            or self.headers.get("Origin", "http://" + host) != "http://" + host
        ):
            raise Invalid("请从本机入口打开", 403)
        if self.headers.get("Sec-Fetch-Site", "same-origin") not in (
            "none",
            "same-origin",
        ):
            raise Invalid("请从本机入口打开", 403)
        path = urlsplit(self.path).path
        desk = self.server.desk
        get = self.command == "GET"
        res = path.removeprefix("/t01-10/")
        if get and path in ("/", "/t01-10"):
            return self.send(b"", 302, extra={"Location": "/t01-10/"})
        if get and path.startswith("/t01-10/") and res in STATIC:
            return self.send(
                (WEB / (res or "index.html")).read_bytes(), mime=STATIC[res]
            )
        if not path.startswith("/api/") and not (
            path.startswith("/t01-10/") and res in ASSETS
        ):
            raise Invalid("未找到该入口", 404)
        valid = hmac.compare_digest(
            self.headers.get("X-Desk-Token", "").encode(), self.server.token.encode()
        )
        if get and path == "/api/session":
            if self.server.require_code and not valid:
                raise Invalid("请输入电脑上的连接码", 401)
            return self.session()
        if not valid and not (
            self.server.require_code and not get and path == "/api/pair"
        ):
            raise Invalid("连接已失效，请刷新页面", 403)
        if get and res in ASSETS:
            return self.send((WEB / res).read_bytes(), mime="image/png")
        if get and path.startswith("/api/channel/") and not self.server.require_code:
            channel = path.split("/")[-1]
            if channel not in CHANNELS or channel == "desk":
                raise Invalid("没有该演练平台", 404)
            return self.send(
                {
                    "events": desk.board(channel),
                    "special": desk.special(),
                    "now": stamp(),
                }
            )
        if get and path == "/api/board":
            return self.send(
                {"events": desk.board(), "now": stamp(), "special": desk.special()}
            )
        if get and re.fullmatch(r"/api/picture/[1-9]\d{0,14}", path):
            return self.send(
                desk.picture(int(path.rsplit("/", 1)[1])), mime="image/png"
            )
        if get and path == "/api/verify":
            return self.send(desk.verify())
        if get and path == "/api/report":
            q = parse_qs(
                urlsplit(self.path).query, max_num_fields=4, keep_blank_values=True
            )
            return self.send(
                report(
                    desk.board(),
                    q.get("date", [stamp()[:10]])[0],
                    q.get("shift", ["all"])[0],
                )
            )
        if get and path == "/api/ledger.csv":
            return self.send(
                csv_bytes(desk.board()),
                mime="text/csv; charset=utf-8",
                extra={"Content-Disposition": "attachment; filename=desk-ledger.csv"},
            )
        if not get:
            if self.headers.get_content_type() != "application/json":
                raise Invalid("请提交 JSON", 415)
            size = int(self.headers.get("Content-Length", 0))
            if not 1 <= size <= (8 * 1024 * 1024 if path == "/api/events" else 8192):
                raise Invalid("请求大小超出范围", 413)
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict):
                raise Invalid("请检查字段")
            if self.server.require_code and path == "/api/pair":
                return self.pair(data)
            if path == "/api/events":
                return self.send(desk.create(data))
            if path == "/api/review":
                return self.send(desk.review(data))
            if path == "/api/special":
                return self.send(desk.special(data))
        raise Invalid("未找到该入口", 404)

    def do_GET(self):
        try:
            self.dispatch()
        except Invalid as error:
            self.send({"error": str(error)}, error.code)
        except (ValueError, TypeError, RecursionError):
            self.send({"error": "请检查数据格式"}, 400)
        except (ConnectionError, TimeoutError):
            pass
        except (OSError, sqlite3.Error):
            self.send({"error": "读取文件或本地库失败，请检查目录权限和剩余空间"}, 500)

    do_POST = do_GET


class DeskServer(ThreadingHTTPServer):
    # 同次接入可触发多页并发拉取，给图片与回执预留等待队列。
    request_queue_size = 64
    # Windows SO_REUSEADDR 可以允许第二个应用在同一端口监听，造成两套演练库混用。
    allow_reuse_address = sys.platform != "win32"


def make_server(
    folder, port=19310, bind="127.0.0.1", demo=False, require_code=False, shared=None
):
    if not local_address(bind) or (
        not ipaddress.ip_address(bind).is_loopback and not require_code
    ):
        raise ValueError("只允许本机或有连接码的私网地址")
    desk = shared or Desk(folder)
    if demo:
        desk.seed()
    application = DeskServer((bind, port), Handler)
    application.token = secrets.token_hex(24)
    application.require_code = require_code
    application.links = []
    application.pin = f"{secrets.randbelow(10**8):08}"
    application.pair_lock = threading.Lock()
    application.failures = {}
    application.desk = desk
    application.hosts = {
        f"{host}:{application.server_port}" for host in (bind, "localhost")
    }
    return application


def lan_ips():
    addresses = {
        info[4][0]
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)
    }
    return sorted(
        a
        for a in addresses
        if local_address(a) and not ipaddress.ip_address(a).is_loopback
    )


def main():
    cli = argparse.ArgumentParser(description="江岸值守台 · T01 #10")
    cli.add_argument("--port", type=int, default=19310)
    cli.add_argument("--data", type=Path, default=ROOT / "data")
    cli.add_argument("--open", action="store_true", help="在本机打开浏览器")
    cli.add_argument(
        "--lan", action="store_true", help="另开局域网手机入口，仅在受信网络使用"
    )
    cli.add_argument("--empty", action="store_true", help="新库不填演练数据")
    cli.add_argument("--practice", action="store_true", help="新建单独演练库，保留原库")
    args = cli.parse_args()
    if args.practice:
        args.data = args.data / (
            "practice-" + stamp().replace(":", "") + "-" + secrets.token_hex(2)
        )
    try:
        app = make_server(args.data, args.port, demo=not args.empty)
    except OSError as exc:
        # 在 Windows，WinError 10013 转成 PermissionError 后 errno 可能为 13。
        address_busy = exc.errno == errno.EADDRINUSE or getattr(
            exc, "winerror", None
        ) in (10048, 10013)
        if args.port != 19310 or not address_busy:
            raise
        app = make_server(args.data, 0, demo=not args.empty)
        print("默认端口已占用，使用下方新的本机端口。")
    url = f"http://127.0.0.1:{app.server_port}/t01-10/"
    phones = []
    print("江岸值守台 · 本机离线演练", url, flush=True)
    print("数据目录", args.data.resolve(), "  停止请按 Ctrl+C。", flush=True)
    if args.lan:
        print(
            "仅限可信局域网演练，手机与本机共享全部提示和复核权限。关闭本窗口即停止服务。"
        )
        for ip in lan_ips():
            try:
                phone = make_server(
                    args.data, app.server_port, ip, require_code=True, shared=app.desk
                )
            except OSError:
                continue
            phones.append(phone)
            app.links.append(f"http://{ip}:{app.server_port}/t01-10/")
            threading.Thread(target=phone.serve_forever, daemon=True).start()
            print(
                f"手机入口 http://{ip}:{app.server_port}/t01-10/    连接码 {phone.pin}",
                flush=True,
            )
        if not phones:
            print("没有可用私网地址，请使用电脑浏览器的手机布局。")
    if args.open:
        threading.Timer(0.3, webbrowser.open, (url,)).start()
    try:
        app.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        for phone in phones:
            phone.shutdown()
            phone.server_close()
        app.server_close()


if __name__ == "__main__":
    main()
