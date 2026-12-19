"""Four independent HTTP hosts: home + three candidate pools. No browser can reach their control plane."""

from __future__ import annotations

import http.client
import json
import multiprocessing as mp
import os
import re
import secrets
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from campus import NAMES
from meal_agent import worker_runner
from protocol import TaskStore, agent_card, dumps, VERSION, uid, valid_id, error


def shard(i):
    return 0 if i == 0 else (i - 1) % 3 + 1


def target(ports, i):
    return f"http://127.0.0.1:{ports[shard(i)]}"


def exchange(port, path, secret, data=None, timeout=4, headers=None):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=timeout)
    try:
        h = {
            "Authorization": "Bearer " + secret,
            "A2A-Version": VERSION,
            "Content-Type": "application/json",
            **(headers or {}),
        }
        conn.request(
            "GET" if data is None else "POST",
            path,
            None if data is None else dumps(data).encode(),
            h,
        )
        res = conn.getresponse()
        body = res.read(262144)
        if res.status != 200:
            raise ConnectionError(f"Peer HTTP {res.status}")
        return json.loads(body)
    finally:
        conn.close()


def validate_obj(raw):
    def unique_pairs(pairs):
        obj = dict(pairs)
        if len(obj) != len(pairs):
            raise ValueError("duplicate")
        return obj

    def invalid(_):
        raise ValueError("invalid number")

    request = json.loads(
        raw.decode("utf8"), object_pairs_hook=unique_pairs, parse_constant=invalid
    )
    # Reject invalid unicode and non-finite numbers before storing any input.
    dumps(request).encode()
    return request


