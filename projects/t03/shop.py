"""The HTTP server and tests use the same operations and role-specific projections."""

import datetime as dt
import json
import re
import hashlib

import operations
import book
import care
import commerce
import table_service
from db import date, dump, get, number, require, rows, string


def settings(s, p):
    s.require_role("owner")
    require(p.get("ver") == s.info["settings_ver"], "店铺设置已更新，请重新打开", 409)
    fields = {}
    if "menu_cover" in p:
        cover = number(p["menu_cover"], "封面菜品", 0, 999999999)
        if cover:
            chosen = s.row("menu", cover)
            require(not chosen["sold"] and chosen["stock"] and not chosen["archived"], "请选择仍在售的菜品")
        fields["menu_cover"] = cover
    if "addTable" in p:
        seat = number(p["addTable"], "桌号", 1, 99)
        tables = json.loads(s.info["tables_json"])
        require(seat not in tables, "已有这个桌号")
        fields["tables_json"] = dump(sorted(tables + [seat]))
    if "paused" in p:
        fields["paused"] = int(p["paused"] is True)
    if "wait" in p:
        fields["wait"] = number(p["wait"], "预计分钟", 1, 120)
    if "notice" in p:
        fields["notice"] = commerce.safe_copy(string(p["notice"], "公告", 100, True))
    if "kitchen_note" in p:
        fields["kitchen_note"] = care.record_pin(
            s, p["kitchen_note"], "周分析" if p.get("weekly") is True else "店主留言"
        )
    if "rules" in p:
        require(isinstance(p["rules"], dict), "请填写福利规则")
        fields["rules"] = operations.configure(p["rules"])
    if "alerts" in p:
        require(p["alerts"] in ("微信", "QQ", "微信、QQ", ""), "请选择提醒渠道")
        fields["alerts"] = p["alerts"]
    if "weather" in p:
        scene = p.get("scenario", "自动")
        require(
            scene in ("自动", "工作日", "周末", "节假日", "学校放假", "调休上班"),
            "请选择日期类型",
        )
        fields["scenario"] = scene
        s.c.execute(
            "INSERT OR REPLACE INTO conditions VALUES(?,?,?,?)",
            (
                s.id,
                date(1, s.day),
                p["weather"],
                operations.kind(date(1, s.day)) if scene == "自动" else scene,
            ),
        )
        require(p["weather"] in book.WEATHER, "请选择天气")
        fields.update(weather=p["weather"], extra=number(p.get("extra"), "预订份数", 0, 1000))
    require(fields, "没有填写需要修改的设置")
    s.c.execute(
        "UPDATE shops SET " + ",".join(k + "=?" for k in fields) + ",settings_ver=settings_ver+1 WHERE id=?",
        [*fields.values(), s.id],
    )
    s.trail("门店设置", "已更新")
    return {}


def pair(s, p):
    s.require_role("guest")
    s.c.execute(
        "DELETE FROM invitations WHERE shop=? AND (guest=? OR expires<?)",
        (s.id, s.user["id"], s.at),
    )
    code = s.unique_code("invitations", 6)
    expires = (dt.datetime.fromisoformat(s.at) + dt.timedelta(minutes=5)).isoformat(timespec="milliseconds")
    s.insert("invitations", guest=s.user["id"], code=code, expires=expires)
    return {"code": code, "expires": expires}


ACTIONS = {
    "catalog": operations.catalog,
    "publish": operations.publish,
    "engage": operations.engage,
    "menu": commerce.menu_edit,
    "deal": commerce.deal_edit,
    "buy": commerce.purchase,
    "return": commerce.return_ticket,
    "place": commerce.place,
    "step": commerce.order_step,
    "account": care.membership,
    "expiry": table_service.set_reminder,
    "simulate": care.simulate,
    "delete-review": care.remove_review,
    "swap": commerce.swap,
    "feedback": care.post_review,
    "reply": care.review_action,
    "remind": care.remind,
    "schedule": care.schedule,
    "manual": book.manual,
    "correct": book.correct,
    "stock": book.inventory,
    "settings": settings,
    "pair": pair,
    "remedy": commerce.remedy,
}

READS = {
    "quote": commerce.quote,
    "savings": table_service.savings,
    "return-quote": commerce.return_quote,
    "verify": commerce.lookup,
    "plan-ledger": book.preview,
}


