"""Local-only extraction of routes and explicit caps. Private data is not a negotiation field."""

import re, unicodedata
from campus import require

PLACE = re.compile(
    r"(?P<site>图书馆|体育馆|[一二三四五六七八九123456789]教(?:学楼)?|活动中心|教学楼|音乐厅|校医院|操场|[东南西北]校门)(?P<spot>(?:[一1]楼)?(?:[东南西北]门(?:口|外|旁|边)?|大厅|大堂|正门|入口|门口|前台|服务台)?(?:的)?(?:长椅|取餐架|门厅)?)"
)
NO_PHONE = re.compile(
    r"(?:我)?(?:不想|不要|不方便|不用|不愿意|不需要|别|不)(?:留|给|用|发|提供|透露|问|要|交换|联系|公开|泄露|显示|打|加|存|收集)*(?:我的)?(?:手机号(?:码)?|手机|电话(?:号码)?|微信号?|联系方式)(?![0-9])"
)


def normalize(text):
    require(type(text) == str and len(text) <= 260, "请缩短需求。", 422)
    return NO_PHONE.sub(
        "只在站内联系", unicodedata.normalize("NFKC", text).replace("\n", "，")
    )


LOBBY = re.compile(
    r"(?:[一1](?:楼|层)(?:的)?(?:大厅|大堂|门厅|前台|服务台)|(?:楼下|楼内)(?:的)?(?:大厅|大堂|门厅|前台))"
)


def dorm_point(v):
    points = {
        m[0].replace("1", "一").replace("一层", "一楼").replace("的", "")
        for m in LOBBY.finditer(v)
        if not NEGATIVE.search(v[: m.start()])
    }
    require(len(points) <= 1, "请只选一个楼内公共点。", 422)
    return next(iter(points), None)


DORM = re.compile(
    r"(?P<num>\d{1,2}|[一二两三四五六七八九]?十[一二三四五六七八九]?|[一二两三四五六七八九])(?:号楼|栋|幢)"
)
NEGATIVE = re.compile(
    r"(?:不要|别|不用|不必|不想|不能|不)(?:再|送|到|去|放|在|去到|往|回|给|至|了){0,4}$"
)
NO_MEET = re.compile(
    r"(?:别|不必|不想|不愿|不需要|不要|不用|不能|拒绝|无需|不方便|不)(?:再|和我|跟我|本人|线下|提前)?(?:见面|碰面|面交|当面|面谈)|无接触|非接触"
)


def chinese_num(words):
    words = words.translate(str.maketrans("零〇一二两三四五六七八九", "001223456789"))
    if "十" in words:
        tens, ones = words.split("十", 1)
        return int(tens or 1) * 10 + int(ones or 0)
    return int(words)


def clock_entries(text):
    """Times relative to this sandbox's noon. Leave context like '12:30开会' out of delivery deadlines."""
    entries = []
    for point in re.finditer(
        r"(?<![\d十])(?P<h>十二|十三|十四|两|二|一|1[0-9]|[0-9])(?:[:：](?P<d>\d{1,2})(?!\d)|点(?P<m>整|半|一刻|三刻|[0-9]{1,2}|[零〇一二两三四五六七八九十]{1,3})?)",
        text,
    ):
        if (
            point["h"] in ("1", "一")
            and not (point["m"] or point["d"])
            and not re.match("钟|之前|前|左右|送|取|拿|到|交", text[point.end() :])
        ):
            continue
        hour = chinese_num(point["h"])
        if hour in (1, 2):
            hour += 12
        value = point["d"] or point["m"] or "整"
        special = {"整": 0, "半": 30, "一刻": 15, "三刻": 45}
        try:
            part = special[value] if value in special else chinese_num(value)
        except ValueError:
            require(False, "时间不明确，请写成 12:25 这样的格式。", 422)
        suffix = text[point.end() :]
        if re.match(
            r"(?:分)?(?:就|开始|要|得|还要|将要|去|排了|我){0,4}(?:开会|上课|下课|开组会|开实验课|开课|做实验|出门|去上课|上班|集合|考试)",
            suffix,
        ):
            continue
        if re.match("钟", suffix) and value == "整":
            continue
        require(part < 60, "请核对送达时间，分钟不能超过 59。", 422)
        explicit = bool(
            re.match(
                r"(?:分)?(?:之前|前|左右|要|必须|得|能|赶紧|请){0,3}(?:送|带|拿|收|送到|到达|到手|见|交)",
                suffix,
            )
        )
        entries.append(((hour - 12) * 60 + part, explicit))
    return entries


