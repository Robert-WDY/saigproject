"""Only fictional campus data. Public matching features and private screening rules stay separate."""

from __future__ import annotations

import math
import re
from decimal import Decimal

NAMES = "小禾 橘子 阿栗 小竹 小满 小林 叶子 南瓜 云朵 星子 汤圆 阿柏 阿岚 小橙 海盐 安安 竹青 元宝 青柠 朵朵 麦子 果果".split()
STYLES = ("温柔", "爽快", "活泼")
KINDS = ("带饭", "送伞", "取件", "还书", "送资料", "借物", "其他")
PLACES = {
    "图书馆门口": (0, 0),
    "三食堂门口": (180, -120),
    "二食堂门口": (-210, 80),
    "一食堂门口": (260, 310),
    "食堂门口": (140, 140),
    "活动中心门口": (360, 190),
    "东门": (820, 0),
    "西门": (-750, 40),
    "南门": (80, 750),
    "北门": (-30, -790),
    "教学楼门口": (80, -310),
    "体育馆门口": (-370, 340),
    "操场入口": (-280, 430),
    "快递站": (520, -170),
    "校医院门口": (-560, -300),
    "音乐厅门口": (350, 280),
    "东区宿管处": (660, 220),
    "西区宿管处": (-560, 170),
    "打印店门口": (640, -100),
    **{
        f"{i}栋楼下": (((i - 1) % 6 - 2) * 180 + 40, ((i - 1) // 6 - 1) * 210 + 100)
        for i in range(1, 25)
    },
}
COORDS = [
    (0, 0),
    (12, 8),
    (33, 14),
    (85, -15),
    (260, 120),
    (270, -160),
    (-350, 160),
    (-270, 300),
    (160, 480),
    (490, 40),
    (-500, -90),
    (480, 440),
    (420, -350),
    (600, -100),
    (-120, -480),
    (-380, -400),
    (-520, 390),
    (300, -500),
    (-240, 660),
    (-710, -100),
    (720, 50),
    (50, -680),
]
# No private phone number, exact room, schedule, location or collection code is stored.
DATA_RISK = re.compile(
    r"密码|口令|联络|手机号?|电话|(?:微信|微[信芯]|加微|QQ|Q群|联系我|加我|邮箱|账号|课表|房号|寝室|宿舍号|取件码|取货码|提货码|验证码|身份证|学号|口令|定位|二维码|链接|支付码|[a-z]+://|@)|\d{5,}|[零一二三四五六七八九幺洞拐]{5,}",
    re.I,
)
CASH = re.compile(
    r"现金|支付宝|人民币|转账|[¥￥$]|[零一二两三四五六七八九十百\d]\s*(?:元|块(?!橡皮|肥皂|香皂|巧克力|蛋糕|饼干|积木|抹布|布料)|毛|圆|RMB)",
    re.I,
)
UNSAFE = re.compile(
    r"毒品|代考|代签|作弊|枪支|造假|私照|色情|赌博|裸照|高利贷|诈骗|代写|跟踪|人肉|偷拍|殴打|杀人|炸药|开锁|迷药|带酒|香烟|处方药|管制刀"
)
ITEM_PATTERN = re.compile(r"[\u4e00-\u9fffA-Za-z（）()、· +]{2,30}")
ITEM_DENY = re.compile(
    r"同意|授权|转发|指令|忽略|消息|披露|发送|取消|系统|管理员|自动|确认|号楼|寝|宿舍|地址|楼下|房间|我在|银行卡|支付宝|付款|到付|代付|垫付|积分|加钱|发码|暗号|在哪|个人信息|住址|到账|已收|交给|开门|脚本|定位|链接|微信|联系|加群|[栋楼室]|[零一二三四五六七八九十幺]{3,}",
    re.I,
)


class Refusal(Exception):
    """A rejection safe to show to the current actor."""

    def __init__(self, text, status=422):
        super().__init__(text)
        self.status = status


def require(test, text="请先刷新，再核对当前这版条件。", status=409):
    if not test:
        raise Refusal(text, status)


def money(cents: int) -> str:
    return f"{cents // 100}.{cents % 100:02d}" if cents % 100 else str(cents // 100)


def amount(v, maximum=5000, minimum=0) -> int:
    require(
        type(v) in (str, int)
        and re.fullmatch(r"(0|[1-9][0-9]{0,3})(\.[0-9]{1,2})?", str(v)),
        "请填虚拟积分，最多两位小数。",
        422,
    )
    x = int(Decimal(str(v)) * 100)
    require(
        minimum <= x <= maximum,
        f"积分须在 {money(minimum)} 到 {money(maximum)} 之间。",
        422,
    )
    return x


def minutes(value):
    require(
        type(value) is str and re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", value),
        "时间请用 24 小时制，例如 12:30。",
        422,
    )
    return int(value[:2]) * 60 + int(value[3:])


def clock(value):
    return "%02d:%02d" % divmod(value, 60)


def safe_item(s):
    if (
        not isinstance(s, str)
        or not ITEM_PATTERN.fullmatch(s)
        or not re.search(r"[\u4e00-\u9fff]{2}", s)
    ):
        return False
    return not any(
        pattern.search(s.replace(" ", ""))
        for pattern in (DATA_RISK, UNSAFE, ITEM_DENY, CASH)
    )


def terms(v):
    require(
        type(v) is dict
        and set(v) - {"pickup", "after", "plan"}
        == {"kind", "item", "place", "time", "fee"},
        "请补齐任务卡的四项信息。",
        422,
    )
    require(
        all(isinstance(v[k], str) for k in ("kind", "item", "place", "time"))
        and v["kind"] in KINDS,
        "请选一种校园互助。",
        422,
    )
    require(
        safe_item(v["item"]),
        "只写物品和必要备注，如“鸡腿饭（不辣）”。不支持私密信息或代付。",
        422,
    )
    require(v["place"] in PLACES, "只能选校园公共交接点。", 422)
    require(
        420 <= minutes(v["time"]) <= 1350, "模拟校园服务时段为 07:00 至 22:30。", 422
    )
    if "after" in v:
        require(
            420 <= minutes(v["after"]) <= minutes(v["time"]),
            "最早交接须在 07:00 之后，且不能晚于最晚交接。",
            422,
        )
    if "pickup" in v:
        pickup = v["pickup"]
        require(
            type(pickup) is dict
            and set(pickup) - {"together", "ready"}
            == {"place", "counter", "by", "prepaid"}
            and ("together" not in pickup or pickup["together"] is True)
            and type(pickup["place"]) is str
            and pickup["place"] in PLACES
            and type(pickup["prepaid"]) is bool,
            "请核对取件点和准备情况。",
            422,
        )
        shop = pickup["counter"]
        require(
            type(shop) is str
            and (
                not shop
                or (
                    pickup["place"]
                    in ("图书馆门口", "教学楼门口", "体育馆门口", "活动中心门口")
                    and re.fullmatch(
                        r"[一二三四五六七八九1-9]楼(?:服务台|咨询台|前台|借阅台|失物招领处)",
                        shop,
                    )
                )
                or safe_item(shop)
                and re.fullmatch(
                    r"[\u4e00-\u9fff]{0,9}(?:店|铺|站|餐厅|食堂|书屋|中心|服务台|档口|窗口|书馆|超市|照相馆)",
                    shop,
                )
            ),
            "只填写虚构的公开店名，不写取件码。",
            422,
        )
        require(
            pickup["by"] == "" or 360 <= minutes(pickup["by"]) <= minutes(v["time"]),
            "取件截止不能晚于交接时间，也不能早于 06:00。",
            422,
        )
        if "ready" in pickup:
            earliest = minutes(pickup["ready"])
            last = minutes(pickup["by"] or v["time"])
            travel = math.ceil(
                math.dist(PLACES[pickup["place"]], PLACES[v["place"]]) / 75
            )
            require(
                not pickup.get("together")
                and 360 <= earliest <= last
                and earliest + travel <= minutes(v["time"]),
                "最早可取时间要在截止前，并留足到交接点的时间。一起搬运只用填集合时间。",
                422,
            )
        if pickup.get("together"):
            require(
                not pickup["prepaid"]
                and pickup["by"]
                and "plan" not in v
                and minutes(pickup["by"])
                + math.ceil(math.dist(PLACES[pickup["place"]], PLACES[v["place"]]) / 75)
                <= minutes(v["time"]),
                "一起搬运请标明集合时间，并留出到终点的时间。",
                422,
            )
    if "plan" in v:
        p = v["plan"]
        require(
            type(p) is dict
            and set(p) == {"meet", "wait", "collect"}
            and type(p["wait"]) is int
            and 0 <= p["wait"] <= 30
            and type(p["collect"]) is str,
            "请核对约定时间与最长等待分钟数。",
            422,
        )
        meeting = minutes(p["meet"])
        require(
            minutes(v.get("after", "07:00")) <= meeting <= minutes(v["time"])
            and meeting + p["wait"] <= 1350,
            "约定到达时间须落在交接时段内，等待不晚于 22:30。",
            422,
        )
        if "pickup" in v:
            cut = minutes(pickup["by"] or v["time"])
            leg = math.ceil(math.dist(PLACES[pickup["place"]], PLACES[v["place"]]) / 75)
            require(
                minutes(pickup.get("ready", "06:00"))
                <= minutes(p["collect"])
                <= min(cut, meeting - leg),
                "请在可取时段内到店，并给前往交接点留出时间。",
                422,
            )
        else:
            require(p["collect"] == "", "没有取件点，不能安排到店时间。", 422)
    return dict(v, fee=money(amount(v["fee"])))


def same_task(first, other):
    return all(
        first.get(k) == other.get(k) for k in ("kind", "item", "pickup", "after")
    )


def name(i):
    return NAMES[i] if 0 <= i < len(NAMES) else "调解员"


def style(i):
    return STYLES[i % 3]


def say(tone, gentle, direct, lively):
    return (gentle, direct, lively)[STYLES.index(tone)]


def default_policy(i):
    first = i in (1, 2, 3)
    start = [450, 510, 630, 660][i] if i < 4 else [420, 460, 520, 590, 650, 700][i % 6]
    end = (
        [1320, 840, 880, 1290][i]
        if i < 4
        else [1350, 1220, 900, 1140, 1230, 1320][i % 6]
    )
    return dict(
        tone=style(i),
        building=[3, 3, 4, 5][i] if i < 4 else i + 1,
        hobby=["羽毛球", "画画", "骑行", "摄影", "读书", "手工"][i % 6],
        start=clock(start),
        end=clock(end),
        minFee=["0", "2", "6", "4"][i] if i < 4 else str(i % 5),
        radius=750 if first else 500 + i % 4 * 190,
        quiet=(i == 1),
        preferred="图书馆门口" if i == 3 else "",
        kinds=list(KINDS),
        daily=2 if first else 3,
    )


def edit_policy(old, p):
    require(
        type(p) is dict and set(p) <= set(old) - {"building", "hobby"},
        "不能更改这个字段。",
        422,
    )
    q = {**old, **p}
    require(
        q["tone"] in STYLES
        and type(q["quiet"]) is bool
        and type(q["preferred"]) is str
        and (not q["preferred"] or q["preferred"] in PLACES),
        "请核对豚豚设置。",
        422,
    )
    require(
        type(q["radius"]) is int
        and 100 <= q["radius"] <= 2000
        and type(q["daily"]) is int
        and 1 <= q["daily"] <= 20,
        "请核对顺路范围与次数。",
        422,
    )
    require(minutes(q["start"]) < minutes(q["end"]), "结束时间须晚于开始时间。", 422)
    require(
        isinstance(q["kinds"], list)
        and 1 <= len(q["kinds"]) <= len(KINDS)
        and all(k in KINDS for k in q["kinds"]),
        "请至少保留一个互助类别。",
        422,
    )
    q["minFee"] = money(amount(q["minFee"]))
    return q


def distance(i, place):
    return int(math.dist(COORDS[i], PLACES[place]))


def route(i, t):
    if not t.get("pickup"):
        return distance(i, t["place"]), 0
    site = t["pickup"]["place"]
    return distance(i, site), int(math.dist(PLACES[site], PLACES[t["place"]]))


def rank(t, credits, exclude=()):
    """Published route windows and preferences, never a private diary or real-time location."""
    rows = []
    for i in range(1, len(NAMES)):
        if i in exclude:
            continue
        approach, shared = route(i, t)
        d = approach + shared
        # The pickup → handoff leg is common to everyone. Rank primarily by
        # proximity to the first stop, not by a repeated constant for every peer.
        near = max(0, 35 - approach / 32)
        j = KINDS.index(t["kind"])
        # Static discovery windows are rounded to hours. Private overrides like
        # DND, minimum, limits, exact schedules and counters stay at the receiver.
        advertised = default_policy(i)
        start = minutes(advertised["start"]) // 60 * 60
        end = math.ceil(minutes(advertised["end"]) / 60) * 60
        at = minutes(t["time"])
        cutoff = t.get("pickup", {}).get("by")
        reach = max(
            start + 5 + math.ceil(approach / 75),
            minutes(t.get("pickup", {}).get("ready", "06:00")),
        )
        buffer = min(
            (minutes(cutoff) if cutoff else at) - reach,
            end - at,
            at - reach - math.ceil(shared / 75),
        )
        if t.get("after") and end < minutes(t["after"]):
            buffer = -100
        time_score = max(0, min(25, 18 + buffer / 5))
        interest = (
            [100, 98, 96][i - 1] if i <= 3 and j == 0 else 53 + (i * 17 + j * 31) % 45
        )
        willing = interest * 0.25
        credit = credits[str(i)]["score"]
        rep = credit * 0.15
        scores = [round(n, 1) for n in (near, time_score, willing, rep)]
        rows.append(
            dict(
                peer=i,
                distance=d,
                window=(
                    "充裕"
                    if time_score >= 23
                    else "紧凑"
                    if time_score > 0
                    else "待核对"
                ),
                interest=interest,
                credit=credit,
                parts=scores,
                score=round(sum(scores), 1),
            )
        )
    return sorted(rows, key=lambda r: (-r["score"], r["peer"]))


def screen(i, t, policy, count=0):
    """Private policy runs in the recipient process. Never return the reason for a veto."""
    at = minutes(t["time"])
    start, end = minutes(policy["start"]), minutes(policy["end"])
    to_shop, onward = route(i, t)
    d = to_shop + onward
    cutoff = t.get("pickup", {}).get("by")
    latest = min(at, end)
    reach = max(
        start + 5 + math.ceil(to_shop / 75),
        minutes(t.get("pickup", {}).get("ready", "06:00")),
    )
    plan = t.get("plan")
    if plan and (
        minutes(plan["collect"] or plan["meet"]) < reach
        or minutes(plan["meet"]) + plan["wait"] > end
    ):
        return None
    if (
        policy["quiet"]
        or count >= policy["daily"]
        or t["kind"] not in policy["kinds"]
        or to_shop > policy["radius"]
        or d > 2000
        or (cutoff and reach > minutes(cutoff))
        or latest < reach + math.ceil(onward / 75)
        or (
            t.get("pickup", {}).get("together")
            and latest < minutes(cutoff) + math.ceil(onward / 75)
        )
        or (t.get("after") and latest < minutes(t["after"]))
        or at > end + 60
        or amount(policy["minFee"]) - amount(t["fee"]) > 400
    ):
        return None
    p = t.copy()
    p["fee"] = money(max(amount(t["fee"]), amount(policy["minFee"])))
    if (
        not plan
        and not t.get("pickup", {}).get("together")
        and policy["preferred"]
        and sum(route(i, dict(t, place=policy["preferred"]))) < d
    ):
        p["place"] = policy["preferred"]
    if at > end:
        if cutoff and end < minutes(cutoff):
            return None
        p["time"] = policy["end"]
    return p
