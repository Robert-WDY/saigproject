"""Local first T03 application. All public pages use relative URLs so a reverse proxy can mount /t03/."""

import argparse
import asyncio
import base64
import collections
import hashlib
import hmac
import re
import secrets
import ipaddress
import json
from pathlib import Path
import sqlite3
import socket
import subprocess
import time
import webbrowser

from aiohttp import web, WSMsgType

import care
import db
import seed
import shop
import intelligence
import dining
from db import Problem, Store, get, require, transaction

ROOT = Path(__file__).resolve().parent


def lan_ip():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("192.0.2.1", 1))
            ip = ipaddress.ip_address(sock.getsockname()[0])
            if ip.is_private and not ip.is_loopback:
                return str(ip)
    except OSError:
        pass
    return None


class Voice:
    def __init__(self):
        self.proc = None
        self.lock = asyncio.Lock()
        self.base = next(
            (
                x
                for x in (ROOT, ROOT.parent / "saig18")
                if (x / "model/model.int8.onnx").is_file() and (x / "runtime/python.exe").is_file()
            ),
            None,
        )

    async def stop(self):
        if self.proc and self.proc.returncode is None:
            self.proc.terminate()
            await self.proc.wait()
        self.proc = None

    async def listen(self, pcm):
        require(self.base, "此版本没有本地语音模型，可改用键盘语音输入", 503)
        require(6000 <= len(pcm) <= 970000 and len(pcm) % 2 == 0, "请录制 1 到 30 秒语音")
        require(not self.lock.locked(), "正在识别另一笔录音，请稍后重试", 429)
        async with self.lock:
            try:
                if not self.proc or self.proc.returncode is not None:
                    self.proc = await asyncio.create_subprocess_exec(
                        str(self.base / "runtime/python.exe"),
                        "-u",
                        str(ROOT / "voice_worker.py"),
                        str(self.base / "model"),
                        stdin=asyncio.subprocess.PIPE,
                        stdout=asyncio.subprocess.PIPE,
                        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                    )
                self.proc.stdin.write(base64.b64encode(pcm) + b"\n")
                await self.proc.stdin.drain()
                answer = json.loads(await asyncio.wait_for(self.proc.stdout.readline(), 45))
            except (OSError, ValueError, asyncio.TimeoutError):
                await self.stop()
                raise Problem("识别失败，保留了当前明细，可直接输入文字", 503)
        require(answer.get("text"), "没听清，请靠近麦克风再试")
        return answer


def as_json(data, status=200):
    response = web.json_response(data, status=status, dumps=db.dump)
    if len(response.body) > 2000:
        response.enable_compression()
    return response


def origin_ok(req):
    expected = req.app["origin"] or f"{req.scheme}://{req.host}"
    if req.headers.get("Origin"):
        require(req.headers["Origin"] == expected, "请从本店页面操作", 403)
    require(
        req.headers.get("Sec-Fetch-Site", "same-origin") != "cross-site",
        "请从本店页面操作",
        403,
    )


@web.middleware
async def guard(req, handler):
    try:
        if req.method == "POST" or req.path.endswith("/watch"):
            origin_ok(req)
        response = await handler(req)
    except Problem as e:
        response = as_json({"error": str(e)}, e.status)
    except (
        TypeError,
        ValueError,
        OverflowError,
        KeyError,
        UnicodeError,
        RecursionError,
    ):
        response = as_json({"error": "请检查输入内容和数据格式"}, 400)
    except sqlite3.IntegrityError:
        response = as_json({"error": "内容有重复或已更新，请核对后再操作"}, 409)
    if not response.prepared:
        response.headers["Cache-Control"] = (
            "public, max-age=86400"
            if (
                req.path.startswith("/static/")
                and ("v" in req.query or req.path.endswith((".webp", ".svg", ".png")))
            )
            or "/art/" in req.path
            or "/media/" in req.path
            or "/photo/" in req.path
            else "no-store"
        )
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Permissions-Policy"] = "camera=(self), microphone=(self), geolocation=()"
        frame_sources = "'self'" if req.path == "/panel.html" else "'none'"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; img-src 'self' data: blob:; "
            "style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' ws: wss:; "
            f"frame-ancestors {frame_sources}; object-src 'none'; base-uri 'none'; form-action 'none'"
        )
    return response


def throttle(req, name, n, seconds=60):
    key = (
        req.headers.get("X-Real-IP", req.remote) if req.app["origin"] else req.remote,
        name,
    )
    buckets = req.app["limits"]
    at = time.monotonic()
    if len(buckets) > 5000:
        for k in list(buckets):
            if not buckets[k] or buckets[k][-1] < at - 120:
                del buckets[k]
    times = buckets[key]
    while times and times[0] <= at - seconds:
        times.popleft()
    require(len(times) < n, "操作过于频繁，请稍后再试", 429)
    times.append(at)


async def payload(req):
    require(req.content_type == "application/json", "请在应用内操作", 415)
    obj = await req.json()
    require(isinstance(obj, dict), "数据格式有误")
    return obj


