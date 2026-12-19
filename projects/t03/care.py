"""Reviews, manual response approval, guest consent and retention."""

import operations
import datetime as dt
import re
import unicodedata
import hashlib

from db import dump, money, uid, date, endmonth, get, number, require, rows, string, unchanged


TYPES = ("bad", "mid", "good")
PRIVATE = re.compile(
    r"(?:[0-9零〇一二三四五六七八九幺][\s·._\-()（）]*){6,}|@|https?://|(?:微信|手机号?|电话|住址|地址|订单号|尾号|门牌|单号|身份证|联系号码|加我|微[信❤]|v信|vx|qq|wechat|weixin)"
    r"|(?:路|街|巷|栋|幢|单元|座)\s*[一二三四五六七八九十\d]+(?:号|楼|室|栋|单元)?|[\u4e00-\u9fff]{1,3}(?:先生|女士|小姐|同学|师傅您好)",
    re.I,
)


def clean_private(text):
    return PRIVATE.sub("〔已隐去〕", unicodedata.normalize("NFKC", text))


def response_check(text, raw="", customer=""):
    text = string(text, "回复内容", 260)
    compact = re.sub(r"[\s\u200b\ufeff]+", "", unicodedata.normalize("NFKC", text))
    require(len(compact) >= 4, "回复太短，请写清具体处理方式")
    require(
        not PRIVATE.search(compact)
        and not (len(customer) >= 2 and customer in compact)
        and ("〔已隐去〕" not in text),
        "回复含称呼、联系方式或其他隐私，请删去后再确认",
    )
    require(
        not re.search(
            r"改.*好评|删.*差评|给.*五星|刷单|返现|删评|好评有礼|好评送|滚开|关我屁事|爱吃不吃|活该|[<>]",
            compact,
        ),
        "请避免诱导评价、争吵或不当用语",
    )
    require(not (len(raw) >= 10 and raw in text), "请勿直接复制顾客的整段原文")
    return text


def received(stars):
    # Original rating drives the immediate alert. Content analysis runs after commit.
    return dict(
        kind="bad" if stars <= 2 else "mid" if stars == 3 else "good",
        topic="待分析",
        draft="",
        risk=0,
        engine="pending",
    )


def remove_review(s, p):
    s.require_role("guest")
    r = s.row("reviews", p.get("id"))
    require(r["guest"] == s.user["id"], "只能删除自己的评价", 403)
    s.c.execute("INSERT INTO removed_reviews VALUES(?)", (r["id"],))
    s.c.execute("DELETE FROM replies WHERE shop=? AND review=?", (s.id, r["id"]))
    s.c.execute("DELETE FROM reviews WHERE shop=? AND id=?", (s.id, r["id"]))
    return {}


def next_review(s):
    # Never recycle an ID still referenced by a pending AI job, reminder or saved draft.
    return get(
        s.c,
        "SELECT MAX(COALESCE((SELECT MAX(id) FROM reviews),0),COALESCE((SELECT MAX(id) FROM removed_reviews),0))+1 n",
    )["n"]


def simulate(s, p):
    s.require_role("guest")
    require(
        s.info["sample"] and p.get("channel") in ("web", "mt", "elm"),
        "仅示例店可模拟平台反馈",
    )
    stars = number(p.get("stars"), "星级", 1, 5)
    text = clean_private(string(p.get("text"), "模拟评价", 160))
    if p.get("oid"):
        o = s.row("orders", p["oid"])
        require(o["guest"] == s.user["id"] and o["state"] == "done", "只能选择自己的已完成餐单", 403)
    data = received(stars)
    rid = s.insert(
        "reviews",
        id=next_review(s),
        guest=s.user["id"],
        oid=p.get("oid") or None,
        channel=p["channel"],
        stars=stars,
        text=text,
        sample=1,
        created=s.at,
        inbox=s.info["alerts"] if data["kind"] == "bad" else "",
        **data,
    )
    return {"id": rid}


