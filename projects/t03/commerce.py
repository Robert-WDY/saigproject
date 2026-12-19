"""One catalog, voucher wallet, till and order lifecycle across all three channels."""

import time
import operations
import base64
import io
import json
import re

from db import (
    ACTIVE,
    CHANNELS,
    date,
    dump,
    get,
    money,
    number,
    require,
    rows,
    string,
    uid,
    unchanged,
)


def safe_copy(text):
    require(
        not re.search(
            r"最正宗|(?:全网|全国|天下|全市|武汉|当地|本地|销量|人气|口碑|排名|排行)第[一1]|(?:性价比|过早|早餐|销量|人气|口碑)之王|包治|疗效|治愈|降血[压糖]|减肥|治病|顶级|百分之百",
            text,
        ),
        "请去掉极限词或功效描述",
    )
    return text


def category_label(value):
    label = safe_copy(string(value, "分类", 12))
    require(label not in ("推荐", "店长推荐", "全部"), "这个名称已用于菜单导航，请换个分类名")
    return label


def section_rows(s):
    return rows(
        s.c,
        "SELECT id,ver,category,COALESCE(section,category) AS label FROM menu WHERE shop=? AND archived=0 ORDER BY id",
        s.id,
    )


def menu_edit(s, p):
    if s.role == "kitchen":
        require(p.get("id") and p.get("action") in ("sold", "resume"), "后厨只能更改供应状态", 403)
    else:
        s.require_role("owner")
    if p.get("action") == "rename":
        label = category_label(p.get("category"))
        current = section_rows(s)
        selected = [d for d in current if d["label"] == p.get("from")]
        require(
            selected and p.get("versions") == [[d["id"], d["ver"]] for d in selected],
            "该分类已有变化，请重新打开分类管理",
            409,
        )
        require(
            not any(d["label"] == label for d in current),
            "已有这个分类。请换个名称，或在菜品编辑中调整归类。",
        )
        for d in selected:
            s.save("menu", d["id"], section=label, ver=d["ver"] + 1)
        s.trail("分类更名", f"{selected[0]['label']} → {label} · {len(selected)} 道菜")
        return {}
    old = s.row("menu", p["id"]) if p.get("id") else None
    if old:
        unchanged(old, p)
        require(not old["archived"], "这道菜已经移出菜单", 409)
        if p.get("action") == "stamp":
            value = p.get("collectible")
            require(type(value) is bool, "请核对集章范围")
            s.save("menu", old["id"], collectible=int(value), ver=old["ver"] + 1)
            s.trail(old["name"], "参与集章" if value else "取消集章")
            return {}
        if p.get("action") == "feature":
            require(type(p.get("featured")) is bool, "请选择是否推荐")
            s.save("menu", old["id"], featured=int(p["featured"]), ver=old["ver"] + 1)
            s.trail(old["name"], "设为推荐" if p["featured"] else "取消推荐")
            return {}
        if p.get("action") in ("sold", "resume", "archive"):
            action = p["action"]
            require(action != "resume" or old["stock"] != 0, "请先补充库存")
            change = {"archived": 1} if action == "archive" else {"sold": int(action == "sold")}
            s.save("menu", old["id"], ver=old["ver"] + 1, **change)
            s.trail(
                old["name"],
                {"archive": "移出菜单", "sold": "已售罄", "resume": "恢复供应"}[action],
            )
            return {}
    if not old:
        require(
            get(s.c, "SELECT COUNT(*) n FROM menu WHERE shop=? AND archived=0", s.id)["n"] < 120,
            "菜单最多120项，请先移除不再供应的菜品",
        )
    name = safe_copy(string(p.get("name"), "菜名", 26))
    require(
        not get(
            s.c,
            "SELECT 1 FROM menu WHERE shop=? AND name=? AND archived=0 AND id<>?",
            s.id,
            name,
            old["id"] if old else 0,
        ),
        "已有同名菜，请换个名字",
    )
    label = category_label(p.get("category"))
    existing = next((d for d in section_rows(s) if d["label"] == label), None)
    # The client may be editing an older list. Do not silently resurrect a renamed section.
    if p.get("sectionMode") == "existing":
        require(existing, "分类名称已变化，请重新打开菜单", 409)
    elif p.get("sectionMode") == "new":
        require(not existing, "已有这个分类，请从列表直接选择", 409)
    kind = (
        old["category"]
        if old and (old["section"] or old["category"]) == label
        else existing["category"]
        if existing
        else label
    )
    art = old["art"] if old else "plain"
    if p.get("art"):
        require(
            (old and p["art"] == old["art"])
            or p["art"] in {entry[0] for entry in operations.CATALOG}
            or p["art"]
            in (
                "plain",
                "roe",
                "tomato",
                "beef",
                "onion",
                "green",
                "egg",
                "drink",
                "cup",
                "side",
            ),
            "请从店内示例菜图里选择",
        )
        art = p["art"]
    if p.get("image"):
        from PIL import Image, ImageOps

        data = string(p["image"], "图片", 2400000)
        require(
            re.fullmatch(r"data:image/(?:jpeg|webp|png);base64,[a-zA-Z0-9+/=]+", data),
            "请选择 JPG、PNG 或 WebP 照片",
        )
        try:
            with Image.open(
                io.BytesIO(base64.b64decode(data.split(",")[1])),
                formats=["JPEG", "PNG", "WEBP"],
            ) as im:
                require(not getattr(im, "is_animated", False), "请选择非动图")
                require(im.width * im.height <= 12000000, "图片过大，请先缩小")
                im.thumbnail((900, 900))
                buf = io.BytesIO()
                ImageOps.exif_transpose(im).convert("RGB").save(buf, "JPEG", quality=85)
        except (OSError, ValueError, Image.DecompressionBombError):
            require(False, "照片无法打开，请换一张")
        require(
            get(s.c, "SELECT COUNT(*) AS n FROM images WHERE shop=?", s.id)["n"] < 500,
            "该店图片已到上限，请联系管理员整理",
        )
        art = "img-" + uid(15)
        s.insert("images", id=art, content=buf.getvalue())
    if old and p.get("originalStock") != old["stock"]:
        require(False, "刚有顾客下单或退单，库存已有变化，请重新打开编辑页确认", 409)
    values = dict(
        name=name,
        category=kind,
        section=label if kind != label else None,
        price=number(p.get("price"), "单价", 1, 9999900),
        stock=number(p.get("stock"), "库存", -1, 99999),
        details=safe_copy(string(p.get("details", ""), "配料", 110, True)),
        taste=string(p.get("taste", ""), "口味", 18, True),
        art=art,
        variant=int(bool(p.get("variant", old["variant"] if old else False))),
        featured=int(bool(p.get("featured", old["featured"] if old else False))),
        collectible=old["collectible"] if old else None,
    )
    if "collectible" in p:
        require(p["collectible"] is None or type(p["collectible"]) is bool, "请核对集章范围")
        values["collectible"] = p["collectible"]
    if old:
        s.save(
            "menu",
            old["id"],
            **values,
            ver=old["ver"] + 1,
            sold=int(p.get("sold") is True),
        )
    else:
        s.insert("menu", sold=int(p.get("sold") is True), **values)
    s.trail(
        name,
        ("更新" if old else "上架") + " · " + money(values["price"]) + " · 三端菜单已同步",
    )
    return {}


