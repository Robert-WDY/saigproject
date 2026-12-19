"""Cash receipts and kitchen quantities are distinct. Never count a voucher twice."""

import operations
import collections
import json
import math
from db import CHANNELS, date, dump, get, number, require, rows, string, uid, unchanged
from commerce import apply_material_changes, recipe_changes

WEATHER = ("不调整", "晴好", "下雨", "降温", "高温")
KILO = {"斤": 500, "两": 50, "千克": 1000, "公斤": 1000, "克": 1, "kg": 1000, "g": 1}
ALIASES = {
    "面条": "鲜面条",
    "鱼子": "鱼籽",
    "卤蛋": "卤鸡蛋",
    "热干面": "全料热干面",
    "牛肉面": "香辣牛肉面",
    "酸梅汤": "桂花酸梅汤",
}


def inventory(s, p):
    s.require_role("owner")
    old = s.row("materials", p.get("id")) if p.get("id") else None
    if old:
        unchanged(old, p)
    fields = dict(
        name=string(p.get("name"), "食材", 20),
        life=number(p.get("life", old["life"] if old else 0), "可留用天数", 0, 365),
        counted=s.day,
        dish=number(p.get("dish"), "关联菜品"),
        grams=number(p.get("grams"), "每份用量", 1, 20000),
        stock=number(p.get("stock"), "盘点数量", 0, 99999999),
        reserve=number(p.get("reserve"), "预留量", 0, 9999999),
        cost=number(p.get("cost"), "采购单价", 0, 9999999),
    )
    if fields["dish"]:
        s.row("menu", fields["dish"])
    require(
        not get(
            s.c,
            "SELECT 1 FROM materials WHERE shop=? AND name=? AND id<>?",
            s.id,
            fields["name"],
            p.get("id") or 0,
        ),
        "这种食材已登记，请编辑原记录",
    )
    if old:
        s.save("materials", old["id"], ver=old["ver"] + 1, **fields)
    else:
        s.insert("materials", **fields)
    s.trail(fields["name"], "库存盘点")
    return {}


def stock_effects(s, kind, item):
    if kind == "线下补收":
        return recipe_changes(s, [item])
    grams = round(item["qty"] * KILO.get(item["unit"].lower(), 0))
    if not grams:
        return []
    name = item["name"]
    # A restaurant can stock both 面条 and 鲜面条. An exact match wins,
    # never credit two rows for one purchase.
    material = get(
        s.c,
        """SELECT id,name FROM materials WHERE shop=? AND name IN (?,?)
        ORDER BY (name=?) DESC LIMIT 1""",
        s.id,
        name,
        ALIASES.get(name, name),
        name,
    )
    return [dict(**material, grams=grams)] if material else []


def details(s, p):
    s.require_role("owner")
    lines = p.get("lines")
    require(isinstance(lines, list) and 0 < len(lines) <= 40, "请填写收支明细")
    entries = []
    full_day = None
    for line in lines:
        require(
            isinstance(line, dict) and line.get("kind") in ("sale", "buy", "expense"),
            "请核对金额方向",
        )
        kind = (
            "经营支出" if line["kind"] == "expense" else "进货支出" if line["kind"] == "buy" else "线下补收"
        )
        name = string(line.get("name"), "项目名称", 28)
        unit = string(line.get("unit"), "单位", 6)
        qty = line.get("qty")
        require(
            type(qty) in (int, float) and 0 < qty <= 99999 and round(qty, 3) == qty,
            "数量应为正数，最多三位小数",
        )
        cents = number(line.get("cents"), "总金额", 1, 9999999)
        if kind == "线下补收" and name in ("流水", "营业额", "当日流水", "今日流水"):
            require(full_day is None, "当天流水只能报一次")
            full_day = cents
        dish = get(
            s.c,
            "SELECT id,category FROM menu WHERE shop=? AND archived=0 AND name IN (?,?) ORDER BY name=? DESC",
            s.id,
            name,
            ALIASES.get(name, name),
            name,
        )
        if unit in ("笔", "元"):
            dish = None
        item = dict(
            name=name,
            qty=qty,
            unit=unit,
            id=dish["id"] if dish else None,
            category=dish["category"]
            if dish
            else ("面食" if name.endswith("面") and unit in ("碗", "份") else "其他"),
        )
        cash_only = kind == "经营支出" or kind == "进货支出" and line.get("expenseOnly") is True
        item["effects"] = [] if cash_only else stock_effects(s, kind, item)
        amount = -cents if kind != "线下补收" else cents
        label = f"{name} {qty:g}{unit}"
        similar = get(
            s.c,
            """SELECT id FROM ledger WHERE shop=? AND kind=? AND amount=? AND label=?
            AND created>=? AND id NOT IN (SELECT correction FROM ledger WHERE shop=? AND correction IS NOT NULL)""",
            s.id,
            kind,
            amount,
            label,
            s.day,
            s.id,
        )
        preview = dict(
            effects=item["effects"],
            duplicate=bool(similar),
            weight=round(qty * KILO.get(unit.lower(), 0)) if kind == "进货支出" and not cash_only else 0,
        )
        entries.append((kind, amount, label, item, preview))
    if full_day is not None:
        booked = reports(s)["daily"][0]["meals"]
        other = sum(v for k, v, *_ in entries if k == "线下补收") - full_day
        missing = full_day - booked - other
        require(
            missing > 0,
            f"已有餐费 {booked / 100:.2f} 元，本次其他收款 {other / 100:.2f} 元。总流水没有正差额，请移除总数或核对退款。",
        )
        for i, (k, v, label, item, plan) in enumerate(entries):
            if k == "线下补收" and item["name"] in ("流水", "营业额", "当日流水", "今日流水"):
                entries[i] = (
                    k,
                    missing,
                    "当日餐费补差",
                    item,
                    plan | dict(missing=missing, booked=booked, other=other),
                )
    return entries