def post_review(s, p):
    s.require_role("guest")
    order = s.row("orders", p.get("id"))
    require(
        order["guest"] == s.user["id"] and order["state"] == "done",
        "只能评价自己已完成的订单",
        403,
    )
    require(
        not get(s.c, "SELECT 1 FROM reviews WHERE shop=? AND oid=?", s.id, order["id"]),
        "这笔订单已经评价过了",
        409,
    )
    stars = number(p.get("stars"), "星级", 1, 5)
    text = clean_private(string(p.get("text"), "用餐感受", 400))
    data = received(stars)
    rid = s.insert(
        "reviews",
        id=next_review(s),
        guest=s.user["id"],
        oid=order["id"],
        stars=stars,
        channel=order["channel"],
        text=text,
        created=s.at,
        inbox=s.info["alerts"] if data["kind"] == "bad" else "",
        **data,
    )
    return {"id": rid}


def record_pin(s, value, source):
    note = string(value, "后厨提醒", 70, True)
    require(not PRIVATE.search(note), "请删去电话、订单号等私人信息后再置顶")
    if note != s.info["kitchen_note"]:
        s.insert("kitchen_notes", created=s.at, content=note, source=source)
    return note


def review_action(s, p):
    s.require_role("owner")
    r = s.row("reviews", p.get("id"))
    unchanged(r, p)
    act, rid = p.get("action"), r["id"]
    data = {"ver": r["ver"] + 1, "seen": r["seen"] or s.at}
    if act == "draft":
        data["draft"] = string(p.get("text"), "回复草稿", 260, True)
    elif act == "classify":
        kind = p.get("kind")
        require(kind in TYPES and (not r["risk"] or kind == "bad"), "重点问题需保留紧急提醒")
        data.update(kind=kind, inbox=s.info["alerts"] if kind == "bad" else "")
    elif act == "confirm":
        require(p.get("confirmed") is True, "请先核对最终回复并由店主确认")
        guest = s.row("guests", r["guest"])["name"] if r["guest"] else ""
        text = response_check(p.get("text"), r["text"], guest)
        require(text != r["reply"], "这条回复已经发布，无需重复发送")
        require(
            not (r["kind"] == "bad" and re.search(r"感谢好评|谢谢您喜欢|感谢认可", text)),
            "请先回应顾客的问题",
        )
        data.update(draft=text, reply=text, replied=s.at)
        s.insert("replies", review=rid, content=text, created=s.at)
        s.trail(r["topic"], "确认修改回复" if r["reply"] else "确认回复")
    elif act == "resolve":
        require(r["reply"], "请先向顾客回复")
        require(not s.serving_again(r["oid"]), "补单还在进行中，请交付后再记录处理结果", 409)
        data.update(resolved=s.at, result=string(p.get("result"), "店内处理结果", 160))
        if p.get("pin"):
            require(
                p.get("settingsVer", s.info["settings_ver"]) == s.info["settings_ver"],
                "后厨置顶已有变化，请核对再发送",
                409,
            )
            s.c.execute(
                "UPDATE shops SET kitchen_note=?,settings_ver=settings_ver+1 WHERE id=?",
                (record_pin(s, p.get("pin"), "评价跟进"), s.id),
            )
        s.trail(r["topic"], "已跟进")
    else:
        require(act == "seen", "请选择处理方式")
    s.save("reviews", rid, **data)
    return {"id": rid}


def birthday(s):
    u = s.row("guests", s.user["id"])
    if not u["joined"] or u["birth"][:2] != s.day[5:7]:
        return
    if not get(
        s.c,
        "SELECT 1 FROM tickets WHERE shop=? AND guest=? AND birth_year=?",
        s.id,
        u["id"],
        s.day[:4],
    ):
        s.insert(
            "tickets",
            guest=u["id"],
            name="生日月 · 满 15 减 5",
            code=s.unique_code("tickets", 8),
            cost=0,
            face=500,
            minimum=1500,
            issued=s.at,
            expires=endmonth(s.day),
            birth_year=s.day[:4],
            channel="web",
            source="会员",
        )