def deal_edit(s, p):
    s.require_role("owner")
    old = s.row("deals", p["id"]) if p.get("id") else None
    if old:
        unchanged(old, p)
        if p.get("action") in ("pause", "resume"):
            active = int(p["action"] == "resume")
            s.save("deals", old["id"], active=active, ver=old["ver"] + 1, updated=s.at)
            s.trail(old["name"], "重新上架" if active else "停止发售，已购券有效")
            return {"id": old["id"]}
    name = safe_copy(string(p.get("name"), "券名", 28))
    package = p.get("bundle", [])
    require(isinstance(package, list) and len(package) <= 8, "团购券最多 8 种菜品")
    fixed = []
    if package:
        for r in package:
            require(isinstance(r, dict), "请检查团购菜品")
            d = s.row("menu", r.get("id"))
            require(
                not d["archived"]
                and not d["sold"]
                and d["stock"] != 0
                and d["id"] not in [x["id"] for x in fixed],
                "菜品下架、售罄或重复",
            )
            qty = number(r.get("qty"), "单品份数", 1, 20)
            require(d["stock"] < 0 or d["stock"] >= qty, "库存不足一套")
            fixed.append(dict(id=d["id"], name=d["name"], qty=qty, price=d["price"]))
        require(
            p.get("face") == sum(x["qty"] * x["price"] for x in fixed), "菜单价格有变，请重新核对团购原价"
        )
        require(p["face"] == p.get("minimum"), "团购只抵套餐菜品")
    face = number(p.get("face"), "抵扣金额", 1, 9999900)
    cost = number(p.get("cost"), "售价", 0, 9999900)
    minimum = number(p.get("minimum"), "使用门槛", 0, 9999900)
    require(cost < face, "售价需要低于抵扣金额")
    require(minimum >= face, "使用门槛不能低于抵扣金额")
    channels = p.get("channels")
    require(
        isinstance(channels, list)
        and 1 <= len(channels) <= len(CHANNELS)
        and all(type(c) is str and c in CHANNELS for c in channels),
        "请至少选择一个发售渠道",
    )
    mode = p.get("limit_mode", old["limit_mode"] if old else "total")
    require(mode in ("total", "held"), "请核对限购方式")
    quota = number(p.get("quota"), "发行量", 1, 99999)
    require(not old or quota >= old["issued"], "发行量不能少于已发张数，若要停售请直接下架")
    fields = dict(
        name=name,
        face=face,
        bundle=dump(fixed),
        cost=cost,
        minimum=minimum,
        quota=quota,
        limit_mode=mode,
        updated=s.at,
        days=number(p.get("days"), "有效天数", 1, 365),
        per=number(p.get("per"), "每人限购", 1, 100),
        channels=",".join(dict.fromkeys(channels)),
    )
    if old:
        item = old["id"]
        s.save("deals", item, ver=old["ver"] + 1, **fields)
    else:
        item = s.insert("deals", **fields)
    s.trail(
        name,
        f"{'改券' if old else '上架'} · {money(cost)} 抵 {money(face)} · "
        + "、".join(CHANNELS[ch] for ch in channels),
    )
    return {"id": item}


# Shared by the guest storefront and the transaction that reserves inventory.
LIMIT_COUNT = """(SELECT COUNT(*) FROM tickets t WHERE t.shop=d.shop AND t.deal=d.id
  AND t.guest=? AND t.refunded IS NULL
  AND (d.limit_mode='total' OR (t.used_by IS NULL AND t.expires>=?)))"""


