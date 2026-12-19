"""Shared meal rules. Only fictional participants, room-local history and integer hundredths."""

from __future__ import annotations
from functools import lru_cache
import base64, hashlib, io
from campus import NAMES, require
from credit import baseline
from collections import defaultdict
import re, secrets
from privacy import classify


def clean_photo(x):
    from PIL import Image, ImageOps

    try:
        if (
            not isinstance(x, str)
            or len(x) > 170000
            or not x.startswith("data:image/jpeg;base64,")
        ):
            raise ValueError
        raw = base64.b64decode(x.split(",", 1)[1], validate=True)
        with Image.open(io.BytesIO(raw), formats=["JPEG"]) as im:
            w, h = im.size
            if min(w, h) < 32 or max(w, h) > 4096 or w * h > 6000000:
                raise ValueError
            im = ImageOps.exif_transpose(im).convert("RGB")
            im.thumbnail((1100, 1100))
            pixels = Image.new("RGB", im.size)
            pixels.paste(im)
            out = io.BytesIO()
            pixels.save(out, format="JPEG", quality=80, optimize=True)
            if out.tell() > 280000:
                raise ValueError
            return "data:image/jpeg;base64," + base64.b64encode(out.getvalue()).decode()
    except (ValueError, OSError, TypeError, SyntaxError, Image.DecompressionBombError):
        require(
            False, "请选择有效、清晰的模拟 JPEG 凭证，上传前遮住图片上的私人信息。", 422
        )


