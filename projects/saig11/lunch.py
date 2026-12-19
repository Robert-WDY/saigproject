"""Local lunch demo. Parsing never authorizes a transaction."""

import re
import unicodedata

N = "零一二三四五六七八九"
NUM = r"[\d零一二两三四五六七八九十]+"
PUBLIC = r"(?:[1-9]\d?栋(?:楼下|门口|大厅)|(?:图书馆|食堂|体育馆|教学楼|东门|西门|南门|北门)(?:门口|大厅|旁边)?)"
LABELS = {
    "food": "想吃什么",
    "place": "在哪儿碰面",
    "time": "最晚几点到",
    "fee": "给几积分",
}
EMPTY = {"food": "", "place": "", "time": "", "fee": None}
CASH = r"现金|微信|转账|支付宝|人民币|[¥￥]|(?:\d|[零一二两三四五六七八九十])[元块]"


def number(s):
    if s.isdecimal():
        return int(s)
    s = s.replace("两", "二")
    if s.count("十") == 1:
        a, b = s.split("十")
        if len(a) <= 1 and len(b) <= 1 and all(c in N for c in a + b):
            return (N.index(a) if a else 1) * 10 + (N.index(b) if b else 0)
    if s and all(c in N for c in s):
        return int("".join(str(N.index(c)) for c in s))
    return 999


def clock_phrases(s):
    """Turn deadlines into clock times in the fixed 11:30 demo."""

    def relative(m):
        delay = 30 if m[1] else number(m[2]) * (60 if m[3] == "小时" else 1)
        h, minute = divmod(690 + delay, 60)
        return f"{h}:{minute:02d}"

    def before(m):
        hour = number(m[3])
        delta = 15 if m[1] else number(m[2])
        h, minute = divmod((hour + 12 if 1 <= hour <= 5 else hour) * 60 - delta, 60)
        return f"{h}:{minute:02d}"

    s = re.sub(rf"(?:(半个?小时)|({NUM})个?(分钟|小时))(?:以|之)?内", relative, s)
    return re.sub(rf"差(?:(一刻)|({NUM})分钟?)({NUM})点", before, s)


def parse(text, old=None):
    out = (old or EMPTY).copy()
    s = unicodedata.normalize("NFKC", text).strip()
    if not s or len(s) > 180 or re.search(r"\d{7,}|https?://|@", s):
        raise ValueError("只填虚构的午餐需求，别发联系方式或链接哦。")
    s = re.sub(r"(?<=\d)\s+(?=(?:个)?积分|分(?!钟))", "", s)
    if re.search(r"转述|只是举例|打个比方|并非我|不是我想点", s):
        return out
    if re.search(r"不需要|不用.{0,6}(?:带|送|捎)|别帮我|不想吃了|算了|取消", s):
        return EMPTY.copy()
    for m in re.finditer(
        rf"({NUM})(?:号)?[栋楼](楼下|门口|大厅|下)?|(?:图书馆|食堂|体育馆|教学楼)(?:门口|大厅|旁边)|[东西南北]门",
        s,
    ):
        if m[1]:
            out["place"] = (
                f"{number(m[1])}栋" + ("楼下" if m[2] == "下" else m[2] or "")
                if m[2]
                else ""
            )
        else:
            out["place"] = m[0]
    s = clock_phrases(s)
    for m in re.finditer(rf"({NUM})(?:点|:|时)(半|一刻|三刻|{NUM})?(分)?", s):
        h = number(m[1])
        v = m[2] or "0"
        minute = {"半": 30, "一刻": 15, "三刻": 45}.get(v, number(v))
        if 1 <= h <= 5 and "早上" not in s:
            h += 12
        out["time"] = f"{h:02d}:{minute:02d}" if h < 24 and minute < 60 else ""
    without_time = re.sub(rf"{NUM}(?:点|:|时)(?:半|一刻|三刻|{NUM})?分?", ",", s)
    for m in re.finditer(
        rf"([负+−\-]?{NUM}(?:\.\d+)?)(?:个)?(?:积分|分(?!钟))|无偿|免费", without_time
    ):
        val = number(m[1]) if m[1] else 0
        out["fee"] = val if 0 <= val <= 100 else None
    if re.search(CASH, s):
        out["fee"] = None
    # Capture the object of a food request, including dishes outside a menu.
    for part in re.split(
        r"[,。!?;、~\s]|(?:送到|到|送)(?=" + NUM + r"(?:号)?[栋楼]|图书馆|食堂|体育馆)",
        s,
    ):
        if out["food"] and re.fullmatch(
            r"(?:别放|不要|不加|不放|不|免|少|微|多)(?:葱花?|香菜|蒜|姜|辣|盐|糖|油|冰)(?:哈|哦|啊)?",
            part,
        ):
            dish, _, notes = out["food"].partition("（")
            notes = notes.rstrip("）").split("、") if notes else []
            part = part.rstrip("哈哦啊").replace("葱花", "葱")
            part = re.sub("^(?:别放|不放|不加|免)", "不要", part).replace(
                "不要辣", "不辣"
            )
            notes = [n for n in notes if n[-1] != part[-1]]
            out["food"] = dish + "（" + "、".join(notes + [part]) + "）"
            continue
        if re.match("不要|别带", part):
            continue
        part = re.sub(r"来一份(?=[呗吧啦呀啊哈吗呢]*$)", "", part)
        obj = re.search(
            r"(?:带|捎|拿|(?:求|送)(?=(?:一)?[碗份个杯盒袋])|来|整|买|想吃|改成|换成|我要|想喝|帮点|帮打)(?:回|上|点儿?)?(?:一|两)?(?:份|个|杯|碗|盒|袋)?(.+)",
            part,
        )
        noun = obj[1] if obj else re.sub("^一(?:份|碗|盒|杯|个)", "", part)
        noun = re.sub(r"[+和](?:一)?(?:份|碗|杯|个|盒|袋)?", "和", noun)
        noun = re.sub(
            r"(?:来一份|一份)?(?:可以吗|行吗|不|呗|吧|啦|呀|啊|哈|吗|呢)*$", "", noun
        )
        if not re.fullmatch("[\u4e00-\u9fff]{2,16}", noun) or re.search(
            r"^吃的$|^东西$|啥|随便|什么|帮忙|饭菜都行|一份饭|积分|门口|楼下|时候|改到|给我|之前|帮我|跑腿|点半|食堂|同学|来不及|栋|直接发|个人|帮带|午饭$|晚饭$",
            noun,
        ):
            continue
        if obj or re.search(
            "面|饭|粉|粥|饼|汤|菜|包|鸡|茶|奶|馍|饮|果汁|豆浆|饺|米线|馄饨|汉堡|三明治|河粉|便当",
            noun,
        ):
            out["food"] = noun
    return out


