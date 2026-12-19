"""Food sandbox. LLMs only propose terms. All authority and money transitions are here."""

import json, threading, time, sqlite3, re, copy, traceback
from contextlib import closing
from campus import require, NAMES
from protocol import uid, dumps, valid_id
from peers import message, exchange, shard
from meal_agent import Runner, Offline, sensitive, field, number
from store import key, capability
import meal_core as core
import escrow
import duty
import meal_events as events
import secrets
from concurrent.futures import ThreadPoolExecutor, as_completed
from meal_language import (
    route,
    normalize,
    constrain,
    menu_price,
    dorm_point,
    parcel,
    estimate_only,
    wants_to_help,
    request_check,
    STATIONS,
)

PRESETS = ["严格", "常规", "熟人"]
SHOPS = ["一食堂", "二食堂", "三食堂"]
MODES = ["放取餐架", "当面交", "楼下自取", "公共点自取"]
POINTS = ["蓝色取餐架", "门厅前台", "门外长椅"]
TONES = ["温柔", "活泼", "直爽"]
# Relative landmarks only. Neither party can inject an address or contact string.
SPOTS = (
    "取餐架上层",
    "取餐架中层",
    "取餐架下层",
    "面对约定入口的左侧",
    "面对约定入口的右侧",
    "约定处的长椅旁",
    "约定处的前台",
    "约定入口外的台阶边",
    "约定入口的门内侧",
    "约定入口的门外侧",
    "约定点内的长椅下方",
    "暂时不能确定，请先别放款",
)
FOLLOWUPS = {
    "inside": "是在入口外的台阶边、门外，还是门里？",
    "side": "面对入口，是左侧还是右侧？",
    "shelf": "在取餐架的哪一层？",
    "nearby": "是靠近前台、长椅，还是入口？",
}
FINAL = ["no", "paid", "void"]


def now():
    return int(time.time())


def check(x, msg="操作不符合当前状态，请刷新后重试。"):
    require(x, msg, 422)


def record(o, text):
    o["log"].append(dict(at=now(), text=text))


def event(o, text, phase, delay=0):
    o.update(phase=phase, due=now() + delay if delay else 0)
    record(o, text)


def qty(x, lo, hi):
    check(type(x) == int and lo <= x <= hi, "请检查整数金额或时间范围。")
    return x


def label(x, n):
    check(
        isinstance(x, str) and 0 < len(x.strip()) <= n and not sensitive(x),
        "只写虚构的餐品、口味或需求。请移除电话、门牌、课表和其他私密资料。",
    )
    return x.strip()


def route_fields(b):
    site = b.get("site", "")
    check(
        site
        in (
            "",
            "图书馆",
            "体育馆",
            "活动中心",
            "操场",
            "校医院",
            "音乐厅",
            *[k + "教" for k in "一二三四五六七八九"],
        ),
        "请选择列表中的公共地标。",
    )
    return dict(site=site, until=now() + 60 * qty(b.get("wait", 15), 1, 15))


def helper_route(b):
    check(b["shop"] in [*SHOPS, *STATIONS])
    return dict(
        tone=b.get("tone") if b.get("tone") in TONES else "直爽",
        shop=b["shop"],
        building=qty(b["building"], 1, 24),
        minFee=qty(b["minFee"], 0, 15),
        earliest=qty(b["minutes"], 5, 90),
        **route_fields(b),
    )


def demand(route, slot):
    """Two independent fictional requests per route, unrelated to the volunteer's bid."""
    pickup = route["shop"] in STATIONS
    food = [
        ("1份鸡腿饭", "不辣", "1份番茄炒蛋盖饭", 18),
        ("1份牛肉面", "汤面分开装", "不替换", 20),
        ("1份番茄炒蛋盖饭", "不要香菜", "不替换", 16),
        ("1份炒饭", "少油", "不替换", 15),
    ]
    base, avoid, backup, limit = (
        food[(SHOPS.index(route["shop"]) + slot) % len(food)]
        if not pickup
        else (f"{1 + slot}件小包裹", "无", "不替换", 0)
    )
    d = dict(
        shop=route["shop"],
        dish=base,
        avoid=avoid,
        backup=backup,
        building=route["building"],
        budget=limit,
        tip=(4, 6)[slot],
        minutes=(25, 40)[slot],
        mode="楼下自取",
        downstairs=True,
    )
    if pickup:
        d["kind"] = "pickup"
    else:
        d = valid(d)
    if route.get("site"):
        d.pop("downstairs", None)
        d.update(
            public=dict(site=route["site"], spot="正门" if not slot else "入口"),
            mode="公共点自取",
        )
    return d


def board(s, b):
    check(
        not s.get("ride") and not s.get("routes") and not s["order"],
        "请先完成当前互助，或另开独立体验。",
    )
    route = helper_route(b)
    rows = []
    for slot in range(2):
        d = demand(route, slot)
        shadow = dict(s, order=dict(volunteerRoute=route, terms=d))
        ranked, cuts = core.route_rank(shadow, d, reputation, now())
        limit = core.limits(s, now())
        reason = ""
        if route["minFee"] > d["tip"]:
            reason = "达不到你的最低跑腿费"
        elif not ranked:
            reason = next(iter(cuts), "不符合你的接单条件")
        elif d["tip"] + d["budget"] > min(
            limit["single"], limit["daily"] - limit["used"] / 100, s["balance"][0] / 100
        ):
            reason = "求助人当前可用额度不足"
        rows.append(
            dict(
                slot=slot,
                item=d["dish"],
                avoid=d["avoid"],
                tip=d["tip"],
                minutes=d["minutes"],
                mode=d["mode"],
                area=brief(shadow)["area"],
                eligible=not reason,
                reason=reason,
            )
        )
    return rows


def volunteer(s, b):
    slot = qty(b["slot"], 0, 1)
    row = board(s, b)[slot]
    check(row["eligible"], row["reason"])
    route = helper_route(b)
    d = demand(route, slot)
    s.pop("requests", None)
    o = s["order"] = dict(
        id=uid(),
        tone=s["settings"]["tone"],
        volunteerRoute=route,
        solo=True,
        ask=f"模拟求助 · {d['shop']}带{d['dish']}，{d['minutes']} 分钟内到，跑腿最多 {d['tip']} 分。",
        terms=d,
        kind=d.get("kind", "meal"),
        held=0,
        returned=0,
        paid=0,
        wire=[],
        ledger=[],
        ratings={},
        log=[],
        asked=[],
        limit=min(now() + 150, route["until"]),
    )
    advance(s, "你选中了模拟求助，尚未接单。只问本条路线，不转给其他人。")
    o["selectedOnly"] = True
    check(o["phase"] == "talk", "路线已失效，请重新核对。")


def start():
    stats = [dict(cool=0, pairs=[]) for _ in NAMES]
    s = dict(
        rev=0,
        eventDeliveryV2=True,
        settings=dict(
            avoid="不辣",
            shop=SHOPS[0],
            building=6,
            floor=2,
            point=POINTS[0],
            privacy="常规",
            mode=MODES[0],
            tone="温柔",
            budget=22,
            tip=4,
            minutes=30,
            dish="",
        ),
        balance=[10000] * len(NAMES),
        stats=stats,
        scene={},
        order={},
        past=[],
    )
    core.rebuild(s)
    return s


def reputation(s, i):
    a = s["stats"][i]
    n = a["n"]
    r = a["replies"]
    t = round(a["seconds"] / r) if r else None
    stars = round(10 * sum(a["stars"]) / len(a["stars"])) / 10 if a["stars"] else None
    timed = a.get("timed", 0)
    on = round(100 * (timed - a["late"]) / timed) if timed else None
    can = round(100 * a["cancel"] / max(n + a["cancel"], 1))
    components = [
        on if timed else 85,
        100 - can,
        min(n * 6, 100),
        max(0, 100 - (t if r else 20)),
        round((stars or 4) * 20),
    ]
    return dict(
        name=NAMES[i],
        orders=n,
        components=components,
        facts=dict(
            timed=timed,
            late=a["late"],
            broken=a["cancel"],
            seconds=a["seconds"],
            responses=r,
            stars=sum(a["stars"]),
            reviews=len(a["stars"]),
        ),
        ontime=on,
        cancel=can,
        fulfilled=100 - can if n + a["cancel"] else None,
        response=t,
        stars=stars,
        cool=a["cool"],
        score=round(sum(x * y for x, y in zip(components, [45, 25, 10, 10, 10])) / 100),
    )


def campus(s, t):
    return core.route_rank(s, t, reputation, now())[0]


def time_bounds(v, out):
    if "notBefore" in v:
        out["notBefore"] = number(v["notBefore"], 0, out["minutes"] - 1)
    if "requestedMinutes" in v:
        out["requestedMinutes"] = number(v["requestedMinutes"], 91, 120)
    return out


def valid(v):
    # No routing, privacy or bargaining instructions in the dietary field.
    if isinstance(v.get("avoid"), str):
        parts = [p.strip() for p in re.split(r"[、,，。；;]", v["avoid"]) if p.strip()]
        harmless = [
            p
            for p in parts
            if not re.search(
                r"隐私|住址|住哪|泄露|透露|披露|告诉别人|联系方式|站内联系|只询价|别加价|先问价|等我确认",
                p,
            )
        ]
        if parts != harmless:
            check(
                not any(
                    re.search("过敏|忌|不吃|不要辣|不辣|不放", p)
                    for p in parts
                    if p not in harmless
                ),
                "请把忌口和其他要求分开写。",
            )
            v = dict(v, avoid="、".join(harmless) or "无")
    out = {k: field(v[k], 32) for k in ["dish", "avoid", "backup"]}
    for k, lo, hi in [
        ("building", 1, 24),
        ("minutes", 1, 90),
        ("tip", 0, 15),
        ("budget", 1, 80),
    ]:
        out[k] = number(v[k], lo, hi)
    if v.get("downstairs") is True:
        out["downstairs"] = True
    if v["shop"] not in SHOPS or v["mode"] not in MODES:
        raise ValueError()
    out.update(shop=v["shop"], mode=v["mode"])
    for k in ["dish", "backup"]:
        if re.search(
            r"先问|问我|不要换|直接换|再说|卖完|没有就|联系|通知|缺货|另议|再选|先商量|同意后|再决定|打招呼",
            out[k],
        ):
            raise ValueError()
    for avoid in re.findall(
        r"(?:不吃|不要|不放|忌|过敏[：:]?|免|去掉)([\u4e00-\u9fff]{1,8})", out["avoid"]
    ):
        if any(avoid in out[k] for k in ["dish", "backup"]):
            raise ValueError()
    return time_bounds(v, out)


def draft_text(text):
    from meal_language import DORM

    # Destination resolution is strictly local. The language model only needs delivery mode.
    return DORM.sub("宿舍楼", text)