def token(req):
    return req.headers.get("Authorization", "").removeprefix("Bearer ")


async def create(req):
    throttle(req, "create", 12)
    p = await payload(req)
    with transaction(req.app["file"], True) as c:
        result = seed.create(c, p.get("sample", True) is True)
        if p.get("dual") is True:
            phones = []
            for i in range(2):
                user = seed.guest(c, result["shop"], {})
                user["snapshot"] = projection(req, Store(c, result["shop"], "guest", user["token"]))
                phones.append(user)
            result["phones"] = phones
    return as_json(result)


async def enter(req):
    throttle(req, "enter", 80)
    p = await payload(req)
    if p.get("code"):
        throttle(req, "pair", 12)
    with transaction(req.app["file"], True) as c:
        user = seed.guest(c, req.match_info["shop"], p, token(req))
        if p.get("snapshot") is True:
            user["snapshot"] = projection(req, Store(c, req.match_info["shop"], "guest", user["token"]))
    return as_json(user)


def identity(c, req):
    return Store(c, req.match_info["shop"], req.match_info["role"], token(req))


def projection(req, s):
    if s.role == "guest":
        care.birthday(s)
    data = shop.snapshot(s)
    if s.role == "guest":
        data["voice"] = bool(req.app["voice"].base or req.app["shared_voice"])
        data["sharedVoice"] = req.app["shared_voice"]
    data["info"]["publicDemo"] = bool(req.app["origin"])
    data["info"]["noticeRelay"] = s.id in req.app["notify_keys"]
    if s.role == "owner":
        relays = [
            req.app["relays"][w]
            for w in req.app["listeners"].get(s.id, {})
            if w in req.app["relays"] and not w.closed
        ]
        data["info"]["relay"] = any(r["online"] for r in relays)
        data["info"]["qq_bound"] = s.id in req.app["notify_keys"]
        data["info"]["qq_sent"] = sorted({i for r in relays for i in r["sent"]})
        data["share"] = req.app["desktop"].share if "desktop" in req.app else req.app["share"]
        data["voice"] = bool(req.app["voice"].base or req.app["shared_voice"])
        data["sharedVoice"] = req.app["shared_voice"]
    return data


def pending_rows(c, room):
    return db.rows(
        c,
        """SELECT id,stars,channel FROM reviews WHERE shop=? AND guest IS NOT NULL
          AND kind='bad' AND reply='' AND inbox LIKE '%QQ%'
          AND EXISTS (SELECT 1 FROM shops WHERE id=? AND alerts LIKE '%QQ%')
          ORDER BY id DESC LIMIT 100""",
        room,
        room,
    )


async def pending(req):
    with transaction(req.app["file"]) as c:
        s = identity(c, req)
        s.require_role("owner")
        return as_json(dict(items=pending_rows(c, s.id)))


def reply_code(key, rid, expires):
    payload = f"{rid:016x}{expires:08x}"
    signature = hmac.digest(key.encode(), b"t03-review-v1/" + payload.encode(), "sha256")[:16].hex()
    return payload + signature


def alert_frame(app, room):
    with transaction(app["file"]) as c:
        items = pending_rows(c, room)
        # Only newly issued notices with unchanged consent are eligible. Never replay old inboxes.
        notices = db.rows(
            c,
            """SELECT m.id,m.content,m.created,m.manual_test FROM messages m
            JOIN guests g ON g.shop=m.shop AND g.id=m.guest
            WHERE m.shop=? AND m.relay_ver>=0 AND g.cver=m.relay_ver
            AND (g.consent<>'' OR g.auto_notice=1)
            AND julianday(m.created)>=julianday('now','-1 day')
            ORDER BY m.id LIMIT 1000""",
            room,
        )
    until = int(time.time()) + 3600
    # Only the explicitly paired relay receives short-lived, single-review capabilities.
    links = {str(r["id"]): reply_code(app["notify_keys"][room], r["id"], until) for r in items}
    return dict(items=items, links=links, notices=notices)


async def quick_page(req):
    return web.FileResponse(ROOT / "static/quick.html")


def quick_target(req, c):
    code = token(req)
    invalid = "链接已过期或不完整，请从最新 QQ 提醒打开。"
    require(re.fullmatch(r"[0-9a-f]{56}", code), invalid, 403)
    rid, expires = int(code[:16], 16), int(code[16:24], 16)
    require(0 < rid < 2**53 and time.time() < expires, invalid, 403)
    r = get(c, "SELECT * FROM reviews WHERE id=?", rid)
    require(r, "评价已删除或已失效。", 410)
    key = req.app["notify_keys"].get(r["shop"])
    require(key and hmac.compare_digest(code, reply_code(key, rid, expires)), invalid, 403)
    owner = get(c, "SELECT owner,alerts FROM shops WHERE id=?", r["shop"])
    require(
        owner
        and "QQ" in owner["alerts"]
        and r["guest"]
        and "QQ" in r["inbox"]
        and r["kind"] == "bad"
        and not r["reply"],
        "该评价已处理或停止提醒。",
        410,
    )
    return Store(c, r["shop"], "owner", owner["owner"]), r