def purchase(s, p):
    s.require_role("guest")
    guest = s.user["id"]
    ch = p.get("channel")
    deal = s.row("deals", p.get("id"))
    unchanged(deal, p)
    require(deal["active"] and ch in deal["channels"].split(","), "该渠道已停止发售", 409)
    require(deal["issued"] < deal["quota"], "最后一张刚被其他顾客买走了", 409)
    n = get(
        s.c,
        f"SELECT {LIMIT_COUNT} n FROM deals d WHERE d.shop=? AND d.id=?",
        guest,
        s.day,
        s.id,
        deal["id"],
    )["n"]
    require(n < deal["per"], "已达个人限购数量，三端共用额度，请查看购券记录", 409)
    for product in json.loads(deal["bundle"]):
        d = s.row("menu", product["id"])
        require(
            not d["archived"]
            and not d["sold"]
            and d["name"] == product["name"]
            and (d["stock"] < 0 or d["stock"] >= product["qty"]),
            "团购餐品已变动或售罄，暂时不能购买",
            409,
        )
    source = "海报" if p.get("poster") is True else "店铺"
    if "cart" in p:
        # In-checkout offers are only sold if the basket is still eligible.
        # A pickup quote checks prices, supply and minimum without requiring an address.
        preview = p["cart"]
        require(isinstance(preview, dict), "请重新核对购物车")
        if "selected" in preview:
            from table_service import savings

            require(ch == "web", "请到门店小程序确认")
            offer = savings(s, preview)
            require(
                offer["gross"] == preview.get("gross")
                and any(
                    v["kind"] == "deal" and v["id"] == deal["id"] and v == preview["selected"]
                    for v in offer["choices"]
                ),
                "餐品或优惠已经变化，请重新算一遍",
                409,
            )
        else:
            require(deal["bundle"] == "[]", "请在券包中使用团购券")
            bill = quote(s, dict(mode="打包", channel=ch, basket=preview.get("basket")))
            require(
                bill["gross"] == preview.get("gross") and bill["gross"] >= deal["minimum"],
                "这一单不再满足优惠条件，请返回结账页核对",
                409,
            )
        source = "结账页"
    s.save("deals", deal["id"], issued=deal["issued"] + 1)
    # Freeze the promise. Subsequent campaign edits never touch an issued ticket.
    fields = {k: deal[k] for k in ("name", "ver", "cost", "minimum", "face", "bundle")}
    ticket = s.insert(
        "tickets",
        guest=guest,
        deal=deal["id"],
        code=s.unique_code("tickets", 8),
        issued=s.at,
        expires=date(deal["days"] - 1, s.day),
        channel=ch,
        source=source,
        **fields,
    )
    if deal["cost"]:
        s.entry("购券", deal["cost"], deal["name"], ch, ticket=ticket)
    s.trail(deal["name"], f"{CHANNELS[ch]} · " + ("购买" if deal["cost"] else "领取"))
    return {"id": ticket}


def return_ticket(s, p):
    s.require_role("guest")
    t = s.row("tickets", p.get("id"))
    require(t["guest"] == s.user["id"], "只能退自己的券", 403)
    require(
        t["deal"] and t["cost"] and not t["used_by"] and not t["refunded"],
        "这张券不符合退款条件",
        409,
    )
    s.save("tickets", t["id"], refunded=s.at)
    s.c.execute("UPDATE deals SET issued=issued-1 WHERE shop=? AND id=?", (s.id, t["deal"]))
    s.entry("退券", -t["cost"], t["name"], t["channel"], ticket=t["id"])
    s.trail(t["name"], "未用退券 · " + money(t["cost"]))
    return {}


def usable(s, t):
    require(t, "券码不正确或不属于本店", 404)
    require(not t["refunded"], "这张券已退款，不能再用", 409)
    require(not t["used_by"], "此券已核销，请勿重复收款", 409)
    require(t["expires"] >= s.day, "这张券已过期，付费未用券可在券包申请退回", 409)
    return t


def by_code(s, code):
    s.require_role("owner", "cashier")
    code = re.sub(r"\s+", "", string(code, "券码", 18))
    if re.fullmatch(r"[0-9]{4}", code):
        result = rows(
            s.c,
            "SELECT * FROM tickets WHERE shop=? AND substr(code,-4)=? AND used_by IS NULL AND refunded IS NULL AND expires>=? LIMIT 2",
            s.id,
            code,
            s.day,
        )
        require(len(result) == 1, "尾号重复或没有可用券，请扫二维码或输入完整 8 位券码", 409)
        return usable(s, result[0])
    require(re.fullmatch(r"[0-9]{8}", code), "请输入 8 位数字券码或后 4 位")
    return usable(s, get(s.c, "SELECT * FROM tickets WHERE shop=? AND code=?", s.id, code))


def lookup(s, p):
    t = by_code(s, p.get("code"))
    return {k: t[k] for k in ("name", "minimum", "face", "expires", "channel", "issued", "cost", "bundle")}


def instructions(mode, p):
    seat = string(p.get("seat", ""), "桌号或模拟送达点", 22, True)
    if mode == "堂食":
        require(re.fullmatch(r"[1-9][0-9]?", seat), "请填写 1 到 99 的桌号")
    elif mode == "外送":
        require(seat in ("写字楼前台", "小区取餐柜", "校园东门"), "请选择一个模拟送达点")
    else:
        seat = ""
    note = string(p.get("note", ""), "备注", 100, True)
    require(not re.search(r"(?:\d[\s-]*){7}", note), "备注里请不要填写联系方式")
    return seat, note


