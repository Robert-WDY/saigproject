"""The room is the transaction boundary. Only a scoped human operation can change a commitment."""

from __future__ import annotations
import copy
import datetime as dt
import secrets
from concurrent.futures import ThreadPoolExecutor

import credit
from campus import same_task
import privacy
import understand
from campus import (
    NAMES,
    name,
    say,
    default_policy,
    edit_policy,
    terms,
    money,
    amount,
    rank,
    Refusal,
    require,
)
from peers import message
from protocol import uid, PENDING, REJECT, DONE, CANCEL

ACTIVE = {"routing", "waiting", "responding", "offered", "standby"}
FINAL = {"done", "refunded", "cancelled", "timeout"}
REASONS = [
    "没有收到物品",
    "到场后失联",
    "物品与约定不符",
    "对方临时改条件",
    "双方无法按时交接",
    "未备好、需补款或已过取件时间",
]
JUDGMENTS = {
    "release": "双方确认交接证据，放款",
    "refund": "未能交接，双方无责退款",
    "fault": "已确认帮忙方未履约，退款",
}
PHASES = dict(
    draft="草稿",
    asking="正在商量",
    empty="这轮无人接",
    sealing="核对双方确认",
    paired="已约好",
    arrived="等待签收",
    disputed="人工调解中",
    settled="已结算，待互评",
    done="已完成",
    refunded="已退款",
    cancelled="已撤回",
    timeout="超时退回",
)


def day(now):
    return (
        dt.datetime.fromtimestamp(now, dt.timezone(dt.timedelta(hours=8)))
        .date()
        .isoformat()
    )


def order(current):
    return dict(
        id=uid(),
        phase="draft",
        draft=understand.EMPTY.copy(),
        texts=[],
        base=None,
        deal=None,
        winner=None,
        round=0,
        ranking=[],
        candidates=[],
        until=None,
        frozen=0,
        ledger=[],
        events=[],
        wire=[],
        jobs=[],
        ratings={},
        opened=current,
        agreed=None,
        end=None,
        dispute=None,
        arbiter=None,
        seals=[],
        sealUntil=None,
        version=0,
    )


def initial(now, ttl=600):
    state = dict(
        space=secrets.token_hex(16),
        rev=0,
        ttl=ttl,
        created=now,
        day=day(now),
        balances=[10000] * len(NAMES),
        spent=0,
        single=5000,
        daily=10000,
        policies={str(i): default_policy(i) for i in range(len(NAMES))},
        acl={},
        inbound={},
        chats=[],
        history=[],
        released=[],
        past=[],
        order=order(now),
        calls=[],
    )
    state["credit"] = credit.summary(state)
    return state


def candidate(o, i):
    return next((c for c in o["candidates"] if c["peer"] == i), None)


def add(o, now, kind, text, peer=None, human=False):
    o["events"].append(
        dict(
            n=len(o["events"]) + 1, at=now, kind=kind, text=text, peer=peer, human=human
        )
    )


def peerid(i, actor):
    require(
        type(i) is int
        and 0 <= i < len(NAMES)
        and i != actor
        and (i == 0 or actor == 0),
        "请选择你自己的对话对象。",
        403,
    )
    return i


def self_only(actor, expected):
    require(actor == expected, "只有该角色本人能做这个决定。", 403)


def check_human(b, *fields):
    require(all(b.get(k) is True for k in fields), "请本人逐项确认后再继续。", 422)


def current(o, b, phases):
    require(o["phase"] in phases, "这一步已失效，请查看新进度。")
    require(b.get("order") == o["id"], "这张卡属于旧订单，不能在新单上使用。")


def move(s, now, kind, source, dest, n):
    """Double-entry posting; -1 denotes escrow, and all amounts are integer hundredths."""
    o = s["order"]
    require(type(n) is int and n >= 0 and source != dest, "账目不合法。")

    def balance(x):
        return o["frozen"] if x == -1 else s["balances"][x]

    def adjust(x, delta):
        if x == -1:
            o["frozen"] += delta
        else:
            s["balances"][x] += delta

    require(balance(source) >= n, "当前可用积分不足。")
    adjust(source, -n)
    adjust(dest, n)
    o["ledger"].append(
        dict(
            seq=len(o["ledger"]) + 1,
            kind=kind,
            at=now,
            source=source,
            dest=dest,
            amount=n,
            frozen=o["frozen"],
            available=s["balances"][0],
            toBalance=balance(dest),
        )
    )
    invariant(s)


def invariant(s):
    o = s["order"]
    if (
        min(s["balances"] + [o["frozen"]]) < 0
        or sum(s["balances"]) + o["frozen"] != len(NAMES) * 10000
    ):
        raise ArithmeticError("Unbalanced posting")
    if sum(r["kind"] in ("签收放款", "调解放款") for r in o["ledger"]) > 1:
        raise ArithmeticError("Duplicate release")


def check_limits(s, n):
    require(
        n <= s["single"], f"超过主人设置的单笔上限 {money(s['single'])} 积分。", 422
    )
    require(s["spent"] + n <= s["daily"], "超过今天的虚拟积分上限，不能冻结。", 422)
    require(
        n <= s["balances"][0] + s["order"]["frozen"],
        "可用积分不足，不能接受这版报价。",
        422,
    )


def freeze(s, now, n, first=False):
    check_limits(s, n)
    old = s["order"]["frozen"]
    if first or n > old:
        move(s, now, "下单冻结" if first else "补冻差额", 0, -1, n - old)
    elif n < old:
        move(s, now, "退回差额", -1, 0, old - n)


def reserve_job(o, sender, dest, action, payload, task=None, quote=None):
    o["jobs"].append(
        message(
            sender, dest, o["id"], dict(action=action, **payload), task, quote=quote
        )
    )