def apply(s, action, p, key):
    require(isinstance(p, dict), "请求内容为空")
    if action in READS:
        return READS[action](s, p), False
    require(action in ACTIONS, "没有这项操作", 404)
    require(
        isinstance(key, str) and re.fullmatch(r"[A-Za-z0-9_-]{12,80}", key),
        "缺少本次操作编号",
    )
    prior = get(
        s.c,
        "SELECT payload,answer FROM ops WHERE shop=? AND actor=? AND request_id=?",
        s.id,
        s.actor,
        key,
    )
    checksum = hashlib.sha256(dump([action, p]).encode("utf-8")).hexdigest()
    if prior:
        require(prior["payload"] == checksum, "操作编号已用，请重新核对", 409)
        return json.loads(prior["answer"]), False
    out = ACTIONS[action](s, p)
    s.insert(
        "ops",
        actor=s.actor,
        request_id=key,
        payload=checksum,
        answer=dump(out),
        created=s.at,
    )
    s.c.execute("UPDATE shops SET rev=rev+1 WHERE id=?", (s.id,))
    return out, True


def select(data, names):
    return {k: data[k] for k in names.split()}


KITCHEN_FIELDS = (
    "id serial created changed mode seat diners channel details state note sample prep_ver finished"
)


def dish_lines(order, kitchen):
    if kitchen and (original := order.pop("parent_no", None)) is not None:
        order["note"] = f"加菜 · 原单 #{original:03d} " + order["note"]
    items = json.loads(order.pop("details"))
    if kitchen:
        items = [select(line, "id name qty") for line in items]
    order["items"] = items


def arrivals(s, action, result):
    """Read committed-intent inserts in the same transaction. Server sends only after commit."""
    if action in ("feedback", "simulate"):
        r = s.row("reviews", result["id"])
        if r["kind"] == "bad":
            return {
                "owner": select(
                    r,
                    "id oid channel stars text kind topic draft reply created replied "
                    "seen resolved result ver sample risk inbox engine advice",
                )
            }
    if action == "place":
        order = select(s.row("orders", result["id"]), KITCHEN_FIELDS + " parent_no")
        if order["state"] == "new":
            dish_lines(order, True)
            return {"kitchen": order}
    return {}


def orders(s):
    if s.role == "kitchen":
        values = rows(
            s.c,
            f"""SELECT {",".join(KITCHEN_FIELDS.split())},parent_no
              FROM orders WHERE shop=? AND (state IN ('new','cooking','ready') OR (state='done' AND finished>=? AND mode<>'当面收款')
              OR id IN (SELECT oid FROM remedies WHERE shop=? AND state IN ('new','cooking','ready')))
              ORDER BY created DESC,id DESC""",
            s.id,
            s.day,
            s.id,
        )
    elif s.role == "cashier":
        values = rows(
            s.c,
            """SELECT id,serial,created,changed,mode,seat,diners,channel,details,state,note,sample,
                      gross,off,waived,paid,spent,refund_reason,payment FROM orders WHERE shop=? AND counter=1 AND created>=?
                      ORDER BY created DESC,id DESC LIMIT 12""",
            s.id,
            s.day,
        )
    elif s.role == "guest":
        values = rows(
            s.c,
            """SELECT o.*, t.name voucher, t.cost ticket_cost, t.code ticket_code
                 FROM orders o LEFT JOIN tickets t ON t.id=o.ticket AND t.shop=o.shop AND t.guest=o.guest
                 WHERE o.shop=? AND o.guest=? ORDER BY o.created DESC,o.id DESC""",
            s.id,
            s.user["id"],
        )
    else:
        values = rows(
            s.c,
            """SELECT o.*,t.name voucher, t.cost ticket_cost, t.code ticket_code
            FROM orders o LEFT JOIN tickets t ON o.ticket=t.id AND t.shop=o.shop
            WHERE o.shop=? AND (o.state IN ('new','cooking','ready') OR (o.problem<>'' AND o.handled='') OR o.created>=?
            OR o.id IN (SELECT oid FROM remedies WHERE shop=? AND state IN ('new','cooking','ready')))
            ORDER BY o.created DESC, o.id DESC""",
            s.id,
            date(-29, s.day),
            s.id,
        )
    fixes = {}
    if s.role != "cashier":
        for task in rows(
            s.c,
            """SELECT r.id,r.oid,r.kind,r.details,r.state,r.created,r.changed FROM remedies r
             JOIN orders o ON r.shop=o.shop AND r.oid=o.id
             WHERE r.shop=? AND (? IS NULL OR o.guest=?) ORDER BY r.id""",
            s.id,
            s.user["id"] if s.user else None,
            s.user["id"] if s.user else None,
        ):
            task["items"] = json.loads(task.pop("details"))
            fixes[task["oid"]] = task
    for v in values:
        dish_lines(v, s.role == "kitchen")
        if "changes_json" in v:
            v["changes"] = json.loads(v.pop("changes_json"))
        if v["id"] in fixes:
            v["remedy"] = fixes[v["id"]]
        if v.get("ticket_code"):
            v["ticket_code"] = v["ticket_code"][-4:]
    return values