class LocalHTTP(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 64

    def get_request(self):
        sock, addr = super().get_request()
        sock.settimeout(10)
        return sock, addr


class Base(BaseHTTPRequestHandler):
    server_version = "T02"
    sys_version = ""

    def log_message(self, *args):
        pass

    def send_data(
        self, code, data, kind="application/json; charset=utf-8", headers=None
    ):
        if isinstance(data, str):
            data = data.encode()
        if not isinstance(data, bytes):
            data = dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def read_data(self, limit):
        if self.headers.get_content_type() not in (
            "application/json",
            "application/a2a+json",
        ) or self.headers.get("Transfer-Encoding"):
            raise ValueError()
        n = int(self.headers.get("Content-Length", "-1"))
        if not 0 < n <= limit:
            raise ValueError()
        return validate_obj(self.rfile.read(n))


class Receiver(Base):
    def authorize(self):
        return secrets.compare_digest(
            self.headers.get("Authorization", "").encode(),
            ("Bearer " + self.server.key).encode(),
        )

    def do_GET(self):
        if not self.authorize():
            return self.send_data(403, {})
        if self.path == "/health":
            return self.send_data(200, dict(shard=self.server.num, process=os.getpid()))
        matched = re.fullmatch(
            r"/agents/(\d{1,2})/\.well-known/agent-card.json", self.path
        )
        if not matched:
            return self.send_data(404, {})
        i = int(matched[1])
        if i >= len(NAMES) or shard(i) != self.server.num:
            return self.send_data(404, {})
        self.send_data(200, agent_card(target(self.server.ports, i), i))

    def do_POST(self):
        if not self.authorize():
            return self.send_data(403, {})
        try:
            body = self.read_data(65536)
            if self.path == "/meal-policy":
                i = body["agent"]
                if shard(i) != self.server.num or not body["space"].startswith("meal:"):
                    return self.send_data(403, {})
                with self.server.runner.lock:
                    while len(self.server.mealPolicies) >= 2048:
                        self.server.mealPolicies.pop(
                            next(iter(self.server.mealPolicies))
                        )
                    self.server.mealPolicies[body["space"], i] = body["policy"]
                return self.send_data(200, {"ok": True})
            if self.path == "/configure":
                i = body["agent"]
                if shard(i) != self.server.num:
                    return self.send_data(404, {})
                self.server.store.configure(
                    f"{body['space']}:{i}", body["policy"], body["count"]
                )
                return self.send_data(200, {"ok": True})
            if self.path == "/emit":
                return self.send_data(200, self.deliver(body))
            match = re.fullmatch(r"/agents/(\d{1,2})/rpc", self.path)
            if not match:
                return self.send_data(404, {})
            i = int(match[1])
            if i >= len(NAMES) or shard(i) != self.server.num:
                return self.send_data(404, {})
            space = self.headers["X-Space"]
            sender = int(self.headers["X-Actor"])
            if not valid_id(space):
                return self.send_data(403, {})
            if space.startswith("meal:event:"):
                from meal_events import ack

                return self.send_data(200, ack(body, i, sender))
            elif space.startswith("meal:"):
                try:
                    policy = self.server.mealPolicies[space, i]
                    result = self.server.runner.reply(space, i, sender, body, policy)
                except Exception as exc:
                    print(
                        "meal-validation",
                        type(exc).__name__,
                        [
                            (f.name, f.lineno)
                            for f in traceback.extract_tb(exc.__traceback__)[-3:]
                        ],
                        flush=True,
                    )
                    result = error(
                        body.get("id"), -32603, "No validated model response"
                    )
                return self.send_data(200, result)
            result = self.server.store.call(
                space, i, sender, body, self.headers.get("A2A-Version", "")
            )
            self.send_data(200, result)
        except (OSError, http.client.HTTPException):
            self.send_data(503, {"ok": False})
        except (KeyError, TypeError, RecursionError, ValueError, OverflowError):
            self.send_data(400, error(None, -32700, "Parse error"))
        except Exception:
            traceback.print_exc()
            self.send_data(500, error(None, -32603, "Internal error"))

    def deliver(self, b):
        # Discovery is performed by the sending agent host. Never follow user-supplied URLs.
        sender, dest = b["sender"], b["dest"]
        ports, key = self.server.ports, self.server.key
        if (
            shard(sender) != self.server.num
            or sender == dest
            or (sender != 0 and dest != 0)
        ):
            raise ValueError()
        port = ports[shard(dest)]
        path = f"/agents/{dest}"
        start = time.monotonic()
        card = exchange(port, path + "/.well-known/agent-card.json", key)
        allowed = {
            "url": target(ports, dest) + path + "/rpc",
            "protocolVersion": VERSION,
            "protocolBinding": "JSONRPC",
        }
        if allowed not in card["supportedInterfaces"] or not any(
            s["id"]
            == (
                "campus.events"
                if b["space"].startswith("meal:event:")
                else "campus.meal"
                if b["space"].startswith("meal:")
                else "campus.negotiation"
            )
            for s in card["skills"]
        ):
            raise OSError("unavailable")
        request = b["req"]
        # The local recipient's host keeps the exact human-approved version
        # before it sends an offer back to the requester's independent host.
        if sender > 0 and request["method"] == "SendMessage":
            outgoing = request["params"]["message"]
            if outgoing["parts"][0]["data"].get("action") == "offer":
                self.server.store.remember_offer(b["space"], sender, outgoing)
        outbound = {"X-Space": b["space"], "X-Actor": str(sender)}
        res = exchange(
            port,
            path + "/rpc",
            key,
            request,
            headers=outbound,
            timeout=2
            if b["space"].startswith("meal:event:")
            else 151
            if b["space"].startswith("meal:")
            else 4,
        )
        if res.get("id") != request["id"] or res.get("jsonrpc") != "2.0":
            raise OSError("invalid response")
        return dict(
            sender=sender,
            dest=dest,
            agent=card["name"],
            skill="campus.events"
            if b["space"].startswith("meal:event:")
            else "campus.meal"
            if b["space"].startswith("meal:")
            else card["skills"][0]["id"],
            binding="JSONRPC",
            version=VERSION,
            req=request,
            res=res,
            ms=round((time.monotonic() - start) * 1000, 2),
        )


def serve_worker(num, ports, key, path):
    httpd = LocalHTTP(("127.0.0.1", ports[num]), Receiver)
    httpd.runner = worker_runner()
    httpd.mealPolicies = {}
    httpd.key = key
    httpd.num = num
    httpd.ports = ports
    httpd.store = TaskStore(Path(path) / f"worker-{num}.db")
    httpd.store.clean()

    def purge():
        while True:
            time.sleep(300)
            httpd.store.clean()

    threading.Thread(target=purge, daemon=True).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass


class Cluster:
    def __init__(self, path, ports):
        self.path = path
        self.ports = ports
        self.key = secrets.token_urlsafe(32)
        self.context = mp.get_context("spawn")
        self.procs = {}
        self.stop = threading.Event()

    def spawn(self, n):
        proc = self.context.Process(
            target=serve_worker,
            args=(n, self.ports, self.key, self.path),
            daemon=True,
            name=f"campus-agent-{n}",
        )
        proc.start()
        self.procs[n] = proc

    def start(self):
        for n in range(4):
            self.spawn(n)
        for _ in range(120):
            if not all(p.is_alive() for p in self.procs.values()):
                raise RuntimeError("Agent host unavailable")
            if self.health() == 4:
                break
            time.sleep(0.075)
        else:
            raise RuntimeError("Timed out starting agent hosts")

        def watch():
            while not self.stop.wait(2):
                for n, p in list(self.procs.items()):
                    if not p.is_alive() and not self.stop.is_set():
                        p.join(0.1)
                        self.spawn(n)

        threading.Thread(target=watch, daemon=True).start()
        return self

    def close(self):
        self.stop.set()
        for p in self.procs.values():
            if p.is_alive():
                p.terminate()
        for p in self.procs.values():
            p.join(2)

    def health(self):
        seen = set()
        for n, port in enumerate(self.ports):
            try:
                reply = exchange(port, "/health", self.key, timeout=0.5)
                if reply["shard"] == n:
                    seen.add(reply["process"])
            except (OSError, http.client.HTTPException):
                pass
        return len(seen)

    def configure(self, space, i, policy, count):
        # Provision the recipient directly. This is never visible to the sending agent.
        return exchange(
            self.ports[shard(i)],
            "/configure",
            self.key,
            dict(space=space, agent=i, policy=policy, count=count),
        )

    def emit_event(self, space, job):
        if not space.startswith("meal:event:"):
            raise ValueError()
        return self.emit(space, job)

    def emit(self, space, job):
        return exchange(
            self.ports[shard(job["sender"])],
            "/emit",
            self.key,
            dict(space=space, sender=job["sender"], dest=job["dest"], req=job["req"]),
            timeout=3
            if space.startswith("meal:event:")
            else 154
            if space.startswith("meal:")
            else 9,
        )

    def lab(self, space, i, request, version):
        assert space.startswith("lab:")
        return exchange(
            self.ports[shard(i)],
            f"/agents/{i}/rpc",
            self.key,
            request,
            headers={"X-Space": space, "X-Actor": "-1", "A2A-Version": version},
        )


def message(
    sender, dest, context, data=None, task=None, method="SendMessage", quote=None
):
    rid = uid()
    if method == "SendMessage":
        m = dict(
            messageId=uid(),
            contextId=context,
            role="ROLE_USER",
            parts=[dict(data=data, mediaType="application/json")],
        )
        if task:
            m["taskId"] = task
        params = dict(
            message=m,
            configuration=dict(
                acceptedOutputModes=["application/json", "text/plain"], historyLength=0
            ),
        )
    else:
        params = {"id": task}
        if method == "GetTask":
            params["historyLength"] = 0
    return dict(
        sender=sender,
        dest=dest,
        req=dict(jsonrpc="2.0", method=method, id=rid, params=params),
        purpose=data["action"] if data else method,
        quote=quote,
        attempt=0,
        next=0,
    )
