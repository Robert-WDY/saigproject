"""Shared event specification. Coordinates and manufacturing sizes are in mm."""
from __future__ import annotations

import copy
import datetime as dt
from decimal import Decimal, ROUND_HALF_UP, InvalidOperation
import hashlib
import json
import re
import unicodedata

ROOT_CASES = {
    "market": dict(title="沿江手作市集", venue="江岸文创展厅", day="2026-12-26", time="10:00",
                   audience="亲子家庭与手作爱好者", goal="让每一排摊位都有人经过，方便停留选购",
                   mode="market", count=12, width=20000, depth=14000, aisle=2400,
                   budget="7200", color="#a0452e", notes="陶器和织物分列两侧，入口签到，尽头留合影背景。展品与花材由摊主自备。",
                   zones=[], photo="hall.jpg", concept="b.png", plan="", client="沿江手作社", sessions=1),
    "forum": dict(title="江城创意发布日", venue="创意工坊一号厅", day="2026-12-27", time="14:00",
                  audience="受邀嘉宾与媒体", goal="按区快速入座，看清舞台上的发布内容",
                  mode="forum", count=48, width=16000, depth=12000, aisle=2000,
                  budget="8800", color="#153d88", notes="舞台居中，左右分区入座，避开四根立柱。场地方提供音响及投影。",
                  zones=[dict(x=x, y=y, w=950, d=950) for x in (1800, 13250) for y in (4200, 8100)],
                  photo="seating.jpg", concept="a.png", plan="", client="江城创意社", sessions=1)
}

# Prefix, default description, physical footprint and height, flat artwork size, heading.
TYPES = {
    "wall": ("A", "主题背板", 4800, 400, 2400, (4800, 2400), ""),
    "desk": ("R", "签到台", 1600, 600, 980, (1500, 860), "签到处"),
    "sign": ("D", "入口导视", 600, 400, 1600, (600, 1600), "活动入口"),
    "booth": ("B", "展售摊位", 1800, 750, 900, (297, 210), "摊位"),
    "chair": ("C", "观众椅", 500, 500, 850, None, ""),
    "stage": ("S", "主舞台", 4800, 2000, 300, None, ""),
    "board": ("F", "展板", 900, 450, 1800, (900, 1800), "活动介绍"),
    "table": ("T", "服务台", 1200, 600, 800, None, ""),
}
# Editable demonstration rate sheet. Rates are negotiated per project.
RATES = {
    "wall": ("背景搭建", "铝合金桁架", "米", "112"),
    "wall-P": ("主视觉画面", "哑光绷布", "㎡", "76"),
    "desk": ("接待台租赁", "木作台体", "张", "310"),
    "desk-P": ("签到台贴面", "覆哑膜背胶", "㎡", "65"),
    "sign": ("导视底座", "配重金属架", "套", "85"),
    "sign-P": ("导向牌画面", "5 mm PVC 板", "㎡", "105"),
    "booth": ("展售台租赁", "木纹展台", "张", "205"),
    "booth-P": ("摊位台卡", "3 mm 雪弗板", "块", "22"),
    "chair": ("座椅租赁", "钢架软垫椅", "把", "28.5"),
    "stage": ("地台搭建", "拼装台面覆毯", "㎡", "226"),
    "board": ("展板支架", "金属支架", "套", "112"),
    "board-P": ("展板画面", "5 mm PVC 板", "㎡", "108"),
    "table": ("服务台租赁", "折叠桌含桌布", "张", "150"),
}
LIMIT = Decimal("999999999999.99")


class Reject(ValueError):
    def __init__(self, message, status=400):
        self.status = status
        super().__init__(message)


