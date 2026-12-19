"""T02 gateway. Run python server.py, then open http://127.0.0.1:19502/t02/."""

from __future__ import annotations
import argparse
import base64
import mimetypes
import os
import re
import secrets
import threading
import traceback
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

from campus import NAMES, KINDS, STYLES, PLACES, Refusal, require
from orders import REASONS, JUDGMENTS
from peers import Base, Cluster, LocalHTTP
from protocol import agent_card, VERSION, error
from store import Desk
from understand import DraftModel
from meals import Meals

WEB = Path(__file__).parent / "web"
PUBLIC = "https://projects.wuduoyi.cn/t02"
CSP = "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'"


def qr_image(text):
    try:
        import qrcode
    except ImportError:
        return None
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=4)
    qr.add_data(text)
    qr.make(fit=True)
    matrix = qr.get_matrix()
    n = len(matrix)
    d = "".join(
        f"M{x} {y}h1v1h-1z"
        for y, row in enumerate(matrix)
        for x, b in enumerate(row)
        if b
    )
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n} {n}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path fill="#102f36" d="{d}"/></svg>'
    return "data:image/svg+xml;base64," + base64.b64encode(svg.encode()).decode()


class Gateway(Base):
    @property
    def desk(self):
        return self.server.desk

    def do_GET(self):
        self.dispatch(False)

    def do_HEAD(self):
        self.dispatch(False)

    def do_POST(self):
        self.dispatch(True)

    def dispatch(self, post):
        parsed = urlsplit(self.path)
        path = parsed.path
        root = self.server.base
        try:
            token = self.headers.get("Authorization", "").removeprefix("Bearer ")
            if not self.headers.get("Authorization", "").startswith("Bearer "):
                token = ""
            if self.headers.get("Origin") and post:
                require(
                    secrets.compare_digest(
                        self.headers["Origin"].encode(),
                        root.removesuffix("/t02").encode(),
                    ),
                    "请从本应用打开。",
                    403,
                )
            ip = (
                self.headers.get("X-T02-Client", "local")[:80]
                if root == PUBLIC
                else self.client_address[0]
            )
            rpc = re.fullmatch(r"/t02/agents/(\d{1,2})/rpc", path)
            card = re.fullmatch(
                r"/t02/agents/(\d{1,2})/\.well-known/agent-card.json", path
            )
            if card or rpc:
                require(int((card or rpc)[1]) < len(NAMES), "找不到该豚豚。", 404)
            if not post:
                if card or path == "/t02/.well-known/agent-card.json":
                    return self.send_data(
                        200, agent_card(root, int(card[1]) if card else 2)
                    )
                if path == "/t02/api/health":
                    hosts = self.desk.cluster.health()
                    return self.send_data(
                        200 if hosts == 4 else 503,
                        dict(
                            ok=hosts == 4,
                            hosts=hosts,
                            agents=len(NAMES),
                            protocol=VERSION,
                            model=bool(self.desk.model.key),
                        ),
                    )
                if path == "/t02/api/config":
                    return self.send_data(
                        200,
                        dict(
                            names=NAMES,
                            kinds=KINDS,
                            tones=STYLES,
                            places=list(PLACES),
                            reasons=REASONS,
                            verdicts=JUDGMENTS,
                            version=VERSION,
                        ),
                    )
                if path in ("/t02/api/state", "/t02/api/wire", "/t02/api/records"):
                    since = parse_qs(parsed.query).get("since", [None])[0]
                    return self.send_data(
                        200,
                        self.desk.handle(
                            token, kind=path.rsplit("/", 1)[1], since=since
                        ),
                    )
                if path == "/" or path == "/t02":
                    return self.send_data(302, b"", headers={"Location": "/t02/"})
                # Production uses Caddy's explicitly staged static tree instead.
                if root != PUBLIC and path.startswith("/t02/"):
                    if (
                        path == "/t02/"
                        and self.desk.model.key
                        and not re.search(r"(?:^|&)classic(?:=|&|$)", parsed.query)
                    ):
                        return self.send_data(
                            302, b"", headers={"Location": "/t02/meal.html"}
                        )
                    local = path[len("/t02/") :] or "index.html"
                    if re.fullmatch(r"1[1-6]/", local):
                        local += "index.html"
                    require(
                        re.fullmatch(
                            r"(?:1[1-6]/)?[a-zA-Z0-9_-]+\.(html|js|json|css|svg|png|webp|ico)",
                            local,
                        )
                        and (WEB / local).is_file(),
                        "资源不存在。",
                        404,
                    )
                    mime = mimetypes.guess_type(local)[0] or "application/octet-stream"
                    return self.send_data(
                        200,
                        (WEB / local).read_bytes(),
                        mime,
                        headers={"Content-Security-Policy": CSP},
                    )
                return self.send_data(404, {"error": "地址不存在。"})
            try:
                body = self.read_data(184320 if path == "/t02/api/meal" else 12288)
            except (RecursionError, UnicodeError, ValueError, OverflowError):
                return self.send_data(
                    400,
                    error(None, -32700, "Parse error")
                    if rpc
                    else {"error": "请发送有效的 JSON。"},
                )
            if rpc:
                space = self.desk.sandbox(token)
                self.desk.limits.take((ip, "rpc"), 240)
                if self.headers.get("X-T02-Skill") == "campus.events":
                    # The public lab is a stateless consumer. It cannot enqueue to any participant's order.
                    from meal_events import ack

                    dest = int(rpc[1])
                    sender = 0
                    if not dest:
                        try:
                            sender = body["params"]["message"]["parts"][0]["data"][
                                "peer"
                            ]
                        except (KeyError, IndexError, TypeError):
                            sender = -1
                    if self.headers.get("A2A-Version") != "1.0":
                        return self.send_data(
                            200, error(None, -32602, "A2A-Version 1.0 required")
                        )
                    return self.send_data(200, ack(body, dest, sender))
                if self.headers.get("X-T02-Skill") == "campus.meal":
                    self.desk.limits.take((ip, "mealLab"), 6)
                    self.desk.limits.take("mealLab", 12)
                    try:
                        require(
                            self.headers.get("A2A-Version") == "1.0",
                            "需要 A2A 1.0",
                            422,
                        )
                        result = self.server.meals.lab(space, int(rpc[1]), body)
                    except (
                        KeyError,
                        ValueError,
                        TypeError,
                        IndexError,
                        Refusal,
                        AttributeError,
                    ):
                        result = error(
                            body.get("id") if isinstance(body, dict) else None,
                            -32602,
                            "Use the documented fictional meal fields",
                        )
                    return self.send_data(200, result)
                result = self.desk.cluster.lab(
                    space, int(rpc[1]), body, self.headers.get("A2A-Version", "")
                )
                return self.send_data(200, result)
            require(type(body) is dict, "请求格式错误。", 400)
            if path == "/t02/api/meal":
                self.desk.limits.take((ip, "meals"), 480)
                try:
                    out = self.server.meals.call(token, body, ip)
                    topic = self.headers.get("X-T02-Topic", "")
                    entry = f"/{topic}/" if re.fullmatch("1[1-6]", topic) else "/meal.html"
                    if out.get("poolKey"):
                        out["qr"] = qr_image(root + entry + "#pool=" + out["poolKey"])
                    if out.get("ticket"):
                        out["qr"] = qr_image(root + entry + "#guest=" + out["ticket"])
                except (KeyError, ValueError, TypeError):
                    raise Refusal("字段不完整或格式不对。", 422)
            elif path == "/t02/api/create":
                self.desk.limits.take((ip, "room"), 45)
                self.desk.limits.take("create", 180)
                out = self.desk.create()
            elif path == "/t02/api/lab":
                self.desk.limits.take((ip, "lab"), 30)
                self.desk.limits.take("lab", 120)
                out = self.desk.lab()
            elif path == "/t02/api/access":
                self.desk.limits.take((ip, "invite"), 130)
                out = self.desk.grant(token, body.get("actor"), body.get("mode"))
                if body.get("mode") == "ticket":
                    url = root + "/#join=" + out["token"]
                    out.update(qr=qr_image(url), url=url)
            elif path == "/t02/api/join":
                out = self.desk.join(body.get("ticket"))
            elif path == "/t02/api/leave":
                out = self.desk.leave(token)
            elif path == "/t02/api/act":
                self.desk.limits.take((ip, "act"), 480)
                out = self.desk.handle(token, body=body)
            else:
                raise Refusal("地址不存在。", 404)
            self.send_data(200, out)
        except Refusal as e:
            self.send_data(
                e.status,
                {"error": str(e)},
                headers={"WWW-Authenticate": "Bearer"} if e.status == 401 else None,
            )
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception:
            traceback.print_exc()
            self.send_data(
                503, {"error": "服务暂时不可用，刷新后核对进度。不要重复确认。"}
            )


