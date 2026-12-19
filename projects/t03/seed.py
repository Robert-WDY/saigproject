"""Only fictional data. Sample orders have no connection to pre-existing business databases."""

import datetime as dt
import json
import random
from pathlib import Path


from db import CHANNELS, Store, add, date, dump, get, now, uid, rows
import operations

HISTORY = json.loads(Path(__file__).with_name("history.json").read_text("utf8"))


def social(s):
    guests = [
        i["id"]
        for i in rows(s.c, "SELECT id FROM guests WHERE shop=? AND sample=1 ORDER BY id LIMIT 20", s.id)
    ]
    if not guests:
        return
    randomizer = random.Random(203)
    sequence = {}
    for post in HISTORY["posts"]:
        d = get(s.c, "SELECT * FROM menu WHERE shop=? AND art=? AND archived=0", s.id, post["art"])
        if not d:
            continue
        platform = post["platform"]
        age = sequence.get(platform, 0) + 1
        sequence[platform] = age + 1
        at = date(-age, s.day) + "T07:13:00.000+08:00"
        pid = s.insert(
            "posts",
            dish=d["id"],
            name=d["name"],
            price=d["price"],
            brightness=100,
            crop=100,
            created=at,
            sample=1,
            **post,
        )
        for idx, guest in enumerate(
            randomizer.sample(guests, randomizer.randint(min(6, len(guests)), len(guests)))
        ):
            when = date(-age, s.day) + f"T{8 + idx // 6:02d}:{idx:02d}:00.000+08:00"
            for action in (
                ["read"]
                + (["like"] if randomizer.random() < 0.4 else [])
                + (["visit"] if randomizer.random() < 0.3 else [])
            ):
                s.insert("engagement", guest=guest, post=pid, action=action, created=when)


def upgrade(s):
    # Retain owner-edited entries and all completed orders, issued coupons and historical receipts.
    for name, art in zip(
        ["番茄鸡蛋面", "香辣牛肉面", "葱油拌面", "爽口拍黄瓜", "卤鸡蛋", "桂花酸梅汤", "豆浆"],
        ["tomato", "beef", "onion", "green", "egg", "drink", "cup"],
    ):
        s.c.execute(
            "UPDATE menu SET archived=1,ver=ver+1 WHERE shop=? AND name=? AND art=? AND ver=1",
            (s.id, name, art),
        )
    s.c.execute(
        "UPDATE menu SET art='02' WHERE shop=? AND art='roe' AND name='鱼籽炸酱面' AND ver=1", (s.id,)
    )
    s.c.execute(
        "UPDATE menu SET name='全料热干面',art='14' WHERE shop=? AND art='plain' AND name='热干面' AND ver=1 AND NOT EXISTS (SELECT 1 FROM menu WHERE shop=? AND name='全料热干面')",
        (s.id, s.id),
    )
    operations.catalog(s, {})
    for art, name, cat, details, price in operations.CATALOG:
        s.c.execute(
            "UPDATE menu SET name=?,details=?,variant=?,ver=ver+1 WHERE shop=? AND art=? AND ver=1 AND NOT EXISTS(SELECT 1 FROM menu WHERE shop=? AND name=? AND art<>?)",
            (name, details, int(art in operations.VARIANTS), s.id, art, s.id, name, art),
        )
    s.c.execute("UPDATE menu SET sku=art WHERE shop=? AND sku='' AND length(art)=2", (s.id,))
    s.c.execute("UPDATE menu SET variant=1 WHERE shop=? AND art IN ('02','14')", (s.id,))
    s.c.execute("UPDATE reviews SET draft='' WHERE shop=? AND ver=1 AND reply='' AND seen IS NULL", (s.id,))
    if s.info["sample"]:
        social(s)
    s.c.execute("UPDATE shops SET edition=3,rev=rev+1 WHERE id=?", (s.id,))