def discount_for(s, ticket, items, total, mode):
    """The advisor and cashier use the same single-voucher redemption terms."""
    discount = 0
    if ticket and json.loads(ticket["bundle"]):
        require(mode != "当面收款", "团购券需选桌上菜或打包")
        for row in json.loads(ticket["bundle"]):
            matching = [x for x in items if x["id"] == row["id"]]
            require(sum(x["qty"] for x in matching) >= row["qty"], f"团购券须含 {row['name']} × {row['qty']}")
            require(s.row("menu", row["id"])["name"] == row["name"], "原团购商品已更名，请联系店家或退券")
            discount += row["qty"] * matching[0]["price"]
    elif ticket:
        require(
            total >= ticket["minimum"],
            "还差 " + money(ticket["minimum"] - total) + " 可用此券",
        )
        discount = ticket["face"]
    return discount


# A single pending check per table. The round changes on payment or clearing,
# so an edit delayed by a reconnect cannot bring back a previous meal.
def table_read(c, room, seat):
    raw = get(c, "SELECT data, touched FROM table_carts WHERE shop=? AND seat=?", room, seat)
    if not raw:
        return dict(rev=0, round=0, basket={}, note="", diners=0, recent=[])
    data = json.loads(raw["data"])
    if data["basket"] and time.time() - raw["touched"] > 2700:
        return dict(rev=data["rev"]+1, round=data["rev"]+1, basket={}, note="", diners=0, recent=[])
    return data


def table_save(s, seat, data, *, paid=None):
    data["rev"] += 1
    if not data["basket"] or paid:
        data.update(round=data["rev"], basket={}, note="", diners=0, recent=[], paid=paid)
    s.c.execute(
        """INSERT INTO table_carts(shop,seat,data,touched) VALUES(?,?,?,?)
        ON CONFLICT(shop,seat) DO UPDATE SET data=excluded.data,touched=excluded.touched""",
        (s.id, seat, dump(data), time.time()),
    )


def table_public(data):
    return {k: v for k, v in data.items() if k != "recent"}


def table_edit(s, p):
    s.require_role("guest")
    seat, _ = instructions("堂食", {"seat": p.get("seat")})
    require(int(seat) in json.loads(s.info["tables_json"]), "请重新选择桌号")
    data = table_read(s.c, s.id, seat)
    if "edit" not in p:
        return table_public(data)
    key = string(p["edit"], "操作编号", 64)
    if key in data["recent"]:
        return table_public(data)
    require(p.get("round") == data["round"], "本桌已结账或已清空，请重新选菜", 409)
    lines = p.get("lines", [])
    require(isinstance(lines, list) and len(lines) <= 50, "请核对餐品")
    basket = data["basket"]
    if not basket and not lines:
        return table_public(data)
    if p.get("clear"):
        require(p.get("rev") == data["rev"], "同桌刚改了餐单，请再次确认清空", 409)
        basket.clear()
    else:
        for change in lines:
            require(isinstance(change, dict), "请核对餐品")
            dish = number(change.get("id"), "餐品", 1, 99999999)
            k = str(dish)
            old = basket.get(k, {})
            n = old.get("qty", 0)
            rice = old.get("rice", 0)
            delta = number(change.get("delta"), "份数变化", -99, 99)
            if change.get("replace"):
                require(n == change.get("was") and rice == change.get("wasRice"),
                        "同桌改了这道菜，请重新核对", 409)
            qty = n + delta
            require(0 <= qty <= 99, "份数有变，请重新核对", 409)
            if not qty:
                basket.pop(k, None)
                continue
            d = s.row("menu", dish)
            if delta >= 0:
                require(not d["sold"] and not d["archived"] and (d["stock"] < 0 or d["stock"] >= qty),
                        "库存不足，请核对本桌份数", 409)
                require(change.get("ver") == d["ver"], "菜品有更新，请重新选菜", 409)
            added = number(change.get("rice"), "换粉", -99, 99)
            rice = min(qty, rice + added) if delta >= 0 or change.get("replace") else min(qty, rice)
            require(0 <= rice <= qty and (not rice or d["variant"]), "请核对换粉份数")
            basket[k] = dict(id=dish, qty=qty, rice=rice, name=d["name"], price=d["price"], ver=d["ver"])
        require(len(basket) <= 50, "一单最多 50 种餐品")
        if "note" in p:
            _, note = instructions("堂食", p)
            if p.get("wasNote") != data["note"] and note != data["note"]:
                # Preserve simultaneous additions, never silently overwrite another edit.
                old = p.get("wasNote")
                require(isinstance(old, str) and note.startswith(old) and len(note) > len(old),
                        "同桌刚修改备注，请在最新备注上补充", 409)
                _, note = instructions("堂食", dict(seat=seat, note=data["note"]+"，"+note[len(old):].lstrip("，")))
            data["note"] = note
        if "diners" in p:
            data["diners"] = number(p["diners"], "人数", 1, 99)
    data["recent"] = data["recent"][-63:] + [key]
    table_save(s, seat, data)
    return table_public(data)


def check_table(s, p, seat, note):
    data = table_read(s.c, s.id, seat)
    require(p.get("tableRev") == data["rev"] and data["basket"],
            "本桌已结账或餐单有变，请返回购物车核对", 409)
    expected = sorted((v["id"], v["qty"], v["rice"]) for v in data["basket"].values())
    actual = sorted((v["id"], v["qty"], v.get("rice", 0)) for v in p["basket"])
    require(expected == actual and note == data["note"], "本桌餐单有变化，请重新核对", 409)
    return data