def cancel_task(o, sender, dest, tid):
    if tid:
        o["jobs"].append(message(sender, dest, o["id"], task=tid, method="CancelTask"))


def close_candidate(o, c, why):
    i = c["peer"]
    c["state"] = why
    # A delivered but unacknowledged job is reconciled when a late reply arrives.
    cancel_task(o, 0, i, c.get("task"))
    cancel_task(o, i, 0, c.get("reply"))
    c["consent"] = False


def end_unmatched(s, now, phase):
    o = s["order"]
    for c in o["candidates"]:
        if c["state"] in ACTIVE:
            close_candidate(o, c, "closed")
    o.update(phase=phase, end=now, until=None)
    reason = "超时退回" if phase == "timeout" else "撤回退回"
    n = o["frozen"]
    move(s, now, reason, -1, 0, n)
    add(
        o,
        now,
        phase,
        ("等待确认超时" if phase == "timeout" else "你撤回了求助")
        + f"，退回 {money(n)} 积分。未成交。",
        human=phase != "timeout",
    )


def expire(s, now):
    changed = bool(privacy.expire(s, now))
    o = s["order"]
    if s["day"] != day(now):
        s.update(spent=0, day=day(now))
        changed = True
    if o["phase"] in ("asking", "empty") and o["until"] <= now:
        end_unmatched(s, now, "timeout")
        return True
    if o["phase"] == "sealing" and now >= o["sealUntil"]:
        o.update(phase="disputed", dispute="协商回执未齐，禁止自动放款", arbiter=None)
        add(o, now, "dispute", "回执未齐，已转人工。只允许退款。", o["winner"])
        return True
    return changed


def maybe_empty(o, now):
    if (
        o["phase"] == "asking"
        and o.get("delegation")
        and not any(c["state"] in ACTIVE - {"standby"} for c in o["candidates"])
    ):
        # Compare price, then preserve the initial ranking as the tie-breaker.
        options = []
        for c in o["candidates"]:
            if c["state"] != "standby":
                continue
            t = c["proposal"]
            if dict(t, fee=o["base"]["fee"]) != o["base"] or amount(t["fee"]) > amount(
                o["delegation"]["cap"]
            ):
                close_candidate(o, c, "outside")
                add(
                    o,
                    now,
                    "outside",
                    name(c["peer"]) + "的条件超出委托范围，未提醒本人。",
                    c["peer"],
                )
            else:
                options.append(c)
        if options:
            c = min(options, key=lambda x: amount(x["proposal"]["fee"]))
            c.update(state="routing", request=c["proposal"], version=c["version"] + 1)
            reserve_job(o, 0, c["peer"], "invite", dict(terms=c["request"]), c["task"])
            add(
                o,
                now,
                "prioritize",
                "按你的委托，请"
                + name(c["peer"])
                + "的豚豚转问本人，"
                + c["request"]["fee"]
                + " 积分。其他候选先不提醒，没有加冻。",
                c["peer"],
            )
            return
    if o["phase"] == "asking" and not any(
        c["state"] in ACTIVE for c in o["candidates"]
    ):
        o["phase"] = "empty"
        add(o, now, "empty", "本轮没有合适的人。可以换一批，也可以立即退回。")


def remaining(s):
    o = s["order"]
    seen = {c["peer"] for c in o["candidates"]}
    return [
        r
        for r in o["ranking"]
        if r["peer"] not in seen and not privacy.blocked(s, 0, r["peer"])
    ]


def start_round(s, now):
    o = s["order"]
    options = remaining(s)[:3]
    require(options, "已经问完可联络的同学，可以撤回重新拟单。")
    o["phase"] = "asking"
    o["round"] += 1
    add(
        o,
        now,
        "round",
        f"第 {o['round']} 轮，只问 {len(options)} 位。其余同学没有收到这张卡。",
    )
    for r in options:
        i = r["peer"]
        c = dict(
            peer=i,
            round=o["round"],
            state="routing",
            task=None,
            reply=None,
            proposal=None,
            request=o["base"].copy(),
            reason="",
            quote=None,
            consent=False,
            version=1,
            changes=0,
        )
        o["candidates"].append(c)
        reserve_job(
            o, 0, i, "probe" if o.get("delegation") else "ask", dict(terms=c["request"])
        )


def send_order(s, b, now):
    o = s["order"]
    check_human(b, "share", "hold")
    t = terms(b.get("terms"))
    o.update(base=t, draft=t, until=now + s["ttl"], version=1)
    if "delegation" in b:
        d = b["delegation"]
        require(
            type(d) is dict
            and set(d) == {"cap", "oneAtATime"}
            and d["oneAtATime"] is True,
            "请本人选择是否委托豚豚逐一询问。",
            422,
        )
        cap = amount(d["cap"], minimum=amount(t["fee"]))
        check_limits(s, cap)
        o["delegation"] = dict(cap=money(cap), oneAtATime=True)
    o["ranking"] = rank(
        t,
        s["credit"]["agents"],
        [i for i in range(1, len(NAMES)) if privacy.blocked(s, 0, i)],
    )
    freeze(s, now, amount(t["fee"]), True)
    add(
        o,
        now,
        "hold",
        f"你同意只发任务卡，冻结 {t['fee']} 积分。暂未答应见面。",
        human=True,
    )
    if o.get("delegation"):
        add(
            o,
            now,
            "delegate",
            "你授权我逐一转问，不改变时间地点，最多问到 "
            + o["delegation"]["cap"]
            + " 积分。接受条件仍由你决定。",
            human=True,
        )
    start_round(s, now)


def same_item(t, base):
    require(
        same_task(t, base),
        "改变物品、取件要求或最早交接时间需要另开求助。",
        422,
    )