def membership(s, p):
    s.require_role("guest")
    u = s.user
    act = p.get("action")
    if act == "join":
        require(not u["joined"], "已经是会员了", 409)
        s.save("guests", u["id"], joined=s.at)
    elif act == "profile":
        values = {}
        if "name" in p:
            name = string(p.get("name"), "昵称", 12)
            require(not PRIVATE.search(name), "请用昵称，不填个人联系方式")
            values["name"] = name
        if "birth" in p:
            birth = string(p.get("birth"), "生日月日", 5, True)
            require(not birth or u["joined"], "加入会员后可设置生日")
            if birth:
                try:
                    dt.date.fromisoformat("2000-" + birth)
                except ValueError:
                    require(False, "请填写正确的月日")
            values["birth"] = birth
        require(values, "请填写修改内容")
        s.save("guests", u["id"], **values)
    elif act == "notice":
        require(
            p.get("cver") == u["cver"] and type(p.get("enabled")) is bool, "通知设置发生变化，请重试", 409
        )
        enabled = p["enabled"]
        s.save("guests", u["id"], auto_notice=1 if enabled else -1, consent="", cver=u["cver"] + 1)
        s.insert("authorizations", guest=u["id"], method="站内信" if enabled else "", created=s.at)
    elif act == "consent":
        method = p.get("method")
        require(
            u["joined"] and method in ("站内信", "模拟短信", ""),
            "请确认已入会并选择接收方式",
        )
        require(u["cver"] == p.get("cver"), "授权状态有变化，请核对", 409)
        s.save("guests", u["id"], consent=method, auto_notice=0 if method else -1, cver=u["cver"] + 1)
        policy = operations.rules(s)
        if method and not u["welcomed"]:
            if policy["bonus"]:
                operations.gift(s, u["id"], "订阅礼", policy["bonus"], policy["minimum"])
            s.save("guests", u["id"], welcomed=1)
        s.insert("authorizations", guest=u["id"], method=method, created=s.at)
    else:
        require(False, "请选择会员操作")
    birthday(s)
    return {}


def members(s, days=30, *, manual=True):
    start = date(1 - days, s.day)
    people = rows(
        s.c,
        """
        SELECT g.id,g.name,g.joined,CASE WHEN g.auto_notice=1 THEN '站内信' ELSE g.consent END consent,g.auto_notice,g.cver,g.points,g.sample,
        COUNT(DISTINCT CASE WHEN o.state='done' AND o.finished>=? THEN substr(o.finished,1,10) END) visits,
        MAX(CASE WHEN o.state='done' THEN substr(o.finished,1,10) END) last,
        MAX(CASE WHEN o.state IN ('new','cooking','ready') OR EXISTS(
            SELECT 1 FROM remedies r WHERE r.oid=o.id AND r.shop=g.shop AND r.state IN ('new','cooking','ready')
        ) THEN 1 ELSE 0 END) waiting,
        MAX(CASE WHEN o.problem<>'' AND o.handled='' THEN 1 ELSE 0 END) help,
        EXISTS(SELECT 1 FROM reviews r WHERE r.guest=g.id AND r.kind='bad' AND r.resolved IS NULL) unhappy,
        EXISTS(SELECT 1 FROM messages m WHERE m.guest=g.id AND m.day=?) sent,
        (SELECT MIN(t.expires) FROM tickets t WHERE t.guest=g.id AND t.expires>=? AND t.used_by IS NULL AND t.refunded IS NULL) expiry
        FROM guests g LEFT JOIN orders o ON o.guest=g.id AND o.shop=g.shop
        WHERE g.shop=? AND (g.joined IS NOT NULL OR g.auto_notice<>0) GROUP BY g.id ORDER BY g.sample,g.id DESC
    """,
        start,
        s.day,
        s.day,
        s.id,
    )
    policy = operations.rules(s)
    for u in people:
        u["absent"] = (
            (dt.date.fromisoformat(s.day) - dt.date.fromisoformat(u["last"])).days if u["last"] else None
        )
        # The first real guest in a seeded 20-person shop is phone 1.
        u["testPhone"] = bool(manual and not u["sample"] and u["name"] == "食客021" and
            get(s.c, "SELECT MIN(id) AS first_id FROM guests WHERE shop=? AND sample=0", s.id)["first_id"] == u["id"])
        u["block"] = (
            "未授权"
            if not u["consent"]
            else "" if u["testPhone"]
            else "有问题待处理"
            if u["unhappy"] or u["help"]
            else "正在等餐"
            if u["waiting"]
            else "今天已提醒"
            if u["sent"]
            else "今天已到店"
            if u["last"] == s.day
            else ""
        )
        u["suggest"] = not u["block"] and bool(
            (u["last"] and u["last"] <= date(-policy["inactive"], s.day))
            or (u["expiry"] and u["expiry"] <= date(2, s.day))
        )
    return people