def snapshot(s):
    info = select(s.info, "id title sample wait notice paused rev")
    info["tables"] = json.loads(s.info["tables_json"])
    data = dict(info=info, role=s.role, at=s.at, orders=orders(s))
    if s.role in ("kitchen", "owner"):
        info["kitchen_note"] = s.info["kitchen_note"]
        data["kitchen_notes"] = rows(
            s.c,
            "SELECT id,created,content,source FROM kitchen_notes WHERE shop=? ORDER BY id DESC LIMIT 50",
            s.id,
        )
    if s.role == "kitchen":
        data["supply"] = rows(
            s.c,
            "SELECT id,name,sold,stock,ver,variant,price FROM menu WHERE shop=? AND archived=0 ORDER BY id",
            s.id,
        )
        return data
    data["menu"] = rows(s.c, "SELECT * FROM menu WHERE shop=? AND archived=0 ORDER BY id", s.id)
    if s.role == "cashier":
        return data
    book.sold(s, data["menu"])
    # A display section can be renamed without changing the recipe or automatic stamps.
    for d in data["menu"]:
        d["kind"] = d["category"]
        d["category"] = d.pop("section") or d["category"]
    if s.role == "guest":
        guest = s.user["id"]
        data["user"] = select(
            s.user, "id name joined birth points consent cver auto_notice sample stamps welcomed"
        )
        data["deals"] = rows(
            s.c,
            f"""SELECT d.*, {commerce.LIMIT_COUNT} mine
            FROM deals d WHERE shop=? AND active=1 ORDER BY updated DESC,id DESC""",
            guest,
            s.day,
            s.id,
        )
        data["tickets"] = rows(
            s.c,
            "SELECT * FROM tickets WHERE shop=? AND guest=? ORDER BY id DESC",
            s.id,
            guest,
        )
        data["reviews"] = rows(
            s.c,
            """SELECT id,oid,text,channel,stars,created,reply,replied FROM reviews
                                 WHERE shop=? AND guest=? ORDER BY id DESC""",
            s.id,
            guest,
        )
        data["expiry"] = table_service.reminders(s, data["tickets"])
        data["messages"] = rows(
            s.c,
            "SELECT method,created,content,coupon FROM messages WHERE shop=? AND guest=? ORDER BY id DESC",
            s.id,
            guest,
        )
        return operations.extend(s, data)
    info.update(select(s.info, "settings_ver kitchen cashier weather extra scenario alerts menu_cover"))
    data["deals"] = rows(
        s.c,
        """SELECT d.*,
                 COUNT(CASE WHEN t.used_by IS NOT NULL THEN 1 END) used,
                 COALESCE(SUM(CASE WHEN t.refunded IS NULL THEN t.cost ELSE 0 END),0) cash,
                 COUNT(CASE WHEN t.refunded IS NULL AND t.source='海报' THEN 1 END) poster
                 FROM deals d LEFT JOIN tickets t ON t.deal=d.id AND t.shop=d.shop
                 WHERE d.shop=? GROUP BY d.id ORDER BY d.updated DESC,d.id DESC""",
        s.id,
    )
    data["sales"] = rows(
        s.c,
        """SELECT id,deal,name,substr(code,-4) suffix,cost,face,minimum,issued,expires,channel,
                          used_by,refunded,ver,source,bundle FROM tickets WHERE shop=? ORDER BY id DESC LIMIT 300""",
        s.id,
    )
    data["reviews"] = rows(s.c, "SELECT * FROM reviews WHERE shop=? ORDER BY created DESC,id DESC", s.id)
    data["versions"] = rows(
        s.c,
        "SELECT review,content,created FROM replies WHERE shop=? ORDER BY id DESC",
        s.id,
    )
    data["people"] = care.members(s)
    data["audience"] = care.audience_token(data["people"])
    data["schedules"] = rows(s.c, "SELECT * FROM schedules WHERE shop=? ORDER BY id DESC", s.id)
    data["stamp_accounts"] = rows(
        s.c,
        """SELECT g.id,g.name,g.stamps FROM guests g
        WHERE g.shop=? AND g.sample=0 AND EXISTS(SELECT 1 FROM orders o WHERE o.guest=g.id AND o.shop=g.shop AND o.created>=?)
        ORDER BY g.id DESC""",
        s.id,
        date(-29, s.day),
    )
    data["messages"] = rows(
        s.c,
        """SELECT m.method,m.created,m.content,m.coupon,g.name,
        CASE WHEN m.relay_ver>=0 AND (m.relay_ver<>g.cver OR julianday('now')-julianday(m.created)>1) THEN -3 ELSE m.relay_ver END AS relay_ver FROM messages m JOIN guests g ON m.guest=g.id
                                  WHERE m.shop=? ORDER BY m.id DESC LIMIT 60""",
        s.id,
    )
    data["trail"] = rows(
        s.c,
        "SELECT at,item,message,actor FROM trail WHERE shop=? ORDER BY id DESC LIMIT 35",
        s.id,
    )
    data.update(book.reports(s))
    return operations.extend(s, data)