def create(c, sample=True):
    shop, key, at = uid(9), uid(), now()
    add(
        c,
        "shops",
        id=shop,
        owner=key,
        kitchen=uid(),
        cashier=uid(),
        created=at,
        sample=int(sample),
        edition=3,
        notice="面和酱可分开装，口味偏好请写在备注里。",
    )
    s = Store(c, shop, "owner", key, at)

    operations.catalog(s, {})
    dishes = rows(c, "SELECT id,name,category,price,1 qty FROM menu WHERE shop=? ORDER BY id", shop)

    for name, dish, grams, stock, cost in [
        ("鲜面条", 0, 150, 2600, 600),
        ("鱼籽", dishes[0]["id"], 15, 220, 7200),
        ("猪肉", dishes[0]["id"], 45, 750, 3000),
        ("牛肉", dishes[2]["id"], 60, 550, 6800),
    ]:
        s.insert(
            "materials",
            name=name,
            dish=dish,
            grams=grams,
            stock=stock if sample else 0,
            reserve=0,
            cost=cost,
        )

    s.insert(
        "materials",
        name="炸酱",
        dish=dishes[0]["id"],
        grams=35,
        stock=450 if sample else 0,
        reserve=0,
        cost=2400,
        life=1,
        counted=s.day,
    )
    if sample:
        fixtures(s, dishes)
        social(s)
    return {"shop": shop, "token": key}