CLOCK_AT = r"(?:十二|十三|十四|十[一二三四]|[一两二]|1[0-9]|[12])(?:[:：]\d{1,2}|点(?:半|整|一刻|三刻|[0-9]{1,2}|[零〇一二两三四五六七八九十]{1,3})?)分?"
PERIOD = re.compile(r"(" + CLOCK_AT + r")\s*(?:到|至|[-~～—])\s*(" + CLOCK_AT + r")")


def time_window(text):
    span = PERIOD.search(text)
    if not span:
        return None
    ends = [clock_entries(q) for q in span.groups()]
    require(all(len(b) == 1 for b in ends), "请写明能接收的起止时间。", 422)
    a, b = ends[0][0][0], ends[1][0][0]
    require(
        0 <= a < b <= 90,
        "交接时间段须在 12:00 至 13:30 内，结束时间要晚于开始时间。",
        422,
    )
    return a, b


def request_check(text):
    time_window(text)
    if re.search(
        r"(?:之前|以前|之后|以后|过了|晚点|根据|看你|要看).{0,52}(?:碰头|确认地点|定在哪|就回|就去|改到|换地|改地)",
        text,
    ):
        places = list(PLACE.finditer(text)) + list(DORM.finditer(text))
        require(
            len(places) < 2,
            "目前不能根据到达时间自动换交接点。请先写一个固定地点，或先比价了解时间后撤回重发。",
            422,
        )

    require(
        not re.search(
            r"(?:明天|后天|今晚|晚上|凌晨|明早|早上)(?!.{0,5}(?:上课|开会|开组会))",
            text,
        ),
        "只演练今天中午 12:00 起的即时委托。请改为 90 分钟内的送达时间。",
        422,
    )
    clocks = clock_entries(text)
    times = [n for n, strict in clocks if strict] or [n for n, _ in clocks]
    if times:
        require(
            min(times) > 0,
            "现在模拟时间已是 12:00，赶不上这个时间。请写一个更晚的送达时间。",
            422,
        )
        require(
            max(times) <= 90
            or (max(times) <= 120 and re.search(CLOCK_AT + r"(?:之|以)?前", text)),
            "模拟校园只询问能在 12:00 后至 13:30 内交付的人，请调整交接时限。",
            422,
        )
    if re.search(
        r"(?:拿|取|捎|带|送)(?:个|点|些|一下|件|一件)?(?:东东|东西|物品|物件|小物)",
        text,
    ) and not re.search(r"快递|驿站|小包裹|食堂|带饭", text):
        require(
            False,
            "是从食堂带饭，还是从驿站取普通小包裹？请补充要带的物品、出发点和交接处。",
            422,
        )
    if re.search(
        r"(?:手里|手上|口袋里)?(?:就剩|只剩|总共只有|一共只有)(?:下)?\s*[0-3一二三两](?:虚拟)?(?:分(?!钟)|元|块)",
        text,
    ) and not re.search("驿站|快递|包裹|辛苦|跑腿", text):
        require(
            False,
            "总额要同时覆盖餐费与跑腿费，金额很低。请写明具体菜品、餐费上限和跑腿费，暂不代选。",
            422,
        )