def quote(s, p):
    """Calculate from the current catalog. A checked quote is required to commit."""
    s.require_role("owner", "cashier", "guest")
    owner = s.role in ("owner", "cashier")
    ch = "web" if owner else p.get("channel")
    require(type(ch) is str and ch in CHANNELS, "渠道无效")
    mode = p.get("mode")
    require(ch == "web", "请回门店小程序点餐，平台仅售券")
    modes = ("堂食", "打包", "当面收款") if owner else ("堂食", "打包")
    require(mode in modes, "请选择用餐方式")
    seat, note = instructions(mode, p)
    items, total = [], 0
    if mode == "当面收款":
        total = number(p.get("amount"), "账单原价", 1, 9999900)
        items.append(dict(id=0, name="到店收款（无需出餐）", price=total, qty=1, category="收款"))
    else:
        require(owner or not s.info["paused"], "店里暂时停接新单，已购券仍保留", 409)
        basket = p.get("basket")
        require(isinstance(basket, list) and 0 < len(basket) <= 50, "请先选菜")
        seen = set()
        for line in basket:
            require(isinstance(line, dict), "请检查菜品")
            d = s.row("menu", line.get("id"), "有菜品已下架")
            require(d["id"] not in seen, "请合并重复菜品")
            seen.add(d["id"])
            quantity = number(line.get("qty"), "份数", 1, 99)
            require(
                not d["sold"] and not d["archived"] and d["stock"] != 0,
                d["name"] + "已售罄或下架",
                409,
            )
            require(
                d["stock"] == -1 or d["stock"] >= quantity,
                f"{d['name']}只剩 {d['stock']} 份",
                409,
            )
            require(
                d["ver"] == line.get("ver"),
                f"{d['name']}有更新，请重新核对价格和配料",
                409,
            )
            rice = number(line.get("rice", 0), "粉的份数", 0, quantity)
            require(not rice or d["variant"], "该餐品不能换粉")
            original = {k: d[k] for k in ("id", "name", "price", "category")}
            if d["collectible"] is not None:
                original["collectible"] = bool(d["collectible"])
            if quantity > rice:
                items.append(original | {"qty": quantity - rice})
            if rice:
                items.append(
                    original
                    | {
                        "name": d["name"].removesuffix("面") + "粉",
                        "qty": rice,
                        "category": "米粉",
                        "rice": rice,
                    }
                )
            total += d["price"] * quantity
    if not owner and mode == "堂食" and "tableRev" in p:
        check_table(s, p, seat, note)
    require(0 < total <= 9999900, "请检查原价")
    payment = p.get("payment", "微信支付")
    require(
        payment in ("微信支付", "支付宝", "银行卡") or (owner and payment == "现金"),
        "请核对支付方式",
    )
    parent = p.get("parent")
    parent_no = None
    if parent is not None:
        original = s.row("orders", parent)
        require(
            not owner
            and s.user["id"] == original["guest"]
            and mode == original["mode"] == "堂食"
            and original["created"][:10] == s.day
            and original["state"] != "refunded"
            and seat == original["seat"],
            "原单或桌号已变动，请退出加菜重新下单",
            409,
        )
        parent_no = original["serial"]
    guest = None if owner else s.user
    ticket = None
    if owner and p.get("code"):
        ticket = by_code(s, p.get("code"))
        guest = s.row("guests", ticket["guest"])
    if not owner and p.get("ticket"):
        ticket = s.row("tickets", p.get("ticket"))
        require(ticket["guest"] == guest["id"], "只能用自己的券", 403)
        usable(s, ticket)
    discount = discount_for(s, ticket, items, total, mode)
    spent = number(p.get("spent", 0), "积分", 0, 999990)
    if spent:
        require(
            not owner and guest["joined"] and spent <= guest["points"],
            "积分不足或无权使用",
            409,
        )
    paid = total - discount - spent * 10
    require(paid >= 0, "积分超过应付金额，请减少抵扣")
    member = int(bool(guest and guest["joined"]))
    return dict(
        channel=ch,
        mode=mode,
        seat=seat,
        diners=number(p.get("diners", 0), "就餐人数", 0, 99) if mode == "堂食" else 0,
        note=note,
        items=items,
        gross=total,
        paid=paid,
        payment=payment if paid else "全额抵扣",
        parent=parent,
        parent_no=parent_no,
        off=discount,
        ticket=ticket["id"] if ticket else None,
        spent=spent,
        earned=paid // 100 if member else 0,
        member=member,
    )


def change_stock(s, items, sign):
    for line in items:
        if line["id"]:
            s.c.execute(
                "UPDATE menu SET stock=stock+? WHERE id=? AND shop=? AND stock>=0",
                (sign * line["qty"], line["id"], s.id),
            )


def place(s, p):
    q = quote(s, p)
    require(q == p.get("checked"), "金额或菜品发生了变化，请重新核对", 409)
    items = q.pop("items")
    change_stock(s, items, -1)
    guest = s.user["id"] if s.user else (s.row("tickets", q["ticket"])["guest"] if q["ticket"] else None)
    serial = get(
        s.c,
        "SELECT COALESCE(MAX(serial),0)+1 n FROM orders WHERE shop=? AND substr(created,1,10)=?",
        s.id,
        s.day,
    )["n"]
    direct = q["mode"] == "当面收款"
    oid = s.insert(
        "orders",
        guest=guest,
        counter=int(s.role in ("owner", "cashier")),
        details=dump(items),
        created=s.at,
        changed=s.at,
        finished=s.at if direct else None,
        state="done" if direct else "new",
        serial=serial,
        **q,
    )
    if q["ticket"]:
        cur = s.c.execute(
            "UPDATE tickets SET used_by=? WHERE id=? AND shop=? AND used_by IS NULL AND refunded IS NULL",
            (oid, q["ticket"], s.id),
        )
        require(cur.rowcount == 1, "券不可重复核销", 409)
    if guest:
        s.c.execute(
            "UPDATE guests SET points=points-?+? WHERE shop=? AND id=?",
            (q["spent"], q["earned"] if direct else 0, s.id, guest),
        )
    label = "、".join(line["name"] + "×" + str(line["qty"]) for line in items)
    s.entry(
        "餐费",
        q["paid"],
        label,
        q["channel"],
        oid=oid,
        ticket=q["ticket"],
        items=dump(items),
    )
    s.trail(
        f"#{serial:03d} {q['mode']}",
        ("核销 · " if q["ticket"] else "") + "实收 " + money(q["paid"]),
    )
    if s.role == "guest" and q["mode"] == "堂食" and "tableRev" in p:
        data = check_table(s, p, q["seat"], q["note"])
        table_save(s, q["seat"], data, paid=serial)
    return {"id": oid, "serial": serial}