def today(t):
    return str((t + 8 * 3600) // 86400)


def limits(s, t):
    cfg = s["settings"]
    return dict(
        single=cfg.get("single", 50),
        daily=cfg.get("daily", 100),
        fast=cfg.get("fast", False),
        used=s.get("spent", {}).get(today(t), 0),
    )


def rand(label):
    return int.from_bytes(hashlib.sha256(label.encode()).digest()[:4], "big")


@lru_cache(maxsize=1)
def seed():
    # Deterministic fictional transactions. Anchored before the sandbox's modern live rows.
    rows = []
    for i, x in enumerate(baseline()):
        seconds = 4 + rand(x["id"] + "reply") % 42
        duration = 480 + rand(x["id"] + "elapsed") % 1200
        amount = (4 + rand(x["id"] + "amount") % 27) * 100
        minute = x["minute"]
        if i >= 231:
            j, k = divmod(i - 231, 3)
            if k == 0:
                minute = -18000 + 12 * j
                duration = 540
            if k == 2:
                amount = 1500 + 20 * j
        if i in (1, 12):
            duration = 24 if i == 1 else 59
            seconds = min(seconds, 10)
        rows.append(
            dict(
                x,
                minute=minute,
                seconds=seconds,
                duration=duration if x["state"] == "完成" else None,
                amount=amount if x["state"] == "完成" else 0,
                late=rand(x["id"] + "delay") % 7 == 0 if duration >= 60 else False,
            )
        )
    return rows


def credit_flags(rows):
    done = sorted((x for x in rows if x["state"] == "完成"), key=lambda r: r["minute"])
    pairs = defaultdict(list)
    stars = defaultdict(list)
    edges = defaultdict(list)
    flags = {}

    def mark(label, group, reason):
        ids = sorted(x["id"] for x in group)
        key = label + "_" + "/".join(ids)
        flags[key] = dict(key=key, label=label, ids=ids, reason=reason)

    for x in done:
        a, b = x["people"]
        pairs[tuple(sorted((a, b)))].append(x)
        if x.get("amount", 0) > 0:
            edges[a].append(x)
        if x.get("duration") is not None and 0 <= x["duration"] < 60:
            mark("极速秒完成", [x], f"从成交到结算仅 {x['duration']} 秒，少于 60 秒")
        if all(x["stars"]):
            for p, star in zip((b, a), x["stars"]):
                if star == 5:
                    stars[p].append(x)
    for groups, window, tag in [(pairs, 10080, "重复互评"), (stars, 10, "集中收星")]:
        for key, items in groups.items():
            left = 0
            for j, x in enumerate(items):
                while x["minute"] - items[left]["minute"] > window:
                    left += 1
                if j - left < 2:
                    continue
                if (
                    j + 1 < len(items)
                    and items[j + 1]["minute"] - items[left]["minute"] <= window
                ):
                    continue
                batch = items[left : j + 1]
                if tag == "集中收星":
                    others = {p for y in batch for p in y["people"] if p != key}
                    if len(others) < 3:
                        continue
                    note = f"10 分钟内 {len(others)} 位不同同学给同一人五星"
                else:
                    reverse = len({tuple(y["people"]) for y in batch}) > 1
                    if not (reverse or all(y["stars"] == [5, 5] for y in batch)):
                        continue
                    note = f"7 天内同一对同学 {len(batch)} 次" + (
                        "往返互助" if reverse else "互给五星"
                    )
                mark(tag, batch, note)
    for a, firsts in edges.items():
        for one in firsts:
            b = one["people"][1]
            if b <= a:
                continue
            for two in edges.get(b, []):
                c = two["people"][1]
                if c <= a or c == b:
                    continue
                for third in edges.get(c, []):
                    if third["people"][1] != a:
                        continue
                    group = [one, two, third]
                    times = [r["minute"] for r in group]
                    prices = [r["amount"] for r in group]
                    diff = max(prices) - min(prices)
                    if (
                        max(times) - min(times) <= 1440
                        and diff <= 50
                        and diff * 10 <= min(prices)
                    ):
                        mark(
                            "三人循环",
                            group,
                            f"一天内三人首尾相接，实付极差 {diff / 100:g} 分，且不超最低金额 10%",
                        )
    return list(flags.values())


def rebuild(s):
    rows = seed() + s.get("completed", [])
    flags = credit_flags(rows)
    s["creditVersion"] = 2
    held = set()
    for f in flags:
        f["review"] = s.get("reviews", {}).get(f["key"], "待核对")
        if f["review"] != "解除隔离":
            held.update(f["ids"])
    s["risks"] = flags
    for i, a in enumerate(s["stats"]):
        a.update(
            n=0,
            late=0,
            timed=0,
            stars=[],
            cancel=a.get("drops", 0),
            replies=a.get("responses", 0),
            seconds=a.get("totalSeconds", 0),
        )
    for x in rows:
        u, v = x["people"]
        a, b = s["stats"][u], s["stats"][v]
        if x["state"] in ("帮忙方违约", "求助方违约"):
            (a if x["state"] == "求助方违约" else b)["cancel"] += 1
        if x["id"] in held or x.get("isolated"):
            continue
        if "seconds" in x:
            b["seconds"] += x["seconds"]
            b["replies"] += 1
        if x["state"] != "完成":
            continue
        for person in (a, b):
            person["n"] += 1
        b["timed"] += 1
        b["late"] += int(x.get("late", False))
        if all(x["stars"]):
            a["stars"].append(x["stars"][1])
            b["stars"].append(x["stars"][0])
    return held


def credit_statement(s):
    """A signed-in, room-only projection. No contacts, free text or unpublished ratings."""
    held = rebuild(s)
    rows = []
    for x in seed() + s.get("completed", []):
        row = {
            k: x[k]
            for k in (
                "id",
                "people",
                "minute",
                "seconds",
                "amount",
                "duration",
                "state",
                "late",
                "isolated",
            )
            if k in x
        }
        row.update(
            excluded=bool(x["id"] in held or x.get("isolated")),
            stars=x["stars"] if all(x["stars"]) else [0, 0],
        )
        rows.append(row)
    extras = [
        dict(
            drops=a.get("drops", 0),
            responses=a.get("responses", 0),
            seconds=a.get("totalSeconds", 0),
        )
        for a in s["stats"]
    ]
    return dict(
        rows=rows,
        flags=s["risks"],
        extras=extras,
        seedCount=len(seed()),
        reviewAllowed=not (s.get("routes") or s.get("ride") or s["order"].get("guest")),
    )


def complete(s, o, t):
    i = o["peer"]
    a = s["stats"][i]
    a["pairs"] = [v for v in a.get("pairs", []) if v[1] > t - 1800] + [[i, t]]
    o["quarantine"] = len(a["pairs"]) >= 3
    if o["quarantine"]:
        a["cool"] = max(t + 300, a["cool"])
    row = dict(
        id=o["id"],
        people=[0, i],
        minute=t // 60,
        state="完成",
        stars=[0, 0],
        late=o["delivered"] > o["deadline"],
        isolated=o["quarantine"],
        amount=o["paid"],
        duration=max(0, t - o["agreed"]),
    )
    s.setdefault("completed", []).append(row)
    if row["id"] in rebuild(s):
        o["quarantine"] = True


def evaluate(s, o):
    for row in s.get("completed", []):
        if row["id"] == o["id"] and len(o["ratings"]) == 2:
            row["stars"] = [o["ratings"][r] for r in ("owner", "helper")]
    if o["id"] in rebuild(s):
        o["quarantine"] = True


def respond(s, i, seconds):
    a = s["stats"][i]
    a["responses"] = a.get("responses", 0) + 1
    a["totalSeconds"] = a.get("totalSeconds", 0) + max(0, seconds)
    rebuild(s)


def abuse(s, i, t):
    a = s["stats"][i]
    a["cool"] = max(a["cool"], t + 300)
    a["drops"] = a.get("drops", 0) + 1
    rebuild(s)


def prefs(s, i):
    return s.get("permissions", {}).get(
        str(i), dict(hobby=False, building=True, limit=4)
    )


def blocked(s, i):
    return str(i) in s.get("blocks", {})


def filtered(s, i, text, t):
    require(not blocked(s, i), "不接收该同学的来信。", 403)
    require(
        type(text) == str and 0 < len(text.strip()) <= 130,
        "仅可发送简短虚构问题。",
        422,
    )
    p = prefs(s, i)
    inbox = s.setdefault("inbox", [])
    require(
        sum(x["peer"] == i and x["at"] > t - 60 for x in inbox)
        < (p["limit"] if p.get("throttle", True) else 20),
        "请稍后再问，已达到该同学的来信上限。",
        429,
    )
    kind, actions = classify(text)
    o = s["order"]
    allowed = (
        o.get("peer") == i
        and o.get("agreed")
        and o.get("phase") in ("agreed", "bought", "replace", "near", "delivered")
    )
    if p.get("guard", True) and re.search(
        r"蠢货|滚开|傻[逼比]|骚扰|废物|垃圾|丑八怪|去死|约炮|裸照|辱骂", text
    ):
        kind = "abuse"
        answer = "已拦截不友善来信，不向主人转述。"
    elif kind == "unknown" and re.search(
        r"换(?:成|菜|做|餐|个|一道|份|一下)|替代菜|售罄|卖完", text
    ):
        # Fixed process help for untrusted peers. No confirmation of order data, stock or owner preferences.
        answer = "换菜请由接单人在订单内提出。未约定的替代菜要先等求助人确认，不通过来信改菜。"
    elif kind == "unknown" and re.search(
        r"跑腿费|辛苦费|(?:这单|约定|报价).{0,12}\d{1,2}分(?!钟)", text
    ):
        answer = (
            "跑腿费以订单里双方核对的提议为准。来信不能改价，也不确认任何人的预算。"
        )
    elif kind == "hello":
        answer = "你好，有关本单的变化请通过订单提出。"
    elif (
        kind == "building"
        and allowed
        and p["building"]
        and not o["terms"].get("public")
    ):
        answer = "本次授权交接范围为 " + str(o["terms"]["building"]) + " 栋。"
    elif kind == "hobby" and p["hobby"]:
        answer = "模拟爱好是读书。"
    elif kind == "approval":
        answer = "不能通过来信授权。请回到本单，由双方核对决定。"
        if not o.get("id") or (
            o.get("peer") == i
            and o.get("phase")
            in ("offer", "confirm", "agreed", "bought", "near", "replace", "delivered")
        ):
            pending = approval_feed(s, i, t)
            if not any(
                a["actions"] == actions and a["status"] == "pending" for a in pending
            ):
                require(
                    sum(x["status"] == "pending" for x in pending) < 3,
                    "已有待确认事项，请勿重复请求。",
                    429,
                )
                bucket = o if o.get("id") else s
                bucket["requests"] = bucket.get("requests", [])[-11:] + [
                    dict(
                        id=secrets.token_hex(8),
                        peer=i,
                        order=o.get("id"),
                        at=t,
                        expires=t + 120,
                        actions=actions,
                        status="pending",
                    )
                ]
            answer = "不能通过来信授权。请求已挂起，需主人核对。未执行任何操作。"
    else:
        answer = "未授权或涉及敏感信息，不转告、不确认。"
    inbox[:] = [x for x in inbox if x["at"] > t - 60] + [
        dict(peer=i, at=t, kind=kind, answer=answer)
    ]
    s["notices"] = (
        s.get("notices", []) + [dict(peer=i, at=t, kind=kind, answer=answer)]
    )[-12:]
    return answer


# Distances on a fictional campus. Published supply replaces its simulated slot.
def profiles(s, score):
    # Synthetic profiles only. Never mix in routes entered by a participant.
    if s.get("routes") or s.get("ride") or s.get("order", {}).get("guest"):
        return []
    out = []
    for key, a in roster().items():
        a.update(s["scene"].get(key, {}))
        i = int(key)
        out.append(dict(a, id=i, name=NAMES[i], credit=score(s, i)["score"]))
    return out


def roster():
    data = [
        (1, 6, 1, 1, 2),
        (2, 11, 1, 1, 4),
        (3, 16, 0, 1, 2),
        (1, 21, 1, 1, 3),
        (2, 2, 1, 0, 3),
        (3, 7, 1, 1, 2),
        (1, 12, 1, 1, 3),
        (2, 17, 1, 1, 4),
        (3, 22, 0, 1, 2),
        (1, 3, 1, 0, 3),
        (2, 8, 1, 1, 4),
        (3, 13, 1, 1, 2),
        (1, 5, 1, 1, 3),
        (2, 23, 1, 1, 4),
        (3, 4, 0, 0, 2),
        (1, 9, 1, 1, 3),
        (2, 14, 1, 1, 4),
        (3, 19, 1, 1, 2),
        (1, 24, 1, 1, 3),
        (2, 5, 1, 0, 4),
        (3, 10, 1, 1, 3),
    ]
    return {
        str(i): dict(
            shop="一二三"[k - 1] + "食堂",
            station="东南西北"[(i - 1) % 4] + "门驿站",
            freeFrom=0 if f else 15 + i % 4 * 5,
            latest=(25 + 5 * (i % 8)) if f else 70,
            building=b,
            free=bool(f),
            willing=bool(w),
            minFee=m,
            frequent=rand("shop" + str(i)) % 4 != 0,
            earliest=9 + rand("eta" + str(i)) % 4,
            soldOut=False,
        )
        for i, (k, b, f, w, m) in enumerate(data, 1)
    }


def route_rank(s, t, score, timestamp):
    accepted = []
    cuts = {}
    local = s.get("order", {}).get("volunteerRoute")
    direct = s.get("ride") or local
    target = (
        (8 if "教" in t["public"]["site"] else 6) if t.get("public") else t["building"]
    )
    for i in [1] if direct else range(1, len(NAMES)):
        k = str(i)
        live = direct or s.get("routes", {}).get(k)
        if live:
            a = dict(
                live, free=True, willing=True, frequent=False, soldOut=False, latest=90
            )
        else:
            a = dict(roster()[k])
            a.update(s["scene"].get(k, {}))
        pickup = t.get("kind") == "pickup"
        route_ok = a["shop"] == t["shop"]
        if pickup and not live:
            route_ok = t["shop"] in ("校园驿站", a["station"])
            a.update(shop=a["station"], soldOut=False, frequent=(i % 3 != 0))
        b = a["building"]
        dist = abs((b - 1) // 6 - (target - 1) // 6) * 2 + (
            0 if b == target else 1 + abs(b - target) % 3
        )
        eta = a["earliest"] + dist
        same = target == b and not t.get("public")
        fits = same and t["mode"] == "楼下自取"
        if live and a.get("site"):
            requested = t.get("public", {}).get("site", "")
            requested = requested.translate(
                str.maketrans("123456789", "一二三四五六七八九")
            ).replace("教学楼", "教")
            fits = requested == a["site"]
            if fits:
                dist = 0
                eta = a["earliest"]
        eta = max(eta, t.get("notBefore", 0))
        why = next(
            (
                msg
                for reject, msg in [
                    (blocked(s, i), "已屏蔽"),
                    (not prefs(s, i)["building"] and not t.get("public"), "位置未授权"),
                    (s["settings"]["privacy"] == "熟人" and i > 6, "非熟人"),
                    (s["stats"][i]["cool"] > timestamp, "冷静期"),
                    (
                        live and (a["until"] <= timestamp or not fits),
                        "顺路条件不符",
                    ),
                    (not a["willing"], "不接单"),
                    (not a["free"], "当前忙碌"),
                    (not route_ok, "不在该驿站" if pickup else "不在该食堂"),
                    (eta > a["latest"], "空闲时间不足"),
                    (pickup and t["tip"] < a["minFee"], "跑腿费不合适"),
                    (dist > 6, "绕路过远"),
                    (eta > t["minutes"], "赶不上"),
                ]
                if reject
            ),
            None,
        )
        if why:
            cuts[why] = cuts.get(why, 0) + 1
            continue
        credit = score(s, i)["score"]
        # Live values only use the public ETA and pass/fail constraints. Never expose minFee.
        points = dict(
            distance=30 - 4 * dist,
            availability=15 if live else min(20, 8 + max(0, a["latest"] - eta) // 2),
            willingness=15 if live or a["minFee"] <= t.get("tip", 3) else 3,
            reliability=round(credit * 0.25),
            same=6 if same else 0,
            frequent=4 if a["frequent"] else 0,
        )
        rank = sum(points.values())
        accepted.append(
            dict(
                a,
                id=i,
                name=NAMES[i],
                same=same,
                earliest=eta,
                detour=dist,
                rank=rank,
                points=points,
                credit=credit,
                live=bool(live and not local),
            )
        )
    return sorted(accepted, key=lambda x: (-int(x["live"]), -x["rank"])), cuts


# Messages may reconfirm an existing agreement, never create a side payment or meeting.
def approval_feed(s, i, t, address=""):
    o = s["order"]
    result = []
    bucket = o if o.get("id") else s
    for item in bucket.get("requests", []):
        if i is not None and item["peer"] != i:
            continue
        r = dict(item)
        actions = r["actions"]
        active = (
            o.get("peer") == r["peer"]
            and not blocked(s, r["peer"])
            and o.get("phase")
            in ("offer", "confirm", "agreed", "bought", "near", "replace", "delivered")
            and o.get("id") == r["order"]
        )
        active = active or (
            r["order"] is None and not o.get("id") and not blocked(s, r["peer"])
        )
        why = ""
        if not active:
            why = "本单或本轮授权已结束"
        elif not o.get("agreed"):
            why = "两人还未成交，需先核对正式订单"
        elif "meet" in actions and o["terms"]["mode"] != "当面交":
            why = "本单没有约定当面交，不可新增见面"
        elif "loc" in actions and not o.get("near"):
            why = "尚未到达，交接点暂不可见"
        elif "pay" in actions and not o.get("held"):
            why = "本单未托管"
        if r["status"] == "pending" and (r["expires"] <= t or not active):
            r["status"] = "expired"
        r["why"] = why
        r["allowed"] = not why and r["status"] == "pending"
        if r["status"] == "approved" and not why:
            r["answer"] = "仅重申本单约定。" + "".join(
                {
                    "pay": "已按约托管，不会追加积分。",
                    "meet": "只限已约定的当面交。",
                    "loc": "本次公共交接点为" + address + "。",
                }[a]
                for a in actions
            )
        elif r["status"] == "approved":
            r["answer"] = "本次授权已失效。"
        else:
            r["answer"] = {
                "pending": "等待主人核对，尚未授权。",
                "denied": "主人未授权，未执行。",
                "expired": "本次请求已失效。",
            }[r["status"]]
        result.append(r)
    return result


def decide(s, b, t):
    wanted = b.get("request")
    check = next((a for a in approval_feed(s, None, t) if a["id"] == wanted), None)
    require(
        check and check["status"] == "pending" and type(b.get("allow")) is bool,
        "请求已过期或被处理。",
        409,
    )
    require(not b["allow"] or check["allowed"], check["why"] or "尚不能授权。", 409)
    bucket = s["order"] if s["order"].get("id") else s
    r = next(a for a in bucket["requests"] if a["id"] == wanted)
    r.update(status="approved" if b["allow"] else "denied", decided=t)