def destination(v):
    # Keep all candidate destinations local. An unrelated landmark must not
    # override an explicit delivery target. Equal conflicting targets need clarification.
    ranked = []
    matches = sorted([*PLACE.finditer(v), *DORM.finditer(v)], key=lambda m: m.start())
    if len(matches) > 1:
        for a, b in zip(matches, matches[1:]):
            bridge = v[a.end() : b.start()]
            require(
                not re.fullmatch(
                    r"(?:楼下|门口|正门)?\s*(?:和|跟|、|与|及|或是?|或者|还有|以及|跟着)\s*(?:再?送到)?",
                    bridge,
                )
                and not re.search(
                    r"(?:分别|分开送|两处|两个地方|两个地点|分两趟|另一份|另一个|另外一份|再送到)",
                    v,
                ),
                "一单只能送往一个交接点。请选定一处，多处请分别发单。",
                422,
            )
    require(
        not re.search(r"[东南西北]门(?:和|、|与|及|或)[东南西北]门(?:各|均|都)", v),
        "一单只能送往一个交接点，请明确一个入口。",
        422,
    )
    for m in matches:
        left = v[: m.start()]
        right = v[m.end() :]
        if NEGATIVE.search(left) or re.match("不用去|就算了|别去|不要去", right):
            continue
        if re.match(
            r"(?:里|那边|这边)?(?:复习|上课|看书|自习|开会|打球|学习|等车|上班|赶(?:[一-龥]{0,4})?(?:作业|论文|报告)|写作业|备考|做实验|开组会)",
            right,
        ):
            continue
        if re.search(r"从$", left) and re.search("送|带|放|捎", right):
            continue
        rank = 1
        if re.search(
            r"(?:送|放|带|捎|拿|交|到|去|在|给|回)(?:到|在|去|往|至|回)?$", left
        ) or re.match("楼下|门口|自取|拿|见|交接", right):
            rank = 2
        if re.search(r"(?:改|换|更正|其实|还是)(?:为|成|到|去|送|放|在){0,3}$", left):
            rank = 3
        if m.re is DORM:
            target = chinese_num(m["num"])
            require(1 <= target <= 24, "请使用 1 至 24 栋的模拟楼号。", 422)
        else:
            spot = m["spot"].rstrip("的")
            suffix = re.match(r"(?:的|旁边的|旁边|门外的)?(长椅|取餐架)", right)
            if suffix:
                spot += suffix[1]
            target = dict(site=m["site"], spot=spot or "正门")
        if (
            m.re is PLACE
            and rank == 2
            and re.search(r"(?:送|放|带|捎|拿|交)(?:到|在|去|往|至|回)?$", left)
        ):
            rank = 2.5
        ranked.append((rank, target))
    if not matches:
        return None
    require(bool(ranked), "请明确一个可以交接的地点。", 422)
    best = max(x for x, _ in ranked)
    choices = [target for rank, target in ranked if rank == best]
    require(
        all(x == choices[0] for x in choices),
        "有多个交接点，请只保留最终要送到的一处。",
        422,
    )
    return choices[0]


def route(text):
    v = normalize(text)
    target = destination(v)
    transformed = LOBBY.sub("楼下公共点", PLACE.sub("公共交接点", v))
    return transformed, target if isinstance(target, dict) else None


def wants_to_help(text):
    """Classify an explicit offer to help, not a question about an assigned courier."""
    phrase = re.sub(r"\s+", "", text)
    if re.search(
        r"我(?:现在|暂时)?(?:不想|不愿|不能|没法|不打算)(?:再|去)?接单", phrase
    ):
        return False
    if re.search(
        r"(?:有人|哪位|谁|求同学|有没有人|能不能).{0,9}顺路|顺路(?:帮我|给我|替我|捎我|带给我)",
        phrase,
    ):
        return False
    return bool(
        re.search(
            r"我(?:现在|这里|这边)?(?:想|能|可以|要|打算|愿意|想当|是)(?:试试|去|做个|来|当个)?(?:接单|跑腿|帮同学|帮别人|当接单人)"
            r"|没(?:有)?(?:人发|同学的|邀请)?链接.{0,8}(?:接单|帮别人|帮同学)"
            r"|(?:哪|怎么|如何).{0,6}(?:看谁需要|找求助|当接单|我能接|能接单|去接单)"
            r"|(?:我|回|在).{0,22}(?:能|可以|愿意)顺路(?:帮(?:别人|同学|忙)|捎|带|拿)",
            phrase,
        )
    )