def swap(s, p):
    s.require_role("owner", "kitchen")
    o = s.row("orders", p.get("id"))
    require(o["state"] == "new" and o["prep_ver"] == p.get("prep_ver"), "订单有变化或已制作，请重新核对", 409)
    items = json.loads(o["details"])
    idx = number(p.get("index"), "菜品序号", 0, len(items) - 1)
    old = items[idx]
    d = s.row("menu", p.get("dish"))
    require(old["id"] != d["id"] and d["price"] == old["price"], "请换成等价餐品，有差价请联系店主退款重下")
    require(
        d["ver"] == p.get("ver")
        and not d["archived"]
        and not d["sold"]
        and (d["stock"] < 0 or d["stock"] >= old["qty"]),
        "替换餐品已变动或库存不足",
        409,
    )
    new = {k: d[k] for k in ("id", "name", "price", "category")}
    new["qty"] = old["qty"]
    new["prior_id"] = old.get("prior_id", old["id"])
    # A sold-out substitution must not void the stamp promised at payment.
    new["collectible"] = operations.qualifies(old) or operations.qualifies(d)
    if old.get("rice"):
        require(d["variant"], "这道菜不能换粉")
        new.update(rice=old["rice"], name=d["name"].removesuffix("面") + "粉", category="米粉")
    require(not any(item["id"] == d["id"] for item in items), "请换成单外的其他菜品")
    change_stock(s, [old], 1)
    change_stock(s, [new], -1)
    items[idx] = new
    event = dict(at=s.at, kind="换菜", items=[old], replacement=new["name"], kept_ticket=bool(o["ticket"]))
    save_dishes(s, o, items, event)
    s.trail("#" + str(o["serial"]) + " 等价换菜", old["name"] + " → " + new["name"] + " × " + str(old["qty"]))
    return {}


def save_dishes(s, o, items, event, **fields):
    history = json.loads(o["changes_json"])
    history.append(event)
    s.save(
        "orders",
        o["id"],
        details=dump(items),
        changed=s.at,
        prep_ver=o["prep_ver"] + 1,
        changes_json=dump(history),
        **fields,
    )
    # Preserve the payment. Sales counts and prep forecasts use the retained portions.
    label = "、".join(i["name"] + "×" + str(i["qty"]) for i in items)
    s.c.execute(
        "UPDATE ledger SET label=?,items=? WHERE shop=? AND oid=? AND kind='餐费'",
        (label, dump(items), s.id, o["id"]),
    )


