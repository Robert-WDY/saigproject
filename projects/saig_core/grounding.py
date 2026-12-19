"""Conservative checks for common contradictions in the four demo domains.

Rules reject specific mismatches. They are not a general entailment proof.
"""
import re
from decimal import Decimal


def consistent(body, refs, pool):
    cards = [d for d in refs if d.get("id", "S").startswith(("S","T"))]
    evidence = "\n".join(d["text"] for d in cards)
    if not cards:
        return True
    keys = {d.get("key") for d in cards}
    text = re.sub(r"\s+","",body)
    if re.search("无争议|没有争议|没争议|毫无争议|不存在争议|无可争议",text) and "争议" not in evidence:
        return False
    if "不可携带宠物" in evidence:
        clause = re.sub(r"(?:不允许|不可以|不可|禁止|不能|不支持|不让|无法|不接受|不得|谢绝|不准).{0,12}(?:宠物|带猫|带狗)", "", text)
        if re.search(r"(?<!不)允许.{0,3}(?:宠物|带猫|带狗)|(?<!不)可以.{0,6}(?:宠物|带猫|带狗)|(?:宠物|猫|狗)可以|pets are allowed",clause,re.I):
            return False
    if re.search("早餐|早饭|退房|入住|寄存|房价|宠物|押金|停车",text) and not re.search(
            "早餐|退房|入住|寄存|房价|宠物|押金|停车|开餐|酒店|前台|房间|住宿",evidence):
        return False
    if re.search(r"(?:入住|退房).{0,8}\d+(?:点|时|:)",text):
        for verb,key in [("入住","checkin"),("退房","checkout")]:
            if verb in text and key not in keys and verb not in evidence:
                return False
    if keys & {"breakfast","weekday","weekend","breakfast_location","parking","bags"}:
        for clause in re.split("[；。！？]",text):
            if re.search(r"不确定|无法确认|没写|未说明|是否|需确认|可能|不一定|不能确定|看订单|请问",clause):
                continue
            if re.search(r"免费(?:提供)?(?:早餐|早饭|停车)|(?:早餐|早饭|停车)(?:场|位)?(?:是|都|一律|可|可以)?(?:免费|不收费)",clause):
                return False
            if "bags" in keys and re.search(r"(?:两|[二三四五六七八九]|[2-9])(?:个|只|件)?(?:行李箱|箱子|行李)",clause):
                return False
        for day,clock in re.findall(r"(周末|双休|周六|周日|平日|工作日|周一至周五)[^。；，\n]{0,15}?(\d{1,2}:\d{2})(?![–-])",body):
            if clock in ("10:00","10:30") and ((day in ("周末","双休","周六","周日")) != (clock=="10:30")):
                return False

    # Associate each price with the named item, not the union of digits on several cards.
    products = [d for d in pool.values() if d.get("price")]
    for item in products:
        key=item["key"]
        for alias in {key,key[-2:]}:
            if len(alias)<2 or sum(alias in p["key"] for p in products)!=1:
                continue
            pat = re.escape(alias) + r"(?:的|实际|售价|价格|单价|只要|是|为|卖|要|才|仅|[:：，,])*(\d+(?:\.\d+)?)(?:元|块)"
            for match in re.finditer(pat,text):
                if item not in refs or Decimal(match[1]) != Decimal(item["price"]):
                    return False

    # Match named structures and milestones separately (construction start vs completion).
    structures = {d["title"].split(" · ")[0].removesuffix("旧址") for d in pool.values()
                  if re.fullmatch("[RSD][0-9]+",d.get("key",""))}
    if structures:
        gap = re.search(r"(?:早|晚|相差|差了?)(?:于)?[^\d，。；]{0,14}(\d{1,3})年",text)
        if gap:
            years = {int(y) for d in cards for y in re.findall(r"(\d{4})年(?:\d{1,2}月)?(?:建成|建好|落成)",d["text"])}
            if len(years)!=2 or max(years)-min(years)!=int(gap[1]):
                return False
        for clause in re.split("[，。；、]",text):
            mentions=[s for s in structures if s in clause]
            if len(mentions)>1:
                continue
            subset = [d for d in cards if not mentions or d["title"].startswith(mentions[0])]
            if mentions and not subset:
                return False
            for year,verb in re.findall(r"(\d{4})年(?:\d{1,2}月)?(?:正式)?(动工|始建|开工|落成|建成|建好)",clause):
                milestone = "(?:动工|始建|开工)" if verb in ("动工","始建","开工") else "(?:建成|落成|建好)"
                if not any(re.search(year+r"年(?:\d{1,2}月)?(?:正式)?"+milestone,d["text"]) for d in subset):
                    return False
    return True