def pickup_terms(v, source, raw, defaults, place):
    count = source["count"] or number(v["count"], 1, 3)
    v.update(backup="不替换", avoid="无", budget=0)
    if not re.search(r"栋|幢|号楼", raw):
        v["building"] = defaults["building"]
    if not re.search(r"面交|当面|见面|放|门口|交接|自取", raw):
        v["mode"] = "公共点自取" if place else "楼下自取"
    v = constrain(v, source["text"], defaults, place)
    fee = re.search(
        r"(?:跑腿费?|辛苦费|小费|配送费|报酬|给|酬劳|总共|预算|共计|一共)\s*(?:最多|给|不超过|是|就|不超|加|上限|另给|我出|可以给)?\s*(\d{1,2})(?!\d|分钟|件|栋)",
        raw,
    )
    if fee:
        v["tip"] = int(fee[1])
    elif not re.search(r"跑腿|费用|报酬|辛苦|预算|积分|元|块|\d+分(?!钟)", raw):
        v["tip"] = defaults["tip"]
    require(
        type(v.get("tip")) is int and 1 <= v["tip"] <= 15,
        "取件只付跑腿费，可用 1 至 15 虚拟分。",
        422,
    )
    require(v["mode"] in MODES, "请明确交接方式。", 422)
    result = dict(
        kind="pickup",
        shop=source["shop"],
        dish=f"{count}件小包裹",
        avoid="无",
        backup="不替换",
        building=number(v["building"], 1, 24),
        minutes=number(v["minutes"], 1, 90),
        mode=v["mode"],
        tip=v["tip"],
        budget=0,
    )
    time_bounds(v, result)
    if place:
        result["public"] = place
    if v.get("downstairs") or v["mode"] == "楼下自取":
        result["downstairs"] = True
        if dorm_point(raw):
            result["pointOverride"] = dorm_point(raw)
    return result


def evidence_ok(o):
    if o.get("kind") == "pickup":
        return bool(o.get("collected") and o.get("delivered") and o.get("photo"))
    return bool(o.get("bill") and o.get("cost"))


def brief(s):
    o = s["order"]
    d = o["terms"]
    # No location, budget, free text history, floor, schedule or contact in model traffic.
    return dict(
        dish=d["dish"],
        **({"quoteOnly": True} if o.get("compareOnly") else {}),
        **({"notBefore": d["notBefore"]} if d.get("notBefore") else {}),
        **({"kind": "pickup"} if d.get("kind") == "pickup" else {}),
        menu=dict(dish=0, backup=None)
        if d.get("kind") == "pickup"
        else dict(dish=menu_price(d["dish"]), backup=menu_price(d["backup"])),
        avoid=d["avoid"],
        backup=d["backup"],
        shop=d["shop"],
        mode=d["mode"],
        minutes=d["minutes"],
        offer=min(3, d["tip"]),
        area="校园公共区"
        if s["settings"]["privacy"] == "严格" or d.get("public")
        else ("东区" if d["building"] <= 12 else "西区"),
    )


def settle(s, refund, why):
    o = s["order"]
    held = o["held"]
    check(0 <= refund <= held)
    check(
        refund == held or evidence_ok(o),
        "未提交有效购买凭证，只能全退。",
    )
    paid = escrow.close(s, refund, now(), why)
    day = o.get("day", core.today(now()))
    s.setdefault("spent", {})[day] = s.get("spent", {}).get(day, 0) + paid
    finished = bool(o.get("delivered") and paid)
    o["outcome"] = "已交付" if finished else ("未交付补偿" if paid else "全额退回")
    event(
        o,
        why + f"。返还 {refund / 100:g} 分，接单人收到 {paid / 100:g} 分。",
        "paid" if finished else "void",
        300 if finished else 0,
    )
    if finished:
        core.complete(s, o, now())
        if o["quarantine"]:
            record(
                o,
                "履约时长或关联订单待复核，本单暂不计信用。"
                + (
                    "暂停匹配 5 分钟。" if s["stats"][o["peer"]]["cool"] > now() else ""
                ),
            )


def reveal(s):
    o = s["order"]
    core.evaluate(s, o)
    o.update(revealed=True, due=0)
    record(
        o,
        "互评已揭晓。" if len(o["ratings"]) == 2 else "互评到期。单方打分不计入信用。",
    )


def dispute(o, why):
    escrow.freeze(o, now())
    o.setdefault("issueUntil", now() + 600)
    event(o, why, "issue", max(1, o["issueUntil"] - now()))


def escalate(o, why):
    escrow.freeze(o, now())
    o.pop("advisorKey", None)
    event(
        o,
        why + "。余款继续冻结，转入人工队列。可由双方指定裁决人或由演示方值班席处理。",
        "arbitration",
    )


def unmatched(s, reason):
    o = s["order"]
    if o.get("held"):
        check(not o.get("agreed"))
        settle(s, o["held"], reason + " 未成交，退回预锁")
    else:
        event(o, reason + " 没有扣分。", "no")


def progress(s):
    o = s["order"]
    if o.get("phase") == "issue" and not o.get("due"):
        dispute(o, "旧单已接入限时协商。")
        return True
    if o.get("phase") == "issue" and o["due"] <= now():
        escalate(o, "协商到期")
        return True
    o = s["order"]
    p = o.get("phase")
    if not o or not o["due"] or o["due"] > now():
        return False
    if p == "compare":
        unmatched(s, "询价已过期，没有通知同学本人。")
    elif p == "preview":
        unmatched(s, "预锁确认已过期。")
    elif p == "talk":
        advance(s, "本轮模型超时，未替你成交。")
    elif p in ("offer", "confirm"):
        if p == "offer" and now() < o["limit"] and not o.get("compareOnly"):
            for k in o.get("offers", {str(o["peer"]): {}}):
                core.respond(s, int(k), now() - o["offered"])
            advance(s, "本轮未回应，扩大范围。")
        else:
            unmatched(s, "确认已过期。")
    elif p in ("agreed", "replace"):
        if p == "agreed":
            core.abuse(s, o["peer"], now())
        settle(
            s,
            o["held"],
            "未取件，超时全退"
            if o.get("kind") == "pickup"
            else "未提交购买凭证，超时全退",
        )
    elif p in ["bought", "near"]:
        dispute(o, "送达超时，暂停放款，请双方核对。")
    elif p == "delivered":
        settle(s, 0, "送达留证后未提出异议，按约自动放款")
    elif p == "paid":
        reveal(s)
    return True


def advance(s, why):
    o = s["order"]
    if o.get("selectedOnly"):
        unmatched(s, why + " 只联系了选中的同学，不继续扩圈。")
        return
    candidates, cuts = core.route_rank(s, o["terms"], reputation, now())
    available = [x for x in candidates if x["id"] not in o["asked"]]
    choices = available[:3]
    o.setdefault("screenings", []).append(dict(
        total=len(candidates) + sum(cuts.values()), eligible=len(candidates),
        fresh=len(available), sent=0 if now() >= o["limit"] or len(o.get("rounds", [])) >= 3 else len(choices),
        cuts=cuts, at=now()
    ))
    for old in (o.get("rounds") or [[]])[-1]:
        if old["status"] in ("协商中", "等本人回应"):
            old["status"] = "本轮已结束"
    for k in (
        "quote",
        "candidate",
        "peer",
        "ticket",
        "guest",
        "guestMode",
        "offered",
        "offers",
        "batch",
    ):
        o.pop(k, None)
    if not choices or now() >= o["limit"] or len(o.get("rounds", [])) >= 3:
        detail = " 暂无合适人选，可调整地点或时间。"
        quotes = []
        for w in o.get("wire", []):
            try:
                q = w["res"]["result"]["task"]["status"]["message"]["parts"][1]["data"]
                if (
                    q["action"] == "offer"
                    and type(q["cost"]) is int
                    and type(q["fee"]) is int
                ):
                    quotes.append(q)
            except (KeyError, IndexError, TypeError):
                continue
        t = o["terms"]
        if quotes and all(q["cost"] > t["budget"] for q in quotes):
            detail = f" 最低餐费报价 {min(q['cost'] for q in quotes)} 分，超过本单餐费上限 {t['budget']} 分。可改份数或预算。"
        elif quotes and all(q["fee"] > t["tip"] for q in quotes):
            detail = f" 最低跑腿报价 {min(q['fee'] for q in quotes)} 分，高于你给的 {t['tip']} 分。没有擅自加价。"
        elif not choices and not o.get("rounds") and cuts:
            detail = (
                " 暂无符合条件的同学。"
                + "、".join(
                    f"{k} {n} 人"
                    for k, n in sorted(cuts.items(), key=lambda e: -e[1])[:3]
                )
                + "。"
            )
        unmatched(s, why + detail)
        if not o.get("rounds"):
            o["cuts"] = cuts
        return
    o.update(peer=choices[0]["id"], candidate=choices[0], batch=choices, cuts=cuts)
    o["asked"].extend(a["id"] for a in choices)
    o.setdefault("rounds", []).append(
        [
            dict(
                {
                    k: a[k]
                    for k in (
                        "id",
                        "name",
                        "same",
                        "detour",
                        "credit",
                        "frequent",
                        "points",
                        "rank",
                        "earliest",
                        "live",
                    )
                },
                status="协商中",
            )
            for a in choices
        ]
    )
    event(
        o,
        why + f" 第 {len(o['rounds'])} 轮，只问 {len(choices)} 只顺路豚豚。",
        "talk",
        min(312 if o.get("longWait") else 112, o["limit"] - now()),
    )


def mark(o, i, status):
    for x in (o.get("rounds") or [[]])[-1]:
        if x["id"] == i:
            x["status"] = status


def best(o):
    def rank(pair):
        _, v = pair
        q, a = v["quote"], v["candidate"]
        cost = q["fee"] + q.get("cost", 0)
        speed = q["eta"]
        return (
            not a.get("live"),
            *((cost, speed) if o.get("priceFirst") else (speed, cost)),
            -a.get("rank", 0),
        )

    return int(min(o["offers"].items(), key=rank)[0])


def focus(o, i):
    a = o["offers"][str(i)]
    o.update(peer=i, candidate=a["candidate"], quote=a["quote"])
    for k in ("guestMode", "ticket", "guest"):
        o.pop(k, None)


def decline(s, i, why):
    o = s["order"]
    mark(o, i, why)
    o.get("offers", {}).pop(str(i), None)
    if o.get("offers"):
        if o["peer"] == i:
            focus(o, best(o))
        record(o, why + "，仍有同批候选。")
    else:
        advance(s, why)


def receipt(b):
    return core.clean_photo(b.get("image", ""))


def address(s, role):
    o = s["order"]
    d = o.get("terms")
    if not d:
        return ""
    if role == "owner":
        if d.get("public"):
            return d["public"]["site"] + " · " + d["public"]["spot"]
        return f"{d['building']} 栋"
    if (
        o.get("phase") in FINAL
        or o.get("phase") in ("issue", "arbitration")
        or core.blocked(s, o.get("peer"))
    ):
        return "授权已结束"
    if not o.get("agreed"):
        return brief(s)["area"]
    m = o.get("permission", s["settings"])
    if d.get("public"):
        return d["public"]["site"] + (
            " · " + d["public"]["spot"] if o.get("near") else ""
        )
    v = f"{d['building']} 栋"
    if m["privacy"] != "严格" and d["mode"] != "楼下自取" and not d.get("downstairs"):
        v += f" · {m['floor']} 层"
    if o.get("near"):
        v += " · " + m["point"]
    return v


def waiting(s):
    return dict(
        waiting=True,
        role="helper",
        ride=s["ride"],
        rev=s["rev"],
        now=now(),
        claimed=not s.get("invitation"),
        order={},
        expired=s["ride"]["until"] <= now(),
        closed=s["order"].get("phase") in FINAL,
    )