def fingerprint(data):
    return hashlib.sha256(json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def clean(value, label, limit=40, required=True):
    if not isinstance(value, str):
        raise Reject(f"请输入{label}")
    v = " ".join(value.split())
    if (not v and required) or len(v) > limit or any(not c.isprintable() for c in v):
        raise Reject(f"{label}请填写 {1 if required else 0} 至 {limit} 个可显示字符")
    return v


def number(value, label, lo=0, hi=LIMIT, places=2):
    s = unicodedata.normalize("NFKC", str(value)).strip()
    if not re.fullmatch(r"(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.[0-9]+)?", s) or len(s) > 25:
        raise Reject(f"请核对{label}，需填写有效数字")
    x = Decimal(s.replace(",", ""))
    if not lo <= x <= hi or -x.as_tuple().exponent > places:
        raise Reject(f"{label}应在 {lo} 到 {hi} 之间" + (f"，最多 {places} 位小数" if places else "，请填整数"))
    return x


def integer(v, name, lo, hi):
    return int(number(v, name, lo, hi, 0))


def cents(v):
    return Decimal(v).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def fmt(v):
    return f"{cents(v):,.2f}"


def compact(v):
    s=format(Decimal(v), "f")
    return s.rstrip("0").rstrip(".") if "." in s else s


def uppercase(amount):
    digits, units = "零壹贰叁肆伍陆柒捌玖", ("仟", "佰", "拾", "")
    value = int(cents(amount) * 100)
    if value < 0 or value > int(LIMIT * 100):
        raise Reject("金额超出范围")
    n = str(value // 100).zfill(12)
    text, zero = "", False
    for i, ch in enumerate(n):
        if ch == "0":
            zero = bool(text)
            continue
        text += ("零" if zero else "") + digits[int(ch)] + units[i % 4]
        zero = False
        if not any(c != "0" for c in n[i+1:4 * (i//4 + 1)]):
            text += ("亿", "万", "")[i//4]
    j, f = (value // 10) % 10, value % 10
    return (text or "零") + "元" + (digits[j]+"角" if j else ("零" if f and text else "")) + (digits[f]+"分" if f else "整")


def prices():
    return {k: dict(name=n, material=m, unit=u, price=v, tax="6", mode="未税",once=False)
            for k, (n, m, u, v) in RATES.items()}


def default_services():
    return [dict(id="X01", name="往返运输", material="市内往返一车", unit="项", price="480", tax="6", mode="含税", qty=1,once=False),
            dict(id="X02", name="进场安装与撤场", material="常规日间人工", unit="项", price="960", tax="6", mode="未税", qty=1,once=False)]


def point(kind, seq, x, y, title):
    prefix, label, w, d, h, size, heading = TYPES[kind]
    code = prefix + str(seq).zfill(2)
    p = dict(id=code, kind=kind, name=label, x=x, y=y, w=w, d=d, h=h, team="搭建组", note="", ref="")
    if size:
        p["art"] = dict(w=size[0], h=size[1], b=3, source="", file="",
                        text=heading or title, arrow="up" if kind == "sign" else "")
    if kind in ("sign", "board", "desk"):
        p["team"] = "导视组"
    if kind == "booth":
        p["name"] = f"{seq:02d} 号摊位"
        p["art"]["text"] = f"{seq:02d} 号摊位"
    if kind == "chair":
        p["team"] = "座席组"
    return p


def overlaps(a, b, gap=0):
    return a["x"] < b["x"] + b["w"] + gap and b["x"] < a["x"] + a["w"] + gap and \
           a["y"] < b["y"] + b["d"] + gap and b["y"] < a["y"] + a["d"] + gap


def aisle(info):
    y = 1400 if info["mode"] == "market" else 3200
    return dict(x=(info["width"]-info["aisle"])//2, y=y, w=info["aisle"], d=info["depth"]-y)


def obstacles(info):
    return [("中央通道", aisle(info))]+[(f"禁摆区 {i}", r) for i,r in enumerate(info["zones"], 1)]


def collision(info, p, occupied, gap=0):
    if min(p["x"], p["y"]) < 0 or p["x"]+p["w"] > info["width"] or p["y"]+p["d"] > info["depth"]:
        return "场地边界"
    for name, z in obstacles(info):
        if overlaps(p, z):
            return name
    for q in occupied:
        if overlaps(p, q, gap):
            return q["id"]
    return ""


def file_id(v, allowed=()):
    if v in allowed or v == "" or (isinstance(v, str) and re.fullmatch("[a-f0-9]{64}", v)):
        return v
    raise Reject("请重新选择本项目文件")


def check_info(src):
    if src.get("mode") not in ROOT_CASES:
        raise Reject("请选择市集或发布会")
    i = dict(mode=src["mode"], title=clean(src.get("title"), "活动名称", 32),
             audience=clean(src.get("audience",""), "主要来宾",24,False),
             goal=clean(src.get("goal",""), "希望达成的目标",40,False),
             statement=clean(src.get("statement",""), "客户版说明",108,False),
             scope=clean(src.get("scope",""), "对外费用说明",58,False),
             company=clean(src.get("company",""), "提案署名",28,False),
             venue=clean(src.get("venue", ""), "场地", 56, False),
             client=clean(src.get("client", ""), "客户", 40, False),
             notes=clean(src.get("notes", ""), "需求", 800, False),
             count=integer(src.get("count"), "摊位或座位数", 1, 240),
             width=integer(src.get("width"), "场宽 mm", 8000, 60000),
             depth=integer(src.get("depth"), "进深 mm", 8000, 60000),
             aisle=integer(src.get("aisle"), "通道宽 mm", 1000, 6000),
             budget=compact(number(src.get("budget", "0"), "含税预算")),
             color=src.get("color", ""), day=src.get("day", ""), time=src.get("time", ""),
             sessions=integer(src.get("sessions", 1), "场次", 1, 100),
             plan=file_id(src.get("plan", "")), photo=file_id(src.get("photo", ""), ("hall.jpg", "seating.jpg")),
             concept=file_id(src.get("concept", ""), ("a.png", "b.png")), zones=[], calibrate=[])
    corners=src.get("calibrate",[])
    if corners:
        if not isinstance(corners,list) or len(corners)!=4 or not i["photo"]:
            raise Reject("请对照场地照片，标记净区四角")
        for pair in corners:
            if not isinstance(pair,list) or len(pair)!=2:
                raise Reject("标点数据有误")
            i["calibrate"].append([integer(k,"照片标记坐标",0,10000) for k in pair])
        corners=i["calibrate"]
        for a,b,c in zip(corners,corners[1:]+corners[:1],corners[2:]+corners[:2]):
            if (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])<30000:
                raise Reject("净区四边不可交叉或重合，请按左上、右上、右下、左下顺序标记")
    if not isinstance(i["color"], str) or not re.fullmatch("#[0-9a-fA-F]{6}", i["color"]):
        raise Reject("请选择主题色")
    try:
        if i["day"]:
            i["day"] = dt.date.fromisoformat(i["day"]).isoformat()
        if i["time"]:
            i["time"] = dt.datetime.strptime(i["time"], "%H:%M").strftime("%H:%M")
    except (ValueError, TypeError):
        raise Reject("请核对活动日期与时间")
    if not isinstance(src.get("zones", []), list) or len(src.get("zones", [])) > 40:
        raise Reject("最多标记 40 处禁摆区")
    for zone in src.get("zones", []):
        r = {k: integer(zone.get(k), "禁摆区坐标或尺寸", 0 if k in ("x", "y") else 50, 60000) for k in ("x","y","w","d")}
        if r["x"]+r["w"] > i["width"] or r["y"]+r["d"] > i["depth"]:
            raise Reject("禁摆区超出净场地，请调整坐标")
        if overlaps(r, aisle(i)):
            raise Reject("禁摆区占用中央通道，请调整摆放方向或重新划定净区")
        i["zones"].append(r)
    return i


def layout(info):
    """Place required functions first, then try symmetric, accessible rows outside the central aisle."""
    w, d, m = info["width"], info["depth"], info["width"]//2
    market = info["mode"] == "market"
    out = []
    def add(k, n, x, y):
        p = point(k, n, x, y, info["title"])
        conflict = collision(info, p, out)
        if conflict:
            raise Reject(p["name"] + "与" + conflict + "冲突，请调整净区或禁摆区")
        out.append(p)
    add("wall", 1, m-2400, 350)
    if not market:
        add("stage", 1, m-2400, 950)
    for kind, side, y in (("desk",-1,d-1600), ("sign",1,d-1450)):
        a = TYPES[kind][2]
        for dx in range(500, m+1, 200):
            x = dx if side < 0 else w-a-dx
            if side*(x+a//2-m) < 0:
                break
            if not collision(info, point(kind,1,x,y,info["title"]), out):
                add(kind,1,x,y)
                break
        if not any(p["kind"]==kind for p in out):
            raise Reject("入口空间不足，请调整签到台或导视牌附近的禁摆区")
    kind = "booth" if market else "chair"
    dx, dy = (2900, 1740) if market else (680, 1000)
    start, end = (1800, d-2400) if market else (4100, d-2250)
    cols = []
    half = info["aisle"]//2
    sw, sd = TYPES[kind][2:4]
    # Additional columns open only when the first banks cannot hold the request.
    for col in range(0, 1+(m-half-400-sw)//dx):
        offsets = []
        for y in range(start,end-sd+1,dy):
            for x in (m-half-col*dx-sw-100, m+half+col*dx+100):
                if not collision(info, point(kind, 1, x, y, info["title"]), out):
                    offsets.append((x, y))
        cols.append(offsets)
    available = sum(map(len, cols))
    if info["count"] > available:
        raise Reject(f"当前布置最多放 {available} 个{'摊位' if market else '座位'}，请减少数量、调整通道或扩大净区")
    ncols = min(len(cols), 1 if market else 6)
    while sum(map(len,cols[:ncols])) < info["count"]:
        ncols += 1
    slots = [v for bank in cols[:ncols] for v in bank]
    if not market:
        slots.sort(key=lambda p: (p[1], abs(p[0]+sw//2-m), p[0]))
    for seq,(x,y) in enumerate(slots[:info["count"]],1):
        add(kind,seq,x,y)
    return out


def make_project(info):
    i = check_info(info)
    return dict(info=i, points=layout(i), prices=prices(), services=default_services(), batches=[])


def free_point(job, kind, size=None):
    if kind not in TYPES:
        raise Reject("未知点位类型")
    seq = max((int(p["id"][1:]) for p in job["points"] if p["kind"] == kind), default=0)+1
    i = job["info"]
    p = point(kind,seq,0,0,i["title"])
    if size is not None:
        for k in ("w","d"):
            p[k] = integer(size.get(k), "复制点位规格", 30, 12000)
    for y in range(i["depth"]-p["d"]-500,99,-250):
        for x in range(400,i["width"]-p["w"]-99,250):
            p.update(x=x,y=y)
            if not collision(i,p,job["points"],100):
                return p
    raise Reject("找不到空位，请先调整现有点位")


def rate_check(row, base=None):
    unit = base[2] if base else clean(row.get("unit"), "计费单位", 6)
    if row.get("mode") not in ("含税","未税"):
        raise Reject("请确认单价含税口径")
    if type(row.get("once",False)) is not bool:
        raise Reject("请明确是否跨场复用")
    return dict(name=clean(row.get("name"), "物料名称", 30),once=row.get("once",False),
                material=clean(row.get("material"), "材质或服务范围", 42), unit=unit,
                price=compact(number(row.get("price"), "单价",0,99999999)), mode=row["mode"],
                tax=compact(number(row.get("tax"), "税点",0,100)))


def artwork(raw):
    a=dict(w=integer(raw.get("w"),"成品宽 mm",30,5000), h=integer(raw.get("h"),"成品高 mm",30,5000),
           b=integer(raw.get("b"),"出血 mm",1,10), source=file_id(raw.get("source","")),
           file=clean(raw.get("file",""),"稿件文件名",100,False),
           text=clean(raw.get("text"),"画面主文案",32),arrow=raw.get("arrow",""))
    if a["arrow"] not in ("","up","down","left","right"):
        raise Reject("请选择有效方向")
    if required_ppi(raw)==150:
        a.update(minPpi=150,ppiNote=clean(raw.get("ppiNote",""),"印厂确认依据",96))
    return a


def required_ppi(a):
    """Use the normal profile unless an operator has recorded a special sign job."""
    limit=integer(a.get("minPpi",300),"印前分辨率门槛",150,300)
    if limit not in (150,300):
        raise Reject("请选用 300 ppi 常规检查或已确认的 150 ppi 标牌规格")
    if limit==150 and (not a.get("source") or not clean(a.get("ppiNote",""),"印厂确认依据",96,False)):
        raise Reject("改用 150 ppi 前请上传定稿，并记录该批标牌的印厂确认依据")
    return limit


def check_batches(job,raw,only=False):
    """A batch has a print run and a drop-off, but no installation footprint."""
    items=raw.get("batches",[])
    if not isinstance(items,list) or len(items)>300:
        raise Reject("一单最多 300 个印刷批次")
    existing={p["id"].casefold() for key in ("points","services") for p in job[key]}
    existing.update((p["id"]+"-P").casefold() for p in job["points"] if p.get("art"))
    job["batches"]=[]
    for p in items:
        code=clean(p.get("id"),"批次编号",30)
        if not re.fullmatch(r"[0-9a-zA-Z一-鿿][a-zA-Z0-9一-鿿_-]*",code) or re.fullmatch(r"(?i)(?:CON|PRN|AUX|NUL|LPT[0-9]|COM[0-9])",code):
            raise Reject("批次编号请用汉字、数字、字母、短横线和下划线，避免系统保留名")
        if code.casefold() in existing or not only and re.fullmatch(r"(?i)[ARDBCSFTX]\d{2,4}(?:-P)?",code):
            raise Reject(f"{code} 跟已有编号或点位编号规则冲突，请改用其他批次编号")
        existing.add(code.casefold())
        name=clean(p.get("name"),"批次名称",30)
        r=dict(p.get("rate",{}),name=name,unit="份",once=True)
        if only:
            r.update(price="0",tax="0",mode="含税")
        rate=rate_check(r)
        supply=r.get("supply","")
        if supply:
            if only or supply not in ("客户自备","场地提供"):
                raise Reject("请核实批次来源")
            rate.update(supply=supply,price="0",tax="0")
        item=dict(id=code,name=name,kind="batch",qty=integer(p.get("qty"),"本单总份数",1,1000000),
                  target=clean(p.get("target",""),"交付位置",32,not only),
                  rate=rate,art=artwork(p["art"]))
        job["batches"].append(item)
    return job


def print_order(title,client="",day=""):
    # Only real order details. No venue, sample rates, or synthetic site plan.
    if day:
        try:
            day=dt.date.fromisoformat(day).isoformat()
        except (TypeError,ValueError):
            raise Reject("请核实交货日期")
    info=dict(mode="press",title=clean(title,"印单名称",32),client=clean(client,"客户",40,False),
              day=day,time="",venue="",sessions=1,budget="0",photo="",plan="",color="#214b45")
    return dict(info=info,points=[],services=[],prices={},batches=[])


def order_type(job):
    mode=job["info"]["mode"]
    return mode if mode in ("press","site") else "event"


def site_order(src,points):
    """A crew-only list is actionable without a priced bill or surveyed coordinates."""
    day=src.get("day","") or ""
    time=src.get("time","") or ""
    try:
        if day:
            day=dt.date.fromisoformat(day).isoformat()
        if time:
            time=dt.datetime.strptime(time,"%H:%M").strftime("%H:%M")
    except (TypeError,ValueError):
        raise Reject("请核对开场日期和时间")
    info=dict(mode="site",title=clean(src.get("title"),"施工单名称",32),venue=clean(src.get("venue"),"场地",56),
              day=day,time=time,client="",plan="",photo="",budget="0",color="#214b45")
    if not isinstance(points,list) or not 1<=len(points)<=300:
        raise Reject("施工单请保留 1 至 300 个点位")
    ids=set()
    tasks=[]
    for n,p in enumerate(points,1):
        code=clean(p.get("id"),f"第 {n} 项编号",24)
        if not re.fullmatch(r"[a-zA-Z0-9一-龥][a-zA-Z0-9一-龥_-]*",code) or code in (
                "constructor","prototype","toString","toLocaleString","valueOf","isPrototypeOf","hasOwnProperty","propertyIsEnumerable"):
            raise Reject(f"第 {n} 项编号请使用汉字、字母、数字、横线和下划线，以汉字或字母数字开头")
        if code.casefold() in ids:
            raise Reject("点位编号重复，大小写不作区分 · "+code)
        ids.add(code.casefold())
        tasks.append(dict(id=code,kind="existing",name=clean(p.get("name"),code+" 点位名",24),
                          location=clean(p.get("location"),code+" 安装位置",64),
                          team=clean(p.get("team"),code+" 施工班组",18),
                          note=clean(p.get("note",""),code+" 安装要求",120,False),
                          expected=clean(p.get("expected",""),code+" 核对文案",48,False),
                          ref=file_id(p.get("ref",""))))
    return dict(info=info,points=tasks,prices={},services=[],batches=[])


def check_job(raw):
    src=raw["info"]
    if src.get("mode")=="site":
        if raw.get("services") or raw.get("batches") or raw.get("prices"):
            raise Reject("施工单只记录现场任务，不能覆盖整单")
        job=site_order(src,raw["points"])
        if "schedule" in raw:
            from tender import schedule,unchanged
            job["schedule"]=schedule(raw["schedule"])
            unchanged(job,job)
        return job
    if src.get("mode")=="press":
        if raw.get("points") or raw.get("services"):
            raise Reject("独立印单不能直接覆盖活动")
        return check_batches(print_order(src.get("title"),src.get("client",""),src.get("day","")),raw,True)
    info = check_info(src)
    job = dict(info=info, points=[], prices={}, services=[])
    ids=set()
    if not 1 <= len(raw["points"]) <= 300:
        raise Reject("项目需保留 1 至 300 个点位")
    for p in raw["points"]:
        kind = p["kind"]
        code = p["id"]
        if kind not in TYPES or not re.fullmatch(TYPES[kind][0]+r"[0-9]{2,4}",code) or code in ids:
            raise Reject("点位编号重复或无效")
        ids.add(code)
        q = dict(kind=kind, id=code, name=clean(p.get("name"), "点位名", 24),
                 team=clean(p.get("team"), "施工小组", 18), note=clean(p.get("note",""), "安装备注",120,False),
                 ref=file_id(p.get("ref","")))
        for k in ("x","y","w","d","h"):
            q[k] = integer(p.get(k), code+" 坐标或规格 mm", 0 if k in ("x","y") else 30, 60000 if k in ("x","y") else 12000)
        if TYPES[kind][5]:
            q["art"] = artwork(p["art"])
            if kind in ("wall","sign","board") and (q["art"]["w"] != q["w"] or q["art"]["h"] != q["h"]):
                raise Reject(f"{code} 画面须匹配展架宽高，请在点位中调整尺寸")
            if kind == "desk" and (q["art"]["w"] > q["w"] or q["art"]["h"] > q["h"]):
                raise Reject(f"{code} 签到贴面比台体大，请修改贴面或台体")
            if kind == "booth" and q["art"]["w"] > q["w"]:
                raise Reject(f"{code} 台卡宽度超过桌宽")
        conflict = collision(info,q,job["points"])
        if conflict:
            raise Reject(f"{code} 与{conflict}冲突，未保存，请挪开后重试")
        job["points"].append(q)
    for k,base in RATES.items():
        job["prices"][k] = rate_check(raw["prices"][k],base)
    custom=raw.get("overrides",{})
    if not isinstance(custom,dict):
        raise Reject("请核对单项计价")
    for p in job["points"]:
        for suffix in (("","-P") if p.get("art") else ("",)):
            key=p["id"]+suffix
            if key not in custom:
                continue
            item=custom[key]
            supply=item.get("supply","")
            if supply not in ("","客户自备","场地提供"):
                raise Reject("请明确物料来源")
            custom_rate=rate_check(item,RATES[p["kind"]+suffix])
            if supply:
                custom_rate.update(price="0",tax="0",supply=supply)
            job.setdefault("overrides",{})[key]=custom_rate
    if len(raw["services"])>50:
        raise Reject("额外服务最多 50 项")
    for s in raw["services"]:
        if not re.fullmatch(r"X[0-9]{2,4}",s["id"]) or s["id"] in ids:
            raise Reject("请核对服务编号")
        ids.add(s["id"])
        job["services"].append(dict(rate_check(s),id=s["id"],qty=integer(s["qty"], "服务数量",1,10000)))
    if info["concept"] in ("a.png","b.png"):
        origin = ROOT_CASES[info["mode"]]
        keys=("title","venue","color","width","depth","count","aisle","zones","photo","plan","concept")
        if any(info[k] != origin[k] for k in keys) or \
                any(p["art"]["source"] for p in job["points"] if "art" in p) or \
                [(p["id"],p["x"],p["y"],p["w"],p["h"],p["d"],p.get("art")) for p in job["points"]] != \
                [(p["id"],p["x"],p["y"],p["w"],p["h"],p["d"],p.get("art")) for p in layout(origin)]:
            info["concept"] = ""
    return check_batches(job,raw)


def calculate(row, width, height, qty, sessions):
    factor = Decimal(qty) * sessions
    if row["unit"] == "㎡":
        factor *= Decimal(width) * height / 1000000
    elif row["unit"] == "米":
        factor *= Decimal(width) / 1000
    gross_or_net = cents(factor * Decimal(row["price"]))
    rate = Decimal(row["tax"])
    inc = row["mode"] == "含税"
    vat = cents(gross_or_net * rate / (100+rate if inc else 100))
    gross = gross_or_net if inc else gross_or_net + vat
    if gross > LIMIT:
        raise Reject("行金额过大，请核对规格、单价和数量")
    return dict(measure=compact(factor), net=str(gross-vat), vat=str(vat), gross=str(gross))


def item_rate(job,p,art=False):
    if p["kind"]=="batch":
        return p["rate"]
    suffix="-P" if art else ""
    return job.get("overrides",{}).get(p["id"]+suffix,job["prices"][p["kind"]+suffix])


def spec_text(rate):
    return (rate["supply"]+" · " if rate.get("supply") else "")+rate["material"]


def print_code(p):
    return p["id"] if p["kind"]=="batch" else p["id"]+"-P"


def print_count(job,p):
    if "art" not in p:
        return 0
    rate=item_rate(job,p,True)
    return 0 if rate.get("supply") else p.get("qty",1)*(1 if rate.get("once") else job["info"]["sessions"])


def bill(job):
    rows = []
    info = job["info"]
    def add(row, sku, code, site, name, width, height, qty=1):
        times=1 if row.get("once") else info["sessions"]
        c = calculate(row,width,height,qty,times)
        rows.append(dict(row,material=spec_text(row),id=code, site=site, spot=name, sku=sku, w=width or "", h=height or "",
                         qty=qty, times=times, **c))
    for p in job["points"]:
        k, code = p["kind"], p["id"]
        if info["mode"]=="site":
            continue
        add(item_rate(job,p),k,code,code,p["name"],p["w"],p["d"] if k == "stage" else p["h"])
        if art := p.get("art"):
            add(item_rate(job,p,True),k+"-P",code+"-P",code,p["name"],art["w"],art["h"])
    if info["mode"]!="press":
        for p in job.get("batches",[]):
            add(p["rate"],"batch-"+p["id"],p["id"],p["id"],p["name"],p["art"]["w"],p["art"]["h"],p["qty"])
    for r in job["services"]:
        if r["unit"] in ("㎡","米"):
            raise Reject("附加服务请用项、车、次等计件单位")
        add(r,r["id"],r["id"],"全场",r["name"],0,0,r["qty"])
    totals = {k: str(cents(sum(Decimal(r[k]) for r in rows))) for k in ("net","vat","gross")}
    gross = Decimal(totals["gross"])
    delta = Decimal(info["budget"])-gross if Decimal(info["budget"]) else None
    return dict(rows=rows, **totals, upper=uppercase(gross), left=str(delta) if delta is not None else None)


def physical(job,p):
    """Only changes affecting execution invalidate a previously reviewed point."""
    i = job["info"]
    k = p["kind"]
    if i["mode"]=="site":
        s=job.get("schedule",{})
        opt=next((r["option"] for r in s.get("rows",[]) if r["id"]==p["id"]),"")
        return fingerprint([i["day"],i["time"],i["venue"],{key:v for key,v in p.items() if key!="team"},opt])
    sig = [i[v] for v in ("venue","width","depth","plan","day","time","sessions")]
    installed={key:v for key,v in p.items() if key not in ("team","note","art")}
    if p.get("art"):
        installed["art"]={k:v for k,v in p["art"].items() if k not in ("file","minPpi","ppiNote")}
    sig += [installed,p["note"],spec_text(item_rate(job,p))]
    if p.get("art"):
        sig += [spec_text(item_rate(job,p,True))]
        if not p["art"]["source"]:
            sig += [i["title"],i["color"]]
    return fingerprint(sig)


def artwork_key(job,p):
    if not p.get("art"):
        return ""
    a = p["art"]
    i = job["info"]
    visual=([a[k] for k in ("source","w","h","b")] if a["source"] else
            [a[k] for k in ("w","h","b","text","arrow")]+[i["color"],i["title"]])
    return fingerprint([p["id"],visual,spec_text(item_rate(job,p,True))])


def receipt_key(job,p):
    return fingerprint([job["info"][k] for k in ("day","venue","time")]+
                       [p["target"],p["name"],artwork_key(job,p)])


def detach_old_references(before,job):
    """A previous on-site reference must not override a new sign or venue."""
    refs={p["id"]:p for p in before["points"] if p.get("ref")}
    cleared=[]
    new_site=any(before["info"][k]!=job["info"][k] for k in ("venue","plan"))
    for p in job["points"]:
        prev=refs.get(p["id"])
        if not prev or p["ref"]!=prev["ref"]:
            continue
        keys=("location","name","expected") if job["info"]["mode"]=="site" else ("w","h","d")
        if new_site or artwork_key(before,prev)!=artwork_key(job,p) or any(
                prev[k]!=p[k] for k in keys):
            p["ref"]=""
            cleared.append(p["id"])
    return cleared


def changes(before,after):
    old = {p["id"]:p for p in before["points"]} if before else {}
    new = {p["id"]:p for p in after["points"]}
    changed = [k for k,p in new.items() if k in old and physical(before,old[k]) != physical(after,p)]
    prior={print_code(p):p for p in list(old.values())+(before or {}).get("batches",[]) if print_count(before,p)}
    current={print_code(p):p for p in list(new.values())+after.get("batches",[]) if print_count(after,p)}
    prints = [k for k,p in current.items() if k not in prior or artwork_key(before,prior[k]) != artwork_key(after,p)
              or print_count(after,p)>print_count(before,prior[k])]
    reduced = [k for k,p in current.items() if k in prior and k not in prints and print_count(after,p)<print_count(before,prior[k])]
    gone = [k for k in old if k not in new]
    stop = [k for k in prior if k not in current]
    batches={p["id"]:p for p in (before or {}).get("batches",[])}
    reuse=[p["id"] for p in after.get("batches",[]) if p["id"] in batches and
           receipt_key(before,batches[p["id"]])==receipt_key(after,p)]
    return dict(changed=changed, added=[k for k in new if k not in old], removed=gone,
                keep=[k for k in new if k in old and k not in changed], prints=prints,
                stop=stop,reduced=reduced,keepReceipts=reuse,
                diff=str(Decimal(bill(after)["gross"]) - (Decimal(bill(before)["gross"]) if before else 0)))


def count_of(job):
    kind = "booth" if job["info"]["mode"]=="market" else "chair"
    return sum(p["kind"]==kind for p in job["points"])


def warnings(job,live=None):
    info, points = job["info"], job["points"]
    if info["mode"]=="site":
        errors=[] if info["day"] else ["请选择施工单的活动日期，防止班组走错场次"]
        if job.get("schedule") and not job["schedule"]["archive"]:
            from tender import audit
            a=audit(job)
            errors+=a["pending"]+a["checks"]+a["costFlags"]
        return errors
    if info["mode"]=="press":
        if not job.get("batches") and not (live or {}).get("batches"):
            return ["请导入尺寸表和对应稿件"]
        return [p["id"]+" 缺少已定稿的文件" for p in job["batches"] if not p["art"]["source"]]
    out = []
    for p in job.get("batches",[]):
        if not p["art"]["source"] and print_count(job,p):
            out.append(f"{p['id']} 只有占位示意，请上传实际定稿再生产")
    if count_of(job) != info["count"]:
        out.append(f"实际排布 {count_of(job)}，需求为 {info['count']}，请重新排布或核实人数")
    if not info["venue"] or not info["day"] or not info["time"]:
        out.append("请补全场地、日期和开场时间")
    b = bill(job)
    if b["left"] is not None and Decimal(b["left"])<0:
        out.append("超出含税预算 ¥"+fmt(-Decimal(b["left"]))+"，请调整方案或更新客户确认的预算")
    return out


def reminders(job):
    """Choices to verify with a client, not mandatory purchases."""
    info=job["info"]
    items=[]
    if info["mode"]=="site":
        missing=sum(not p["ref"] for p in job["points"])
        if missing:
            items.append(f"{missing} 处未附参考图，只能按文字要求和现场照片人工复核。")
        return items
    if info["mode"]=="press":
        if not job.get("batches"):
            items.append("当前印单无印件。若确认撤单，请将停印通知交给印厂核实已印数。")
        return items
    kinds={p["kind"] for p in job["points"]}
    if "wall" not in kinds:
        items.append("未安排主题背景，请确认现场不需要，或由场地方另行安排。")
    if "sign" not in kinds:
        items.append("未列入口导视，请核实识别和引导安排。")
    if re.search("拍照|合影|传播|打卡",info.get("goal","")):
        items.append("请检查合影取景和等候区，确认排队不会占用通道。")
    if re.search("屏幕|舞台|后排|投影",info.get("goal","")):
        items.append("从后排和柱后实际试坐，核实看屏、听音和用电。")
    if re.search("试吃|成交|销售|选购",info.get("goal","")):
        items.append("确认摊位停留区、补货路线和有用电需求的展台。")
    return items


def explain(job,custom=True):
    i = job["info"]
    if i["mode"]=="site":
        return "按安装位置和要求派工。现场负责人复核后计入已验收。"
    if i["mode"]=="press":
        return "独立印单按原编号交付，不涉及活动点位和报价。"
    if custom and i.get("statement"):
        return i["statement"]
    n = count_of(job)
    market = i["mode"] == "market"
    types={p["kind"] for p in job["points"]}
    welcome="从入口签到后" if "desk" in types else "从入口"
    arrangement = (f"市集设 {n} 个摊位，来宾{welcome}沿主通道分流选物。"+("主题背板前留出合影区。" if "wall" in types else "")
                   if market else f"场内设 {n} 个座位，来宾{welcome}沿中轴分区入座。"+("观众面向主舞台。" if "stage" in types else ""))
    focus=i.get("goal","").rstrip("。， ")
    purpose=(("面向"+i["audience"]+"，" if i.get("audience") else "")+"本次希望"+focus+"。") if focus else ""
    return (purpose+arrangement+f" 主通道留宽 {i['aisle']/1000:g} 米。"+
            (f"场内标有 {len(i['zones'])} 处禁摆区。" if i["zones"] else "")+
            ("进场先复尺，再按编号安装，最后从入口检查导向与视线。" if not purpose else ""))


def parse_brief(raw,current=None,detail=False):
    """Extract explicitly expressed facts only. The original request stays editable."""
    text = unicodedata.normalize("NFKC", clean(raw, "客户需求",800))
    facts={}
    questions=[]
    normalized = text.replace("两","二")
    def cn(n):
        units="零一二三四五六七八九"
        if not any(c in n for c in "十百千万"):
            return "".join(str(units.index(c)) for c in n)
        total=section=digit=0
        for ch in n:
            if ch in units:
                digit=units.index(ch)
            elif ch=="万":
                total+=(section+digit or 1)*10000
                section=digit=0
            else:
                section+=(digit or 1)*{"十":10,"百":100,"千":1000}[ch]
                digit=0
        return str(total+section+digit)
    normalized = re.sub(r"(?<![0-9.])([零一二三四五六七八九十百千万]+)(?=\s*(?:个|张|人|位|把|席|摊|米|场|元|块|点))",
                        lambda m:cn(m.group()),normalized)
    normalized=re.sub(r"((?:预算|上限|限价)[^\d零一二三四五六七八九十百千万]{0,7})([零一二三四五六七八九十百千万]+)(?=[,元。; ]|$)",lambda m:m[1]+cn(m[2]),normalized)
    if re.search(r"市集|集市|摊位|摆摊|展销|展位|\d+\s*个?摊", normalized):
        facts["mode"]="market"
    elif re.search("发布会|论坛|讲座|年会|路演|分享会|会议|开幕式|闭幕式|启动仪式|颁奖|大会|座位|座席|席位|把椅子",text) or re.search(r"\d+\s*(人(?!天|日|次|工)|席|位观众|位来宾)",normalized):
        facts["mode"]="forum"
    for key,pat in (("title",r"[《「“](.{1,32}?)[》」”]"),("venue",r"(?:场地|地点|地址)\s*[:是为]\s*([^,。;，]{1,50})"),
                    ("audience",r"(?:目标来宾|受众|面向人群|主要来宾|目标人群)\s*[:是为]\s*([^,。;，]{1,24})(?=[,。;，]|$)"),
                    ("goal",r"(?:活动目的|目标|希望来宾)\s*[:是为]\s*([^,。;，]{1,40})(?=[,。;，]|$)"),
                    ("client",r"(?:客户|主办方)\s*[:是为]\s*([^,。;，]{1,36})")):
        if m:=re.search(pat,text):
            facts[key]=m.group(1).strip()
    if "venue" in facts and re.match(r"(净区|尺寸|宽|\d+(?:\.\d+)?\s*(米|[m×x*X]))",facts["venue"]):
        facts.pop("venue")
    # Do not confuse a sign's production size, audience count or labour with the net floor area.
    dims=r"(\d+(?:\.\d+)?)\s*(毫米|厘米|米|mm|cm|m)?\s*(?:[x×*乘]|[, ]?\s*(?:进深|深|长))\s*(\d+(?:\.\d+)?)\s*(毫米|厘米|米|mm|cm|m|(?=$|,|。|;))"
    explicit,possibly=[],[]
    units={"米":1000,"m":1000,"毫米":1,"mm":1,"厘米":10,"cm":10,"":1000}
    for m in re.finditer(dims,normalized.lower()):
        lead=re.split(r"[,。;]",normalized[:m.start()])[-1][-20:]
        u,v=m[2] or m[4],m[4] or m[2] or ""
        if re.search(r"稿件|画面|背板|台卡|导视|舞台|海报|屏幕|门头|展板|摊位尺寸",lead) and not re.search(r"净区|场地",lead):
            continue
        if len(m[1])>12 or len(m[3])>12:
            continue
        w,d=round(Decimal(m[1])*units[u]),round(Decimal(m[3])*units[v])
        if re.search(r"场地|净区|展厅|可用|会场|净宽",lead):
            explicit.append((w,d))
        elif (m[2] or m[4]) and min(w,d)>=8000:
            possibly.append((w,d))
    choices=set(explicit+possibly)
    if len(choices)==1:
        w,d=choices.pop()
        if 8000<=min(w,d) and max(w,d)<=60000:
            facts.update(width=w,depth=d)
        else:
            questions.append("这组尺寸超出当前 8 至 60 米矩形净区范围，请核实单位与可用区域。")
    elif choices:
        questions.append("发现多组可能的场地尺寸，请选定一处净区后手动填写。")
    pattern = r"(\d+)\s*(?:个|处|张)?(?:摊位|摊|展位|展台)" if facts.get("mode")=="market" else r"(\d+)\s*(?:位观众|位来宾|位嘉宾|人(?!天|日|次|工)|席|(?:个)?(?:座位|座席|席位)|张椅子|把椅子|个摊位|摊)"
    totals=set()
    for found in re.finditer(pattern,normalized):
        delta=re.search(r"(增加|新增|再加|加|减少|去掉|取消|减)\s*$",normalized[:found.start()])
        n=int(found[1])
        if delta:
            base=facts.get("count",current)
            if not base:
                questions.append("只看到增减数量，请先给当前基数或最终总数。")
                continue
            n=integer(base,"当前规模",1,240)+(n if delta[1] in ("增加","新增","再加","加") else -n)
        else:
            totals.add(n)
        facts["count"]=n
    if len(totals)>1:
        facts.pop("count",None)
        questions.append("原话出现多个人数或摊位总数，请核实本次实际要排多少。")
    # Pasted government notices can split a single price across styled spans.
    # Never silently turn "200 00 元" into a 200 yuan cap.
    budgets=set()
    split_money=r"((?:限价|预算|不超过|控制在)[^\d,。;]{0,12})(\d{1,4}(?:\s+\d{1,3})+)(?=\s*元)"
    def join_money(m):
        digits=re.sub(r"\s+","",m[2])
        questions.append("原文金额中间有空格，暂按 "+digits+" 元读取，请对照原件确认。")
        return m[1]+digits
    normalized=re.sub(split_money,join_money,normalized)
    for m in re.finditer(r"(预算|控制在|不超过|不超|限价|含税总价)[^\d,。;]{0,9}(\d+(?:,\d{3})*(?:\.\d+)?)\s*(万|千|[kK])?",normalized):
        if re.match(r"(?:人|米|个|张|席|摊|位|场)",normalized[m.end():]):
            continue
        if m[1] in ("不超","不超过","控制在") and not m[3] and not re.match(r"(?:元|块)",normalized[m.end():]):
            continue
        budgets.add(compact(Decimal(m[2].replace(",",""))*({"万":10000,"千":1000,"k":1000,"K":1000}.get(m[3],1))))
    if len(budgets)>1 or re.search(r"(?:预算|限价|上限)[^,。;]{0,10}(?:[万千百][一二三四五六七八九]|[万千][0-9]+)(?=[元块,。; ]|$)",text):
        questions.append("预算有不同说法或口语省略，请确认含税上限的完整数字。")
    elif budgets:
        facts["budget"]=budgets.pop()
    if m:=re.search(r"(\d{4})[-年/.](\d{1,2})[-月/.](\d{1,2})",text):
        facts["day"]=f"{m[1]}-{int(m[2]):02d}-{int(m[3]):02d}"
    elif m:=re.search(r"(?<!\d)(\d{1,2})月(\d{1,2})(?:日|号)",text):
        today=dt.date.today()
        month,day=int(m[1]),int(m[2])
        year=today.year+int((month,day)<(today.month,today.day))
        facts["day"]=f"{year}-{month:02d}-{day:02d}"
    elif m:=re.search(r"(下下|下|本|这)(?:周|星期)([一二三四五六日天])",text):
        today=dt.date.today()
        days=(14 if m[1]=="下下" else 7 if m[1]=="下" else 0)
        weekday="一二三四五六日".index(m[2].replace("天","日"))
        facts["day"]=(today+dt.timedelta(days=days+weekday-today.weekday())).isoformat()
    elif m:=re.search(r"(明天|后天|今天)",text):
        facts["day"]=(dt.date.today()+dt.timedelta(days={"明天":1,"后天":2,"今天":0}[m[1]])).isoformat()
    clocks=list(re.finditer(r"(上午|中午|下午|晚上|晚)?\s*(\d{1,2})(?::(\d{2})|点(半|\d{1,2})?)",normalized))
    opening=[clock for clock in clocks if re.search(r"(?:开场|开始|开幕|开门)(?:时间)?\s*[:为]?\s*$",normalized[:clock.start()])
             or re.match(r"\s*(?:正式)?(?:开场|开始|开幕|开门)",normalized[clock.end():])]
    if not opening and len(clocks)==1:
        clock=clocks[0]
        part=normalized[max(0,clock.start()-6):clock.end()+6]
        if not re.search("进场|撤场|结束|搭建|签到|装卸",part):
            opening=clocks
    if len(opening)==1:
        m=opening[0]
        h=int(m[2])
        if m[1] in ("下午","晚","晚上") and h<12:
            h+=12
        minute="30" if m[4]=="半" else (m[3] or m[4] or "00")
        facts["time"]=f"{h:02d}:{int(minute):02d}"
    if m:=re.search(r"(?:中轴|通道|走道)[^\d]{0,6}(\d+(?:\.\d+)?)\s*(?:米|m)",normalized):
        facts["aisle"]=round(float(m[1])*1000)
    if m:=re.search(r"(\d+)\s*场(?:次|活动|$|,|。|;)",normalized):
        facts["sessions"]=int(m[1])
    dates=re.findall(r"(?:\d{4}[-年/.]\d{1,2}[-月/.]\d{1,2}|\d{1,2}月\d{1,2}[日号]|(?:下下|下|本|这)(?:周|星期)[一二三四五六日天]|今天|明天|后天)",text)
    if len(set(dates))>1:
        facts.pop("day",None)
        questions.append("有多个日期，请确认开场日，进场和撤场在交底中另填。")
    if "day" in facts:
        try:
            dt.date.fromisoformat(facts["day"])
        except ValueError:
            facts.pop("day")
            questions.append("活动日期无效，请核实月份和日期。")
    if len(clocks)>1 and not facts.get("time"):
        questions.append("时间有多个，请注明正式开场时间。")
    if re.search("报价截止|最终报价|公告截止|公告日期|投标截止|开标时间",text) and not re.search("开场时间|活动日期|活动时间",text):
        facts.pop("time",None)
        facts.pop("day",None)
        questions.append("公告或报价时间不作为开场时间，请向客户确认活动日。")
    return dict(facts=facts,questions=questions) if detail else facts




def revise(job, info, force=False):
    """Keep custom materials and point names. Repack only when geometry or capacity changes."""
    new=copy.deepcopy(job)
    before=job["info"]
    new["info"]=i=check_info(info)
    original={p["id"]:p for p in new["points"]}
    geom=("width","depth","zones","aisle","mode")
    mode_changed=i["mode"]!=before["mode"]
    fixed=all(before[k]==i[k] for k in geom)
    kind="booth" if i["mode"]=="market" else "chair"
    if force or not fixed or i["count"]!=count_of(job):
        planned=layout(i)
        # The business key is the physical ID, never a sequential row number.
        # E.g. B02 was withdrawn, so increasing to 12 must not discard B12's artwork.
        retained=[p for p in original.values() if p["kind"]==kind][:i["count"]]
        nonseats=[p for p in original.values() if p["kind"] not in ("booth","chair")
                  and not (mode_changed and p["kind"]=="stage")]
        if not fixed or force:
            presets={p["id"]:p for p in planned if p["kind"]!=kind}
            if mode_changed and i["mode"]=="forum" and not any(p["kind"]=="stage" for p in nonseats):
                nonseats.append(presets["S01"])
            for p in nonseats:
                if pos:=presets.get(p["id"]):
                    p.update(x=pos["x"],y=pos["y"])
        slots=[p for p in planned if p["kind"]==kind]
        packed=list(nonseats)
        next_number=max((int(p["id"][1:]) for p in retained),default=0)+1
        # Keep the exact location on a count-only change. Use the next legal
        # standard position for extra seats, including holes in a partly filled row.
        if fixed and not force:
            packed.extend(retained)
            retained=[]
        needed=i["count"]-sum(p["kind"]==kind for p in packed)
        for index in range(needed):
            if index<len(retained):
                p=retained[index]
            else:
                p=point(kind,next_number,0,0,i["title"])
                next_number+=1
            for where in slots:
                p.update(x=where["x"],y=where["y"])
                if not collision(i,p,packed):
                    packed.append(p)
                    slots.remove(where)
                    break
            else:
                if index<len(retained):
                    raise Reject(f"{p['id']} 按定制规格无法重新放置，请调整尺寸或禁摆区")
                extra=free_point(dict(info=i,points=packed),kind)
                p.update(x=extra["x"],y=extra["y"])
                packed.append(p)
        # Preserve the ordering of IDs across releases, even for additions
        # interspersed with the desks and signs.
        position={key:n for n,key in enumerate(original)}
        new["points"]=sorted(packed,key=lambda p:position.get(p["id"],len(original)))
    for p in new["points"]:
        if p["kind"]=="wall" and p["art"]["text"]==before["title"] and not p["art"]["source"]:
            p["art"]["text"]=i["title"]
    return check_job(new)



def budget_options(job):
    """Alternatives are quotes under explicit conditions. Never change an order here."""
    options=[]
    i=job["info"]
    base=Decimal(bill(job)["gross"])
    cap=Decimal(i["budget"])
    def offer(title,note,candidate):
        candidate=check_job(candidate)
        amount=Decimal(bill(candidate)["gross"])
        if amount<base:
            options.append(dict(title=title,note=note,job=candidate,gross=str(amount),
                                saved=str(base-amount),left=str(cap-amount) if cap else None))
    transport=next((s for s in job["services"] if s["name"]=="往返运输" and Decimal(s["price"])>0),None)
    if transport:
        j=copy.deepcopy(job)
        for row in j["services"]:
            if row["id"]==transport["id"]:
                row.update(price="0",material="客户自理，报价不含运费")
        offer("保留规模，客户安排运输","客户自付运费另计。仅当客户确认车辆、装卸与到场时间时采用。清单保留运输项，标明客户自理。",j)
    if i["sessions"]>1:
        j=copy.deepcopy(job)
        for k,r in [*j["prices"].items(),*j.get("overrides",{}).items()]:
            if k.endswith("-P"):
                r["once"]=True
        offer("相同画面跨场复用","适用于不同时间、同一套视觉物料可完好周转的场次。请预留拆装和转场时间。",j)
    if cap and base>cap:
        kind="booth" if i["mode"]=="market" else "chair"
        unit="个摊位" if kind=="booth" else "席"
        codes=[p["id"] for p in job["points"] if p["kind"]==kind]
        costs={}
        for row in bill(job)["rows"]:
            costs[row["site"]]=costs.get(row["site"],Decimal(0))+Decimal(row["gross"])
        amount=base
        deleted=set()
        for code in reversed(codes[1:]):
            amount-=costs[code]
            deleted.add(code)
            if amount<=cap:
                j=copy.deepcopy(job)
                j["points"]=[p for p in j["points"] if p["id"] not in deleted]
                j["info"]["count"]=len(codes)-len(deleted)
                offer(f"减少到 {j['info']['count']} {unit}",f"按倒序撤下 {len(deleted)} 处及其关联物料。只在客户同意改规模后使用，已下单的部分需另核退改成本。",j)
                break
    return options

