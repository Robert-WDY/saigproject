"""Domain cards and optional fast paths. Importing this module performs no network calls."""
import json
import re
from dataclasses import dataclass, field
from decimal import Decimal
from pathlib import Path
from typing import Callable
from urllib.parse import urlsplit

from .memory import BUDGET, money_text


def terms(text):
    text = text.lower()
    return {
        m[1] or m[0] for m in re.finditer(r"[a-z0-9]+|(?=([\u4e00-\u9fff]{2}))", text)
    }


@dataclass
class Scene:
    name: str
    prompt: str
    rows: list
    fast: Callable | None = None
    tools: dict = field(default_factory=dict)
    interview: bool = False
    expand: Callable | None = None
    conversational: bool = False

    def __post_init__(self):
        self.docs = {}
        self.index = {}
        for i, raw in enumerate(self.rows, 1):
            doc = dict(raw, id=f"S{i}")
            if not doc.get("text") or not doc.get("title") or len(doc["text"]) > 2000:
                raise ValueError("请提供标题与 1–2000 字的资料片段")
            u = urlsplit(doc.get("url", ""))
            if u.scheme != "https" or not u.hostname or u.username:
                doc["url"] = ""
            self.docs[doc["id"]] = doc
            self.index[doc["id"]] = terms(doc["title"] + " " + doc["text"] + " " + doc.get("en", ""))

    def search(self, q, topic=(), limit=6):
        tokens = terms(q)
        def score(doc):
            ident = doc["id"]
            direct = any(a and a.lower() in q.lower() for a in doc.get("aliases", []))
            pattern = doc.get("pattern")
            match = bool(pattern and re.search(pattern, q, re.I))
            return (50 * direct + 18 * match + 6 * (ident in topic)
                    + min(12, len(tokens & self.index[ident])))
        ranked = sorted(self.docs.values(), key=score, reverse=True)
        return [doc for doc in ranked if score(doc)][:limit]


def related_buildings(q, state, scene, docs):
    ids = {d["key"][1:] for d in docs if d["id"] in state["topic"] or
           any(a.lower() in q.lower() for a in d["aliases"])}
    if ids:
        return [d for d in scene.docs.values() if d["key"][1:] in ids][:8]
    return docs