async def quick_action(req):
    p = await payload(req)
    action = p.get("action")
    require(action in ("read", "publish", "suggest"), "操作无效")
    throttle(req, "quick-" + action, 120 if action == "read" else 12)
    with transaction(req.app["file"], action == "publish") as c:
        s, r = quick_target(req, c)
        if action == "read":
            return as_json(shop.select(r, "channel stars text created topic risk draft engine ver"))
        if action == "suggest":
            data = intelligence.context(s, "review", dict(id=r["id"], previous=p.get("previous", "")))
        else:
            require(p.get("confirmed") is True, "请核对后再发布")
            answer, changed = shop.apply(
                s,
                "reply",
                dict(action="confirm", id=r["id"], ver=p.get("ver"), text=p.get("text"), confirmed=True),
                db.uid(),
            )
    if action == "suggest":
        result = await req.app["model"].run("review", data)
        with transaction(req.app["file"]) as c:
            quick_target(req, c)
        return as_json(dict(text=result["text"]))
    if changed:
        broadcast(req.app, s, s.info["rev"] + 1, "reply", {})
    return as_json(dict(ok=True))


async def relay_status(app, room):
    for w, (role, _) in list(app["listeners"].get(room, {}).items()):
        if role == "owner" and not w.closed:
            try:
                await w.send_json({"network": True})
            except (ConnectionError, RuntimeError):
                pass


async def state(req):
    with transaction(req.app["file"], req.match_info["role"] == "guest") as c:
        return as_json(projection(req, identity(c, req)))