def negotiate(s, b, actor, now):
    o = s["order"]
    op = b["op"]
    i = actor if actor else peerid(b.get("peer"), 0)
    c = candidate(o, i)
    require(
        c and c["state"] in ("waiting", "offered") and not privacy.blocked(s, 0, i),
        "这份邀约已结束或不属于你。",
    )
    require(
        type(b.get("version")) is int and b["version"] == c["version"],
        "条件有变化，请看清新版本。",
    )
    if op in ("pass", "decline"):
        if op == "pass":
            self_only(actor, 0)
        else:
            self_only(actor, i)
        close_candidate(o, c, "skipped" if not actor else "declined")
        add(
            o,
            now,
            op,
            (
                "你谢绝了" + name(i) + "的方案。"
                if not actor
                else name(i) + "这次不方便，已退出本单。"
            ),
            i,
            True,
        )
        maybe_empty(o, now)
        return
    require(c["changes"] < 10, "来回协商次数太多，请换人或重新拟单。")
    t = terms(b.get("terms"))
    same_item(t, o["base"])
    if op == "revise":
        self_only(actor, 0)
        check_human(b, "share")
        check_limits(s, amount(t["fee"]))
        require(
            t != c["request"] or c["state"] == "offered",
            "新提议与之前相同，请修改后再发。",
            422,
        )
        if c["reply"]:
            cancel_task(o, i, 0, c["reply"])
        c.update(
            state="routing",
            request=t,
            proposal=None,
            consent=False,
            quote=None,
            reply=None,
            version=c["version"] + 1,
            changes=c["changes"] + 1,
            reason="",
        )
        reserve_job(o, 0, i, "revise", dict(terms=t), c["task"])
        add(
            o,
            now,
            "revise",
            f"你向{name(i)}提出新条件，旧同意失效。{describe(t)}",
            i,
            True,
        )
    elif op == "offer":
        self_only(actor, i)
        check_human(b, "meet", "price")
        require(
            not t.get("pickup", {}).get("ready") or t.get("plan"),
            "请一起约好到店时间、碰面时间和等候上限。",
            422,
        )
        if c["state"] == "offered":
            require(t != c["proposal"], "已经提交过相同条件。")
            cancel_task(o, i, 0, c["reply"])
        q = uid()
        c.update(
            state="responding",
            proposal=t,
            consent=True,
            quote=q,
            reply=None,
            version=c["version"] + 1,
            changes=c["changes"] + 1,
            reason="",
        )
        reserve_job(o, i, 0, "offer", dict(terms=t, quote=q), quote=q)
        o["jobs"][-1]["req"]["params"]["message"]["referenceTaskIds"] = [c["task"]]
        add(
            o,
            now,
            "offer",
            f"{name(i)}本人同意这版条件，等发起人确认。{describe(t)}",
            i,
            True,
        )


def describe(t):
    p = t.get("pickup")
    pickup = (
        (
            "先到"
            + p["place"]
            + (" · " + p["counter"] if p["counter"] else "")
            + ("，最早 " + p["ready"] + " 可取" if p.get("ready") else "")
            + (
                "，" + p["by"] + " 前取"
                if p["by"]
                else ("" if p.get("ready") else "取件")
            )
            + "。"
        )
        if p
        else ""
    )
    if p and p.get("together"):
        pickup = p["by"] + " 在" + p["place"] + p["counter"] + "会合搬运。"
    window = t["after"] + " 至 " + t["time"] if t.get("after") else t["time"] + " 前"
    plan = t.get("plan")
    if plan:
        window = (
            (plan["collect"] + " 到店，" if plan["collect"] else "")
            + plan["meet"]
            + " 交接，最多等 "
            + str(plan["wait"])
            + " 分钟"
        )
    return f"{pickup}{window}，{t['place']}，{t['fee']} 积分。"


def choose(s, b, actor, now):
    self_only(actor, 0)
    check_human(b, "meet", "price")
    o = s["order"]
    i = peerid(b.get("peer"), 0)
    c = candidate(o, i)
    require(
        c
        and c["state"] == "offered"
        and c["consent"]
        and c["reply"]
        and not privacy.blocked(s, 0, i),
        "对方本人还没有同意这版条件。",
    )
    require(
        b.get("quote") == c["quote"]
        and c["proposal"] == terms(b.get("terms"))
        and type(b.get("version")) is int
        and b.get("version") == c["version"],
        "报价已更新，请重新核对时间、地点和积分。",
    )
    t = c["proposal"]
    freeze(s, now, amount(t["fee"]))
    o.update(phase="sealing", winner=i, deal=t.copy(), sealUntil=now + 50, until=None)
    c["state"] = "selected"
    for other in o["candidates"]:
        if other["state"] in ACTIVE:
            close_candidate(o, other, "closed")
    payload = dict(quote=c["quote"], terms=t)
    reserve_job(o, 0, i, "confirm", payload, c["task"], c["quote"])
    reserve_job(o, i, 0, "ack", payload, c["reply"], c["quote"])
    add(
        o,
        now,
        "choose",
        f"小禾本人确认与{name(i)}见面及本次积分，双方豚豚正在比对版本。",
        i,
        True,
    )


def notify(o, sender, dest, what):
    c = candidate(o, o["winner"])
    reserve_job(o, sender, dest, what, dict(quote=c["quote"]))


