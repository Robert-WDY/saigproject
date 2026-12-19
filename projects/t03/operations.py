"""Shared store services. Values are simulated, money is always in cents."""

import datetime as dt
import json
import hashlib
from db import date, dump, get, number, require, rows, string, money


VARIANTS = {"02", "05", "06", "07", "08", "09", "11", "13", "14"}
CATALOG = [
    ("02", "鱼籽炸酱面", "面食", "每碗 · 面 / 粉", 18),
    ("14", "全料热干面", "面食", "每碗 · 面 / 粉", 6),
    ("07", "牛肉炸酱面", "面食", "每碗 · 面 / 粉", 18),
    ("05", "蟹黄鱼籽炸酱面", "面食", "每碗 · 面 / 粉", 28),
    ("01", "财鱼烧梅", "烧梅", "每份 4 个", 12),
    ("18", "绿豆汤", "饮品", "每杯", 3),
    ("16", "蛋酒", "饮品", "每碗", 3),
    ("03", "虾仁烧梅", "烧梅", "每份 4 个", 15),
    ("04", "香菇烧梅", "烧梅", "每份 4 个", 8),
    ("11", "香辣鸡肉酱面", "面食", "每碗 · 面 / 粉", 13),
    ("09", "菇干素炸酱面", "面食", "每碗 · 面 / 粉", 13),
    ("06", "猪肉炸酱面", "面食", "每碗 · 面 / 粉", 13),
    ("12", "鲜鱼高钙糊汤粉", "米粉", "每碗 · 仅粉", 8),
    ("08", "特色酸辣面", "面食", "每碗 · 面 / 粉", 8),
    ("13", "原汤面", "面食", "每碗 · 面 / 粉", 6),
    ("15", "特色老味凉面", "面食", "每碗 · 仅面", 8),
    ("17", "清酒", "饮品", "每碗", 2),
    ("19", "豆奶", "饮品", "每瓶", 3),
    ("20", "速冻虾仁烧梅", "速冻外带", "40 个 / 斤", 150),
    ("21", "速冻财鱼烧梅", "速冻外带", "40 个 / 斤", 120),
    ("22", "速冻香菇烧梅", "速冻外带", "40 个 / 斤", 80),
]


def catalog(s, p):
    s.require_role("owner")
    n = 0
    for art, name, category, details, price in CATALOG:
        if get(
            s.c,
            "SELECT 1 FROM menu WHERE shop=? AND (name=? OR art=?)",
            s.id,
            name,
            art,
        ):
            continue
        s.insert(
            "menu",
            name=name,
            art=art,
            sku=art,
            category=category,
            details=details,
            taste="",
            price=price * 100,
            stock=42 if art == "02" else 16,
            variant=int(art in VARIANTS),
            featured=int(art in ("01", "02", "14")),
        )
        n += 1
    s.trail("示例菜单", f"补充 {n} 项")
    return {"count": n}


def kind(day):
    return "周末" if dt.date.fromisoformat(day).weekday() >= 5 else "工作日"


def last_year(day):
    try:
        return dt.date.fromisoformat(day).replace(year=int(day[:4]) - 1).isoformat()
    except ValueError:
        return None


DEFAULT = dict(goal=5, gift=300, inactive=20, bonus=200, recall=500, minimum=1500, days=7)


def rules(s):
    return DEFAULT | json.loads(s.info["rules"])


def configure(p):
    values = {
        key: number(p.get(key), key, 0 if key == "bonus" else 1, limit)
        for key, limit in dict(
            goal=30,
            gift=10000,
            inactive=365,
            bonus=10000,
            recall=10000,
            minimum=999999,
            days=365,
        ).items()
    }
    require(
        values["minimum"] >= max(values["recall"], values["bonus"]),
        "使用门槛不能低于券额",
    )
    return dump(values)


def gift(s, guest, label, face, minimum):
    policy = rules(s)
    s.insert(
        "tickets",
        guest=guest,
        ver=policy["goal"] if label == "集章奖励" else None,
        name=label + " · " + money(face),
        cost=0,
        face=face,
        minimum=minimum,
        code=s.unique_code("tickets", 8),
        issued=s.at,
        expires=date(policy["days"] - 1, s.day),
        channel="web",
        source=label,
    )
    s.trail(label, "已入券包 · " + money(face))