async def operation(req):
    throttle(req, "change", 280)
    action = req.match_info["action"]
    if action == "listen":
        throttle(req, "voice", 48)
        with transaction(req.app["file"]) as c:
            identity(c, req).require_role("owner", "guest")
        require(req.content_type == "application/octet-stream", "请使用兼容的录音格式", 415)
        return as_json(await req.app["voice"].listen(await req.read()))
    if req.app["origin"] and action == "menu" and req.match_info["role"] == "owner":
        with transaction(req.app["file"]) as c:
            identity(c, req).require_role("owner")
        req = req.clone(client_max_size=1000000)
    p = await payload(req)
    if action == "assistant":
        if p.get("action", "ask") == "ask":
            throttle(req, "language", 18)
        return as_json(
            await req.app["diner"].serve(
                req.match_info["shop"], req.match_info["role"], token(req), p, req.app["model"]
            )
        )
    if action in ("poster", "direction", "save-plan"):
        if action == "poster":
            throttle(req, "poster", 4, 600)
        else:
            throttle(req, "language", 18)
        with transaction(req.app["file"]) as c:
            s = identity(c, req)
            s.require_role("owner")
            campaign = s.row("campaigns", p.get("id"))
        from commerce import safe_copy

        import operations

        if p.get("editToken"):
            require(
                operations.plan_token(campaign) == p["editToken"], "这份稿件刚在其他设备修改，请重新打开", 409
            )
        require(campaign["job"] != "pending", "原稿还在生成，请稍候", 409)
        plan = json.loads(campaign["plan"])
        require(action == "save-plan" or plan.get("kind") != "post", "推文草稿请在 GEO 推文中编辑")
        for field, n in (("headline", 24), ("sub", 45)):
            plan[field] = safe_copy(db.string(p.get(field, plan[field]), "海报文字", n, True))
            require(not care.PRIVATE.search(plan[field]), "请勿包含个人信息")
        require(plan["headline"], "请输入标题")
        refs = p.get("refs")
        require(
            isinstance(refs, list)
            and 1 <= len(refs) <= 3
            and all(
                isinstance(k, str)
                and re.fullmatch(r"0[1-9]|1[0-9]|2[0-2]|front|realbowl|lift|bowl|img-[a-zA-Z0-9_-]{20}", k)
                for k in refs
            ),
            "请选择 1 至 3 张参考图",
        )
        require(p.get("style") in ("red", "journal", "photo", "type"), "请选风格")
        require(len(set(refs)) == len(refs), "请勿重复选择同一张图")
        local_refs = [k for k in refs if k.startswith("img-")]
        if local_refs:
            with transaction(req.app["file"]) as c:
                s = identity(c, req)
                s.require_role("owner")
                photos = {}
                for k in local_refs:
                    img = get(c, "SELECT content FROM images WHERE shop=? AND id=?", s.id, k)
                    require(img, "请选择本店已上传的菜图")
                    photos[k] = img["content"]
                # Pass only to the running job, never store image bytes in a plan or response.
                campaign["_uploaded"] = photos
        locked = (
            p["style"] == "photo"
            or "front" in refs
            or plan.get("storefront") is True
            or "shop" in plan["refs"]
        )
        if locked:
            require(refs[0] == "front", "门店类海报请将真实门头选为第一张，照片会原样嵌入")
        plan.update(
            style=p["style"], refs=refs, preserve=locked or bool(local_refs) or p.get("preserve") is True
        )
        if campaign["art"] or campaign["job"]:
            plan["sourceId"] = campaign["id"]
        if "focus" in p:
            plan["focus"] = db.string(p["focus"], "选题词", 20, True)
            require(not plan["focus"] or plan["focus"] in plan["keywords"], "请从当前关键词中选择")
        model = req.app["model"]
        if action == "direction":
            campaign["plan"] = db.dump(plan)
            return as_json(await model.direction(campaign, plan["style"]))
        prompt = db.string(p.get("prompt", ""), "生图提示词", 1600, action == "save-plan")
        require(not re.search(r"https?://|[0-9]{7,}", prompt), "请移除网址与号码")
        plan["prompt"] = prompt
        plan["needsDirection"] = action == "save-plan" and p.get("needsDirection") is True
        for key in ("xhs", "dp"):
            if key in p:
                plan[key] = dict(
                    title=safe_copy(db.string(p[key]["title"], "标题", 40, action == "save-plan")),
                    body=safe_copy(db.string(p[key]["body"], "正文", 500, action == "save-plan")),
                )
                require(not care.PRIVATE.search(db.dump(plan[key])), "推文中请勿包含个人信息")
        if action == "save-plan":
            original = campaign["id"] if not campaign["art"] and not campaign["job"] else None
            return as_json(
                save_plan(req, campaign["brief"], plan, original=original, expected=campaign["plan"])
            )
        with transaction(req.app["file"], True) as c:
            s = identity(c, req)
            require(
                not get(c, "SELECT 1 FROM campaigns WHERE shop=? AND job='pending'", s.id),
                "已有海报生成中，请稍后再试",
                409,
            )
            require(
                s.row("campaigns", campaign["id"])["plan"] == campaign["plan"],
                "原稿刚刚更新，请重新打开",
                409,
            )
            pid = s.insert(
                "campaigns", created=s.at, brief=campaign["brief"], plan=db.dump(plan), job="pending"
            )
            if not campaign["art"] and not campaign["job"]:
                c.execute(
                    "DELETE FROM campaigns WHERE id=? AND shop=? AND job='' AND art IS NULL",
                    (campaign["id"], s.id),
                )
            c.execute("UPDATE shops SET rev=rev+1 WHERE id=?", (s.id,))
        broadcast(req.app, s, s.info["rev"] + 1, "campaign", {})
        campaign["plan"] = db.dump(plan)
        job = asyncio.create_task(finish_poster(req.app, s.id, pid, campaign, plan["style"]))
        req.app["tasks"].add(job)
        job.add_done_callback(req.app["tasks"].discard)
        return as_json(dict(id=pid, job="pending"))
    if action == "model":
        throttle(req, "language", 18)
        task = db.string(p.get("task"), "模型任务", 20)
        with transaction(req.app["file"]) as c:
            s = identity(c, req)
            data = intelligence.context(s, task, p)
        result = await req.app["model"].run(task, data)
        if task == "gift_review":
            review = dict(text=result["text"], model=result["model"], elapsed=result["elapsed"],
                          preview=data["preview"], approved=result.get("approved") is True)
            if review["approved"]:
                with transaction(req.app["file"], True) as c:
                    review["approval"] = care.record_review(identity(c, req), p, data)
            return as_json(review)
        if task == "geo":
            result["kind"] = "post" if data.get("copyOnly") else "poster"
            if data.get("copyOnly") and p.get("preferred") is not None:
                result["preferred"] = db.number(p["preferred"], "目标平台", 0, 1)
            return as_json(save_plan(req, data["brief"], result))
        if task in ("ledger", "prep"):
            with transaction(req.app["file"]) as c:
                s = identity(c, req)
                if task == "ledger" and result["lines"]:
                    # Validate complete rows immediately. Drafts missing a price stay
                    # editable, and must still pass details() in full before posting.
                    complete = [line for line in result["lines"] if line["cents"]]
                    if complete:
                        intelligence.book.details(s, {"lines": complete})
                if task == "prep":
                    require(intelligence.context(s, task, p) == data, "有新销售或盘点，请重新测算", 409)
                    result["plan"] = intelligence.book.forecast(s, result["target"])
                    result["plan"]["reason"] = result["text"]
        return as_json(result)
    if action == "menu" and p.get("image"):
        throttle(req, "menu-image", 18, 300)
    if action == "verify" or p.get("code"):
        throttle(req, "verify", 55)
    with transaction(req.app["file"], action not in shop.READS) as c:
        s = identity(c, req)
        result, changed = shop.apply(s, action, p, req.headers.get("X-Request-ID", ""))
        revision = s.info["rev"] + int(changed)
        arrivals = shop.arrivals(s, action, result) if changed else {}
        if req.headers.get("X-Return-State") == "1" and action not in shop.READS:
            # Re-authenticate the actor in the write transaction so each role
            # receives exactly the data it could request using GET /state.
            result = {"answer": result, "snapshot": projection(req, identity(c, req))}
    if changed:
        broadcast(req.app, s, revision, action, arrivals)
        if action in ("feedback", "simulate"):
            job = asyncio.create_task(analyze_feedback(req.app, s.id, result.get("answer", result)["id"]))
            req.app["tasks"].add(job)
            job.add_done_callback(req.app["tasks"].discard)
    return as_json(result)