def backup_choice(text, dish, model):
    """A second dish is an authorization. Check it against the user's own text."""
    raw = re.sub(r"\s+", "", text)
    raw = re.sub(r"先问(?:问|个|一下)?价(?:格)?", "先比价", raw)
    if re.search(
        r"先问|问过我|不要换|别.{0,4}换|不替换|不换|(?:卖完|没有|没了|缺货).{0,6}算[啦了]|不要替代|不接受替|只能买|只要原|不许换",
        raw,
    ):
        return "不替换"
    # A permissive word alone ("也行") could describe the destination or time.
    candidate = re.search(
        r"(?:没(?:有)?(?:了|[\u4e00-\u9fff]{1,14}的话)|卖完了?|缺货|售罄|断货)"
        r"(?:的话)?[，,]?(?:就|那就|可以|能)?(?:换成?|改成?|买|带|要)?"
        r"([\u4e00-\u9fff\d]{2,22}?)(?:也行|也可以|就行|也成|也好)(?=[。.!！?？，,、吧呀啦哦呢~～]|$)",
        raw,
    )
    if not candidate and not re.search(
        r"换|没(?:有|了).{0,9}(?:就|可|要|选|用)|缺货|卖完|售罄|替代|备选|或者|任选|不行就",
        raw,
    ):
        return "不替换"

    # An LLM may insert a default 1份, but never inflate a quantity.
    def plain(x):
        return re.sub(r"^(?:1|一)(?:份|碗|杯|瓶|盒)", "", re.sub(r"\s+", "", x))

    def count(x):
        return [
            chinese_num(t)
            for t in re.findall(r"(\d+|[一二两三四五六七八九十])(?:份|碗|杯|瓶|盒)", x)
        ] or [1]

    question = "请写明一种替代菜和份数，或注明缺货先问。没有派单。"
    model = model if isinstance(model, str) else ""
    has = model not in ("", "无", "不替换", "不换", "无替代", "不换菜", "不替代")
    if candidate:
        choice = candidate[1]
        require(
            not re.search(
                r"或|都行|任选|随便|什么|其他|[几哪]|[分元栋层号楼门]|过敏|地址|时间|不想|不要|先看|再说|联系|不吃|不放|免辣",
                choice,
            )
            and not PLACE.search(choice),
            question,
            422,
        )
        if has:
            require(plain(model) == plain(choice), question, 422)
        else:
            require(any(k in choice for k, _ in MENU), question, 422)
            model = choice
    elif not has:
        return "不替换"
    require(
        plain(model) in raw
        and not re.search(r"或|任选|随便|[栋楼层门]|分钟|仅限|联系|过敏", model)
        and not PLACE.search(model),
        question,
        422,
    )
    require(
        len(count(dish)) == len(count(model)) == 1
        and count(model) == count(dish)
        and not re.search(r"[+、]|套餐另加", dish + model),
        question,
        422,
    )
    if plain(dish) == plain(model):
        return "不替换"
    return model