def hotel(q, state, scene):
    q = q.replace("礼拜","星期").replace("周天","周日").replace("双休","周末")
    q = q.replace("早饭","早餐")
    q = re.sub("星期([一二三四五六日天])",lambda m:"周"+m[1].replace("天","日"),q)
    q = re.sub(r"撸(?:个|一下|会儿?)铁","健身",q)
    q = re.sub(r"车停|停个车|停哪儿|泊车","停车",q)
    q = re.sub(r"(?:箱子|包|行李).{0,4}(?:放|搁|存|寄).{0,5}(?:前台|这儿|你们|一会|一阵)", "行李寄存", q)
    docs = list(scene.docs.values())
    by_key = {d["key"]: d for d in docs}
    topics = {scene.docs[t]["key"] for t in state["topic"] if t in scene.docs}
    eng = not re.search(r"[\u4e00-\u9fff]",q) or bool(re.search(r"英文|英语", q))
    match = [d for d in docs if re.search(d["pattern"], q, re.I)]
    if {d["key"] for d in match} == {"metro","address"}:
        match = [by_key["metro"]]
    if re.search(r"(?:今天|今晚|明天|现在|当下|目前).{0,9}(?:剩|空房|房态|房价|有房|价格|满房|还能订|几间|多少间)|(?:酒店|单晚|住一晚).{0,6}房价|还剩.{0,5}间|还有.{0,5}房|rooms? (?:left|available)|availability|vacanc", q, re.I):
        return "现有资料没有实时房价和剩余房间信息，请联系酒店前台确认。", []
    if re.search(r"(?:早饭|早餐|过早).*(?:几楼|哪层|哪一层|哪儿|在哪)",q):
        match=[by_key["breakfast_location"]]
    elif re.search("寄存|寄放|搁|存包",q) and re.search("箱|包|行李",q) and not re.search("几点退房|退房时间",q):
        match=[by_key["bags"]]
    elif re.search("毛孩子|宠物|狗|猫",q) and not re.search("婴儿|小孩|儿童",q):
        match=[by_key["pets"]]
    if len(match)==1 and match[0]["key"]=="bags" and re.search(r"(?:俩|两|几|多|三|四|\d+)(?:个|只|件)?(?:行李箱|箱子|行李)",q):
        d=match[0]
        return d["text"]+f" [{d['id']}] 资料没有写件数限制，具体能放几件请向前台确认。",[d]
    target = None
    if (re.search("工作日|平日|平时|weekday", q, re.I) and re.search("周末|weekend", q, re.I)
            and ("早餐" in q or "breakfast" in q.lower() or topics & {"breakfast", "weekend", "weekday"})):
        target = by_key["breakfast"]
        return target["en" if eng else "text"] + " [" + target["id"] + "]", [target]
    if len(topics) == 1 and re.fullmatch(r"(?:请|再|改|换成|能不能|帮我|用)*(?:英文|英语|english)(?:呢|再?[说讲来]一[遍次]|怎么说| please)?[？?。!]*", q, re.I):
        target = by_key[next(iter(topics))]
    elif (any(d["key"] == "breakfast" for d in match) or
          (not match and topics & {"breakfast", "weekend", "weekday"})):
        if re.search("周末|周[六日天]|星期[六天日]|weekend|saturday|sunday", q, re.I):
            target = by_key["weekend"]
        elif re.search("工作日|平日|平时|周[一二三四五]|weekday", q, re.I):
            target = by_key["weekday"]
    if not target and len(match) == 1 and len(q) < 36 and not re.search(
            "为什么|适合|比较|对比|推荐|下雨|天气|如果|根据|帮我|那边|历史上|票价|and |compare", q, re.I):
        target = match[0]
    if target:
        return target["en" if eng else "text"] + " [" + target["id"] + "]", [target]


def street(q, state, scene):
    q = re.sub("啥时候|几时","什么时候",q)
    q = re.sub("盖好|建好|落成","建成",q).replace("谁盖","谁建")
    explicit = [d for d in scene.docs.values() if any(a.lower() in q.lower() for a in d["aliases"])]
    previous = [scene.docs[t] for t in state["topic"] if t in scene.docs]
    active = explicit or previous
    if re.search("它和|它跟|它与|它比|跟它|和它|与它|比它|这两|刚才那", q):
        active = previous + explicit
    buildings = {d["key"][1:] for d in active}
    if len(buildings) == 2 and re.search("早|晚|先|后|老|久",q) and re.search("建成|建好|落成", q) and "动工" not in q:
        years = []
        for doc in scene.docs.values():
            if doc["key"].startswith("S") and doc["key"][1:] in buildings:
                year = re.search(r"(\d{4})年(?:\d{1,2}月)?建成", doc["text"])
                if year:
                    years.append((int(year[1]), doc))
        if len(years) == 2:
            years.sort(key=lambda pair: pair[0])
            lines = [f"{doc['aliases'][0]}于{year}年建成 [{doc['id']}]" for year,doc in years]
            delta = years[1][0] - years[0][0]
            return "，".join(lines) + (f"。前者早 {delta} 年。" if delta else "。两者同年。"), [d for _,d in years]
    if re.search("门票|票价|明天.*开门|今天.*开门",q):
        return "现有历史资料无法确认实时票务或开放情况，请查询场馆公告。", []
    if re.search("对比|区别|哪一个|分别|比较|它们|附近|营业|开放|餐厅|英语|英文|为什么|哪座|更早|更晚", q):
        return
    if len(buildings) != 1 or re.search(r"[a-z]{3}", q, re.I):
        return
    kind = None
    if re.search("地址|哪条街|在哪|在哪里|保护单位|哪儿", q):
        kind = "R"
    elif re.search("门柱|大巴公|小巴公|相通", q):
        kind = "D"
    elif re.search("哪年|何时|什么时候|建成|谁建|谁造|什么人建|动工|历史|故事|介绍|过去|以前|用途|木门|砖|墙|颜色|结构|建筑风格", q):
        kind = "S"
    if not kind:
        return
    doc = next((d for d in scene.docs.values() if d["key"] == kind + next(iter(buildings))), None)
    if doc:
        if re.search("建成|什么时候建|哪年建", q) and "建成" not in doc["text"]:
            return
        title = doc["aliases"][0]
        text = doc["text"]
        if kind == "S" and re.search("建成|谁建|谁造|动工|哪年建", q):
            lines = [s for s in text.split("。") if re.search("建成|建造|始建|动工", s)]
            if lines:
                text = "。".join(lines) + "。"
        return title + "，" + text + " [" + doc["id"] + "]", [doc]