def fixtures(s, dishes):
    rng = random.Random(318)
    for name, cost, face, minimum, days, quota, per in [
        ("过早尝鲜券", 0, 300, 1800, 7, 80, 1),
        ("街坊午餐券", 990, 1500, 1800, 30, 50, 3),
        ("两人同行券", 1980, 3000, 3600, 14, 30, 2),
    ]:
        s.insert(
            "deals",
            name=name,
            cost=cost,
            face=face,
            minimum=minimum,
            days=days,
            quota=quota,
            per=per,
            channels="web,mt,elm",
            updated=s.at,
        )
    buyers = []
    for i, name in enumerate(
        [
            "小禾",
            "阿晴",
            "小满",
            "许言",
            "程程",
            "老周",
            "小柚",
            "阿诚",
            "小陆",
            "李想",
            "小范",
            "陈路",
            "光谷阿林",
            "鹿鹿",
            "橘子",
            "苗苗",
            "阿木",
            "张哥",
            "小竹",
            "西西",
        ]
    ):
        buyers.append(
            s.insert(
                "guests",
                token=uid(),
                name=name,
                joined=date(-62, s.day),
                points=0,
                consent=("", "站内信", "模拟短信", "")[i % 4],
                cver=1,
                sample=1,
            )
        )
    at = dt.datetime.fromisoformat(s.at)
    serials = {}

    def order(when, idx, channel, user, state="done", note="", side=None):
        day = when[:10]
        serials[day] = serials.get(day, 0) + 1
        serial = serials[day]
        items = [dishes[idx]] + ([dishes[side]] if side is not None else [])
        gross = sum(i["price"] for i in items)
        is_done = state == "done"
        mode = "堂食" if serial % 2 == 0 else "打包"
        seat = str(serial % 8 + 1) if mode == "堂食" else ""
        oid = s.insert(
            "orders",
            guest=user,
            channel=channel,
            mode=mode,
            seat=seat,
            details=dump(items),
            gross=gross,
            off=0,
            spent=0,
            paid=gross,
            earned=gross // 100 if user else 0,
            sample=1,
            state=state,
            serial=serial,
            member=int(bool(user)),
            created=when,
            changed=when,
            note=note,
            started=when if state != "new" else None,
            finished=when if is_done else None,
        )
        if user and is_done:
            s.c.execute("UPDATE guests SET points=points+? WHERE id=?", (gross // 100, user))
        s.insert(
            "ledger",
            kind="餐费",
            amount=gross,
            label="、".join(i["name"] for i in items),
            channel=channel,
            oid=oid,
            items=dump(items),
            created=when,
            sample=1,
        )

    for n in range(29, 0, -1):
        day = date(-n, s.day)

        s.insert(
            "conditions",
            day=day,
            weather=["降温", "晴好", "下雨", "晴好", "下雨"][n % 5],
            scenario="节假日" if n in (11, 12, 23) else operations.kind(day),
        )
        previous = operations.last_year(day)
        if previous:
            s.insert(
                "comparisons",
                day=previous,
                meals=(31 + n % 14) * 1800,
                expense=(120 + n % 9 * 10) * 100,
            )
        # Mix regulars and occasional visitors. One batch represents walk-in counter sales.
        for k in range(rng.randint(2, 5)):
            when = day + f"T{7 + k:02d}:{rng.randrange(60):02d}:00.000+08:00"
            pool = buyers[1:] if n > 8 else buyers[2:13]
            order(
                when,
                rng.choice([0, 0, 1, 2, 3]),
                rng.choice(list(CHANNELS)),
                rng.choice(pool),
                side=rng.choice([None, 5, 6]),
            )
        qty = rng.randint(22, 42)
        s.insert(
            "ledger",
            kind="线下补收",
            amount=qty * 1800,
            label=f"柜台鱼籽炸酱面 {qty}碗",
            channel="web",
            created=day + "T14:00:00.000+08:00",
            items=dump([dishes[0] | {"qty": qty}]),
            sample=1,
        )
        s.insert(
            "ledger",
            kind="进货支出",
            amount=-rng.randint(90, 230) * 100,
            label="食材采购",
            channel="web",
            created=day + "T06:00:00.000+08:00",
            sample=1,
        )
    prev = operations.last_year(s.day)
    if prev:
        s.insert("comparisons", day=prev, meals=58600, expense=15200)
    # An optional linked test diner has delivered orders to review without fabricating new reviews.
    for n, ch, i in [(8, "web", 0), (4, "elm", 2), (1, "mt", 0)]:
        order(date(-n, s.day) + "T10:17:00.000+08:00", i, ch, buyers[0], side=5)
    for i in range(12, 0, -1):
        when = (at - dt.timedelta(minutes=(i - 3) * 14 if i > 3 else i * 2)).isoformat(
            timespec="milliseconds"
        )
        order(
            when,
            [0, 1, 2, 0][i % 4],
            "web",
            None,
            {1: "new", 2: "cooking", 3: "ready"}.get(i, "done"),
            {1: "不放葱，酱分装", 2: "少辣，餐具两份", 3: "趁热上桌"}.get(i, ""),
            5 if i % 2 else 6,
        )
    for k, (stars, text, topic, draft) in enumerate(HISTORY["reviews"]):
        at_review = (at - dt.timedelta(minutes=(3 if k == 0 else k * 93))).isoformat(timespec="milliseconds")
        analysis = dict(
            kind="bad" if stars <= 2 else "mid" if stars == 3 else "good",
            topic=topic,
            draft=draft,
            engine=HISTORY["model"],
        )
        history = k >= 3
        s.insert(
            "reviews",
            channel=["mt", "elm"][k % 2],
            text=text,
            stars=stars,
            created=at_review,
            inbox=s.info["alerts"],
            sample=1,
            replied=at_review if history else None,
            reply=analysis["draft"] if history else "",
            resolved=at_review if history else None,
            **analysis,
        )
    s.trail("开店", "已载入模拟业务，可从门店入口新建空白营业记录")


def guest(c, shop, p, owner_token=""):
    require_shop = get(c, "SELECT id FROM shops WHERE id=?", shop)
    from db import require

    require(require_shop, "未找到这家店，请核对二维码", 404)
    if p.get("experience"):
        Store(c, shop, "owner", owner_token)
        user = get(
            c,
            "SELECT token FROM guests WHERE shop=? AND sample=1 ORDER BY id LIMIT 1",
            shop,
        )
        require(user, "此店没有示例顾客", 404)
        return user
    if p.get("code"):
        code = p.get("code")
        require(isinstance(code, str) and len(code) == 6, "请输入六位关联码")
        user = get(
            c,
            """SELECT g.token FROM invitations i JOIN guests g ON i.guest=g.id AND i.shop=g.shop
                     WHERE i.shop=? AND i.code=? AND i.expires>=?""",
            shop,
            code,
            now(),
        )
        require(user, "关联码错误、已使用或过期", 409)
        c.execute("DELETE FROM invitations WHERE shop=? AND code=?", (shop, code))
        return user
    token = uid()
    tag = get(c, "SELECT COUNT(*) n FROM guests WHERE shop=?", shop)["n"] + 1
    add(c, "guests", shop=shop, token=token, name=f"食客{tag:03d}")
    return {"token": token}