def validate(c):
    if not isinstance(c, dict) or set(c) != set(EMPTY):
        raise ValueError("请核对任务卡。")
    if not all(isinstance(c[k], str) for k in ["food", "time", "place"]):
        raise ValueError("任务卡格式不对。")
    if (
        not re.fullmatch(r"[\u4e00-\u9fff（）、A-Za-z· ]{2,32}", c["food"])
        or re.search(CASH, c["food"])
        or not c["food"].strip()
    ):
        raise ValueError("请填菜名，不要写联系方式或现金。")
    if not re.fullmatch(PUBLIC, c["place"]):
        raise ValueError("请约在公共地点，比如 3栋楼下、图书馆门口。")
    if (
        not re.fullmatch(r"(?:11|12|13):[0-5]\d", c["time"])
        or not "11:30" < c["time"] <= "13:30"
    ):
        raise ValueError("午餐场只接 11:30 之后、13:30 及以前的单。")
    if type(c["fee"]) is not int or not 0 <= c["fee"] <= 100:
        raise ValueError("只用 0 到 100 的整数虚拟积分。")


def reply(c):
    missing = [label for k, label in LABELS.items() if c[k] in ("", None)]
    if missing:
        return "我还想问问，" + "、".join(missing) + "？可以接着说，也能直接改卡片。"
    try:
        validate(c)
    except ValueError as e:
        return str(e)
    return f"记下啦，{c['food']}，{c['time']} 前到{c['place']}，跑腿 {c['fee']} 积分。核对好我再去问。"


def profiles():
    names = [
        "小禾",
        "橘子",
        "阿栗",
        "小竹",
        "泡泡",
        "星子",
        "南瓜",
        "栗饼",
        "团团",
        "桃酥",
        "糯米",
        "小米",
        "汤圆",
        "奶糖",
        "大麦",
        "西柚",
        "布丁",
        "茶茶",
        "海盐",
        "豆花",
        "青柠",
    ]
    traits = ["爽快", "健谈", "慢热", "热心", "安静", "细心", "开朗", "随和"]
    result = {}
    for i, name in enumerate(names):
        result[chr(65 + i)] = {
            "name": name,
            "trait": traits[i % 8],
            "building": [3, 3, 4, 5][i] if i < 4 else i + 2,
            "free": ["11:30", "13:30"] if i < 4 else [f"12:{i % 6}0", "13:15"],
            "minimum": [0, 2, 3, 8][i] if i < 4 else 1 + i % 7,
            "online": i < 4,
        }
    return result


PEOPLE = profiles()


def eligible(person, c):
    if not person["online"]:
        return "offline"
    dest = int(c["place"].split("栋")[0]) if "栋" in c["place"] else 3
    if abs(person["building"] - dest) > 3:
        return "far"
    if not person["free"][0] <= c["time"] <= person["free"][1] or c["time"] < "11:45":
        return "busy"
    if c["fee"] < person["minimum"]:
        return "low"
    return "ask"