def finish(s, now, release, manual=False, fault=False):
    o = s["order"]
    n = o["frozen"]
    i = o["winner"]
    if release:
        require(o["agreed"] is not None, "未形成双方协议，只能退回。")
        move(s, now, "调解放款" if manual else "签收放款", -1, i, n)
        s["spent"] += n
        o.update(phase="settled", end=now)
        add(
            o,
            now,
            "release",
            ("调解员核实交接" if manual else "小禾确认已收到")
            + f"，{n / 100:g} 积分已转给{name(i)}。",
            i,
            True,
        )
        notify(o, 0, i, "release" if manual else "receive")
    else:
        move(s, now, "调解退款", -1, 0, n)
        o.update(phase="refunded", end=now)
        add(o, now, "refund", f"人工调解后退回 {money(n)} 积分，未放款。", i, True)
        notify(o, 0, i, "refund")
    s["history"].append(
        dict(
            id=o["id"],
            people=[0, i],
            minute=int(now // 60),
            day=day(now),
            state="完成" if release else "帮忙方违约" if fault else "取消",
            stars=[0, 0],
        )
    )
    s["credit"] = credit.summary(s)


def fulfill(s, b, actor, now):
    o = s["order"]
    i = o["winner"]
    op = b["op"]
    require(i is not None and actor in (0, i, -1), "你没有参与这次交接。", 403)
    if op == "collect":
        current(o, b, ["paired"])
        self_only(actor, i)
        require(
            o["deal"].get("pickup") and not o.get("collected"), "本单没有待取的物品。"
        )
        check_human(b, "collected", "noAdvance")
        together = o["deal"]["pickup"].get("together")
        o["collected"] = now
        add(
            o,
            now,
            "collect",
            name(i)
            + (
                "本人报告已在起点会合，尚未到终点。"
                if together
                else "本人确认已取到物品且未垫付。积分仍在担保中。"
            ),
            i,
            True,
        )
        notify(o, i, 0, "gather" if together else "collect")
    elif op == "arrive":
        current(o, b, ["paired"])
        self_only(actor, i)
        require(
            not o["deal"].get("pickup") or o.get("collected"),
            "先报告取件结果，没拿到请暂停并申请调解。",
        )
        check_human(b, "present")
        o["phase"] = "arrived"
        add(
            o,
            now,
            "arrive",
            f"{name(i)}本人报告到达。积分仍在担保中，等小禾签收。",
            i,
            True,
        )
        notify(o, i, 0, "arrive")
    elif op == "receive":
        current(o, b, ["arrived"])
        self_only(actor, 0)
        check_human(b, "received", "release")
        finish(s, now, True)
    elif op == "dispute":
        current(o, b, ["arrived", "paired"])
        require(actor in (0, i) and b.get("reason") in REASONS, "请选择交接问题。", 422)
        o.update(phase="disputed", dispute=b["reason"])
        add(
            o,
            now,
            "dispute",
            name(actor) + "申请调解，暂停放款。" + o["dispute"] + "。",
            i,
            True,
        )
        notify(o, actor, 0 if actor else i, "dispute")
    elif op == "resolve":
        current(o, b, ["disputed"])
        self_only(actor, -1)
        check_human(b, "checked")
        v = b.get("verdict")
        require(
            isinstance(v, str) and v in JUDGMENTS and (o["agreed"] or v == "refund"),
            "请选择允许的处理方式。",
            422,
        )
        o["arbiter"] = v
        add(o, now, "resolve", "人工判断为" + JUDGMENTS[v] + "。", i, True)
        finish(s, now, v == "release", True, v == "fault")
    elif op == "rate":
        current(o, b, ["settled"])
        require(
            actor in (0, i) and str(actor) not in o["ratings"],
            "每位参与人只能评价一次。",
            403,
        )
        stars = b.get("stars")
        require(type(stars) is int and 1 <= stars <= 5, "请选择 1 到 5 星。", 422)
        o["ratings"][str(actor)] = stars
        row = next(r for r in s["history"] if r["id"] == o["id"])
        row["stars"][row["people"].index(actor)] = stars
        add(o, now, "rate", name(actor) + "提交了密封评价。", i, True)
        notify(o, actor, 0 if actor else i, "rate")
        if len(o["ratings"]) == 2:
            o["phase"] = "done"
            s["credit"] = credit.summary(s)
            held = any(
                o["id"] in a["ids"] and not a["released"] for a in s["credit"]["alerts"]
            )
            add(
                o,
                now,
                "done",
                "双方已互评。"
                + ("本单暂缓计分，等待复核。" if held else "本单已纳入下一次匹配。"),
                i,
            )


def action(s, b, actor, now, model=None):
    o = s["order"]
    require(type(b) is dict and type(b.get("op")) is str, "未识别的操作。", 422)
    op = b["op"]
    # A private question is addressed to a peer, never to a purchase. A response
    # is tied to one live action ID. Neither grants any authority over an order.
    if op not in ("ask", "answer"):
        require(
            type(b.get("rev")) is int
            and b["rev"] == s["rev"]
            and b.get("order") == o["id"],
            "进度有更新，旧操作没有执行。请重新核对。",
        )
    if actor == -1:
        require(op in ("resolve", "risk"), "调解席只能处理争议与异常。", 403)
    if op == "draft":
        self_only(actor, 0)
        current(o, b, ["draft"])
        require(len(o["texts"]) < 24, "这张草稿已补充多次，请直接修改卡片。")
        s["calls"] = [t for t in s["calls"] if now - t < 3600]
        raw = b.get("text")
        if model and model.key and b.get("model") is True and len(s["calls"]) < 20:
            s["calls"].append(now)
        else:
            model = None
        draft, route = understand.parse(
            raw, understand.edited_draft(b.get("card"), o["draft"]), model
        )
        o["draft"] = draft
        o["texts"].append(dict(text=raw.strip(), route=route))
    elif op == "clear":
        self_only(actor, 0)
        current(o, b, ["draft"])
        o.update(draft=understand.EMPTY.copy(), texts=[])
    elif op == "send":
        self_only(actor, 0)
        current(o, b, ["draft"])
        send_order(s, b, now)
    elif op == "next":
        self_only(actor, 0)
        current(o, b, ["empty"])
        check_human(b, "share")
        start_round(s, now)
    elif op in ("cancel", "timeout"):
        self_only(actor, 0)
        current(o, b, ["asking", "empty"])
        if op == "timeout":
            check_human(b, "simulate")
            add(o, now, "timer", "演示者把本单等待截止点调到现在。", human=True)
            o["until"] = now
            expire(s, now)
        else:
            end_unmatched(s, now, "cancelled")
    elif op in ("decline", "pass", "offer", "revise"):
        current(o, b, ["asking"])
        negotiate(s, b, actor, now)
    elif op == "choose":
        current(o, b, ["asking"])
        choose(s, b, actor, now)
    elif op in ("collect", "arrive", "receive", "dispute", "resolve", "rate"):
        fulfill(s, b, actor, now)
    elif op == "limits":
        self_only(actor, 0)
        one = amount(b.get("single"), 5000, 1)
        daily = amount(b.get("daily"), 100000, 1)
        require(
            one >= o["frozen"] and daily >= s["spent"] + o["frozen"],
            "上限不能低于已冻结和已使用的积分。",
            422,
        )
        s.update(single=one, daily=daily)
        if o.get("delegation") and o["phase"] in ("asking", "empty"):
            o["delegation"]["cap"] = money(
                min(amount(o["delegation"]["cap"]), one, daily - s["spent"])
            )
    elif op == "policy":
        key = str(actor)
        updated = edit_policy(s["policies"][key], b.get("settings"))
        s["policies"][key] = updated
        c = candidate(o, actor)
        if (
            actor
            and c
            and c["state"] in ("routing", "waiting")
            and o["phase"] == "asking"
        ):
            from campus import screen

            if screen(actor, c["request"], updated, count_today(s, actor)) is None:
                close_candidate(o, c, "veto")
                add(o, now, "veto", name(actor) + "这次不方便，没有继续打扰。", actor)
                maybe_empty(o, now)
    elif op == "privacy":
        i = peerid(b.get("peer"), actor)
        privacy.edit(s, actor, i, b.get("settings"))
        other = i or actor
        c = candidate(o, other)
        if c and c["state"] in ACTIVE and privacy.blocked(s, actor, i):
            close_candidate(o, c, "closed")
            add(o, now, "closed", name(other) + "退出本次协商。", other)
            maybe_empty(o, now)
    elif op == "ask":
        i = peerid(b.get("peer"), actor)
        privacy.ask(s, actor, i, b.get("text"), now)
    elif op == "answer":
        privacy.decide(s, actor, b.get("id"), b.get("action"), b.get("yes"), now)
    elif op == "risk":
        self_only(actor, -1)
        key = b.get("key")
        require(
            type(b.get("release")) is bool
            and any(a["key"] == key for a in s["credit"]["alerts"]),
            "本次复核项目已变化。",
        )
        entries = set(s["released"])
        if b["release"]:
            entries.add(key)
        else:
            entries.discard(key)
        s["released"] = sorted(entries)
        s["credit"] = credit.summary(s)
    elif op == "verify":
        i = peerid(b.get("peer"), 0)
        c = candidate(o, i)
        require(
            actor in (0, i) and c and c["task"] and len(o["wire"]) < 145,
            "当前没有可查询的任务。",
        )
        require(not any(j["purpose"] == "GetTask" for j in o["jobs"]), "正在查阅任务。")
        o["jobs"].append(message(0, i, o["id"], task=c["task"], method="GetTask"))
    elif op == "new":
        self_only(actor, 0)
        current(o, b, FINAL | {"settled"})
        require(len(s["past"]) < 40, "这场演示已满 40 单，请新开一场。")
        require(not o["jobs"], "仍在等回执，请稍后重试。")
        if o["phase"] == "settled":
            check_human(b, "archive")
        o["contacted"] = len(o["candidates"])
        s["past"].append(
            {
                k: v
                for k, v in o.items()
                if k not in ["ranking", "texts", "wire", "jobs", "candidates", "draft"]
            }
        )
        s["order"] = order(now)
    else:
        raise Refusal("未知操作。")
    invariant(s)


def count_today(s, peer):
    return sum(
        peer in r["people"] and r["day"] == s["day"] and r["state"] == "完成"
        for r in s["history"]
    )


def apply_receipt(s, job, edge, now):
    o = s["order"]
    peer = job["sender"] or job["dest"]
    c = candidate(o, peer)
    purpose = job["purpose"]
    res = edge["res"]
    require(
        res.get("id") == job["req"]["id"]
        and edge["sender"] == job["sender"]
        and edge["dest"] == job["dest"],
        "回执来源不一致。",
    )
    if "error" in res:
        if purpose == "CancelTask" and res["error"]["code"] in (-32001, -32002):
            return
        raise Refusal("未能确认回执。")
    task = (
        res["result"]["task"]
        if purpose not in ("CancelTask", "GetTask")
        else res["result"]
    )
    require(task["contextId"] == o["id"], "任务上下文不同。")
    phase = task["status"]["state"]
    if purpose in ("CancelTask", "GetTask"):
        require(task["id"] == job["req"]["params"]["id"])
        if purpose == "CancelTask":
            require(phase == CANCEL)
        return
    req = job["req"]["params"]["message"]
    if "taskId" in req:
        require(task["id"] == req["taskId"])
    response = task["status"]["message"]
    require(response["role"] == "ROLE_AGENT" and response["taskId"] == task["id"])
    body = response["parts"][1]["data"]
    if purpose in ("ask", "revise", "probe", "invite"):
        if c["state"] != "routing" or o["phase"] != "asking":
            if phase == PENDING:
                cancel_task(o, 0, peer, task["id"])
            return
        c["task"] = task["id"]
        c["reason"] = response["parts"][0]["text"]
        if phase == REJECT and body["decision"] == "decline":
            c["state"] = "veto"
            add(o, now, "veto", name(peer) + "的豚豚婉拒，没有打扰本人。", peer)
        else:
            require(phase == PENDING and body["decision"] in ("consider", "counter"))
            proposal = terms(body["proposal"])
            same_item(proposal, o["base"])
            if purpose == "probe":
                require(body.get("notify") is False)
                c.update(state="standby", proposal=proposal)
                add(
                    o,
                    now,
                    "probe",
                    name(peer) + "的豚豚先答了意向，未打扰本人。" + describe(proposal),
                    peer,
                )
                return
            if purpose == "invite":
                require(proposal == c["request"])
            c.update(state="waiting", proposal=proposal)
            add(o, now, "screen", name(peer) + "的豚豚说「" + c["reason"] + "」", peer)
    elif purpose == "offer":
        if (
            c["state"] != "responding"
            or c["quote"] != job["quote"]
            or o["phase"] != "asking"
        ):
            cancel_task(o, peer, 0, task["id"])
            return
        require(
            phase == PENDING
            and body["decision"] == "review"
            and body["proposal"] == c["proposal"]
            and body["quote"] == c["quote"]
        )
        c.update(reply=task["id"], state="offered")
    elif purpose in ("confirm", "ack"):
        require(
            phase == DONE
            and task.get("artifacts")
            and body["decision"] == "agreed"
            and body["proposal"] == o["deal"]
            and body["quote"] == job["quote"] == c["quote"]
            and o["winner"] == peer
        )
        if purpose not in o["seals"]:
            o["seals"].append(purpose)
        if len(o["seals"]) == 2 and o["phase"] == "sealing":
            o.update(phase="paired", agreed=now)
            add(
                o,
                now,
                "agreed",
                "两只豚豚已核对同一份约定。" + describe(o["deal"]) + "积分仍冻结。",
                peer,
            )
    else:
        require(
            phase == DONE
            and body["decision"] == "ack"
            and body["event"] == purpose
            and body["quote"] == c["quote"]
        )


def drain(state, cluster, now):
    """Execute persisted outbox jobs, in parallel within a wave. The browser never fabricates a reply."""
    o = state["order"]
    todo = [j for j in o["jobs"] if j["next"] <= now]
    if not todo:
        return False

    def deliver(job):
        try:
            if job["purpose"] in ("ask", "revise", "probe", "invite"):
                i = job["dest"]
                cluster.configure(
                    state["space"], i, state["policies"][str(i)], count_today(state, i)
                )
            return cluster.emit(state["space"], job)
        except Exception:
            return None

    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(deliver, todo))
    for job, edge in zip(todo, results):
        if edge:
            try:
                apply_receipt(state, job, edge, now)
            except (Refusal, KeyError, TypeError, IndexError, ValueError):
                pass
            else:
                o["jobs"].remove(job)
                edge.update(at=now, n=len(o["wire"]) + 1, purpose=job["purpose"])
                o["wire"].append(edge)
                continue
        job["attempt"] += 1
        job["next"] = now + min(20, 2 ** job["attempt"])
        i = job["sender"] or job["dest"]
        if job["attempt"] == 1:
            add(o, now, "retry", name(i) + "的回执还没到，保留原消息编号重试。", i)
        if job["attempt"] >= 4:
            o["jobs"].remove(job)
            c = candidate(o, i)
            if (
                job["purpose"] in ("ask", "revise", "offer", "probe", "invite")
                and c
                and c["state"] in ("routing", "responding")
            ):
                close_candidate(o, c, "offline")
            if job["purpose"] in ("confirm", "ack") and o["phase"] == "sealing":
                o.update(phase="disputed", dispute="协商回执未齐，禁止自动放款")
            add(
                o,
                now,
                "failed",
                "未取得" + name(i) + "一侧的完整回执。操作记录保留，以担保账本为准。",
                i,
            )
    maybe_empty(o, now)
    invariant(state)
    return True