def shop(q, state, scene):
    q = money_text(q)
    docs = list(scene.docs.values())
    items = docs[1:]
    selected = [d for d in items if any(a in q for a in d["aliases"])]
    if selected and re.search(r"(?:是不是|对吗|对吧|是卖|没记错|标价|卖的?是).{0,7}\d+|(?:元|块)(?:吧|吗|对不对)",q):
        return "店内标价为" + "、".join(d["text"]+f" [{d['id']}]" for d in selected),selected
    if re.search("推荐|适合|送人|比较|纪念|理由|怎么选|搭配|组合|一共|一起|总共|数量|几份|几张", q):
        return
    budget = BUDGET.search(q) or re.search(r"(\d{1,6}(?:\.\d{1,2})?)\s*(?:块|元)", q)
    previous = state["facts"].get("预算")
    if not budget and previous and re.search("预算|这点钱|够买|能买|买得起", q):
        budget = re.search(r"(\d+(?:\.\d+)?)", previous["value"])
    if budget and re.search("买|预算|便宜|以内|不超|有啥|能选|能拿|能挑|够|以下", q):
        amount = Decimal(budget[1])
        choices = selected or items
        fits = [d for d in choices if Decimal(d["price"]) <= amount]
        show = fits or choices
        refs = list(show)
        tag = ""
        if previous and previous["value"].split()[0] == budget[1]:
            refs.append({"id":"M1","title":f"第 {previous['turn']} 轮 · 预算","text":previous["quote"]})
            tag = " [M1]"
        return (f"{amount} 元以内{tag}，" + ("单件可选" if fits else "没有符合的商品。标价为")
                + "、".join(d["text"] + f" [{d['id']}]" for d in show)), refs
    if not selected and re.search("什么商品|卖什么|都有啥|有什么|卖啥|商品列表", q):
        selected = items
    if not selected and re.search(r"它|那个|这个|那款|这款|[头首]一?个|[第最前后]|贵的|便宜", q):
        shown = [d for k in state["topic"] for d in items if d["id"] == k]
        ordinal = re.search("第([一二三四五六七八])(?:个|款|样|件)", q)
        if ordinal:
            i = "一二三四五六七八".index(ordinal[1])
            selected = shown[i:i+1]
        elif shown and re.search("便宜|贵的|最贵|价钱高|价格低",q):
            pick = max if re.search("贵|高",q) else min
            selected = [pick(shown, key=lambda d:Decimal(d["price"]))]
        elif re.search("最后|后头|后面|后一个|末尾",q):
            selected = shown[-1:]
        elif re.search("头一个|首个|前面|前头",q):
            selected = shown[:1]
        elif len(shown) == 1:
            selected = shown
    if selected and re.search("价格|多少|几块|咋卖|怎么卖|卖什么|卖啥|都有啥|有什么|列表|多少钱|贵吗|第.个呢|叫啥|叫什么|哪款|哪个", q):
        return "、".join(d["text"] + f" [{d['id']}]" for d in selected), selected
    if not selected and re.search("地址|在哪里|几点|营业|哪儿|自取|在哪", q):
        return docs[0]["text"] + " [S1]", docs[:1]