def qualifies(item):
    if item.get("collectible") is not None:
        return bool(item["collectible"])
    return item["category"] in ("面食", "米粉")


def stamp(s, guest, items, reverse=False):
    # Refunds can arrive after redemption. A negative balance is carried to the next round.
    count = sum(i["qty"] for i in items if qualifies(i))
    if not guest or not count:
        return
    policy = rules(s)
    u = s.row("guests", guest)
    if not reverse and not u["cver"] and not u["auto_notice"] and not u["consent"]:
        s.save("guests", guest, auto_notice=1)
    balance = u["stamps"] + (-count if reverse else count)
    if reverse:
        while balance < 0:
            t = get(
                s.c,
                "SELECT id FROM tickets WHERE shop=? AND guest=? AND source='集章奖励' AND used_by IS NULL AND refunded IS NULL AND expires>=? ORDER BY id DESC LIMIT 1",
                s.id,
                guest,
                s.day,
            )
            if not t:
                break
            s.save("tickets", t["id"], refunded=s.at)
            balance += s.row("tickets", t["id"])["ver"] or policy["goal"]
    else:
        while balance >= policy["goal"]:
            gift(s, guest, "集章奖励", policy["gift"], policy["gift"])
            balance -= policy["goal"]
    s.save("guests", guest, stamps=balance)


def publish(s, p):
    from commerce import safe_copy
    from care import PRIVATE

    s.require_role("owner")
    if p.get("withdraw"):
        post = s.row("posts", p["withdraw"])
        require(not post["withdrawn"], "已撤下")
        s.save("posts", post["id"], withdrawn=s.at)
        s.trail("撤下图文", post["platform"])
        return {}
    if p.get("campaign") or p.get("example"):
        if p.get("campaign"):
            plan = s.row("campaigns", p["campaign"])
            meta = json.loads(plan["plan"])
            require("shop" not in meta["refs"], "旧版门头与实景不符，请改用实拍版")
            require(plan["job"] not in ("pending", "failed"), "请等海报生成完成再发布")
            art = plan["art"] or meta["refs"][0]
            require(art == p.get("art"), "配图已更新，请重新核对", 409)
        else:
            number_id = str(number(p["example"], "样例", 1, 4))
            art = p.get("art")
            require(art in ("idea" + number_id, "note" + number_id), "请重新打开样例", 409)
        d = dict(id=None, art=art, name="陶仙居", price=0)
    else:
        d = s.row("menu", p.get("dish"))
        require(
            not d["sold"] and d["stock"] and not d["archived"] and d["ver"] == p.get("ver"),
            "供应或价格变化，请重新生成",
            409,
        )
    parts = p.get("parts")
    require(
        isinstance(parts, dict) and parts and set(parts) <= {"小红书", "大众点评"},
        "请选择发布平台",
    )
    ids = []
    for platform, content in parts.items():
        require(isinstance(content, dict), "请确认图文")
        title = safe_copy(string(content.get("title"), "标题", 40))
        body = safe_copy(string(content.get("body"), "正文", 500))
        require(not PRIVATE.search(title + body), "模拟发布不留私人联系方式")
        ids.append(
            s.insert(
                "posts",
                platform=platform,
                dish=d["id"],
                art=d["art"],
                name=d["name"],
                price=d["price"],
                brightness=number(p.get("brightness"), "亮度", 80, 125),
                crop=number(p.get("crop"), "取景", 100, 160),
                title=title,
                body=body,
                created=s.at,
            )
        )
    s.trail("模拟发布", "、".join(parts))
    return {"ids": ids}


def engage(s, p):
    s.require_role("guest")
    post = s.row("posts", p.get("post"))
    action = p.get("action")
    require(
        not post["withdrawn"] and action in ("read", "like", "visit", "unlike"),
        "内容已撤下或操作无效",
    )
    if action == "unlike":
        s.c.execute(
            "DELETE FROM engagement WHERE shop=? AND post=? AND guest=? AND action='like'",
            (s.id, post["id"], s.user["id"]),
        )
        return {}
    for act in dict.fromkeys(["read", action]):
        s.c.execute(
            "INSERT OR IGNORE INTO engagement(shop,post,guest,action,created) VALUES(?,?,?,?,?)",
            (s.id, post["id"], s.user["id"], act, s.at),
        )
    return {}