def diary(o, tone, actor, public=False):
    """Derive every fact from events. Public view has no names, prices, places, free text or credit."""
    peer = o["winner"]
    if actor > 0 and peer != actor:
        return None
    events = o["events"]

    def count(k):
        return sum(e["kind"] == k for e in events)

    phase = o["phase"]
    intro = say(
        tone, "我记得今天这件小事。", "本单进度已记下。", "今天的互助小记来啦！"
    )
    if not o["base"]:
        return None
    title = {
        "带饭": "一份顺路的午餐",
        "送伞": "一起躲过这场雨",
        "送资料": "顺路的一份资料",
        "取件": "一程小小的接力",
        "还书": "把书送回去",
        "借物": "一次小小的借用",
        "其他": "校园里的小事",
    }[o["base"]["kind"]]
    if o["base"]["kind"] == "带饭":
        title = "一份顺路的餐食"
    lines = []
    if not actor:
        responded = {
            x["peer"] for x in events if x["kind"] in ("veto", "screen", "probe")
        }
        asked = o.get("contacted", len(o.get("candidates", [])))
        lines.append(
            say(
                tone,
                f"我分 {o['round']} 轮问过 {asked} 位伙伴，收到 {len(responded)} 位的答复。",
                f"共 {o['round']} 轮，询问 {asked} 位，{len(responded)} 位回复。",
                f"跑了 {o['round']} 轮！问过 {asked} 位，{len(responded)} 位回信啦。",
            )
        )
        if count("probe"):
            reached = {x["peer"] for x in events if x["kind"] == "screen"}
            lines.append(f"按你的委托逐一询问，实际转给 {len(reached)} 位本人。")
        if count("veto"):
            lines.append(f"其中 {count('veto')} 次由豚豚直接婉拒，没有打扰本人。")
        if count("decline"):
            lines.append(f"{count('decline')} 次本人婉拒后，我没有再追问。")
        if count("revise"):
            lines.append(f"你还提过 {count('revise')} 次新条件，我把旧同意作废了。")
    else:
        lines.append("先核对是否顺路，再等你亲自决定。")
    if count("offer") and not actor:
        lines.append(f"收到 {count('offer')} 次本人提议。")
    if o["agreed"]:
        lines.append("双方确认了同一版条件。")
        if o["deal"] != o["base"]:
            lines.append(
                "和最初相比，"
                + "、".join(
                    label
                    for k, label in (
                        ("time", "时间"),
                        ("place", "地点"),
                        ("fee", "积分"),
                        ("plan", "碰面安排"),
                    )
                    if o["deal"].get(k) != o["base"].get(k)
                )
                + "有变化。"
            )
    if count("collect"):
        lines.append(
            "帮忙的同学报告已在起点会合。"
            if o["deal"]["pickup"].get("together")
            else "帮忙的同学报告已取件，没有垫付。"
        )
    if count("arrive"):
        lines.append("帮忙的同学报告已到。")
    if count("dispute"):
        lines.append("交接出现分歧，交给了人工调解。")
    ending = {
        "asking": "还在等回复，没有成交。",
        "empty": "这轮无人接单，还没有成交。",
        "sealing": "还在核对双方回执。",
        "paired": "已经约好，还没交接。",
        "arrived": "仍在等签收，没有放款。",
        "disputed": "等待人工处理，积分仍冻结。",
        "settled": "已经结算，互评还没完成。",
        "done": "已经结算，双方都给了评价。",
        "refunded": "调解后积分已退回，未放款。",
        "cancelled": "求助已撤回，积分已退回。",
        "timeout": "超时未约成，积分已退回。",
    }[phase]
    if phase in ("settled", "done"):
        lines.append(
            "调解员核实后放款。"
            if o["arbiter"]
            else "小禾本人签收后才放款。"
            if not public
            else "发起人本人签收后才放款。"
        )
    if not public:
        t = o["deal"] or o["base"]
        lines.insert(0, t["item"] + " · " + describe(t))
    else:
        # Separate editorial projection. No participant, item, order id,
        # currency amount, location, time of day or other user-authored text.
        lines = [lines[0]]
        if actor == 0:
            if count("probe"):
                lines.append(
                    say(
                        tone,
                        "我先比较条件，再逐个问本人。",
                        "按授权逐一转问。",
                        "先比一比，再一个个问！",
                    )
                )
            if count("decline") or count("veto"):
                lines.append(
                    say(
                        tone,
                        "碰到不方便的伙伴，我就没有再问。",
                        "婉拒后停止询问。",
                        "有人没空，那就不打扰啦。",
                    )
                )
            if count("revise") or count("offer") > 1:
                lines.append(
                    say(
                        tone,
                        "条件变了，我又请双方仔细看了一遍。",
                        "条件更新，旧确认失效。",
                        "新条件来了！大家重新看一遍。",
                    )
                )
        if o["agreed"]:
            lines.append(
                say(
                    tone,
                    "等两个人都点了头，约定才算数。",
                    "两人已确认同一版约定。",
                    "都点头了，这才约好！",
                )
            )
        if count("collect") and o["deal"]["pickup"].get("together"):
            lines.append("收到了起点会合的消息。")
        elif count("collect"):
            lines.append(
                say(
                    tone,
                    "帮忙的伙伴说，东西已经拿到啦。",
                    "已收到取件回执。",
                    "第一站顺利，取到东西啦！",
                )
            )
        if count("arrive"):
            lines.append(
                say(
                    tone,
                    "收到报到消息，我继续等签收。",
                    "收到到达回执，未直接放款。",
                    "收到报到消息！还要等签收。",
                )
            )
        if count("dispute"):
            lines.append(
                say(
                    tone,
                    "遇到难处，先停下来请人帮忙核实。",
                    "暂停结算，转人工核实。",
                    "有个小插曲，交给调解员啦。",
                )
            )
        if phase in ("settled", "done"):
            lines.append(
                "调解员核实后放款。"
                if o["arbiter"]
                else say(
                    tone,
                    "本人说收到了，才放心完成结算。",
                    "签收完成，已按约放款。",
                    "等到本人签收，终于结算啦！",
                )
            )
    refs = [e["n"] for e in events if actor <= 0 or e["peer"] == actor]
    return dict(
        id=o["id"] if not public else None,
        title=title,
        intro=intro,
        lines=lines,
        ending=ending,
        phase=phase,
        refs=refs if not public else [],
        tone=tone,
    )