def audience_token(people):
    # Bind "all" to the exact eligible set seen at preview. No new arrival is silently added.
    proof = sorted((u["id"], u["cver"], u["consent"]) for u in people if not u["block"])
    return hashlib.sha256(repr(proof).encode("utf8")).hexdigest()


def remind(s, p):
    s.require_role("owner")
    require(p.get("confirmed") is True, "请先预览并确认收件人")
    people = {x["id"]: x for x in members(s)}
    targets = p.get("targets")
    if p.get("audience"):
        require(
            p["audience"] == audience_token(people.values()),
            "可提醒名单或接收方式已有变化，本次未发送，请重新预览",
            409,
        )
        targets = [
            dict(id=u["id"], cver=u["cver"], method=u["consent"]) for u in people.values() if not u["block"]
        ]
        require(len(targets) == p.get("count"), "收件人数已变化，请重新核对", 409)
    else:
        require(isinstance(targets, list) and len(targets) <= 900, "请分批勾选，或使用全选可提醒顾客")
    require(targets, "请先预览并确认收件人")
    text = response_check(p.get("text"))
    sent = set()
    for item in targets:
        require(isinstance(item, dict), "收件人无效")
        u = people.get(number(item.get("id"), "会员编号", 1))
        require(
            u
            and u["id"] not in sent
            and u["cver"] == item.get("cver")
            and u["consent"] == item.get("method")
            and not u["block"],
            "有人退订、更换了接收方式或不宜打扰，本次未发送，请重新选择",
            409,
        )
        if p.get("coupon"):
            policy = operations.rules(s)
            require(
                policy == p["coupon"] and u["absent"] is not None and u["absent"] >= policy["inactive"],
                "未达到回访天数或发券规则已变动，请重选",
                409,
            )
            require(
                not get(
                    s.c,
                    "SELECT 1 FROM tickets WHERE shop=? AND guest=? AND source='回访金' AND expires>=? AND refunded IS NULL AND used_by IS NULL",
                    s.id,
                    u["id"],
                    s.day,
                ),
                "顾客还有有效回访券，请勿重复发放",
                409,
            )
            operations.gift(s, u["id"], "回访金", policy["recall"], policy["minimum"])
        s.insert(
            "messages",
            guest=u["id"],
            method=u["consent"],
            relay_ver=u["cver"],
            manual_test=(1 if len(targets) == 1 else 2) if u["testPhone"] else 0,
            content=text,
            coupon=int(bool(p.get("coupon"))),
            created=s.at,
            day=s.day,
        )
        sent.add(u["id"])
    s.trail("到店提醒", f"向 {len(sent)} 位授权会员发送模拟提醒")
    return {"count": len(sent)}


def plan_fields(s, p):
    s.require_role("owner")
    old = s.row("schedules", p["id"]) if p.get("id") else None
    if old:
        unchanged(old, p)
    else:
        require(
            get(s.c, "SELECT COUNT(*) n FROM schedules WHERE shop=?", s.id)["n"] < 30,
            "最多保存 30 个计划，请编辑已有计划",
        )
    when = string(p.get("next_day"), "发券日期", 10)
    try:
        require(
            when == dt.date.fromisoformat(when).isoformat() and when >= s.day and when <= date(730, s.day),
            "请选择今天起两年内的日期",
        )
    except ValueError:
        require(False, "发券日期无效")
    style = p.get("style")
    require(style in ("现金券", "满减券"), "请选择券类型")
    face = number(p.get("face"), "券额", 1, 10000)
    minimum = face if style == "现金券" else number(p.get("minimum"), "满减门槛", face + 1, 9999900)
    fields = dict(
        name=string(p.get("name"), "券名", 28),
        style=style,
        face=face,
        minimum=minimum,
        period=number(p.get("period"), "间隔天数", 0, 365),
        absent=number(p.get("absent"), "未到店天数", 1, 365),
        note=string(p.get("note", ""), "回访文案", 120, True),
        days=number(p.get("days"), "有效期", 1, 365),
        next_day=when,
        active=1,
    )
    require("\n" not in fields["name"], "券名请写在一行内")
    response_check("券名为" + fields["name"])
    if fields["note"]:
        response_check(fields["note"])
    return fields