def constrain(v, text, defaults, place):
    # Explicit figures override the model. All cost caps are integer points.
    text = re.sub(
        r"(?<![点零〇一二两三四五六七八九十])([一二两三四五六七八九]?十[一二三四五六七八九]?|[一二两三四五六七八九])(?=\s*(?:虚拟)?(?:积分|分(?!钟)|元|块))",
        lambda x: str(chinese_num(x[1])),
        text,
    )
    text = re.sub(
        r"(?:手里|手上|口袋里)?(?:就剩|只剩|总共只有|一共只有)(?:下)?(?=\s*\d+\s*(?:虚拟)?(?:积分|分(?!钟)|元|块))",
        "总预算",
        text,
    )
    total = re.search(
        r"(?:饭钱加跑腿费?|餐费加跑腿费?|含跑腿费?|连跑腿费?|一共|合计|总共|总价|总预算|加起来|总计|算上跑腿费?|预算总共|一共花)(?:最多|一共|不超过|控制在|不能超过|别超过|别超|共|是|为|不超|在|不多于|上限|给)?\s*(\d{1,2})(?!\d)",
        text,
    )
    fee = re.search(
        r"(?:跑腿费?|辛苦费|小费|配送费)(?:最多|给|不超过|是|就|不超|加|上限|另给|我出|可以给)?\s*(\d{1,2})(?!\d)",
        text,
    )
    if not fee:
        fee = re.search(
            r"(?<!\d)(\d{1,2})\s*(?:虚拟)?(?:积分|分(?!钟)|元|块)(?:的|作为|当作|当|作)?(?:跑腿费?|辛苦费|小费|配送费)",
            text,
        )
    meal = re.search(
        r"(?:饭钱|餐费|菜钱|饭费)(?:最多|给|不能超过|不超过|是|不超|上限|我出)?\s*(\d{1,2})(?!\d)",
        text,
    )
    # Separate delivery fees, time, food caps and inclusive totals. Never infer
    # a higher food cap from a number that only qualifies time or delivery fees.
    labelled_food = re.search(
        r"(?:餐费|饭钱|饭费|菜钱|餐钱|饭和饮料|餐品和饮料|菜和饮料|饭钱饮料钱|饭钱加饮料钱)(?:和饮料钱|饮料钱|加饮料钱)?(?:一共|合计|加起来|总共|总额)?(?:最多|不超过|别超|不要超|上限|我出|就|给|不超|是|共|为)?\s*(\d{1,2})(?!\d|分钟)",
        text,
    )
    if labelled_food:
        meal = labelled_food
    if (
        total
        and fee
        and not re.search(
            r"含跑腿|含在|算上跑腿|加跑腿|和跑腿|连跑腿|包括跑腿|算跑腿", text
        )
        and (
            (meal and meal.start() <= total.start() and meal.end() >= total.end())
            or re.search(r"跑腿费?另给|跑腿费?另算|另给.{0,5}跑腿|另算跑腿", text)
        )
    ):
        meal = meal or total
        total = None
    if total:
        cap = int(total[1])
        v["tip"] = min(defaults["tip"], cap - 1)
        separate = fee and not (total.start() <= fee.start() < total.end())
        if separate:
            v["tip"] = int(fee[1])
        v["budget"] = min(int(meal[1]) if meal else cap, cap - v["tip"])
    elif fee:
        v["tip"] = int(fee[1])
    if meal and not total:
        v["budget"] = int(meal[1])
    if not meal and not total:
        rest = text[: fee.start()] + text[fee.end() :] if fee else text
        rest = re.sub(
            r"(?:12|13|十二|十三|一)[:：点](?:半|[0-9零一二两三四五六七八九十]{1,3})分?(?!钟)|\d+\s*分钟",
            "",
            rest,
        )
        amount = re.search(
            r"(?:预算|价格|最多(?:给|出|花)?|上限|不超过|别超|不超|封顶|控制在|以内|不高于|不多于)\s*(\d{1,2})(?!\d|点|栋|号楼|分钟|件|份|杯|:)",
            rest,
        )
        if amount:
            v["budget"] = int(amount[1])
        elif not re.search(r"\d+\s*(?:元|块|积分|分(?!钟))", rest):
            v["budget"] = defaults["budget"]
        elif v.get("budget", 0) > defaults["budget"] and not re.search(
            "饭钱|菜钱|餐费|预算|价格|最多|上限", rest
        ):
            v["budget"] = defaults["budget"]
    if v.get("dish") and not re.search(r"包裹|快递|驿站", text):
        v["backup"] = backup_choice(text, v["dish"], v.get("backup"))
    text = normalize(text)
    if place:
        v["building"] = defaults["building"]
    else:
        building = destination(text)
        if isinstance(building, int):
            v["building"] = building
    pickup = (
        bool(re.search("楼下|楼门口|宿舍门口|不(?:用|要|必)上楼|别上楼", text))
        and not place
    )
    if not place:
        point = dorm_point(text)
        if point:
            pickup = True
            v["pointOverride"] = point
    if pickup:
        v["downstairs"] = True
    if NO_MEET.search(text):
        v["mode"] = "公共点自取" if place else ("楼下自取" if pickup else "放取餐架")
    elif re.search("当面|面交|见面|碰面", text):
        v["mode"] = "当面交"
    elif pickup:
        v["mode"] = "楼下自取"
    elif place:
        v["mode"] = "放取餐架" if "架" in place["spot"] else "公共点自取"
    elif re.search("喊我|叫我", text):
        v["mode"] = "当面交"

    # Prefer an explicit delivery time. Background commitments by themselves are not a deadline.
    clocks = clock_entries(text)
    deadlines = [t for t, strict in clocks if strict]
    durations = re.findall(
        r"(?<![\d十])(\d{1,3}|[一二两三四五六七八九十]{1,3})\s*分钟(?:内|之内|左右)?(?:送|拿|到|交|收|带|前|以内|内|之内|$)",
        text,
    )
    span = time_window(text)
    if span:
        v["notBefore"], v["minutes"] = span
    elif deadlines:
        v["minutes"] = deadlines[-1]
    elif durations:
        v["minutes"] = chinese_num(durations[-1])
    elif len(clocks) == 1:
        v["minutes"] = clocks[0][0]
    elif "半小时" in text:
        v["minutes"] = 30
    elif "一刻钟" in text:
        v["minutes"] = 15
    elif not re.search(
        r"钟|小时|时限|尽快|点[半整一二三四五六七八九十〇零\d]|:\d|赶时间|马上", text
    ):
        v["minutes"] = defaults["minutes"]
    if (
        clocks
        and 90 < v["minutes"] <= 120
        and re.search(CLOCK_AT + r"(?:之|以)?前", text)
    ):
        v["requestedMinutes"] = v["minutes"]
        v["minutes"] = 90
    if re.search(
        r"(?:汤|汁|酱|调料|佐料|饭|面|粉).{0,12}(?:分开[装放]|单独[装放]|分装|另[装放])",
        text,
    ) and not re.search(r"不要分开|不用分开|别分开|无需分开", text):
        if not re.search("分开|分装|单装|单独|另装", v.get("avoid", "")):
            v["avoid"] = v.get("avoid", "无") + "、汤汁和主食分开装"
    if re.search("没有忌口|不忌口", text):
        v["avoid"] = "无"
    return v


