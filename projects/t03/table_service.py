"""Customer tools. Money is in fen. A preview never reserves stock, buys a coupon or places an order."""

import datetime as dt
import json
import commerce
from db import date, rows, require, Problem


def wallet(s):
    s.require_role("guest")
    who = s.user["id"]
    owned = rows(
        s.c,
        """SELECT id,name,deal,cost,minimum,face,expires,channel,bundle,ver
                    FROM tickets WHERE shop=? AND guest=? AND used_by IS NULL AND refunded IS NULL
                    AND expires>=? ORDER BY expires,id""",
        s.id,
        who,
        s.day,
    )
    offered = rows(
        s.c,
        f"""SELECT d.id,d.name,d.cost,d.minimum,d.face,d.days,d.bundle,d.ver,d.channels
                     FROM deals d WHERE d.shop=? AND active=1 AND issued<quota
                     AND {commerce.LIMIT_COUNT} < d.per ORDER BY d.id""",
        s.id,
        who,
        s.day,
    )
    return owned, [
        dict(r, expires=date(r["days"] - 1, s.day), channel="web")
        for r in offered
        if "web" in r["channels"].split(",")
    ]


def prices(s, basket, coupons, points=False):
    base = commerce.quote(s, dict(channel="web", mode="打包", basket=basket))
    gross = base["gross"]
    credits = s.user["points"] if points and s.user["joined"] else 0
    choices = []
    blocked = []
    held = set()
    for kind, source in (("none", [None]), ("ticket", coupons[0]), ("deal", coupons[1])):
        for voucher in source:
            try:
                off = commerce.discount_for(s, voucher, base["items"], gross, "打包")
            except Problem as exc:
                if kind == "ticket":
                    blocked.append(dict(name=voucher["name"], id=voucher["id"], reason=str(exc)))
                continue
            v = voucher or {}
            cost = v.get("cost", 0)
            spent = min(credits, (gross - off) // 10)
            due = gross - off - spent * 10
            buy = cost if kind == "deal" else 0
            if kind == "ticket":
                held.add((v["deal"], off, cost))
            if kind == "deal" and ((v["id"], off, cost) in held or due + buy >= choices[0]["due"]):
                continue
            choices.append(
                dict(
                    id=v.get("id", 0),
                    kind=kind,
                    name=v.get("name", "不用券"),
                    ver=v.get("ver", 0),
                    channel=v.get("channel", "web"),
                    expires=v.get("expires", ""),
                    off=off,
                    spent=spent,
                    cost=cost,
                    due=due,
                    pay=due + buy,
                    total=due + cost,
                    minimum=v.get("minimum", 0),
                    bundle=bool(json.loads(v.get("bundle", "[]"))),
                )
            )
    choices.sort(key=lambda x: (x["pay"], x["kind"] == "deal", x["expires"] or "9999", x["total"], x["id"]))
    return dict(gross=gross, choices=choices, blocked=blocked)


def savings(s, p):
    s.require_role("guest")
    return prices(s, p.get("basket"), wallet(s), p.get("points") is True)


def reminders(s, tickets):
    # The countdown is a wallet feature. It never enrolls a guest in marketing.
    s.require_role("guest")
    lead = s.user["expiry_days"]
    if lead is None:
        lead = -1 if s.user["auto_notice"] == -1 else 3
    today = dt.date.fromisoformat(s.day)
    due = []
    for t in tickets:
        if lead < 0 or t["used_by"] or t["refunded"] or t["expires"] < s.day:
            continue
        left = (dt.date.fromisoformat(t["expires"]) - today).days
        if left <= lead:
            due.append(dict(id=t["id"], name=t["name"], left=left, expires=t["expires"]))
    due.sort(key=lambda t: (t["left"], t["id"]))
    return dict(days=lead, due=due, show=bool(due and s.user["expiry_seen"] != s.day), revision=s.day)


def set_reminder(s, p):
    s.require_role("guest")
    if p.get("action") == "dismiss":
        require(p.get("revision") == s.day, "日期有变化，请刷新券包", 409)
        s.save("guests", s.user["id"], expiry_seen=s.day)
    else:
        lead = p.get("days")
        require(p.get("action") == "set" and type(lead) is int and lead in (-1, 0, 1, 3, 7), "请选择提醒时间")
        s.save("guests", s.user["id"], expiry_days=lead, expiry_seen="")
    return {}