async def share_seat(app, room, seat):
    # Presence and unsubmitted selections are transient. Only counts are relayed to other diners.
    others = {
        w: (actor, pair[1])
        for w, (role, actor) in app["listeners"].get(room, {}).items()
        if role == "guest" and (pair := app["seating"].get(w)) and pair[0] == seat
    }
    if not others:
        return
    with transaction(app["file"]) as c:
        cooking = db.rows(
            c,
            """SELECT details FROM orders WHERE shop=? AND seat=? AND mode='堂食'
            AND state IN ('new','cooking','ready') AND created>=? AND sample=0""",
            room,
            seat,
            db.now()[:10],
        )
    ordered = collections.Counter()
    for order in cooking:
        for line in json.loads(order["details"]):
            ordered[line["name"]] += line["qty"]
    groups = dict(others.values())
    for ws, (actor, _) in others.items():
        selected = collections.Counter()
        for person, basket in groups.items():
            if person != actor:
                selected.update(basket)
        try:
            if not ws.closed:
                await ws.send_json(
                    dict(
                        table=dict(
                            seat=seat,
                            people=len(groups),
                            selecting=list(selected.items()),
                            ordered=list(ordered.items()),
                        )
                    )
                )
        except (ConnectionError, RuntimeError):
            continue


def broadcast(app, s, rev, action, arrivals):
    if action in ("place", "step", "swap"):
        seats = {app["seating"][w][0] for w in app["listeners"].get(s.id, {}) if w in app["seating"]}
        for seat in seats:
            task = asyncio.create_task(share_seat(app, s.id, seat))
            app["tasks"].add(task)
            task.add_done_callback(app["tasks"].discard)
    # Only the authenticated recipient gets the corresponding urgent row.
    # All clients reconcile against their own full state after the signal.
    for ws, (role, actor) in list(app["listeners"].get(s.id, {}).items()):
        if role == "alerts" and action not in (
            "feedback",
            "simulate",
            "reply",
            "delete-review",
            "settings",
            "remind",
            "schedule",
            "account",
        ):
            continue
        if role == "kitchen" and action not in (
            "swap",
            "menu",
            "catalog",
            "place",
            "step",
            "settings",
            "reply",
            "remedy",
        ):
            continue
        if role == "cashier" and action not in (
            "swap",
            "place",
            "step",
            "settings",
            "menu",
            "catalog",
            "return",
            "remedy",
        ):
            continue
        if role == "guest" and action == "campaign":
            continue
        if role == "guest" and action in ("stock",):
            continue
        if role == "guest" and s.role == "guest" and s.actor != actor and action in ("pair", "account"):
            continue
        if not ws.closed:
            message = alert_frame(app, s.id) if role == "alerts" else {"rev": rev}
            if role in arrivals:
                message["arrival"] = arrivals[role]

            async def notify(target=ws, event=message):
                try:
                    await target.send_json(event, dumps=db.dump)
                except (ConnectionError, RuntimeError):
                    pass

            task = asyncio.create_task(notify())
            app["tasks"].add(task)
            task.add_done_callback(app["tasks"].discard)