MENU = [
    ("鸡腿饭", 14),
    ("可乐", 3),
    ("豆浆", 3),
    ("奶茶", 8),
    ("拿铁", 12),
    ("latte", 12),
    ("矿泉水", 2),
    ("咖啡", 10),
    ("酸奶", 5),
    ("番茄炒蛋", 12),
    ("番茄鸡蛋", 12),
    ("西红柿鸡蛋", 12),
    ("西红柿炒蛋", 12),
    ("牛腩", 18),
    ("牛肉面", 15),
    ("热干面", 8),
    ("鸡肉饭", 14),
    ("炒饭", 11),
    ("排骨饭", 16),
    ("鸡蛋面", 10),
    ("盖饭", 13),
    ("粥", 6),
]


def menu_price(dish):
    if dish == "不替换":
        return 0
    total = 0
    for line in re.split(r"[+、，,和及]|再带|顺带|加(?:一|1)?杯?", dish.lower()):
        if not line:
            continue
        price = next((v for k, v in MENU if k in line), None)
        if price is None:
            return None
        count = re.search(r"([1-9一二两三四五六七八九])(?:份|杯|碗|瓶|盒)", line)
        q = (
            count[1].translate(str.maketrans("一二两三四五六七八九", "1223456789"))
            if count
            else "1"
        )
        total += int(q) * price
    return total or None


# A pickup station is a source, never a second delivery address.
STATIONS = ("校园驿站", "东门驿站", "南门驿站", "西门驿站", "北门驿站")
STATION = re.compile(
    r"(?P<gate>[东南西北])(?:校?门|区)(?:的|附近的|口)?(?:菜鸟)?(?:快递站|驿站|快递柜|快递点|取件点|快递中心|(?=(?:帮我)?(?:取|拿|领).{0,4}(?:快递|包裹)))"
)