def preview(s, p):
    return {"lines": [entry[-1] for entry in details(s, p)]}


def manual(s, p):
    entries = details(s, p)
    require("checked" in p or not any("missing" in r[-1] for r in entries), "请先核对总流水差额")
    if "checked" in p:
        require(
            p["checked"] == [entry[-1] for entry in entries],
            "食材对应关系或账本已变化，请返回重新核对",
            409,
        )
    batch = uid(10)
    for kind, amount, label, item, plan in entries:
        require(
            not plan["duplicate"] or p.get("allowDuplicate") is True,
            "今日已有相同收支，请核对后再确认重复记入",
            409,
        )
        apply_material_changes(s, item["effects"])
        s.entry(kind, amount, label, items=dump([item]), batch=batch)
    s.trail("补记", f"确认 {len(entries)} 条收支")
    return {"batch": batch}


def correct(s, p):
    s.require_role("owner")
    r = s.row("ledger", p.get("id"))
    require(
        r["kind"] in ("线下补收", "进货支出", "经营支出") and not r["sample"],
        "只可撤销自行补记的流水，餐费请走退款",
    )
    require(
        not get(s.c, "SELECT 1 FROM ledger WHERE shop=? AND correction=?", s.id, r["id"]),
        "已撤销这条流水",
        409,
    )
    for item in json.loads(r["items"]):
        # A correction reverses the quantities and material IDs booked that day,
        # even if an ingredient has since been renamed or the recipe adjusted.
        effects = item["effects"] if "effects" in item else stock_effects(s, r["kind"], item)
        apply_material_changes(s, effects, -1)
    s.entry("撤销", -r["amount"], r["label"], correction=r["id"])
    s.trail("撤销补记", r["label"])
    return {}


def sales_lines(s):
    sales = rows(
        s.c,
        """SELECT substr(l.created,1,10) day,l.items FROM ledger l
        LEFT JOIN orders o ON o.id=l.oid AND o.shop=l.shop
        WHERE l.shop=? AND l.created>=? AND l.kind IN ('线下补收','餐费') AND l.items IS NOT NULL
        AND (l.oid IS NULL OR o.state<>'refunded')
        AND NOT EXISTS (SELECT 1 FROM ledger v WHERE v.shop=l.shop AND v.correction=l.id)""",
        s.id,
        date(-29, s.day),
    )
    for r in sales:
        for item in json.loads(r["items"]):
            yield r["day"], item


def sold(s, menu):
    count = collections.Counter()
    for day, i in sales_lines(s):
        if i.get("id"):
            count[i["id"]] += i["qty"]
    for d in menu:
        d["volume"] = count[d["id"]]