def plan_token(p):
    return hashlib.sha256(p["plan"].encode("utf8")).hexdigest()[:20]


def plans(s):
    data = rows(
        s.c,
        "SELECT id,created,brief,plan,art,painted,job,error FROM campaigns WHERE shop=? ORDER BY id DESC",
        s.id,
    )
    for p in data:
        p["editToken"] = plan_token(p)
        p.update(json.loads(p.pop("plan")))
    return data


def ranking(s):
    # A post contributes once per literal keyword, regardless of repetition in its hashtags.
    tags = dict.fromkeys(["武汉过早", "陶仙居", "烧梅", "热干面", "打包", "两人", "武汉早餐"])
    for item in rows(s.c, "SELECT name FROM menu WHERE shop=? AND archived=0", s.id):
        tags[item["name"]] = None
    for plan in plans(s):
        tags.update(dict.fromkeys(plan["keywords"]))
    signals = rows(
        s.c,
        """SELECT p.title||' '||p.body copy,COUNT(CASE WHEN e.action='read' THEN 1 END) reads,
          COUNT(CASE WHEN e.action='like' THEN 1 END) likes FROM posts p LEFT JOIN engagement e
          ON e.post=p.id AND e.shop=p.shop WHERE p.shop=? AND p.withdrawn IS NULL GROUP BY p.id""",
        s.id,
    )
    reviews = rows(s.c, "SELECT text FROM reviews WHERE shop=?", s.id)
    result = []
    for tag in tags:
        matched = [p for p in signals if tag in p["copy"]]
        result.append(
            dict(
                word=tag,
                posts=len(matched),
                likes=sum(p["likes"] for p in matched),
                reads=sum(p["reads"] for p in matched),
                mentions=sum(tag in r["text"] for r in reviews),
            )
        )
    return sorted(result, key=lambda r: (-r["likes"], -r["reads"], -r["mentions"]))


def extend(s, data):
    data["rules"] = rules(s)
    data["posts"] = rows(
        s.c,
        """SELECT p.*,COUNT(CASE WHEN e.action='read' THEN 1 END) reads,
            COUNT(CASE WHEN e.action='visit' THEN 1 END) visits, COUNT(CASE WHEN e.action='like' THEN 1 END) likes,
            MAX(CASE WHEN e.guest=? AND e.action='like' THEN 1 ELSE 0 END) liked
            FROM posts p LEFT JOIN engagement e ON e.shop=p.shop AND e.post=p.id
            WHERE p.shop=? AND (p.withdrawn IS NULL OR ?) GROUP BY p.id ORDER BY p.created DESC,p.id DESC LIMIT 100""",
        s.user["id"] if s.user else None,
        s.id,
        int(s.role == "owner"),
    )
    if s.role == "owner":
        data["campaigns"] = plans(s)
        data["keywords"] = ranking(s)
        data["interactions"] = rows(
            s.c,
            """SELECT g.name,p.title,p.platform,e.created,e.post,e.action,g.sample 
            FROM engagement e JOIN guests g ON g.shop=e.shop AND g.id=e.guest JOIN posts p ON p.shop=e.shop AND p.id=e.post
            WHERE e.shop=? AND e.action='like' ORDER BY e.created DESC,e.id DESC LIMIT 160""",
            s.id,
        )
        data["impact"] = rows(
            s.c,
            """SELECT platform,action,substr(e.created,1,10) day,count(*) n FROM engagement e
            JOIN posts p ON p.shop=e.shop AND p.id=e.post WHERE e.shop=? AND e.created>=?
            GROUP BY platform,action,day""",
            s.id,
            date(-13, s.day),
        )
    else:
        data["feed"] = rows(
            s.c,
            """SELECT id,channel,stars,text,reply,created,replied,guest=? mine FROM reviews
         WHERE shop=? ORDER BY created DESC,id DESC LIMIT 120""",
            s.user["id"],
            s.id,
        )
    return data