def ended_invitation(s, actor):
    """Only acknowledge an invitation already presented to this particular person.
    No notification for silent probes, no information about any other offer.
    """
    if actor <= 0:
        return None
    current = s["order"]
    for past in [current, *reversed(s["past"])]:
        if past.get("winner") == actor:
            return None
        shown = [
            event
            for event in past["events"]
            if event["peer"] == actor and event["kind"] == "screen"
        ]
        if not shown:
            continue
        if past is current:
            entry = candidate(current, actor)
            if entry and entry["state"] in ACTIVE:
                return None
        refused = any(
            e["peer"] == actor and e["kind"] == "decline" for e in past["events"]
        )
        return dict(
            result="declined" if refused else "ended", invitedAt=shown[-1]["at"]
        )
    return None


def public_order(s, actor, details=False):
    o = s["order"]
    mine = actor == 0
    selected = actor > 0 and o["winner"] == actor
    c = candidate(o, actor)
    mediator = actor == -1 and (o["phase"] == "disputed" or o["arbiter"])
    allowed = (
        mine
        or selected
        or mediator
        or (c and c["state"] in ("waiting", "responding", "offered"))
    )
    if not allowed:
        return {
            "id": o["id"],
            "phase": "idle",
            "invitationEnd": ended_invitation(s, actor),
            "candidates": [],
            "events": [],
            "wire": [],
            "jobs": 0,
            "ledger": [],
            "ratings": {},
            "winner": None,
            "round": 0,
            "frozen": 0,
            "version": 0,
            "draft": None,
            "pending": [],
        }
    out = {
        k: o[k]
        for k in (
            "id",
            "phase",
            "deal",
            "winner",
            "round",
            "until",
            "frozen",
            "dispute",
            "arbiter",
            "agreed",
            "end",
            "version",
        )
    }
    out["collected"] = o.get("collected")
    out["candidates"] = o["candidates"] if mine else ([c] if c else [])
    out["base"] = o["base"] if mine or mediator else c["request"]
    out["ratings"] = {
        k: (v if k == str(actor) or len(o["ratings"]) == 2 else 0)
        for k, v in o["ratings"].items()
    }
    out["ledger"] = (
        o["ledger"]
        if mine
        else [
            {
                k: r[k]
                for k in ("seq", "kind", "amount", "at", "source", "dest", "frozen")
            }
            for r in o["ledger"]
        ]
    )
    out["events"] = [
        e
        for e in o["events"]
        if mine or (mediator and e["peer"] == o["winner"]) or e["peer"] == actor
    ]
    out["wire"] = []
    for w in o["wire"]:
        if not mine and actor not in (w["sender"], w["dest"]):
            continue
        if details:
            out["wire"].append(w)
        else:
            task = w["res"].get("result", {})
            task = task.get("task", task)
            out["wire"].append(
                dict(
                    n=w["n"],
                    sender=w["sender"],
                    dest=w["dest"],
                    purpose=w["purpose"],
                    at=w["at"],
                    method=w["req"]["method"],
                    ms=w["ms"],
                    status=task.get("status", {}).get("state", "ERROR"),
                    task=task.get("id", ""),
                    reply=next(
                        (
                            p["text"]
                            for p in task.get("status", {})
                            .get("message", {})
                            .get("parts", [])
                            if "text" in p
                        ),
                        "",
                    ),
                    request=w["req"]["params"]
                    .get("message", {})
                    .get("parts", [{}])[0]
                    .get("data", {})
                    .get("terms"),
                )
            )
    pending = [
        j["purpose"] for j in o["jobs"] if mine or actor in (j["sender"], j["dest"])
    ]
    out.update(jobs=len(pending), pending=pending)
    if mine:
        out.update(
            delegation=o.get("delegation"),
            draft=o["draft"],
            texts=o["texts"],
            ranking=o["ranking"],
            more=len(remaining(s)),
        )
    return out