def forecast(s, proposed=None):
    bowls = collections.Counter()
    portions = collections.Counter()
    start = date(-7, s.day)
    rice = collections.Counter()
    for day, i in sales_lines(s):
        if i.get("category") == "米粉":
            rice[day] += i["qty"]
        if i.get("category") in ("面食", "米粉"):
            bowls[day] += i["qty"]
        if day >= start and i.get("id"):
            portions[i["id"]] += i["qty"]
    tomorrow = date(1, s.day)
    records = {
        r["day"]: r
        for r in rows(
            s.c,
            "SELECT * FROM conditions WHERE shop=? AND day>=?",
            s.id,
            date(-29, s.day),
        )
    }
    forecast_day = records.get(tomorrow, {})
    weather = forecast_day.get("weather", "不调整")
    scene = forecast_day.get("scenario", operations.kind(tomorrow))
    recent = [d for d in sorted(bowls) if d >= start and d < s.day]
    if not recent and bowls[s.day]:
        recent = [s.day]
    avg = sum(bowls[d] for d in recent) / (len(recent) or 1)
    past = [d for d in sorted(bowls) if d < s.day and bowls[d]]

    base = round(avg)
    extra = s.info["extra"] if forecast_day else 0
    target = base + extra

    if proposed is not None:
        target = proposed
    note = ""
    supplies = rows(
        s.c,
        "SELECT m.*,d.name product,d.category FROM materials m LEFT JOIN menu d ON d.id=m.dish AND m.shop=d.shop WHERE m.shop=? ORDER BY m.id",
        s.id,
    )
    total = sum(bowls[d] for d in bowls if d >= start)
    for i in supplies:
        dish = i["dish"]
        estimate = (
            round(target * (1 - sum(n for d, n in rice.items() if d >= start) / (total or 1)))
            if not dish
            else (
                math.ceil(portions[dish] * target / (total or 1))
                if i["category"] in ("面食", "米粉")
                else math.ceil(portions[dish] / max(1, len(recent) + int(s.day not in recent)))
            )
        )
        carry = max(0, i["stock"]) if i["counted"] and date(i["life"], i["counted"]) >= tomorrow else 0
        need = i["grams"] * estimate
        gap = max(0, need + i["reserve"] - carry)
        buy = math.ceil(gap / 100) * 100
        i.update(
            units=estimate,
            buy=buy,
            carry=carry,
            left=carry + buy - need,
            budget=round(buy * i["cost"] / 1000),
        )
    history = [
        dict(
            day=d,
            qty=bowls[d],
            weather=records.get(d, {}).get("weather", "未填"),
            scene=records.get(d, {}).get("scenario", operations.kind(d)),
            rice=rice[d],
        )
        for d in past
    ]
    return dict(
        target=target,
        extra=extra,
        days=len(recent),
        bowls=round(avg, 1),
        today=bowls[s.day],
        supplies=supplies,
        history=history,
        reason=note,
        weather=weather,
        scenario=scene,
        budget=sum(i["budget"] for i in supplies),
    )


def comparison(s, daily):
    for day, d in daily.items():
        prev = operations.last_year(day)
        d["prior"] = None
        d["example"] = False
        if not prev:
            continue
        result = get(
            s.c,
            """SELECT SUM(l.amount) meals FROM ledger l LEFT JOIN ledger x ON l.correction=x.id AND l.shop=x.shop WHERE l.shop=? AND substr(l.created,1,10)=? AND COALESCE(x.kind,l.kind) IN ('线下补收','餐费','退餐')""",
            s.id,
            prev,
        )
        d["prior"] = result["meals"]
        if d["prior"] is None:
            demo = get(s.c, "SELECT meals FROM comparisons WHERE shop=? AND day=?", s.id, prev)
            if demo:
                d.update(prior=demo["meals"], example=True)


def reports(s):
    recent = rows(
        s.c,
        """SELECT id,created,amount,kind,label,oid,ticket,correction,channel,sample FROM ledger
                  WHERE shop=? AND created>=? ORDER BY created DESC,id DESC""",
        s.id,
        date(-29, s.day),
    )
    daily = {
        date(-i, s.day): {
            "day": date(-i, s.day),
            "meals": 0,
            "prepaid": 0,
            "expense": 0,
            "overhead": 0,
            "net": 0,
            "orders": 0,
            "refunds": 0,
            "channels": {channel: dict(meals=0, prepaid=0, expense=0, net=0) for channel in CHANNELS},
        }
        for i in range(30)
    }
    kinds = {r["id"]: r["kind"] for r in recent}
    for r in recent:
        d = daily[r["created"][:10]]
        n = r["amount"]
        actual = kinds.get(r["correction"], r["kind"])
        if r["correction"] and actual == "撤销":
            actual = s.row("ledger", r["correction"])["kind"]
        if actual == "经营支出":
            d["overhead"] -= n
        key = (
            "expense"
            if actual in ("进货支出", "经营支出")
            else "prepaid"
            if actual in ("购券", "退券")
            else "meals"
        )
        for bucket in (d, d["channels"][r["channel"]]):
            bucket[key] += -n if key == "expense" else n
            bucket["net"] += n
        d["orders"] += int(r["kind"] == "餐费")
        if r["kind"] in ("退餐", "退券"):
            d["refunds"] -= n
    wallet = get(
        s.c,
        """SELECT COUNT(CASE WHEN issued>=? AND refunded IS NULL THEN 1 END) issuedToday,
                 COUNT(CASE WHEN cost>0 AND used_by IS NULL AND refunded IS NULL THEN 1 END) openCount,
                 COALESCE(SUM(CASE WHEN cost>0 AND used_by IS NULL AND refunded IS NULL THEN cost ELSE 0 END),0) openCash,
                 COUNT(CASE WHEN cost>0 AND used_by IS NULL AND refunded IS NULL AND expires<? THEN 1 END) expired
                 FROM tickets WHERE shop=?""",
        s.day,
        s.day,
        s.id,
    )
    comparison(s, daily)
    return {
        "daily": list(daily.values()),
        "ledger": recent,
        "prep": forecast(s),
        "wallet": wallet,
    }