def gift_message(plan, sent_day):
    expires = date(plan["days"] - 1, sent_day)
    detail = (f"{plan['name']} 已入券包，满 {money(plan['minimum'])} 减 {money(plan['face'])}，"
              f"有效至 {expires}。")
    return (plan["note"] + " " + detail).strip()


def review_snapshot(s, p):
    fields = plan_fields(s, p)
    return dict(id=p.get("id"), ver=p.get("ver"), terms=fields,
                preview=gift_message(fields, fields["next_day"]))


def record_review(s, p, snapshot):
    require(review_snapshot(s, p) == snapshot, "计划有变化，请重新审核", 409)
    key = uid()
    s.c.execute("DELETE FROM schedule_reviews WHERE expires<=unixepoch()")
    s.c.execute("INSERT INTO schedule_reviews VALUES(?,?,?,unixepoch()+900)",
                (key, s.id, dump(snapshot)))
    return key


def schedule(s, p):
    s.require_role("owner")
    old = s.row("schedules", p["id"]) if p.get("id") else None
    if old and p.get("action") == "pause":
        unchanged(old, p)
        s.save("schedules", old["id"], active=0, ver=old["ver"] + 1)
        return {}
    snapshot = review_snapshot(s, p)
    require(p.get("confirmed") is True and isinstance(p.get("approval"), str),
            "请先审核并确认顾客收到的完整消息", 409)
    used = s.c.execute("""DELETE FROM schedule_reviews WHERE token=? AND shop=?
                          AND expires>unixepoch() AND snapshot=?""",
                       (p["approval"], s.id, dump(snapshot)))
    require(used.rowcount == 1, "审核已失效或内容有变化，请重新审核", 409)
    fields = snapshot["terms"]
    fields = dict(fields, approved_at=s.at, approved_terms=dump(fields))
    if old:
        sid = old["id"]
        s.save("schedules", sid, ver=old["ver"] + 1, **fields)
    else:
        sid = s.insert("schedules", **fields)
    s.trail("自动回访", fields["name"] + " · 店主确认 · " + fields["next_day"])
    return {"id": sid}


def run_schedule(s, plan):
    if not plan["active"] or plan["next_day"] > s.day:
        return 0
    terms = {k: plan[k] for k in ("name", "style", "face", "minimum", "period", "absent",
                                   "note", "days", "next_day", "active")}
    if not plan["approved_at"] or plan["approved_terms"] != dump(terms):
        s.save("schedules", plan["id"], active=0, approved_at=None, ver=plan["ver"] + 1)
        s.trail("自动回访", "计划与确认内容不一致，已暂停")
        return 0
    count = 0
    for u in members(s, manual=False):
        if u["block"] or (u["absent"] or 0) < plan["absent"]:
            continue
        if get(
            s.c,
            """SELECT 1 FROM tickets WHERE shop=? AND guest=? AND source IN ('回访金','定时回访')
         AND expires>=? AND refunded IS NULL AND used_by IS NULL""",
            s.id,
            u["id"],
            s.day,
        ):
            continue
        expires = date(plan["days"] - 1, s.day)
        s.insert(
            "tickets",
            guest=u["id"],
            name=plan["name"],
            code=s.unique_code("tickets", 8),
            cost=0,
            face=plan["face"],
            minimum=plan["minimum"],
            issued=s.at,
            expires=expires,
            channel="web",
            source="定时回访",
        )
        s.insert(
            "messages",
            guest=u["id"],
            method=u["consent"],
            relay_ver=u["cver"],
            content=gift_message(plan, s.day),
            coupon=1,
            created=s.at,
            day=s.day,
        )
        count += 1
    interval = plan["period"]
    due = dt.date.fromisoformat(plan["next_day"])
    if interval:
        due += dt.timedelta(days=((dt.date.fromisoformat(s.day) - due).days // interval + 1) * interval)
    s.save(
        "schedules",
        plan["id"],
        next_day=due.isoformat(),
        approved_terms=dump(dict(terms, next_day=due.isoformat())),
        active=int(bool(interval)),
        last_run=s.at,
        sent=count,
        ver=plan["ver"] + 1,
    )
    s.trail("定时回访", f"{plan['name']} · 发出 {count} 张")
    return count