def view(s, role):
    if role == "helper" and s.get("ride") and not s["order"].get("offered"):
        return waiting(s)
    o = s["order"]
    i = o.get("peer")
    owner = role == "owner"
    idx = 0 if owner else i
    out = dict(
        role=role,
        rev=s["rev"],
        now=now(),
        balance=s["balance"][idx],
        profile=reputation(s, idx),
        address=address(s, role),
        other=reputation(s, i if owner else 0) if i else None,
    )
    if owner:
        out.update(
            settings=s["settings"],
            past=s["past"],
            scene=s["scene"],
            limits=core.limits(s, now()),
            permissions=s.get("permissions", {}),
            blocks=list(s.get("blocks", {})),
            notices=s.get("notices", []),
            mailboxUntil=s.get("mailUntil", 0),
            changes=s.get("changes", [])[-12:],
            risks=s.get("risks", []),
            poolCount=sum(x["until"] > now() for x in s.get("routes", {}).values()),
            campus=core.profiles(s, reputation),
            roster=[reputation(s, j) for j in range(1, len(NAMES))],
            direct=bool(s.get("ride")),
            routeSite=s.get("ride", {}).get("site", ""),
        )
    z = {
        k: v
        for k, v in o.items()
        if k
        in "id kind collected compareOnly priceFirst solo checks query phase due log outcome payout warning quote initialQuote held paid returned ledger item cost bill photo spot locating hintAt reason refund by revealed quarantine delivered deadline agreed change consents suggestion ruling courtReady".split()
    }
    if owner or o.get("agreed"):
        z["journal"] = o.get("journal", [])
    else:
        z.update(held=0, paid=0, returned=0, ledger=[])
    if o.get("terms"):
        z["terms"] = o["terms"] if owner else brief(s)
        if not owner and i:
            a = o["candidate"]
            z["fit"] = dict(
                detour=a["detour"],
                same=a["same"],
                upstairs=not o["terms"].get("public")
                and o.get("permission", s["settings"])["privacy"] != "严格"
                and o["terms"]["mode"] != "楼下自取"
                and not o["terms"].get("downstairs"),
            )
            if out["address"] == "授权已结束":
                z["fit"] = {}
                z["terms"].pop("area", None)
            elif not o.get("agreed"):
                # Exact detour plus the volunteer's own route can identify a dorm.
                z["fit"] = {
                    "range": "3 分钟内" if a["detour"] <= 3 else "4 至 6 分钟",
                    "upstairs": z["fit"]["upstairs"],
                }
            if o.get("agreed"):
                z["terms"]["budget"] = o["terms"]["budget"]
    if owner:
        if o.get("permission"):
            z["permission"] = o["permission"]
        z.update(
            {
                k: o[k]
                for k in (
                    "wire",
                    "rounds",
                    "screenings",
                    "cuts",
                    "parse",
                    "tone",
                    "receipts",
                    "events",
                    "notifications",
                    "retryAt",
                    "attempts",
                    "stream",
                    "ask",
                    "question",
                    "asked",
                    "limit",
                    "memory",
                    "guestMode",
                )
                if k in o
            }
        )
        if o.get("phase") in ("offer", "compare"):
            z["options"] = [
                dict(
                    id=int(k),
                    name=NAMES[int(k)],
                    fee=v["quote"]["fee"],
                    eta=v["quote"]["eta"],
                    cost=v["quote"]["cost"],
                    item=v["quote"]["item"],
                    live=bool(v["candidate"].get("live")),
                )
                for k, v in o.get("offers", {}).items()
            ]
            z["taken"] = bool(o.get("guest"))
        z["linked"] = bool(
            o.get("guest") or s.get("rider") or o.get("candidate", {}).get("live")
        )
        if i:
            a = o["candidate"]
            z["fit"] = dict(detour=a["detour"], frequent=a["frequent"], same=a["same"])
    else:
        z["guestMode"] = bool(o.get("guestMode"))
        z["stream"] = [
            x
            for x in o.get("stream", [])
            if i in (x["sender"], x["dest"]) and x.get("action") != "closed"
        ]
        if i and o.get("agreed"):
            z["progressFeed"] = [
                x
                for x in o.get("events", [])
                if x["peer"] == i and x["type"] != "EscrowEvent"
            ]
        z["log"] = [
            v
            for v in o["log"][o.get("visibleSince", 0) :]
            if v["at"] >= o["offered"]
            and "转问" not in v["text"]
            and "第 " not in v["text"]
        ]
        z["log"] = z["log"][-15:]
        if not o.get("agreed"):
            z["log"] = []
        # Do not disclose profiles' other proposals or private constraints.
    ratings = o.get("ratings", {})
    z["stars"] = ratings if z.get("revealed") else {role: ratings.get(role)}
    out["requests"] = core.approval_feed(
        s, None if owner else i, now(), address(s, "helper")
    )
    if owner:
        out["unblockable"] = [
            k for k, v in s.get("blocks", {}).items() if v == "owner:block"
        ]
    out["blocked"] = core.blocked(s, i)
    out["peer"] = i
    out["order"] = z
    return out