async def watch(req):
    throttle(req, "ws", 150)
    ws = web.WebSocketResponse(heartbeat=18, max_msg_size=2400)
    await ws.prepare(req)
    room = None
    try:
        auth = await asyncio.wait_for(ws.receive_json(), 8)
        if auth["role"] == "alerts":
            # Scoped key grants only the pending queue for this specific store.
            name = auth["shop"]
            key = req.app["notify_keys"].get(name)
            require(
                key
                and isinstance(auth["token"], str)
                and secrets.compare_digest(key, hashlib.sha256(auth["token"].encode()).hexdigest()),
                "无效提醒凭据",
                403,
            )
            room = name
            req.app["listeners"][room][ws] = ("alerts", None)
            req.app["relays"][ws] = dict(online=False, sent=[])
            await ws.send_json(alert_frame(req.app, room))
            async for msg in ws:
                if msg.type != WSMsgType.TEXT:
                    break
                data = msg.json()
                ids = data["sent"]
                require(
                    isinstance(ids, list) and len(ids) <= 40 and all(type(i) is int for i in ids),
                    "提醒格式有误",
                )
                delivered = data.get("delivered", [])
                require(
                    isinstance(delivered, list)
                    and len(delivered) <= 1000
                    and all(type(n) is int and 0 < n < 2**63 for n in delivered),
                    "通知回执无效",
                )
                if delivered:
                    with transaction(req.app["file"], True) as c:
                        c.executemany(
                            "UPDATE messages SET relay_ver=-2 WHERE shop=? AND id=? AND relay_ver>=0",
                            [(room, n) for n in delivered],
                        )
                        if c.total_changes:
                            c.execute("UPDATE shops SET rev=rev+1 WHERE id=?", (room,))
                    await relay_status(req.app, room)
                current = dict(online=data["online"] is True, sent=ids)
                if current != req.app["relays"][ws]:
                    req.app["relays"][ws] = current
                    await relay_status(req.app, room)
                await ws.send_json(alert_frame(req.app, room))
        else:
            with transaction(req.app["file"]) as c:
                s = Store(c, auth["shop"], auth["role"], auth["token"])
            room = s.id
            req.app["listeners"][room][ws] = (s.role, s.actor)
            await ws.send_json({"rev": s.info["rev"]})
            last_update = 0
            async for msg in ws:
                if msg.type == WSMsgType.ERROR:
                    break
                if s.role != "guest" or msg.type != WSMsgType.TEXT:
                    continue
                packet = msg.json()
                require(isinstance(packet, dict), "请重新扫码")
                seat = packet.get("seat")
                pairs = packet.get("picks", [])
                require(type(seat) is str and isinstance(pairs, list) and len(pairs) <= 50, "同桌数据无效")
                if time.monotonic() - last_update < 0.045:
                    await asyncio.sleep(0.045)
                last_update = time.monotonic()
                choices = {}
                for item in pairs:
                    require(isinstance(item, list) and len(item) == 2, "菜品格式有误")
                    choices[db.number(item[0], "菜品", 1, 99999999)] = db.number(item[1], "份数", 1, 99)
                if seat:
                    require(re.fullmatch(r"[1-9][0-9]?", seat), "桌号无效")
                    with transaction(req.app["file"]) as c:
                        tables = json.loads(
                            get(c, "SELECT tables_json FROM shops WHERE id=?", room)["tables_json"]
                        )
                    if int(seat) not in tables:
                        seat = ""
                previous = req.app["seating"].pop(ws, ("", {}))[0]
                if seat:
                    req.app["seating"][ws] = (seat, choices)
                for changed in {seat, previous} - {""}:
                    await share_seat(req.app, room, changed)
    except (
        asyncio.TimeoutError,
        ValueError,
        TypeError,
        KeyError,
        Problem,
        ConnectionError,
    ):
        await ws.close(code=1008)
    finally:
        if room:
            listeners = req.app["listeners"]
            if req.app["relays"].pop(ws, None) is not None:
                await relay_status(req.app, room)
            listeners[room].pop(ws, None)
            if previous := req.app["seating"].pop(ws, None):
                await share_seat(req.app, room, previous[0])
            if not listeners[room]:
                listeners.pop(room, None)
    return ws


def save_plan(req, brief, plan, art=None, original=None, expected=None):
    with transaction(req.app["file"], True) as c:
        s = identity(c, req)
        s.require_role("owner")
        fields = dict(plan=db.dump(plan), art=art, painted=s.at if art else None)
        if original:
            old = s.row("campaigns", original)
            require(
                not old["art"] and not old["job"] and old["plan"] == expected, "原稿刚刚更新，请重新打开", 409
            )
            s.save("campaigns", original, **fields)
            pid = original
        else:
            pid = s.insert("campaigns", created=s.at, brief=brief, **fields)
        c.execute("UPDATE shops SET rev=rev+1 WHERE id=?", (s.id,))
    broadcast(req.app, s, s.info["rev"] + 1, "campaign", {})
    import operations

    return dict(
        plan,
        id=pid,
        brief=brief,
        art=art,
        created=s.at,
        painted=fields["painted"],
        editToken=operations.plan_token(fields),
    )


async def finish_poster(app, room, pid, campaign, style):
    try:
        result = await app["model"].paint(campaign, style, Path(app["file"]).parent)
        fields = dict(art=result["art"], painted=db.now(), job="done")
    except Exception as ex:
        fields = dict(job="failed", error=str(ex) if isinstance(ex, Problem) else "图片未生成，请重试")
    with transaction(app["file"], True) as c:
        s = Store(c, room, "owner", get(c, "SELECT owner FROM shops WHERE id=?", room)["owner"])
        s.save("campaigns", pid, **fields)
        c.execute("UPDATE shops SET rev=rev+1 WHERE id=?", (room,))
    broadcast(app, s, s.info["rev"] + 1, "campaign", {})


async def artwork(req):
    # Only opaque generated asset names are routed here. All originals stay outside static/.
    name = req.match_info["name"]
    require(re.fullmatch("[a-f0-9]{64}", name), "找不到海报", 404)
    src = Path(req.app["file"]).parent / "generated" / (name + ".img")
    require(src.is_file(), "找不到海报", 404)
    with src.open("rb") as f:
        header = f.read(12)
    kind = (
        "image/jpeg"
        if header.startswith(b"\xff")
        else "image/webp"
        if header.startswith(b"RIFF")
        else "image/png"
    )
    if req.query.get("small") == "1":
        preview = src.with_suffix(".webp")

        def make_preview():
            from PIL import Image

            with Image.open(src) as im:
                im.thumbnail((360, 520))
                tmp = preview.with_suffix("." + secrets.token_hex(6) + ".tmp")
                im.save(tmp, format="WEBP", quality=80)
                tmp.replace(preview)

        try:
            if not preview.exists():
                await asyncio.to_thread(make_preview)
            src, kind = preview, "image/webp"
        except (ImportError, OSError, ValueError):
            pass
    return web.FileResponse(src, headers={"Content-Type": kind})