def return_quote(s, p):
    s.require_role("owner")
    o = s.row("orders", p.get("id"))
    require(
        o["state"] != "refunded" and o["state"] == p.get("state") and o["prep_ver"] == p.get("prep_ver"),
        "订单已变动，请重新核对",
        409,
    )
    require(not s.serving_again(o["id"]), "请先取消或交付补单", 409)
    lines = json.loads(o["details"])
    qty = p.get("qty")
    require(isinstance(qty, list) and len(qty) == len(lines), "请核对退菜清单")
    removed, kept = [], []
    for line, n in zip(lines, qty):
        n = number(n, "退菜数量", 0, line["qty"])
        for target, count in [(removed, n), (kept, line["qty"] - n)]:
            if count:
                portion = dict(line, qty=count)
                if portion.get("rice"):
                    portion["rice"] = count
                target.append(portion)
    require(removed, "请选择要退的餐品和份数")
    require(kept, "全部退回请使用整单退款")
    gross = sum(line["price"] * line["qty"] for line in kept)
    ticket = s.row("tickets", o["ticket"]) if o["ticket"] else None
    if ticket:
        require(ticket["used_by"] == o["id"] and not ticket["refunded"], "原券已变动，请核对", 409)
    minimum = ticket["minimum"] if ticket else 0
    release = gross < minimum
    if ticket and json.loads(ticket["bundle"]):
        for r in json.loads(ticket["bundle"]):
            require(
                sum(x["qty"] for x in kept if x.get("prior_id", x["id"]) == r["id"]) >= r["qty"],
                "套餐内商品不能拆退，请等价换菜或整单退款返券。加点的商品可以单退。",
            )
        release = False
        minimum = o["off"]
    off = 0 if release else o["off"]
    # If the remaining food no longer qualifies, restore the whole original ticket.
    # Never debit the guest on a refund. An explicit merchant concession is required for a shortfall.
    balance = gross - off
    waived = min(balance, max(o["waived"], balance - o["paid"] - o["spent"] * 10))
    due = balance - waived
    spent = min(o["spent"], due // 10)
    paid = due - spent * 10
    require(0 <= paid <= o["paid"], "金额无法按原支付方式拆分，请整单退款")
    earned = paid // 100 if o["member"] else 0
    return dict(
        items=removed,
        kept=kept,
        minimum=minimum,
        release=release,
        waived=waived,
        concession=max(0, waived - o["waived"]),
        gross=gross,
        off=off,
        paid=paid,
        spent=spent,
        earned=earned,
        cash=o["paid"] - paid,
        points=o["spent"] - spent,
        revoke=o["earned"] - earned if o["state"] == "done" else 0,
    )


def release_ticket(s, o):
    cursor = s.c.execute(
        "UPDATE tickets SET used_by=NULL WHERE shop=? AND id=? AND used_by=? AND refunded IS NULL",
        (s.id, o["ticket"], o["id"]),
    )
    require(cursor.rowcount == 1, "原券已变动，请重新核对", 409)


def refund_portions(s, o, p):
    q = return_quote(s, p)
    require(q == p.get("checked"), "退菜明细已改变，请重新核对", 409)
    require(not q["concession"] or p.get("waive") is True, "请确认是否由门店承担补款，或选择整单退款")
    reason = string(p.get("reason"), "退款原因", 90)
    if o["state"] == "new":
        change_stock(s, q["items"], 1)
    if o["state"] == "done" and o["stamped"]:
        operations.stamp(s, o["guest"], q["items"], True)
    if q["release"]:
        release_ticket(s, o)
    s.c.execute(
        "UPDATE guests SET points=points+? WHERE shop=? AND id=?",
        (q["points"] - q["revoke"], s.id, o["guest"]),
    )
    event = {k: q[k] for k in ("items", "cash", "points", "revoke", "concession", "release")}
    event.update(at=s.at, kind="退菜", reason=reason, ticket=o["ticket"])
    fields = {k: q[k] for k in ("gross", "paid", "spent", "earned", "off", "waived")}
    save_dishes(s, o, q["kept"], event, ticket=None if q["release"] else o["ticket"], **fields)
    names = "、".join(i["name"] + "×" + str(i["qty"]) for i in q["items"])
    s.entry("退餐", -q["cash"], names + " · " + reason, o["channel"], oid=o["id"], ticket=o["ticket"])
    s.trail(
        "#" + str(o["serial"]) + " 退菜",
        names + " · 退" + money(q["cash"]) + (" · 已返券" if q["release"] else ""),
    )
    return {}


def order_step(s, p):
    order = s.row("orders", p.get("id"))
    oid, state, guest = order["id"], order["state"], order["guest"]
    act = p.get("action")
    if s.role == "guest":
        require(guest == s.user["id"], "无权操作这笔订单", 403)
    # A customer may be typing a request while the cook accepts the order.
    # Service messages depend on open/handled status, not the kitchen stage.
    if act not in ("help", "resolve"):
        require(state == p.get("state"), "订单状态已变化，请查看最新进度", 409)
    if act in ("amend", "cooking"):
        require(
            p.get("prep_ver", 0) == order["prep_ver"],
            "桌号或备注刚有变动，请核对最新餐单",
            409,
        )
    if act == "amend":
        s.require_role("guest", "owner", "kitchen")
        require(state == "new", "后厨已接单，请直接联系店家", 409)
        seat, note = instructions(order["mode"], p)
        require(
            seat == order["seat"]
            or (
                not order["parent"]
                and not get(
                    s.c,
                    "SELECT 1 FROM orders WHERE shop=? AND parent=? AND state<>'refunded'",
                    s.id,
                    oid,
                )
            ),
            "已关联加菜，请联系店员一起换桌",
        )
        require((seat, note) != (order["seat"], order["note"]), "桌号和备注未改变")
        s.save(
            "orders",
            oid,
            seat=seat,
            note=note,
            prep_ver=order["prep_ver"] + 1,
            changed=s.at,
        )
    elif act == "help":
        s.require_role("guest")
        require(not order["problem"] and state != "refunded", "这笔订单已反馈或退款", 409)
        reason = string(p.get("reason"), "需要帮助的地方", 120)
        s.save("orders", oid, problem=reason, changed=s.at)
    elif act == "resolve":
        s.require_role("owner")
        require(not s.serving_again(oid), "后厨正在处理补单，交付后会同步给顾客", 409)
        require(order["problem"] and not order["handled"], "这笔订单没有待处理的反馈", 409)
        s.save(
            "orders",
            oid,
            handled=string(p.get("reason"), "处理结果", 120),
            changed=s.at,
        )
    elif act == "refund-items":
        return refund_portions(s, order, p)
    elif act == "refund":
        s.require_role("owner", "guest")
        require(not s.serving_again(oid), "后厨还有补单，请先取消或交付，再办理退款", 409)
        require(state != "refunded", "已经退款", 409)
        require(state == "new" or s.role == "owner", "后厨已接单，请先联系店主处理", 409)
        require(p.get("prep_ver", 0) == order["prep_ver"], "订单已变动，请重新核对退款金额", 409)
        reason = string(p.get("reason"), "退款原因", 90)
        if state == "new":
            change_stock(s, json.loads(order["details"]), 1)
        if order["ticket"]:
            release_ticket(s, order)
        if state == "done" and order["stamped"]:
            operations.stamp(s, guest, json.loads(order["details"]), True)
        delta = order["spent"] - (order["earned"] if state == "done" else 0)
        s.c.execute(
            "UPDATE guests SET points=points+? WHERE shop=? AND id=?",
            (delta, s.id, guest),
        )
        s.entry(
            "退餐",
            -order["paid"],
            reason,
            order["channel"],
            oid=oid,
            ticket=order["ticket"],
        )
        s.save(
            "orders",
            oid,
            state="refunded",
            changed=s.at,
            refund_reason=reason,
            handled="已退款 · " + reason,
        )
    else:
        s.require_role("owner", "kitchen")
        require(
            state in ACTIVE and act == {"new": "cooking", "cooking": "ready", "ready": "done"}[state],
            "请按接单、出餐、交付顺序操作",
            409,
        )
        fields = dict(state=act, changed=s.at)
        if act == "cooking":
            fields["started"] = s.at
            consume_materials(s, json.loads(order["details"]))
        if act == "done":
            fields["finished"] = s.at
            fields["stamped"] = int(bool(guest))
            operations.stamp(s, guest, json.loads(order["details"]))
            if guest:
                s.c.execute(
                    "UPDATE guests SET points=points+? WHERE shop=? AND id=?",
                    (order["earned"], s.id, guest),
                )
        s.save("orders", oid, **fields)
    s.trail(
        f"#{order['serial']:03d}",
        {
            "amend": "更新用餐信息",
            "help": "顾客求助",
            "resolve": "已处理",
            "refund": "退款并退回权益",
            "cooking": "开始制作",
            "ready": "已出餐",
            "done": "已交付",
        }[act],
    )
    return {}


def recipe_changes(s, items):
    effects = []
    for m in rows(s.c, "SELECT * FROM materials WHERE shop=?", s.id):
        count = sum(
            i["qty"]
            for i in items
            if (i.get("id") == m["dish"] if m["dish"] else i.get("category") == "面食")
        )
        if count:
            effects.append(dict(id=m["id"], name=m["name"], grams=-round(count * m["grams"])))
    return sorted(effects, key=lambda m: m["id"])


def apply_material_changes(s, effects, sign=1):
    for m in effects:
        cur = s.c.execute(
            "UPDATE materials SET stock=stock+?, ver=ver+1 WHERE shop=? AND id=?",
            (sign * m["grams"], s.id, m["id"]),
        )
        require(cur.rowcount == 1, "食材已变更，请核对库存", 409)


def consume_materials(s, items):
    apply_material_changes(s, recipe_changes(s, items))


def remedy(s, p):
    """One unpaid recovery per original order. Never create a sale or award points."""
    s.require_role("owner", "kitchen")
    action = p.get("action")
    if action == "create":
        s.require_role("owner")
        o = s.row("orders", p.get("oid"))
        require(
            o["state"] == "done" and o["mode"] != "当面收款",
            "仅可给已交付的餐单补送或重做",
            409,
        )
        require(
            not get(
                s.c,
                "SELECT id FROM remedies WHERE shop=? AND oid=? AND state<>'cancelled'",
                s.id,
                o["id"],
            ),
            "原单已安排补单，请查看进度",
            409,
        )
        kind = p.get("kind")
        require(kind in ("补送漏装", "重新制作"), "请选择补送或重做")
        original = {(x["id"], bool(x.get("rice"))): x for x in json.loads(o["details"])}
        used = {}
        picks = p.get("items")
        require(
            isinstance(picks, list) and 0 < len(picks) <= len(original),
            "请选择原单中的菜品",
        )
        items = []
        for pick in picks:
            require(isinstance(pick, dict), "请核对补单")
            dish = original.pop((number(pick.get("id"), "菜品", 1), bool(pick.get("rice"))), None)
            require(dish, "请只选择原单中的菜品，不能重复添加")
            qty = number(pick.get("qty"), "补单份数", 1, dish["qty"])
            if kind == "重新制作":
                current = s.row("menu", dish["id"])
                used[dish["id"]] = used.get(dish["id"], 0) + qty
                name = (
                    current["name"].removesuffix("面") + "粉"
                    if dish.get("rice") and current["variant"]
                    else current["name"]
                )
                require(
                    not current["archived"]
                    and not current["sold"]
                    and (current["stock"] == -1 or current["stock"] >= used[dish["id"]])
                    and name == dish["name"],
                    dish["name"] + "已变动或库存不足，请核实后再安排重做",
                    409,
                )
            items.append(dict(id=dish["id"], name=dish["name"], category=dish["category"], qty=qty))
        if kind == "重新制作":
            change_stock(s, items, -1)
        rid = s.insert(
            "remedies",
            oid=o["id"],
            kind=kind,
            details=dump(items),
            state="new",
            created=s.at,
            changed=s.at,
        )
        state = "new"
    else:
        task = s.row("remedies", p.get("id"))
        rid = task["id"]
        o = s.row("orders", task["oid"])
        kind = task["kind"]
        items = json.loads(task["details"])
        previous = task["state"]
        require(
            previous in ACTIVE and previous == p.get("state"),
            "补单状态已变化，请核对最新进度",
            409,
        )
        state = action
        if state == "cancelled":
            s.require_role("owner")
            if kind == "重新制作" and previous == "new":
                change_stock(s, items, 1)
        else:
            require(
                state == {"new": "cooking", "cooking": "ready", "ready": "done"}[previous],
                "请按接单、备好、交付的顺序处理补单",
                409,
            )
            if kind == "重新制作" and state == "cooking":
                consume_materials(s, items)
        s.save("remedies", rid, state=state, changed=s.at)
        if state == "done" and o["problem"] and not o["handled"]:
            s.save(
                "orders",
                o["id"],
                handled=kind + "已交付 · " + "、".join(i["name"] + "×" + str(i["qty"]) for i in items),
                changed=s.at,
            )
    status = {
        "new": "发给后厨",
        "cooking": "处理中",
        "ready": "已备好",
        "done": "已交付",
        "cancelled": "已撤销",
    }[state]
    s.trail(f"#{o['serial']:03d}", kind + " · " + status)
    return {"id": rid, "oid": o["id"]}