def launch(port, path, public=False, ttl=600, *, local_model=False):
    path = Path(path)
    path.mkdir(parents=True, exist_ok=True)
    key = None
    if (public or local_model) and os.environ.get("CREDENTIALS_DIRECTORY"):
        key = (
            (Path(os.environ["CREDENTIALS_DIRECTORY"]) / "contest.key")
            .read_text()
            .strip()
        )
    if local_model and not key:
        raise SystemExit(
            "Set CREDENTIALS_DIRECTORY to a private directory with a nonempty contest.key before using --with-model."
        )
    server = LocalHTTP(("127.0.0.1", port), Gateway)
    server.base = PUBLIC if public else f"http://127.0.0.1:{port}/t02"
    cluster = Cluster(path, list(range(port + 1, port + 5)))
    stop = threading.Event()
    try:
        cluster.start()
        server.desk = Desk(path / "rooms.db", cluster, DraftModel(key), ttl=ttl)
        server.desk.purge()
        server.meals = Meals(path / "meals.db", server.desk)

        def housekeeping():
            n = 0
            while not stop.wait(0.5):
                try:
                    server.desk.tick()
                    server.meals.tick()
                    n += 1
                    if n % 240 == 0:
                        server.desk.purge()
                except Exception:
                    traceback.print_exc()

        threading.Thread(target=housekeeping, daemon=True).start()
        print(f"T02 ready {server.base}/", flush=True)
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        stop.set()
        cluster.close()
        server.server_close()


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--port", type=int, default=19502)
    args.add_argument("--data", default=str(Path(__file__).parent / "state"))
    args.add_argument("--cloud", action="store_true")
    args.add_argument("--ttl", type=int, default=600)
    opts = args.parse_args()
    launch(opts.port, opts.data, opts.cloud, opts.ttl)