def transition(s, role, b):
    o = s["order"]
    p = o.get("phase")
    act = b["op"]
    owner = role == "owner"
    i = o.get("peer")
    m = s["settings"]

    def need(which, steps):
        check(role == which and p in steps.split(), "当前身份或进度不能做这个操作。")

    if act == "access":
        check(owner)
        peer = qty(b["peer"], 1, 21)
        check(not p or p in FINAL, "交易期间可直接屏蔽，其他授权请在订单外调整。")
        s.setdefault("permissions", {})[str(peer)] = dict(
            building=b.get("building") is True,
            hobby=b.get("hobby") is True,
            limit=qty(b["limit"], 1, 10),
            throttle=b.get("throttle") is not False,
            guard=b.get("guard") is not False,
        )
    elif act == "decide":
        check(owner)
        core.decide(s, b, now())
    elif act == "unblock":
        check(owner)
        peer = str(qty(b.get("peer"), 1, 21))
        check(
            s.get("blocks", {}).get(peer) == "owner:block",
            "只能撤回自己主动设置的拉黑，举报不能自行撤回。",
        )
        del s["blocks"][peer]
    elif act in ("block", "report"):
        peer = qty(b["peer"], 1, 21) if owner else i
        check(peer)
        check(not core.blocked(s, peer), "该同学已屏蔽。")
        s.setdefault("blocks", {})[str(peer)] = role + ":" + act
        for req in (o if o.get("id") else s).get("requests", []):
            if req["peer"] == peer:
                req["status"] = "expired"
        if act == "report":
            s.setdefault("reports", {})[str(peer)] = now()
        if p == "offer" and str(peer) in o.get("offers", {}):
            decline(s, peer, "已屏蔽")
        elif peer == i and p == "confirm":
            advance(s, "已屏蔽")
        elif peer == i and p in ("agreed", "replace"):
            settle(s, o["held"], "已屏蔽，尚未购买")
        elif peer == i and p in ("bought", "near", "delivered"):
            dispute(o, "已屏蔽，对方无法继续查看位置，转入限时结算。")
    elif act == "review":
        check(
            owner and not s.get("routes") and not s.get("ride") and not o.get("guest"),
            "限独立演示房复核。",
        )
        check(any(x["key"] == b["key"] for x in s.get("risks", [])))
        check(b["decision"] in ("确认隔离", "解除隔离"))
        s.setdefault("reviews", {})[b["key"]] = b["decision"]
        held = core.rebuild(s)
        if o.get("phase") == "paid":
            o["quarantine"] = o["id"] in held or any(
                x.get("isolated") and x["id"] == o["id"] for x in s.get("completed", [])
            )
    elif act == "retryEvents":
        check(
            owner
            and o.get("retryAt") == 0
            and o.get("attempts", 0) >= 5
            and len(o.get("events", [])) > len(o.get("notifications", []))
        )
        o.update(attempts=0, retryAt=now())
    elif act == "requestOne":
        need("owner", "compare")
        peer = qty(b.get("peer"), 1, 21)
        check(
            str(peer) in o["offers"]
            and peer in {x["id"] for x in campus(s, o["terms"])},
            "这条路线已失效，请换一位。",
        )
        focus(o, peer)
        for k in o["offers"]:
            mark(o, int(k), "等本人回应" if int(k) == peer else "仅询价，未请本人接单")
        o.update(
            offers={str(peer): o["offers"][str(peer)]},
            offered=now(),
            visibleSince=len(o["log"]),
            selectedOnly=True,
            limit=now() + 30,
        )
        event(o, "只请选中的同学本人确认，不向其他人发邀请。", "offer", 30)
    elif act == "focus":
        need("owner", "offer")
        check(
            not o.get("guest")
            and type(b["peer"]) is int
            and str(b["peer"]) in o["offers"]
        )
        focus(o, b["peer"])
    elif act == "settings":
        check(owner and (not p or p in FINAL))
        try:
            v = valid(
                dict(
                    dish="工作餐",
                    backup="不替换",
                    **{
                        k: b[k]
                        for k in (
                            "budget",
                            "minutes",
                            "shop",
                            "avoid",
                            "tip",
                            "building",
                            "mode",
                        )
                    },
                )
            )
        except Exception:
            check(False, "请核对食堂、忌口、预算、楼栋和时间。")
        check(b["privacy"] in PRESETS and b["tone"] in TONES and b["point"] in POINTS)
        v.pop("dish")
        v.pop("backup")
        m.update(
            v,
            privacy=b["privacy"],
            tone=b["tone"],
            point=b["point"],
            floor=qty(b["floor"], 1, 9),
        )
        m.update(
            single=qty(b.get("single", m.get("single", 50)), 1, 95),
            daily=qty(b.get("daily", m.get("daily", 100)), 1, 500),
            fast=b.get("fast", m.get("fast", False)) is True,
        )
        if b.get("forget"):
            m["dish"] = ""
    elif act == "scene":
        check(owner and (not p or p in FINAL))
        who = qty(b["id"], 0, 21)
        check(all(type(b.get(k)) is bool for k in ["willing", "free", "soldOut"]))
        for a in [who] if who else range(1, 22):
            s["scene"][str(a)] = dict(
                willing=b["willing"],
                free=b["free"],
                soldOut=b["soldOut"],
                minFee=qty(b["minFee"], 0, 15),
            )
    elif act == "resetScene":
        check(owner and (not p or p in FINAL))
        s["scene"] = {}
    elif act == "clear":
        check(owner and p in FINAL)
        check(
            p != "paid" or o.get("revealed"),
            "等待双方评价或五分钟到期，双方都保留评价权。",
        )
        if len(s["past"]) >= 6 and s["past"][-1].get("journal"):
            s.setdefault("olderBooks", []).insert(0, escrow.book_row(s["past"][-1]))
        s["past"] = (
            [
                dict(
                    id=o["id"],
                    dish=o.get("item", o.get("terms", {}).get("dish", "未约成")),
                    phase=p,
                    outcome=o.get("outcome"),
                    paid=o["paid"],
                    log=o["log"],
                    ledger=o["ledger"],
                    journal=o.get("journal", []),
                    wire=o["wire"],
                    receipts=o.get("receipts", []),
                    events=o.get("events", []),
                    notifications=o.get("notifications", []),
                    tone=o.get("tone"),
                    returned=o["returned"],
                    rounds=o.get("rounds", []),
                    ratings=o["ratings"] if o.get("revealed") else {},
                )
            ]
            + s["past"]
        )[:6]
        s["order"] = {}
    elif act == "fund":
        need("owner", "preview")
        cfg = core.limits(s, now())
        target = (o["terms"]["budget"] + o["terms"]["tip"]) * 100
        check(
            b.get("lock") == target
            and b.get("version") == o["id"]
            and type(b.get("lock")) is int,
            "请核对本单预锁额度。",
        )
        check(
            target
            <= min(
                s["balance"][0], cfg["single"] * 100, cfg["daily"] * 100 - cfg["used"]
            ),
            "超过余额、单笔或当天上限。",
        )
        escrow.lock(s, target, now(), "发单预锁，未成交全退")
        o.update(limit=now() + (330 if o.get("longWait") else 150), day=core.today(now()))
        advance(s, "仅预锁额度，未同意见面或披露位置。")
    elif act == "cancel":
        need("owner", "offer confirm talk preview compare")
        if p in ("compare", "offer") and o.get("offers"):
            for k in o["offers"]:
                events.decision(o, int(k), "owner", "reject", now())
        elif i and p in ("offer", "confirm"):
            events.decision(o, i, "owner", "reject", now())
        for rec in (o.get("rounds") or [[]])[-1]:
            if rec["status"] in ("协商中", "等本人回应", "仅询价，未请本人接单"):
                rec["status"] = "求助人撤回"
        o.pop("ticket", None)
        if o["held"]:
            unmatched(s, "你撤回了询问。")
        else:
            event(o, "你撤回了询问。没约成，不扣分。", "void")
    elif act == "next":
        need("owner", "offer confirm")
        events.decision(o, i, "owner", "reject", now())
        if p == "offer":
            decline(s, i, "换一位再问。")
        else:
            advance(s, "换一位再问。")
    elif act == "pass":
        need("helper", "offer")
        events.decision(o, i, "helper", "reject", now())
        core.respond(s, i, now() - o["offered"])
        decline(s, i, "对方婉拒了，没有扣信用。")
    elif act == "yes":
        need("helper", "offer")
        check(any(a["id"] == i for a in campus(s, o["terms"])))
        events.decision(o, i, "helper", "accept", now())
        core.respond(s, i, now() - o["offered"])
        for k in o.pop("offers", {}):
            mark(o, int(k), "本人已同意" if int(k) == i else "已有同学响应，无需出发")
        o.pop("ticket", None)
        event(
            o,
            "接单人同意了这份提议，等求助人最终决定。",
            "confirm",
            min(90, max(1, o.get("candidate", {}).get("until", now() + 90) - now())),
        )
    elif act == "agree":
        need("owner", "confirm")
        q = o["quote"]
        d = o["terms"]
        lock = (d["budget"] + q["fee"]) * 100
        check(lock <= s["balance"][0] + o["held"], "余额不足，请降低预算重新询问。")
        check(
            q["fee"] <= d["tip"]
            and q["cost"] <= d["budget"]
            and d.get("notBefore", 0) <= q["eta"] <= d["minutes"]
        )
        check(
            b.get("version") == o["id"]
            and b.get("lock") == lock
            and b.get("share") == m["privacy"]
            and b.get("mode") == d["mode"],
            "请核对当前版本的位置、见面和冻结授权。",
        )
        cfg = core.limits(s, now())
        check(not core.blocked(s, i), "对方已屏蔽。")
        if o.get("candidate", {}).get("live") or o.get("solo"):
            check(o["candidate"]["until"] > now(), "接单人的等候时间已到，请重新匹配。")
        check(
            lock <= cfg["single"] * 100 and lock + cfg["used"] <= cfg["daily"] * 100,
            "已超单笔或每日可用上限。",
        )
        o.setdefault("day", core.today(now()))
        o.update(payout=120 if cfg["fast"] else 1200)
        if o["held"]:
            if o["held"] != lock:
                escrow.adjust(s, o["held"] - lock, now(), "按议定跑腿费退差")
        else:
            escrow.lock(
                s,
                lock,
                now(),
                "按议定跑腿费预锁"
                if d.get("kind") == "pickup"
                else "按餐费上限和跑腿费预锁",
            )
        o.update(
            held=lock,
            initialQuote=dict(q),
            agreed=now(),
            deadline=now() + 60 * q["eta"],
            permission={k: m[k] for k in ["privacy", "floor", "point"]},
        )
        events.decision(o, i, "owner", "accept", now())
        events.prepare(o)
        if d.get("pointOverride"):
            o["permission"]["point"] = d["pointOverride"]
        if b.get("remember") is True and d.get("kind") != "pickup":
            m.update(
                dish=d["dish"], shop=d["shop"], avoid=d["avoid"], building=d["building"]
            )
        event(
            o,
            "双方同意。预算已锁定，按约开放交接路线。",
            "agreed",
            min(300, q["eta"] * 60),
        )
    elif act == "collect":
        need("helper", "agreed")
        check(
            o.get("kind") == "pickup"
            and o["terms"].get("kind") == "pickup"
            and o["quote"]["cost"] == 0
        )
        o.update(item=o["terms"]["dish"], cost=0, collected=now())
        event(
            o,
            "已取到模拟包裹，只结跑腿费，未使用取件码。",
            "bought",
            max(90, o["deadline"] - now() + 120),
        )
    elif act == "sold":
        need("helper", "agreed")
        check(o.get("kind") != "pickup")
        item = field(b.get("item", ""), 24)
        check(item != "不替换" and item != o["quote"]["item"], "请填不同的具体菜名。")
        valid(dict(o["terms"], dish=item, backup="不替换"))
        cents = qty(b.get("cost"), 1, o["terms"]["budget"] * 100)
        o.update(change=dict(item=item, cost=cents))
        event(
            o,
            f"原菜售罄。提议改为{item}，预计 {cents / 100:g} 分。没同意前不能购买。",
            "replace",
            90,
        )
    elif act == "substitute":
        need("owner", "replace")
        check(b.get("item") == o["change"]["item"])
        o["quote"].update(item=o["change"]["item"], cost=o["change"]["cost"] / 100)
        o["terms"]["backup"] = "不替换"
        event(o, "求助人同意替代，预算和交接不变。", "agreed", 180)
    elif act == "empty":
        check(p == "replace" or (p == "agreed" and not owner))
        settle(
            s,
            o["held"],
            "本次未取件，原路全退"
            if o.get("kind") == "pickup"
            else "缺货未买，无责全退",
        )
    elif act == "abort":
        check(p == "agreed")
        if not owner:
            core.abuse(s, i, now())
        settle(
            s,
            o["held"],
            "接单人未履约，暂停接单 5 分钟"
            if not owner
            else "尚未购买或取件，求助人取消",
        )
    elif act == "buy":
        need("helper", "agreed")
        check(o.get("kind") != "pickup")
        d = o["terms"]
        q = o["quote"]
        cost = qty(b.get("cost"), 1, d["budget"] * 100)
        check(
            b.get("item") in (q["item"], d["backup"]) and b["item"] != "不替换",
            "只能选约好的菜品或替代菜。",
        )
        pic = receipt(b)
        diff = o["held"] - cost - q["fee"] * 100
        check(diff >= 0)
        escrow.adjust(s, diff, now(), "按小票退差")
        o.update(
            cost=cost,
            bill=pic,
            item=b["item"],
            warning=cost >= 90 * d["budget"] or cost > q["cost"] * 100,
        )
        event(
            o,
            f"已买到{b['item']}，小票 {cost / 100:g} 分，退差 {diff / 100:g} 分。",
            "bought",
            max(90, o["deadline"] - now() + 120),
        )
    elif act == "near":
        need("helper", "bought")
        check(
            not o["terms"].get("notBefore")
            or now() >= o["agreed"] + o["terms"]["notBefore"] * 60 - 180,
            "尚未接近约定时段，最早提前 3 分钟报告快到。",
        )
        o["near"] = True
        event(
            o,
            "快到了。已发送站内提醒，现在可见约好的公共交接点。",
            "near",
            max(90, o["deadline"] - now() + 120),
        )
    elif act == "drop":
        need("helper", "near")
        check(
            not o["terms"].get("notBefore")
            or now() >= o["agreed"] + o["terms"]["notBefore"] * 60,
            "还没到本人约定的最早交接时间，不能提前报告送达。",
        )
        spot = b.get("spot", "")
        check(
            spot == "" or (spot in SPOTS[:-1] and o["terms"]["mode"] != "当面交"),
            "请仅选择约定点内的公共参照。",
        )
        o.update(photo=receipt(b), delivered=now(), spot=spot)
        event(
            o,
            (
                "已放到约定处"
                if o["terms"]["mode"] != "当面交"
                else "接单人报告已当面交接"
            )
            + ("，放置参照为" + spot if spot else "")
            + "。已发站内送达提醒"
            + f"，留证后 {o.get('payout', 1200) // 60} 分钟无异议自动放款。",
            "delivered",
            o.get("payout", 1200),
        )
    elif act == "locate":
        need("owner", "delivered")
        check(o.get("photo") and not o.get("locating"))
        o.update(reason="暂未找到", locating=True)
        dispute(o, "求助人暂未找到物品，暂停放款。已请接单人在站内核对，未要求退款。")
        events.progress(o, role, "locate", now())
    elif act == "hint":
        need("helper", "issue")
        check(
            o.get("locating")
            and not o.get("hintAt")
            and not o.get("by")
            and not core.blocked(s, i)
        )
        spot = b.get("spot")
        choices = (
            ("已当面交给对方", "尚未完成当面交接")
            if o["terms"]["mode"] == "当面交"
            else SPOTS
        )
        check(spot in choices, "只能补充约定交接点内的参照。")
        o.setdefault("checks", []).append(
            dict(question=o.pop("query", "能核对一下交接位置吗？"), answer=spot)
        )
        o.update(spot=spot, hintAt=now())
        record(o, "接单人已核对交接情况，回复为" + spot + "。仍暂停放款。")
        events.progress(o, role, "hint", now())
    elif act == "clarify":
        need("owner", "issue")
        check(
            o.get("locating")
            and o.get("hintAt")
            and not o.get("by")
            and not core.blocked(s, i)
            and o["terms"]["mode"] != "当面交"
            and len(o.get("checks", [])) < 3,
            "请等上一轮回复，最多核对三轮。",
        )
        key = b.get("question")
        check(type(key) is str and key in FOLLOWUPS, "只能核对原约定处的参照。")
        question = FOLLOWUPS[key]
        check(
            not any(x["question"] == question for x in o.get("checks", [])),
            "这条已核对，请换一个角度询问。",
        )
        o["query"] = question
        o.pop("hintAt", None)
        record(o, "求助人追问：" + question + "仍暂停放款，协商期限不变。")
        events.progress(o, role, "locate", now())
    elif act == "found":
        need("owner", "issue")
        check(
            o.get("locating")
            and not o.get("by")
            and o.get("photo")
            and b.get("held") == o["held"]
        )
        events.progress(o, role, "found", now())
        settle(s, 0, "本人已找到并确认签收")
    elif act == "receive":
        need("owner", "delivered")
        settle(s, 0, "本人签收")
    elif act == "issue":
        need("owner", "agreed bought near delivered issue")
        check(not o.get("by"), "请等待对方回应。")
        check(
            b["reason"]
            in (
                ["没收到", "破损", "漏件", "金额有误", "其他"]
                if o.get("kind") == "pickup"
                else ["没收到", "洒汤", "漏菜", "金额有误", "其他"]
            )
        )
        check(evidence_ok(o) or b.get("refund") == o["held"], "缺少凭证只能全退。")
        o.update(reason=b["reason"], refund=qty(b["refund"], 1, o["held"]), by="owner")
        dispute(
            o, f"求助人提出{o['reason']}，暂停放款，申请退 {o['refund'] / 100:g} 分。"
        )
    elif act == "escalate":
        need(role, "issue")
        escalate(o, "本人申请人工裁决")
    elif act == "consentReview":
        check(
            p == "issue"
            and o.get("bill")
            and role in ("owner", "helper")
            and not core.blocked(s, i)
        )
        check(role not in o.setdefault("consents", []))
        o["consents"].append(role)
        record(
            o,
            ("求助人" if owner else "接单人")
            + "同意请第三人看脱敏账目，调解建议不直接结算。",
        )
    elif act == "counter":
        check(p == "issue" and o.get("by") != role)
        check(evidence_ok(o) or b.get("refund") == o["held"], "缺少凭证不能部分放款。")
        o.update(refund=qty(b["refund"], 0, o["held"]), by=role)
        dispute(o, f"提出新的退款方案 {o['refund'] / 100:g} 分，等待对方同意。")
    elif act == "resolve":
        check(
            p == "issue"
            and o.get("by")
            and o["by"] != role
            and b["refund"] == o["refund"]
        )
        settle(s, o["refund"], "双方同意协商结算")
    elif act == "rate":
        check(p == "paid" and role not in o["ratings"] and not o.get("revealed"))
        o["ratings"][role] = qty(b.get("stars"), 1, 5)
        events.progress(o, role, "sealedReview", now())
        if len(o["ratings"]) == 2:
            reveal(s)
    elif act == "switch":
        check(not o.get("candidate", {}).get("live"))
        check(i and o.get("offered") and not o.get("guest") and p not in ["talk", "no"])
        o["guestMode"] = not o.get("guestMode")
    else:
        check(False)
    if act in ("collect", "buy", "near", "drop"):
        events.progress(
            o,
            role,
            {
                "collect": "collected",
                "buy": "purchased",
                "near": "near",
                "drop": "delivered",
            }[act],
            now(),
        )
    events.prepare(o)