def view(s, actor, now, model_on=False, external=None):
    own = actor >= 0
    o = public_order(s, actor)
    out = dict(
        rev=s["rev"],
        actor=actor,
        now=now,
        order=o,
        model=model_on,
        day=s["day"],
        phaseNames=PHASES,
        external=external or [],
    )
    if own:
        p = s["policies"][str(actor)]
        out.update(
            balance=s["balances"][actor],
            policy=p,
            credit=s["credit"]["agents"][str(actor)],
            nCredit=s["credit"]["size"],
            acl={
                str(j): perm
                for j in (range(1, len(NAMES)) if actor == 0 else [0])
                if (perm := privacy.perm(s, actor, j))
            },
            chats=[m for m in s["chats"] if actor in (m["source"], m["target"])],
            diaries=[
                dict(
                    owner=diary(x, p["tone"], actor),
                    share=diary(x, p["tone"], actor, True),
                    ledger=x["ledger"] if actor == 0 else [],
                )
                for x in reversed(s["past"] + [s["order"]])
                if x["base"] and (actor == 0 or x["winner"] == actor)
            ],
        )
        if actor == 0:
            out.update(
                single=s["single"],
                daily=s["daily"],
                spent=s["spent"],
                ttl=s["ttl"],
                risks=[
                    dict(label=a["label"], n=len(a["ids"]), released=a["released"])
                    for a in s["credit"]["alerts"]
                ],
            )
            if o["phase"] == "draft":
                missing = [
                    label
                    for key, label in [
                        ("item", "要带什么"),
                        ("place", "在哪儿交接"),
                        ("time", "最晚几点到"),
                        ("fee", "愿给几积分"),
                    ]
                    if not o["draft"][key]
                ]
                if "pickup" in o["draft"] and not o["draft"]["pickup"]["place"]:
                    missing.append("先去哪里取")
                pickup = o["draft"].get("pickup", {})
                if pickup.get("together") and not pickup.get("by"):
                    missing.append("起点集合时间")
                if "最晚几点到" in missing and pickup.get("together"):
                    missing[missing.index("最晚几点到")] = "最晚几点到终点"
                if (
                    "最晚几点到" in missing
                    and o["texts"]
                    and understand.ambiguous_time(o["texts"][-1]["text"])
                ):
                    missing[missing.index("最晚几点到")] = (
                        "上午还是晚上（请填 24 小时制的最晚交接时间）"
                    )
                if missing:
                    out["prompt"] = (
                        say(
                            p["tone"],
                            "还想问问你，",
                            "请补充一下，",
                            "再给我一点线索吧！",
                        )
                        + "、".join(missing)
                        + "？"
                    )
                else:
                    out["prompt"] = say(
                        p["tone"],
                        "我先写好啦，你看合适吗？",
                        "四项齐了，请核对。",
                        "卡片准备好啦！帮我检查一遍吧。",
                    )
    else:
        out["alerts"] = s["credit"]["alerts"]
    return copy.deepcopy(out)