async def photo(req):
    with transaction(req.app["file"]) as c:
        img = get(c, "SELECT content FROM images WHERE id=?", req.match_info["id"])
    require(img, "未找到图片", 404)
    return web.Response(body=img["content"], content_type="image/jpeg")


async def index(req):
    return web.FileResponse(ROOT / "static/index.html")


async def guide(req):
    return web.FileResponse(ROOT / "static/guide.html")


async def paired(req):
    return web.FileResponse(ROOT / "static/try.html")


async def health(req):
    return as_json({"service": "t03", "ready": True})


async def analyze_feedback(app, shop_id, rid):
    # No transaction held while waiting for inference. Late results may not overwrite merchant work.
    def owner(c):
        return Store(c, shop_id, "owner", get(c, "SELECT owner FROM shops WHERE id=?", shop_id)["owner"])

    with transaction(app["file"]) as c:
        if not get(c, "SELECT 1 FROM reviews WHERE shop=? AND id=?", shop_id, rid):
            return
        data = intelligence.context(owner(c), "review", dict(id=rid))

    # Run sentiment and drafting together. The alert commits as soon as triage finishes.
    async def infer(task, payload):
        model = app["model"]
        # Do not drop a review when several tools share the minute's budget.
        # One bounded wait, never hold SQLite open, never revive withdrawn feedback.
        deadline = time.monotonic() + 65
        while True:
            delay = model.review_delay(triage=task == "tone")
            if delay:
                if time.monotonic() + delay > deadline:
                    return None
                await asyncio.sleep(delay)
                with transaction(app["file"]) as c:
                    row = get(
                        c, "SELECT engine,reply,draft,ver FROM reviews WHERE shop=? AND id=?", shop_id, rid
                    )
                    if (
                        not row
                        or row["reply"]
                        or row["draft"]
                        or row["engine"] != "pending"
                        or row["ver"] != 1
                    ):
                        return None
                continue
            try:
                return await model.run(task, dict(payload))
            except Problem as e:
                if e.status != 429 or not model.review_delay(triage=task == "tone"):
                    return None

    high = data["stars"] >= 3
    async with asyncio.TaskGroup() as jobs:
        triage = jobs.create_task(infer("tone", dict(text=data["text"]))) if high else None
        writing = jobs.create_task(infer("review", data))
        tone = await triage if triage else None
        if tone and tone["kind"] == "bad":
            with transaction(app["file"], True) as c:
                s = owner(c)
                r = get(c, "SELECT * FROM reviews WHERE shop=? AND id=?", shop_id, rid)
                if not r or r["reply"] or r["engine"] != "pending":
                    writing.cancel()
                    return
                if r["ver"] == 1 or r["kind"] == care.received(r["stars"])["kind"]:
                    s.save(
                        "reviews",
                        rid,
                        kind="bad",
                        topic=tone["text"],
                        risk=tone["risk"],
                        inbox=s.info["alerts"],
                    )
                    data["complaint"] = tone["text"]
                    c.execute("UPDATE shops SET rev=rev+1 WHERE id=?", (s.id,))
            if data.get("complaint"):
                broadcast(app, s, s.info["rev"] + 1, "reply", {})
    try:
        result = writing.result()
        require(result, "请手动核对评价")
        if (
            high
            and data.get("complaint")
            and (result["kind"] != "bad" or re.search("谢谢.*认可|感谢.*好评|反讽|阴阳|反话", result["text"]))
        ):
            result = await app["model"].run("review", data)
        fields = dict(
            engine=result["model"],
            kind=result["kind"],
            topic=result["topic"],
            risk=result["risk"],
            draft=result["text"],
            advice=result["step"],
        )
    except Problem:
        fields = dict(engine="failed", topic="待人工核对")
        if high:
            fields["kind"] = tone["kind"] if tone else "mid"
    with transaction(app["file"], True) as c:
        s = owner(c)
        r = get(c, "SELECT * FROM reviews WHERE shop=? AND id=?", shop_id, rid)
        if not r:
            return
        if r["reply"] or r["draft"] or r["engine"] != "pending":
            return
        if r["kind"] == "bad" and data.get("complaint"):
            # Preserve the fast alert topic even if drafting timed out.
            if fields.get("engine") == "failed":
                fields.pop("topic", None)
            if fields.get("kind") != "bad":
                fields = dict(engine="failed")
            elif r["risk"]:
                fields["risk"] = 1
        if r["ver"] > 1 and r["kind"] != care.received(r["stars"])["kind"]:
            fields.pop("kind", None)
        if fields.get("kind") == "bad":
            fields["inbox"] = s.info["alerts"]
        s.save("reviews", rid, **fields)
        c.execute("UPDATE shops SET rev=rev+1 WHERE id=?", (s.id,))
    broadcast(app, s, s.info["rev"] + 1, "reply", {})