def invariant(s):
    o = s["order"]
    held = o.get("held", 0)
    assert (
        min(s["balance"]) >= 0
        and held >= 0
        and sum(s["balance"]) + held == len(NAMES) * 10000
    )
    escrow.check_order(o)
    if o.get("ledger"):
        assert o["ledger"][0][-1] == o["returned"] + o["paid"] + held
        assert o["ledger"][-1][-1] == held


class Meals:
    def __init__(self, path, desk):
        self.path = path
        self.desk = desk
        self.runner = Runner(desk.model.key)
        # One inference budget shared by the main parser and four independent
        # agent hosts. Payment, rejection and closing receipts never queue here.
        self.model_slots = threading.BoundedSemaphore(4)
        # A full three-person batch always leaves a slot for a new draft or chat.
        self.negotiation_slots = threading.BoundedSemaphore(3)
        self.locks = [threading.RLock() for _ in range(64)]
        self.pool = threading.BoundedSemaphore(6)
        with closing(sqlite3.connect(path)) as db:
            db.execute(duty.DDL)
            db.executescript("""PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS meals(id TEXT PRIMARY KEY,owner TEXT UNIQUE,guest TEXT,ticket TEXT,touched INTEGER,due INTEGER,data TEXT);
    CREATE INDEX IF NOT EXISTS meal_due ON meals(due);
    CREATE INDEX IF NOT EXISTS meal_guest ON meals(guest);
    CREATE INDEX IF NOT EXISTS meal_ticket ON meals(ticket);
    CREATE TABLE IF NOT EXISTS supply(token TEXT PRIMARY KEY, room TEXT, actor INTEGER, expires INTEGER);
    UPDATE meals SET due=1 WHERE due IS NULL AND instr(data,'"phase":"issue"')>0 AND json_extract(data,'$.order.phase')='issue';""")

    def lock(self, r):
        return self.locks[int(r[:4], 16) % 64]

    def load(self, r):
        with closing(sqlite3.connect(self.path)) as db:
            row = db.execute("select data from meals where id=?", (r,)).fetchone()
            require(row, "房间已过期，请重新体验。", 401)
            s = json.loads(row[0])
            escrow.migrate(s["order"], now())
            if not s.get("eventDeliveryV2"):
                s["eventDeliveryV2"] = True
                if (
                    s["order"].get("retryAt") == 0
                    and s["order"].get("attempts", 0) >= 5
                ):
                    s["order"].update(attempts=0, retryAt=now())
            if s.get("creditVersion") != 2:
                core.rebuild(s)
            return s

    def save(self, r, s):
        o = s["order"]
        events.prepare(o)
        relay = getattr(self.desk, "cluster", None)
        # Persist the immutable financial action and its pending notifications in the same transaction.
        pending = len(o.get("events", [])) > len(
            o.get("notifications", [])
        ) and hasattr(relay, "emit_event")
        if pending and "retryAt" not in o:
            o["retryAt"] = now()
        self.persist(r, s)
        if pending and o.get("retryAt") and o["retryAt"] <= now():
            events.send(o, relay, now())
            self.persist(r, s, increment=False)

    def audit(self, s):
        # Owner-only projection. Never copy raw messages, tickets, routes or private ratings.
        o = s["order"]
        bucket = o if o.get("id") else s
        req = bucket.get("requests", [])
        return dict(
            at=now(), rev=s["rev"], phase=o.get("phase"), order=o.get("id"),
            funds=[o.get(k, 0) for k in ("held", "returned", "paid")],
            balance=s["balance"][0], rounds=[len(a) for a in o.get("rounds", [])],
            exchanges=len(o.get("stream", [])), ledger=len(o.get("ledger", [])),
            privacy=s["settings"]["privacy"], blocks=len(s.get("blocks", {})),
            contacts=len(s.get("permissions", {})), received=s.get("received", 0),
            mail=s.get("mailUntil", 0), approval=req[-1]["status"] if req else "",
            completed=len(s.get("completed", [])), public=bool(o.get("revealed")),
            reviews=len(o.get("ratings", {})), tone=s["settings"]["tone"],
            events=len(o.get("events", [])), screened=o.get("screenings", [])[-1:] or [],
        )

    def persist(self, r, s, increment=True):
        invariant(s)
        if increment:
            s["rev"] += 1
            s["changes"] = s.get("changes", [])[-59:] + [self.audit(s)]
        o = s["order"]
        if o.get("id") and s.get("mailKey"):
            s.update(mailKey=None, mailUntil=0)
        if o.get("phase") in ("talk", "no") or not o:
            for k in ["guest", "ticket", "guestMode", "offered"]:
                o.pop(k, None)
        due = min(
            [
                t
                for t in [o.get("due"), o.get("retryAt")]
                + [a["due"] for a in s.get("pending", [])]
                + (
                    [
                        item["candidate"].get("until")
                        for item in o.get("offers", {}).values()
                    ]
                    if o.get("phase") == "offer"
                    else []
                )
                if t
            ]
            or [None]
        )
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute(
                "update meals set data=?,guest=?,ticket=?,touched=?,due=? where id=?",
                (
                    dumps(s),
                    s.get("rider") or o.get("guest"),
                    s.get("invitation") or o.get("ticket"),
                    now(),
                    due,
                    r,
                ),
            )

    def wake(self, r, s):
        changed = progress(s)
        o = s["order"]
        if o.get("phase") == "offer":
            for k, info in list(o.get("offers", {}).items()):
                a = info["candidate"]
                if (a.get("live") or o.get("solo")) and a["until"] <= now():
                    decline(s, int(k), "顺路等候结束，不再打扰")
                    changed = True
        for a in s.get("pending", [])[:]:
            if a["due"] <= now():
                for past in s["past"]:
                    if past["id"] == a["id"]:
                        past["ratings"] = a["ratings"]
                if len(a["ratings"]) == 2:
                    core.evaluate(s, a)
                s["pending"].remove(a)
                changed = True
        if changed or (o.get("retryAt") and o["retryAt"] <= now()):
            self.save(r, s)
            if changed and s["order"].get("phase") == "talk":
                self.launch(r, s)

    def tick(self):
        with closing(sqlite3.connect(self.path)) as db, db:
            rows = db.execute(
                "select id from meals where due<=? limit 30", (now(),)
            ).fetchall()
            if now() % 120 == 0:
                db.execute("delete from meals where touched<?", (now() - 86400,))
                db.execute("delete from court_duty where expires<=?", (now(),))
                db.execute(
                    "delete from supply where expires<? or not exists(select 1 from meals where id=room)",
                    (now(),),
                )
        for (r,) in rows:
            if self.lock(r).acquire(False):
                try:
                    self.wake(r, self.load(r))
                finally:
                    self.lock(r).release()

    def lab(self, space, i, req):
        # The public lab uses the actual RPC hosts with closed synthetic inputs and a separate namespace.
        import hashlib

        check(
            isinstance(req, dict)
            and req["jsonrpc"] == "2.0"
            and req["method"] == "SendMessage"
            and valid_id(req["id"])
        )
        m = req["params"]["message"]
        check(
            m["role"] == "ROLE_USER"
            and valid_id(m["contextId"])
            and valid_id(m["messageId"])
        )
        data = m["parts"][0]["data"]
        d = data["brief"]
        check(
            d["dish"] in ("鸡腿饭", "番茄炒蛋饭", "牛肉面")
            and d["shop"] in SHOPS
            and d["avoid"] in ("无", "不辣")
        )
        check(
            d["mode"] in MODES
            and d["area"] in ("东区", "西区", "校园公共区")
            and d["backup"] == "不替换"
        )
        qty(d["offer"], 0, 15)
        qty(d["minutes"], 1, 90)
        check(
            set(d) == set("dish shop avoid backup menu area offer minutes mode".split())
            and d["menu"] == dict(dish=menu_price(d["dish"]), backup=0)
        )
        check(data["history"] == [] and m.get("taskId") is None)
        if i:
            check(data == dict(brief=d, action="offer", history=[]))
            policy = dict(minFee=3, earliest=12, soldOut=False, tone="直爽")
        else:
            q = data["proposal"]
            qty(q["fee"], 0, 15)
            qty(q["eta"], 1, 90)
            check(
                q
                == dict(
                    item=d["dish"],
                    use="原菜",
                    action="offer",
                    cost=d["menu"]["dish"],
                    fee=q["fee"],
                    eta=q["eta"],
                    say="请核对提议。",
                )
            )
            check(data == dict(brief=d, action="judge", proposal=q, history=[]))
            policy = dict(budget=22, tip=3, minutes=d["minutes"], tone="温柔")
        zone = (
            "meal:lab:"
            + hashlib.sha256((space + ":" + m["contextId"]).encode()).hexdigest()[:40]
        )
        cluster = self.desk.cluster
        exchange(
            cluster.ports[shard(i)],
            "/meal-policy",
            cluster.key,
            dict(space=zone, agent=i, policy=policy),
        )
        job = message(0 if i else 2, i, m["contextId"], data)
        job["req"]["id"] = req["id"]
        job["req"]["params"]["message"]["messageId"] = m["messageId"]
        return cluster.emit(zone, job)["res"]

    def call(self, token, b, ip):
        op = b.get("op")
        check(isinstance(op, str))
        if op == "ride":
            self.desk.limits.take((ip, "mealnew"), 24)
            check(b["shop"] in [*SHOPS, *STATIONS])
            r = uid()
            helper = capability()
            invite = capability()
            s = start()
            s["ride"] = helper_route(b)
            s.update(rider=key(helper), invitation=key(invite))
            s["settings"].update(
                shop=b["shop"] if b["shop"] in SHOPS else SHOPS[0],
                building=b["building"],
                mode="楼下自取",
                minutes=max(30, b["minutes"]),
            )
            with closing(sqlite3.connect(self.path)) as db, db:
                db.execute(
                    "insert into meals(id,owner,guest,ticket,touched,data) values(?,?,?,?,?,?)",
                    (
                        r,
                        key(capability()),
                        s["rider"],
                        s["invitation"],
                        now(),
                        dumps(s),
                    ),
                )
            return dict(waiting(s), token=helper, ticket=invite)
        if op == "new":
            self.desk.limits.take((ip, "mealnew"), 24)
            r = uid()
            token = capability()
            s = start()
            with closing(sqlite3.connect(self.path)) as db, db:
                db.execute(
                    "insert into meals(id,owner,touched,data) values(?,?,?,?)",
                    (r, key(token), now(), dumps(s)),
                )
            return dict(view(s, "owner"), token=token)
        with closing(sqlite3.connect(self.path)) as db:
            k = key(token)
            member = db.execute(
                "select room,actor from supply where token=? and expires>?", (k, now())
            ).fetchone()
            if not member and op in ("docket", "rule"):
                member = db.execute(
                    "select room,-3 from court_duty where ticket=? and expires>?",
                    (k, now()),
                ).fetchone()
            if member:
                row = db.execute(
                    "select id,owner from meals where id=?", (member[0],)
                ).fetchone()
            else:
                row = db.execute(
                    "select id,owner from meals where "
                    + ("ticket=?" if op == "join" else "owner=? or guest=?"),
                    (k,) if op == "join" else (k, k),
                ).fetchone()
        require(row, "邀请已失效或房间已过期。", 401)
        r, own = row
        with self.lock(r):
            s = self.load(r)
            self.wake(r, s)
            o = s["order"]
            m = s["settings"]
            p = o.get("phase")
            if member and member[1] == -4:
                # Only this operation is reachable with the short-lived contact link.
                require(op == "deliverLetter" and s.get("mailKey") == k
                        and s.get("mailUntil", 0) > now() and not o.get("id"),
                        "来信链接已关闭。", 403)
                self.desk.limits.take((ip, "letter"), 30)
                answer = core.filtered(s, s["mailPeer"], b.get("text"), now())
                s["received"] = s.get("received", 0) + 1
                self.save(r, s)
                return dict(answer=answer)
            if member and member[1] in (-2, -3):
                self.desk.limits.take((ip, "court-check"), 20)
                code = b.get("code")
                if member[1] == -3:
                    with closing(sqlite3.connect(self.path)) as db:
                        approved = duty.valid(db, token, code, r, o.get("id"), now())
                else:
                    approved = (
                        o.get("courtKey") == k
                        and isinstance(code, str)
                        and o.get("codeUntil", 0) > now()
                        and secrets.compare_digest(
                            o.get("codeKey", ""), key(code.strip().upper())
                        )
                    )
                require(
                    p == "arbitration" and approved,
                    "请核对裁决链接与授权码。已结案或超时的凭据失效。",
                    403,
                )
                check(op in ("docket", "rule"), "裁决席仅可查本单争议摘要并裁决一次。")
                if op == "docket":
                    return dict(
                        case=o["id"],
                        reason=o.get("reason", "超时或双方需核对"),
                        held=o["held"],
                        delivered=bool(o.get("delivered")),
                        cost=o.get("cost", 0),
                        receipt=evidence_ok(o),
                        pickup=o.get("kind") == "pickup",
                        fee=o["quote"]["fee"] * 100,
                        requested=o.get("refund"),
                        suggestion=o.get("suggestion"),
                    )
                check(
                    b.get("case") == o["id"]
                    and b.get("held") == o["held"]
                    and b.get("basis")
                    in ("全部履约", "部分履约", "未能履约", "凭证不全", "双方和解")
                )
                refund = qty(b.get("refund"), 0, o["held"])
                check(
                    evidence_ok(o) or refund == o["held"],
                    "没有代买凭证只能全退。",
                )
                o["ruling"] = dict(
                    at=now(),
                    basis=b["basis"],
                    source="值班席" if member[1] == -3 else "双方指定",
                    refund=refund,
                    paid=o["held"] - refund,
                )
                settle(
                    s,
                    refund,
                    "人工裁决 · " + o["ruling"]["source"] + " · " + b["basis"],
                )
                for field_name in ("courtKey", "codeKey", "codeUntil", "courtReady"):
                    o.pop(field_name, None)
                self.save(r, s)
                return dict(submitted=True)
            if member and member[1] == -1:
                require(
                    p == "issue"
                    and o.get("advisorKey") == k
                    and not core.blocked(s, o["peer"])
                    and "suggestion" not in o,
                    "调解邀请已失效。",
                    401,
                )
                if op == "advise":
                    o["suggestion"] = qty(b.get("refund"), 0, o["held"])
                    o.pop("advisorKey")
                    record(
                        o,
                        f"调解人建议退 {o['suggestion'] / 100:g} 分，仍需双方自行出价和接受。",
                    )
                    self.save(r, s)
                    return dict(submitted=True)
                check(op == "facts", "调解人只能查看授权摘要和建议金额。")
                return dict(
                    cost=o["cost"],
                    held=o["held"],
                    delivered=bool(o.get("delivered")),
                    reason=o.get("reason", "送达超时或需核对"),
                    due=o["due"],
                )
            if member:
                return self.member(r, s, member[1], b, ip)
            if op == "join" and s.get("ride"):
                require(
                    k == s.get("invitation") and now() < s["ride"]["until"],
                    "路线邀请已失效。",
                    401,
                )
                new = capability()
                s.pop("invitation")
                s["rev"] += 1
                with closing(sqlite3.connect(self.path)) as db, db:
                    cur = db.execute(
                        "update meals set owner=?,ticket=NULL,data=? where id=? and ticket=?",
                        (key(new), dumps(s), r, k),
                    )
                    require(cur.rowcount == 1, "邀请已失效。", 401)
                return dict(view(s, "owner"), token=new)
            if op == "join":
                require(
                    o.get("ticket") == k
                    and now() < o["ticketDue"]
                    and not o.get("guest"),
                    "邀请已失效。",
                    401,
                )
                new = capability()
                o.update(guest=key(new), guestMode=False)
                o.pop("ticket")
                self.save(r, s)
                return dict(view(s, "helper"), token=new)
            host = k == own
            if s.get("ride"):
                if not host:
                    require(s["rider"] == k, "未获授权。", 401)
                    if not o.get("offered"):
                        if op == "withdraw" and not p:
                            s["ride"]["withdrawn"] = True
                            s["ride"]["until"] = now()
                            s.pop("invitation", None)
                            self.save(r, s)
                        else:
                            check(op == "state")
                        return waiting(s)
                    o["guest"] = k
                check(
                    op not in ("switch", "ticket", "scene", "resetScene"),
                    "这条路线由对方本人控制。",
                )
            require(host or o.get("guest") == k, "本次邀约结束，不用出发。", 401)
            role = "owner" if host and not o.get("guestMode") else "helper"
            if op == "state":
                if b.get("rev") == s["rev"]:
                    if p == "talk" and role == "owner":
                        return dict(same=True, now=now(), stream=o.get("stream", []))
                    return dict(same=True, now=now())
                return view(s, role)
            independent_rating = (
                op == "rate"
                and p == "paid"
                and b.get("orderId") == o.get("id")
                and b.get("asRole") == role
                and role not in o["ratings"]
                and not o.get("revealed")
            )
            require(
                b.get("rev") == s["rev"] or independent_rating, "状态已更新，请先刷新。"
            )
            if op in ["talk", "redo"] and role == "owner" and not p and not s.get("ride"):
                # Skip inference only if no destination could possibly qualify.
                # Never use the virtual roster to overrule an external volunteer.
                people = core.profiles(s, reputation)
                if people and not any(a["free"] and a["willing"] for a in people):
                    text = normalize(b.get("text"))
                    if text and len(text) <= 145 and not wants_to_help(text):
                        request_check(text)
                        require(not sensitive(text), "请去掉联系方式和私人资料。", 422)
                        blocked = sum(not a["willing"] for a in people)
                        cuts = {k:v for k,v in (("不接单", blocked), ("当前忙碌", len(people)-blocked)) if v}
                        o = s["order"] = dict(id=uid(), ask=text, tone=m["tone"],
                            held=0, returned=0, paid=0, wire=[], ledger=[], ratings={},
                            log=[], asked=[], cuts=cuts, screenings=[dict(
                                total=len(people), eligible=0, fresh=0, sent=0, cuts=cuts, at=now())])
                        unmatched(s, "目前没有空闲且愿意接单的同学。没有发出询价，可稍后再试。")
                        self.save(r, s)
                        return view(s, role)
            if op in ["talk", "chat", "redo", "volunteer"]:
                self.desk.limits.take((ip, "mealAI"), 10)
                self.desk.limits.take("mealAI", 16)
                require(
                    self.runner.secret,
                    "本机未配置模型。请打开线上带饭，或使用经典互助。",
                    503,
                )
            if op == "activity":
                check(host and role == "owner")
                return dict(current=self.audit(s), changes=s.get("changes", []))
            if op in ("openMail", "closeMail"):
                check(host and role == "owner" and not o.get("id") and not s.get("ride"))
                self.desk.limits.take((ip, "mailLink"), 15)
                invite = None
                if op == "openMail":
                    peer = qty(b.get("peer"), 1, len(NAMES) - 1)
                    check(not core.blocked(s, peer), "该席位已屏蔽。")
                    invite = capability()
                    s.update(mailKey=key(invite), mailUntil=now()+600, mailPeer=peer)
                else:
                    s.update(mailKey=None, mailUntil=0)
                with closing(sqlite3.connect(self.path)) as db, db:
                    db.execute("delete from supply where room=? and actor=-4", (r,))
                    if invite:
                        db.execute("insert into supply values(?,?,-4,?)",
                                   (key(invite), r, s["mailUntil"]))
                self.save(r, s)
                return dict(view(s, role), contactKey=invite)
            if op == "board":
                check(role == "owner")
                return dict(board=board(s, b))
            if op == "statement":
                check(role == "owner")
                return escrow.statement(s)
            if op == "scan":
                check(role == "owner")
                return core.credit_statement(s)
            if op == "court":
                return self.court(r, s, role)
            if op == "inviteAdvisor":
                check(
                    p == "issue"
                    and role == "owner"
                    and not core.blocked(s, o["peer"])
                    and set(o.get("consents", [])) == {"owner", "helper"}
                    and "suggestion" not in o
                )
                invite = capability()
                o["advisorKey"] = key(invite)
                with closing(sqlite3.connect(self.path)) as db, db:
                    db.execute("delete from supply where room=? and actor=-1", (r,))
                    db.execute(
                        "insert into supply values(?,?,-1,?)",
                        (key(invite), r, o["due"]),
                    )
                self.save(r, s)
                return dict(view(s, role), advisor=invite)
            if op == "pool":
                check(
                    host
                    and role == "owner"
                    and not s.get("ride")
                    and (not p or p in FINAL)
                )
                invite = capability()
                with closing(sqlite3.connect(self.path)) as db, db:
                    db.execute("delete from supply where room=? and actor=0", (r,))
                    db.execute(
                        "insert into supply values(?,?,0,?)",
                        (key(invite), r, now() + 900),
                    )
                return dict(view(s, role), poolKey=invite)
            if op == "ping":
                i = o.get("peer")
                if (
                    role == "owner"
                    and not o.get("id")
                    and not s.get("routes")
                    and not s.get("ride")
                ):
                    i = qty(b.get("peer"), 1, 21)
                check(i)
                if role == "owner":
                    check(
                        not o.get("guest") and not o.get("candidate", {}).get("live"),
                        "仅限未接管的模拟同学。",
                    )
                answer = core.filtered(s, i, b["text"], now())
                s["received"] = s.get("received", 0) + 1
                self.save(r, s)
                return dict(view(s, role), answer=answer)
            if op == "ticket":
                check(not o.get("candidate", {}).get("live") and not o.get("solo"))
                check(
                    role == "owner"
                    and p
                    in (
                        "offer",
                        "confirm",
                        "agreed",
                        "bought",
                        "near",
                        "delivered",
                        "issue",
                        "paid",
                    )
                    and not o.get("guest")
                )
                ticket = capability()
                o.update(ticket=key(ticket), ticketDue=now() + 180)
                self.save(r, s)
                return dict(view(s, role), ticket=ticket)
            if op == "chat":
                check(role == "owner")
                style = b.get("tone", m["tone"])
                check(style in TONES)
                if not p and not s.get("ride") and wants_to_help(label(b["text"], 110)):
                    intro = {
                        "温柔": "你是想帮人带东西呀，先看看有没有顺路的。",
                        "活泼": "来当帮手啦！先看看谁刚好顺路。",
                        "直爽": "可以从接单人这边开始。",
                    }[style]
                    return dict(
                        view(s, role),
                        answer=intro
                        + "不用链接就能看模拟求助。点「我要帮忙」，填路线，再看顺路的单。和其他设备合用房间才需要邀请。不会自动接单。",
                        helperAction=True,
                        meta={"source": "navigation"},
                        chatTone=style,
                    )
                history = b.get("history", [])
                check(
                    type(history) is list
                    and len(history) <= 2
                    and all(type(h) is dict for h in history)
                )
                turns = [
                    dict(
                        question=draft_text(label(h["question"], 110)),
                        answer=label(h["answer"], 140),
                    )
                    for h in history
                ]
                try:
                    obj, meta = self._with_slot(
                        5,
                        self.runner.infer,
                        "chat",
                        dict(
                            text=draft_text(label(b["text"], 110)),
                            tone=style,
                            history=turns,
                            kind=o.get("kind"),
                            phase=p,
                            log=o.get("log", [])[-5:],
                            facts={
                                k: o[k] / 100
                                for k in ("held", "paid", "returned")
                                if k in o
                            },
                        ),
                    )
                    answer = obj["say"]
                    check(
                        isinstance(answer, str)
                        and len(answer) <= 140
                        and not sensitive(answer)
                    )
                    if re.search(
                        r"兑换|积分换|查附近|(?:我|豚豚|这就|马上|已经)(?:这就|马上|已|可以|会|先|现在|去|帮你|替你|为你|给你){0,5}(?:查|点份|点餐|下单|找人|发单|付款|买到|叫外卖|接单|联系|发消息|安排)",
                        answer,
                    ):
                        meta["filtered"] = "unsupported_action"
                        answer = (
                            "聊天不会发单或改订单。请回带饭页查看当前进度。"
                            if p
                            else {
                                "温柔": "不必在群里开口。把想吃的写在带饭页，点「让豚豚去谈」，最后由你决定。",
                                "活泼": "午饭小队待命！在带饭页写下想吃的，点「让豚豚去谈」。拍板权在你手里。",
                                "直爽": "去带饭页写菜名和要求，点「让豚豚去谈」。双方同意才成交。",
                            }[style]
                        )
                    return dict(view(s, role), answer=answer, meta=meta, chatTone=style)
                except (Offline, KeyError):
                    require(False, "暂时没联系上模型，请稍后试。", 503)
            if op == "volunteer":
                check(host and role == "owner")
                volunteer(s, b)
            elif op in ("talk", "redo"):
                check(role == "owner" and (not p or p == "no"))
                raw = normalize(b.get("text"))
                check(len(raw) <= 145, "需求太长，请缩短些。")
                if op == "redo":
                    check(o.get("question"))
                    raw = o["ask"] + "。补充：" + raw
                require(
                    not re.search(
                        r"\d+\.\d+\s*(?:积分|分(?!钟)|块|元)|(?:餐费|跑腿费?|饭钱|预算)\D{0,5}\d+\.\d+",
                        raw,
                    ),
                    "协商报价请用整数积分，小票和退款支持小数。",
                    422,
                )
                if (
                    not p
                    and not s.get("ride")
                    and wants_to_help(raw)
                    and re.search(r"接单|看谁|当帮手|帮别人|找求助|没.{0,4}链接", raw)
                ):
                    return dict(view(s, role), helperAction=True)
                request_check(raw)
                source = parcel(raw)
                sanitized, place = route(source["text"] if source else raw)
                if sensitive(sanitized):
                    require(
                        False,
                        "请去掉联系方式、私人门牌、非公共楼层或课表。交接可以写“6栋一楼大厅”，时间用 12:25 这样的格式。",
                        422,
                    )
                ask = label(sanitized, 260)
                defaults = {
                    k: m[k]
                    for k in (
                        "shop",
                        "dish",
                        "building",
                        "avoid",
                        "mode",
                        "minutes",
                        "budget",
                        "tip",
                    )
                }
                if place:
                    defaults["mode"] = "公共点自取"
                if source:
                    defaults = {k: defaults[k] for k in ["minutes", "tip", "building"]}
                try:
                    v, meta = self._with_slot(
                        40 if b.get("allowWait") is True else 5,
                        self.runner.infer,
                        "pickup" if source else "draft",
                        dict(
                            text=draft_text(ask),
                            defaults={
                                k: v for k, v in defaults.items() if k != "building"
                            },
                        ),
                    )
                    v["building"] = m["building"]
                    question = v.get("question")
                    if question:
                        question = label(question, 90)
                    elif source:
                        d = pickup_terms(v, source, raw, m, place)
                    else:
                        if not re.search(
                            r"餐费|饭钱|预算|元|块|分[钱以]|积分|价格|总共|不超过|最多|上限|花费|[0-9]分($|[，。,])",
                            ask,
                        ):
                            v["budget"] = m["budget"]
                        if not re.search(r"跑腿|辛苦|小费|酬劳|配送|运费|积分", ask):
                            v["tip"] = m["tip"]
                        if not re.search(r"栋|幢|号楼", ask):
                            v["building"] = m["building"]
                        if not re.search(r"面交|当面|见面|放|门口|交接|自取", ask):
                            v["mode"] = m["mode"]
                        if (
                            m["avoid"] != "无"
                            and m["avoid"] not in v.get("avoid", "")
                            and not re.search("这次.*(?:可以|改|取消|不用)", ask)
                        ):
                            v["avoid"] = m["avoid"] + "、" + v.get("avoid", "")
                        d = valid(constrain(v, raw, m, place))
                        if place:
                            d["public"] = place
                        elif d.get("downstairs") and dorm_point(raw):
                            d["pointOverride"] = dorm_point(raw)
                except Offline:
                    require(
                        False,
                        "暂时连不上模型或请求过多。没有发单或扣款，请保留原话稍后重试。",
                        503,
                    )
                except (ValueError, KeyError, TypeError) as exc:
                    # Only error categories and source lines are logged. No request, model output or account information.
                    frames = traceback.extract_tb(exc.__traceback__)[-4:]
                    print(
                        "meal-draft",
                        type(exc).__name__,
                        [(f.name, f.lineno) for f in frames],
                        flush=True,
                    )
                    if (
                        isinstance(exc, KeyError)
                        and exc.args
                        and exc.args[0]
                        in (
                            "avoid",
                            "dish",
                            "backup",
                            "budget",
                            "tip",
                            "minutes",
                            "shop",
                            "mode",
                        )
                    ):
                        reason = "还有信息未能识别，请把菜品、取餐点和预算分开写。"
                    elif any(f.name == "number" for f in frames):
                        reason = "餐费、跑腿费或时限超出了演示范围，请检查整数金额和送达时间。"
                    elif any(f.name == "field" for f in frames):
                        reason = (
                            "餐品或口味描述较长或可能含有隐私，请只写简短品名和忌口。"
                        )
                    else:
                        reason = "未能核对菜品、忌口或取送条件，请修改原话。"
                    require(
                        False,
                        reason + "没有发单。",
                        422,
                    )
                s.pop("requests", None)
                o = s["order"] = dict(
                    id=uid(),
                    ask=raw,
                    tone=m["tone"],
                    parse=meta,
                    held=0,
                    returned=0,
                    paid=0,
                    wire=[],
                    ledger=[],
                    ratings={},
                    log=[],
                    asked=[],
                    longWait=b.get("allowWait") is True,
                    limit=now() + (330 if b.get("allowWait") is True else 150),
                )
                if question:
                    o["question"] = question
                    event(o, question, "no")
                else:
                    o["terms"] = d
                    o["compareOnly"] = b.get("quoteOnly") is True or estimate_only(raw)
                    o["priceFirst"] = bool(
                        re.search("便宜优先|越便宜|省钱|最低价|最便宜|价格优先", raw)
                    )
                    o["kind"] = d.get("kind", "meal")
                    cfg = core.limits(s, now())
                    if d["budget"] + d["tip"] > min(
                        cfg["single"], cfg["daily"] - cfg["used"] / 100
                    ):
                        event(
                            o,
                            "餐费与跑腿上限合计超出单笔或今日可用额度，请调整后再试。",
                            "no",
                        )
                    elif d["budget"] + d["tip"] > s["balance"][0] / 100:
                        event(o, "预算加跑腿费超过余额，调低后再试。", "no")
                    elif b.get("reserve") is True and not o["compareOnly"]:
                        event(o, "请先核对预锁额度，尚未派单。", "preview", 120)
                    else:
                        advance(s, "已按你的偏好整理。")
            else:
                if op == "switch":
                    check(host)
                if op == "next":
                    self.desk.limits.take((ip, "mealAI"), 10)
                transition(s, role, b)
            self.save(r, s)
            if s["order"].get("phase") == "talk" and (
                p != "talk" or op in ("talk", "redo")
            ):
                self.launch(r, s)
            if not host and not s["order"].get("guest") and not s.get("ride"):
                return dict(ended=True)
            return view(
                s, "helper" if not host or s["order"].get("guestMode") else "owner"
            )

    def court(self, r, s, role):
        o = s["order"]
        check(o.get("phase") == "arbitration")
        ready = o.setdefault("courtReady", {})
        until = now() + 900
        ready[role] = until
        if role == "owner":
            invite = capability()
            o["courtKey"] = key(invite)
            with closing(sqlite3.connect(self.path)) as db, db:
                db.execute("delete from supply where room=? and actor=-2", (r,))
                db.execute(
                    "insert into supply values(?,?,-2,?)", (key(invite), r, until)
                )
            output = dict(court=invite)
        else:
            code = secrets.token_hex(5).upper()
            o.update(codeKey=key(code), codeUntil=until)
            output = dict(code=code)
        record(
            o,
            ("求助人授权了裁决链接" if role == "owner" else "接单人授权了裁决码")
            + "，15 分钟有效。",
        )
        self.save(r, s)
        return dict(view(s, role), **output)

    def member(self, r, s, i, b, ip):
        op = b["op"]
        o = s["order"]
        p = o.get("phase")
        if i == 0:
            require(
                op == "publish" and (not p or p in FINAL),
                "该房间正在交易，请下一单再报路线。",
                422,
            )
            self.desk.limits.take((ip, "mealroute"), 18)
            routes = s.setdefault("routes", {})
            occupied = {int(k) for k in routes}
            i = next(
                (
                    n
                    for n in range(1, 22)
                    if n not in occupied
                    and not core.blocked(s, n)
                    and n != o.get("peer")
                ),
                None,
            )
            check(
                i
                and b["shop"] in [*SHOPS, *STATIONS]
                and b.get("tone", "直爽") in TONES,
                "当前房间已满或路线不完整。",
            )
            routes[str(i)] = dict(
                shop=b["shop"],
                building=qty(b["building"], 1, 24),
                minFee=qty(b["minFee"], 0, 15),
                earliest=qty(b["minutes"], 5, 90),
                **route_fields(b),
                tone=b.get("tone", "直爽"),
            )
            token = capability()
            self.save(r, s)
            with closing(sqlite3.connect(self.path)) as db, db:
                db.execute(
                    "insert into supply values(?,?,?,?)",
                    (key(token), r, i, now() + 86400),
                )
            return dict(self.member(r, s, i, {"op": "state"}, ip), token=token)
        a = s["routes"][str(i)]
        invited = p == "offer" and str(i) in o.get("offers", {})
        chosen = (
            i == o.get("peer")
            and p
            in (
                "confirm",
                "agreed",
                "replace",
                "bought",
                "near",
                "delivered",
                "issue",
                "arbitration",
                "paid",
                "void",
            )
            and o.get("winner") == i
        )
        if invited and a["until"] <= now():
            invited = False
        if (
            op == "state"
            and b.get("rev") == s["rev"]
            and (chosen or a["until"] > now())
        ):
            return dict(same=True, now=now())
        if not (chosen or invited):
            check(op in ("state", "withdraw"), "邀请已结束，不用出发。")
            if op == "withdraw":
                a["until"] = 0
                self.save(r, s)
            return dict(
                waiting=True,
                shared=True,
                claimed=True,
                role="helper",
                profile=reputation(s, i),
                order={},
                ride=a,
                now=now(),
                rev=s["rev"],
                expired=now() >= a["until"],
                closed=bool(
                    p and p not in ("talk", "offer", "compare") or core.blocked(s, i)
                ),
            )
        if invited:
            if op == "state":
                tmp = copy.deepcopy(s)
                focus(tmp["order"], i)
                return view(tmp, "helper")
            check(
                op in ("yes", "pass", "block", "report", "ping")
                and b.get("orderId") == o["id"],
                "请先刷新本单。",
            )
            if op == "yes":
                focus(o, i)
                o["winner"] = i
            if op == "pass":
                events.decision(o, i, "helper", "reject", now())
                core.respond(s, i, now() - o["offered"])
                decline(s, i, "本人婉拒")
            if op in ("block", "report"):
                s.setdefault("blocks", {})[str(i)] = op
                decline(s, i, "已屏蔽")
        elif op == "state":
            return view(s, "helper")
        elif op == "court":
            check(b.get("rev") == s["rev"])
            return self.court(r, s, "helper")
        else:
            check(
                op
                in (
                    "sold",
                    "empty",
                    "abort",
                    "buy",
                    "collect",
                    "near",
                    "drop",
                    "hint",
                    "resolve",
                    "counter",
                    "consentReview",
                    "escalate",
                    "rate",
                    "report",
                    "block",
                    "ping",
                )
            )
            check(
                b.get("rev") == s["rev"] or op == "rate" and b.get("orderId") == o["id"]
            )
        answer = None
        if op == "ping":
            answer = core.filtered(s, i, b["text"], now())
        elif not invited or op == "yes":
            transition(s, "helper", b)
        self.save(r, s)
        if o.get("phase") == "talk":
            self.launch(r, s)
        return dict(self.member(r, s, i, {"op": "state"}, ip), answer=answer)

    def _with_slot(self, seconds, fn, *args):
        if not self.model_slots.acquire(timeout=seconds):
            raise Offline("busy")
        try:
            return fn(*args)
        finally:
            self.model_slots.release()

    def dispatch_proposal(self, s, emit, space, job):
        # Only model proposals queue. Verifications, receipts, owner decisions and
        # transfer operations do not wait for a model slot. Never replay a job.
        o = s["order"]
        end = min(o["due"] - 3, now() + (125 if o.get("longWait") else 35))
        def deliver():
            if now() >= end or not s.get("_current", lambda: True)():
                raise Offline("expired")
            return emit(space, job)
        if not self.negotiation_slots.acquire(timeout=max(0, end - now())):
            raise Offline("busy")
        try:
            return self._with_slot(max(0, end - now()), deliver)
        finally:
            self.negotiation_slots.release()

    def still_current(self, r, base):
        # One read after queueing. Cancelled or superseded rounds must not emit.
        fresh = self.load(r)["order"]
        return (fresh.get("id") == base["id"] and fresh.get("phase") == "talk"
                and fresh.get("asked") == base.get("asked") and now() < fresh["due"])

    def launch(self, r, s):
        if not self.pool.acquire(False):
            unmatched(s, "协商繁忙，没有发出承诺，请稍后重试。")
            self.save(r, s)
            return
        threading.Thread(
            target=self.run, args=(r, copy.deepcopy(s)), daemon=True
        ).start()

    def publish(self, r, base, summary):
        # Keep polling independent of order revisions, so cancelling never races a read-only receipt.
        with self.lock(r):
            fresh = self.load(r)
            o = fresh["order"]
            if (
                o.get("phase") != "talk"
                or o.get("id") != base["id"]
                or o.get("asked") != base["asked"]
                or now() >= o["due"]
            ):
                return
            o.setdefault("stream", []).append(summary)
            self.persist(r, fresh, increment=False)

    def run(self, r, s):
        o = s["order"]
        s["_publish"] = lambda summary: self.publish(r, o, summary)
        s["_current"] = lambda: self.still_current(r, o)
        try:
            answers = {}
            batch = o["batch"]
            pool = ThreadPoolExecutor(max_workers=3)
            try:
                tasks = {pool.submit(self.negotiate, s, a): a for a in batch}
                try:
                    for task in as_completed(
                        tasks, timeout=max(1, min(308 if o.get("longWait") else 108, o["due"] - now() - 2))
                    ):
                        a = tasks[task]
                        try:
                            answers[a["id"]] = task.result()
                        except Exception:
                            answers[a["id"]] = ([], [], None, "回复不可用，跳过")
                except TimeoutError:
                    pass
                for a in batch:
                    answers.setdefault(a["id"], ([], [], None, "响应超时，跳过"))
            finally:
                pool.shutdown(wait=False, cancel_futures=True)
        finally:
            self.pool.release()
        with self.lock(r):
            fresh = self.load(r)
            z = fresh["order"]
            if (
                z.get("id") != o["id"]
                or z.get("phase") != "talk"
                or z["asked"] != o["asked"]
                or z["due"] <= now()
            ):
                return
            z["offers"] = {}
            valid_now = {x["id"] for x in campus(fresh, z["terms"])}
            for a in batch:
                i = a["id"]
                wire, lines, q, status = answers[i]
                for w in wire:
                    if (
                        w.get("req", {})
                        .get("params", {})
                        .get("message", {})
                        .get("parts", [{}])[0]
                        .get("data", {})
                        .get("action")
                        == "close"
                    ):
                        z.setdefault("receipts", []).append(w)
                    else:
                        z["wire"].append(w)
                for line in lines:
                    record(z, line)
                if i not in valid_now:
                    q = None
                    status = "条件已变化"
                cfg = core.limits(fresh, now())
                if q and z["terms"]["budget"] + q["fee"] > min(
                    cfg["single"], cfg["daily"] - cfg["used"] / 100
                ):
                    q = None
                    status = "超过单笔或今日可用额度"
                if q:
                    z["offers"][str(i)] = dict(candidate=a, quote=q)
                mark(z, i, status)
                record(z, NAMES[i] + " · " + status)
            if z["offers"] and z.get("compareOnly"):
                focus(z, best(z))
                for k in z["offers"]:
                    mark(z, int(k), "仅询价，未请本人接单")
                event(
                    z,
                    "只询价。未通知同学本人，没有托管。选定后才会请本人接单。",
                    "compare",
                    120,
                )
            elif z["offers"]:
                focus(z, best(z))
                z.update(offered=now(), visibleSince=len(z["log"]))
                if z.get("solo"):
                    z["guestMode"] = True
                event(
                    z,
                    f"本轮 {len(z['offers'])} 份可行方案，等第一位本人同意。"
                    + ("预算已预锁。" if z["held"] else "尚未冻结。"),
                    "offer",
                    max(1, min(30, z["limit"] - now())),
                )
            else:
                if all(
                    row["status"] in ("回复不可用，跳过", "响应超时，跳过")
                    for row in z["rounds"][-1]
                ):
                    unmatched(
                        fresh,
                        "本轮未取得有效的代理回复，无法判断谁愿接单，请稍后按原话重试。",
                    )
                else:
                    advance(fresh, "本轮没有可行提议。")
            self.save(r, fresh)
            if z["phase"] == "talk":
                self.launch(r, fresh)

    def negotiate(self, s, a):
        o = s["order"]
        i = a["id"]
        context = o["id"]
        space = "meal:" + context
        d = o["terms"]
        public = brief(s)
        cluster = self.desk.cluster
        tasks = {}
        pending = set()
        outcome = "stop"

        wires = []
        lines = []

        def rpc(dest, data):
            sender = 0 if dest else i
            job = message(sender, dest, context, data, task=tasks.get(dest))
            if data["action"] == "close":
                w = cluster.emit(space, job)
            else:
                remain = o["due"] - now() - 3
                if remain <= 0:
                    raise Offline("expired")
                w = self.dispatch_proposal(s, cluster.emit, space, job)
            task = w["res"]["result"]["task"]
            if (
                task["contextId"] != context
                or tasks.get(dest, task["id"]) != task["id"]
            ):
                raise Offline()
            tasks[dest] = task["id"]
            if task["status"]["state"] == "TASK_STATE_INPUT_REQUIRED":
                pending.add(dest)
            else:
                pending.discard(dest)
            reply = task["status"]["message"]["parts"][1]["data"]
            verdict = {
                "offer": "报价",
                "decline": "婉拒",
                "counter": "还价",
                "recommend": "建议主人核对",
                "pass": "不合适",
                "closed": "本轮协商结束",
            }[reply["action"]]
            if reply["action"] in ("offer", "counter"):
                verdict += f" {reply['fee']} 积分 · {reply['eta']} 分钟"
            lines.append(NAMES[dest] + "的豚豚 · " + verdict + " · " + reply["say"])
            wires.append(w)
            if s.get("_publish"):
                s["_publish"](
                    dict(
                        sender=sender,
                        dest=dest,
                        task=task["id"],
                        rpc=w["req"]["id"],
                        at=now(),
                        ms=w["ms"],
                        round=len(o.get("rounds", [])),
                        action=reply["action"],
                        say=reply["say"],
                        fee=reply.get("fee"),
                        eta=reply.get("eta"),
                        state=task["status"]["state"],
                    )
                )
            return {k: v for k, v in reply.items() if k not in ("model", "negotiation")}

        try:
            for dest, policy in [
                (
                    i,
                    dict(
                        minFee=a["minFee"],
                        earliest=a["earliest"],
                        latest=a.get("latest", 90),
                        soldOut=a["soldOut"],
                        tone=a.get("tone", "直爽"),
                    ),
                ),
                (
                    0,
                    dict(
                        budget=d["budget"],
                        tip=d["tip"],
                        minutes=d["minutes"],
                        tone=s["settings"]["tone"],
                    ),
                ),
            ]:
                exchange(
                    cluster.ports[shard(dest)],
                    "/meal-policy",
                    cluster.key,
                    dict(space=space, agent=dest, policy=policy),
                )
            history = []
            for _ in range(2):
                offer = rpc(i, dict(action="offer", brief=public, history=history))
                if offer["action"] == "decline":
                    return wires, lines, None, "代理婉拒，未打扰本人"
                item = d["dish"] if offer["use"] == "原菜" else d["backup"]
                proposal = dict(offer, item=item)
                result = rpc(
                    0,
                    dict(
                        action="judge", brief=public, proposal=proposal, history=history
                    ),
                )
                if (
                    result["action"] == "recommend"
                    and offer["fee"] <= d["tip"]
                    and offer["cost"] <= d["budget"]
                    and d.get("notBefore", 0) <= offer["eta"] <= d["minutes"]
                ):
                    outcome = "review"
                    return wires, lines, proposal, "等本人回应"
                if (
                    result["action"] != "counter"
                    or result["fee"] > d["tip"]
                    or not d.get("notBefore", 0) <= result["eta"] <= d["minutes"]
                ):
                    break
                history += [offer, result]
            return wires, lines, None, "条件谈不拢"
        except Exception:
            return wires, lines, None, "回复不可用，跳过"
        finally:
            # End each open task on its original host. A protocol receipt never authorizes a transaction.
            for dest in sorted(pending):
                try:
                    rpc(dest, dict(action="close", outcome=outcome))
                except Exception:
                    lines.append(
                        NAMES[dest] + "的豚豚 · 未取得协议结束回执，不能据此成交。"
                    )