def consult(q, state, scene):
    """Short intake for known templates. Do not infer actual permissions or costs."""
    matches = [d for d in scene.docs.values() if any(a in q for a in d["aliases"])]
    if len(matches) > 1 or re.search("比较|对比|报价|成本|多久|案例|为什么|细节|算法|推荐|展开", q):
        return
    candidates = matches or [scene.docs[t] for t in state["topic"] if t in scene.docs]
    if len(candidates) != 1:
        return
    doc = candidates[0]
    if not matches and not re.search("每天|一天|日均|扫描件|表格|纸质|内网|上云|脱敏|下一步|怎么开始", q):
        return
    # Keep only recent statements about this specific pilot.
    inputs = [{"q":q, "turn":state["seq"]}]
    for prev in reversed(state["turns"]):
        ids = [s["id"] for s in prev["sources"] if s["id"].startswith("S")]
        if ids and doc["id"] not in ids:
            break
        inputs.append(prev)
    refs = [doc]
    for pat, question in [
        (r"(每天|一天|日均|每日).{0,8}(\d|[一二三四五六七八九十百千万])|没统计|暂未统计", "每天大约处理多少件？"),
        ("扫描件|表格|纸质|Excel|文档|系统导出", "这些资料目前是纸质、扫描件，还是表格？"),
        ("内网|(?:可以?|允许)脱敏上云|不允许上云|权限待确认", "资料只能在内网用，还是允许脱敏后上云？")
    ]:
        hit = next((x for x in inputs if re.search(pat,x["q"],re.I)), None)
        if hit is None:
            return f"可以先试用{doc['key']} [{doc['id']}]。{question}", [doc]
        if not any(d["id"] == "U"+str(hit["turn"]) for d in refs):
            refs.append({"id":f"U{hit['turn']}", "title":f"访谈第 {hit['turn']} 轮", "text":hit["q"]})
    tags = "".join(f"[{r['id']}]" for r in refs[1:])
    return f"根据你描述的业务量、资料和权限 {tags}，先用获准的样本做一次小范围验证。{doc['start']} [{doc['id']}]", refs


def examples():
    scenes = {"chat": Scene("自由对话", "日常聊天、写作与讨论", [], conversational=True)}
    for path in sorted(Path(__file__).with_name("data").glob("*.json")):
        rows = json.loads(path.read_text("utf8"))
        if path.stem == "hotel":
            scene = Scene("住客助手", "巴公房子酒店双语问答。没有房态和实时价格，不收证件。", rows, hotel)
        elif path.stem == "street":
            scene = Scene("江岸老街", "讲解江岸老建筑。区分名录年代、始建与建成，有争议要说明。", rows, street, expand=related_buildings)
        elif path.stem == "consult":
            for row, hints in zip(rows, [
                ["退换货", "反复回答", "客服"], ["到货单","单据","对账","核对订单"],
                ["新人","带教","培训"], ["销售跟进","商机"], ["周报","汇总报表"]
            ]):
                row["aliases"].extend(hints)
            scene = Scene("问策访谈", "帮助企业梳理试点。依次了解行业、痛点、日均量、资料形式和权限。"
                          "不要重复已答信息。先给一条与痛点相关的试点建议，再问一个缺失条件。"
                          "信息充分时列出行动与验收办法。只讨论模拟业务，不承诺收益。", rows, consult, interview=True)
        else:
            scene = Scene(rows[0]["text"].split("，")[0], "只介绍这一家示例店，按元报价，不代下单。", rows, shop)
        scenes[path.stem] = scene
    return scenes