async def cleanup(app):
    jobs = list(app["tasks"])
    for job in jobs:
        job.cancel()
    await asyncio.gather(*jobs, return_exceptions=True)
    for room in list(app["listeners"].values()):
        for ws in list(room):
            await ws.close(code=1001)
    await app["voice"].stop()


async def transport_context(app):
    """Windows can report an already-gone browser socket again during shutdown."""
    import sys

    if sys.platform != "win32":
        yield
        return
    loop = asyncio.get_running_loop()
    previous = loop.get_exception_handler()

    def handler(current, context):
        error = context.get("exception")
        if (
            isinstance(error, ConnectionResetError)
            and getattr(error, "winerror", None) == 10054
            and "_ProactorBasePipeTransport._call_connection_lost" in context.get("message", "")
        ):
            return
        if previous:
            previous(current, context)
        else:
            current.default_exception_handler(context)

    loop.set_exception_handler(handler)
    try:
        yield
    finally:
        loop.set_exception_handler(previous)


async def dispatch_due(app):
    next_prune = 0
    while True:
        try:
            if time.monotonic() >= next_prune:
                with transaction(app["file"], True) as c:
                    c.execute(
                        """DELETE FROM sessions WHERE updated < unixepoch()-86400 AND scope LIKE '["dining",%'"""
                    )
                next_prune = time.monotonic() + 900
            with transaction(app["file"]) as c:
                due = db.rows(
                    c,
                    "SELECT id,shop FROM schedules WHERE active=1 AND next_day<=? ORDER BY id LIMIT 20",
                    db.date(),
                )
            for row in due:
                with transaction(app["file"], True) as c:
                    shop_id = row["shop"]
                    token = get(c, "SELECT owner FROM shops WHERE id=?", shop_id)
                    if not token:
                        continue
                    s = Store(c, shop_id, "owner", token["owner"])
                    plan = s.row("schedules", row["id"])
                    if not plan["active"] or plan["next_day"] > s.day:
                        continue
                    care.run_schedule(s, plan)
                    c.execute("UPDATE shops SET rev=rev+1 WHERE id=?", (s.id,))
                broadcast(app, s, s.info["rev"] + 1, "remind", {})
                await asyncio.sleep(0)
        except Exception as err:
            print("schedule", type(err).__name__, flush=True)
        await asyncio.sleep(15)


async def scheduler(app):
    task = asyncio.create_task(dispatch_due(app))
    try:
        yield
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)


def application(file, share="", origin="", shared_voice=False):
    db.setup(file)
    with transaction(file, True) as c:
        c.execute("UPDATE campaigns SET job='failed',error='服务重启，请打开原稿重试' WHERE job='pending'")
    notify = Path(file).parent / "notify.json"
    app = web.Application(middlewares=[guard], client_max_size=65536 if origin else 2800000)
    app.update(
        file=file,
        share=share,
        origin=origin,
        shared_voice=shared_voice,
        voice=Voice(),
        model=intelligence.Model(),
        diner=dining.Diner(file),
        limits=collections.defaultdict(collections.deque),
        listeners=collections.defaultdict(dict),
        seating={},
        tasks=set(),
        relays={},
        notify_keys=json.loads(notify.read_text("utf8")) if notify.exists() else {},
    )
    app.router.add_get("/", index)
    app.router.add_get("/guide.html", guide)
    app.router.add_get("/try.html", paired)
    app.router.add_get("/panel.html", index)
    app.router.add_get("/api/health", health)
    app.router.add_get("/api/watch", watch)
    app.router.add_get("/api/r/{code}", quick_page)
    app.router.add_post("/api/quick", quick_action)
    app.router.add_get("/api/photo/{id}", photo)
    app.router.add_get("/api/art/{name}", artwork)
    app.router.add_post("/api/create", create)
    app.router.add_post("/api/{shop}/enter", enter)
    app.router.add_get("/api/{shop}/{role}/pending", pending)
    app.router.add_get("/api/{shop}/{role}/state", state)
    app.router.add_post("/api/{shop}/{role}/{action}", operation)
    app.router.add_static("/static", ROOT / "static", show_index=False, follow_symlinks=False)
    app.cleanup_ctx.append(transport_context)
    app.cleanup_ctx.append(scheduler)
    app.on_shutdown.append(cleanup)
    return app


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=18303)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--db", default=str(ROOT / "data/shop.db"))
    parser.add_argument("--origin", default="")
    parser.add_argument("--share", default="")
    parser.add_argument("--open", action="store_true")
    parser.add_argument("--shared-voice", action="store_true")
    args = parser.parse_args()
    loopback = f"http://127.0.0.1:{args.port}/"
    ip = lan_ip() if args.host == "0.0.0.0" else None
    share = args.share or (f"http://{ip}:{args.port}/" if ip else "")
    app = application(args.db, share, args.origin, args.shared_voice)
    if args.open:

        async def launch(app):
            asyncio.get_running_loop().call_later(0.65, webbrowser.open, loopback)

        app.on_startup.append(launch)
    print("Tao Xian Ju | " + loopback + "    " + share, flush=True)
    web.run_app(app, host=args.host, port=args.port, access_log=None)