def estimate_only(text):
    plain = re.sub(r"(?:不要|不用|别|不必|无需)(?:再|先)?(?:比价|问价|询价)", "", text)
    return bool(
        re.search(
            "只(?:先|想|想先)?(?:比价|问(?:一问|问|个)?价|询价|看看价格|看看报价|看价格|问问价格)|先(?:比价|问(?:问|个)?价|询价|看看价格|看看报价)|先别(?:下单|找人|接单)|暂不(?:下单|成交)|先报个价",
            plain,
        )
    )


def parcel(text):
    if not re.search(r"快递|取件|包裹|驿站|菜鸟|丰巢|取货码", text):
        return None
    # A future promise contains no credential. Strip it before inference.
    # Actual codes, unknown formats or promises followed by digits remain blocked.
    text = re.sub(
        r"(?:取件码|取货码)(?:等)?(?:接单|确认)(?:以|之)?后(?:再|一起|统一|另行|单独|给你)*(?:发|发送|给|告诉你)(?:给你)?(?=[,，。!！?？\s]|$)",
        "仅演示不传凭据",
        text,
    )
    text = re.sub(
        r"(?:一个|一件)?手机壳(?:那么大|大小|般大)(?:的)?(?:普通)?(?:小)?(?:包裹|快递)",
        "一个小包裹",
        text,
    )
    require(
        not re.search(
            r"取[件货]码|凭证码|柜号|验证码|开柜|手机尾号|暗号|密码|(?:\d+[- _]){2}\d+|码(?:是|为|[：:0-9])",
            text,
        ),
        "不需要真实取件码或柜号，请删掉后再发。只模拟取件。",
        422,
    )
    require(
        not re.search(
            r"(?:买|带|打|取|捎|要|点).{0,10}(?:饭|面条|牛肉面|热干面|奶茶|咖啡|便当|外卖|餐品)|食堂|再买|代买|顺便买|寄件|寄快递",
            text,
        ),
        "一次只能安排一项互助。带饭、取件请分别发单，不支持寄件。",
        422,
    )
    require(
        not re.search(
            r"大件|重件|大包裹|超重|到付|垫付|货款|生鲜|易碎|冷链|证件|代签|公斤|[kK][gG]|斤",
            text,
        ),
        "只演练普通轻小件，不垫付、不代签。请去掉到付或特殊物品。",
        422,
    )
    sources = []

    def source(m):
        # Preserve a gate as the destination in “驿站取件送到东校门”.
        if re.search(
            r"(?:送|交|放|带|捎)(?:到|至|在|回|去)?$", text[: m.start()]
        ) and not re.search("站|柜|快递", m[0]):
            return m[0]
        sources.append(m["gate"] + "门驿站")
        return "驿站"

    clean = STATION.sub(source, text)
    if not sources and re.search(
        r"(?:从|在|由|自|去)[东南西北](?:校?门|区)(?:那边|这边|附近|那儿|出发|回来|顺路|帮|来|取|带|拿)",
        text,
    ):
        require(
            False,
            "请确认出发驿站，例如东门驿站或校园驿站。只说某个校门不能确定取件点。",
            422,
        )
    require(len(set(sources)) <= 1, "请只保留一个出发驿站。", 422)
    n = re.findall(
        r"(\d+|[零〇一二两三四五六七八九十]+)(?:个|份|件|只|袋)(?:小|中|轻便|普通)?(?:包裹|快递|件|包|[，,。]|$)",
        text,
    )
    require(len(n) <= 1, "请合并写明同一站的总件数。", 422)
    count = (
        chinese_num(n[0])
        if n
        else (2 if re.search("俩(?:个)?小?(?:件|包裹|快递)", text) else None)
    )
    require(count is None or 1 <= count <= 3, "一次可带 1 至 3 件普通小包裹。", 422)
    return dict(text=clean, shop=sources[0] if sources else STATIONS[0], count=count)
