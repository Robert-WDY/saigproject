"""Imported, unflattened procurement schedules. All source money stays separate from the team's own bid."""
import re,hashlib,json,unicodedata,io
from decimal import Decimal as D
from html.parser import HTMLParser
from studio import clean,number,compact,cents,fmt,Reject,site_order,parse_brief,uppercase

class Tables(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables=[]; self.grid=[]; self.row=None; self.cell=None; self.body=[]
    def handle_starttag(self,t,a):
        if t=="table":self.tables.append([])
        if t=="tr":self.row=[]
        if t in ("td","th"):self.cell=[]
    def handle_data(self,s):
        if self.cell is not None:self.cell.append(s)
        if s.strip() and len(s)<400:self.body.append(s.strip())
    def handle_endtag(self,t):
        if t in ("td","th") and self.cell is not None and self.row is not None:
            self.row.append(" ".join(" ".join(self.cell).split()));self.cell=None
        if t=="tr" and self.row:
            if self.tables:self.tables[-1].append(self.row)
            self.grid.append(self.row);self.row=None

cols={"name":["名称","物料","品名","采购内容","项目名称","物料名称","项目名称/服务内容","项目区域"],"unit":["单位","计量单位"],
"spec":["规格","技术参数要求","尺寸","技术参数","规格尺寸","规格型号","项目要求/服务需求","具体服务"],"remark":["备注"],"material":["材质","材质\\型号","材质/型号"],
"qty":["数量","采购数量","工程量"],"rate":["预算单价","预算单价(元)","控制单价/元","单价","单价(元)"],
"amount":["预算合计","预算合计(元)","控制总价/元","分项报价","合计","小计","总价","金额","总价(元)"],
"id":["编号","物料编号","序号","点位编号"]}
def normalize(v):
    return re.sub(r"\s","",unicodedata.normalize("NFKC",str(v)))
def num(v,field):
    v=normalize(v).replace("¥","").removesuffix("元")
    return compact(number(v,field,0,999999999999,4 if field=="数量" else 2)) if v else ""
def parse(grid=None,source=b""):
    if source:
        if len(source)>6000000:raise Reject("网页文件限 6 MB，建议只保留采购表")
        parser=Tables()
        try: raw=source.decode("utf-8-sig")
        except UnicodeDecodeError:raw=source.decode("gb18030")
        parser.feed(raw)
        grid=parser.grid
        # Some announcements append blank vendor response forms to a filled schedule.
        if len(parser.tables)>1:
            usable=[]
            for table in parser.tables:
                for pos,row in enumerate(table):
                    h=[normalize(v) for v in row]
                    at=next((i for i,v in enumerate(h) if v in cols["qty"]),None)
                    if at is None or not any(v in cols["name"] for v in h):continue
                    if any(len(v)>at and normalize(v[at]) and not v[0].startswith(("说明","合计","总计","备注")) for v in table[pos+1:]):
                        usable.append(table)
                    break
            if len(usable)==1 and any("控制总价" in normalize(v) for row in usable[0] for v in row):
                grid=usable[0]
            elif len(usable)>1 and not all(any(row and row[0]=="技术参数要求" for row in t) for t in usable):raise Reject("网页有多张已填清单，请分别保存后导入，避免混算")
    if not isinstance(grid,list) or len(grid)>4000:raise Reject("请保留一张采购清单")
    digest=hashlib.sha256(source or json.dumps(grid,ensure_ascii=False).encode()).hexdigest()
    idx={};rows=[]; meta={};seen=set()
    for n,raw in enumerate(grid,1):
        if not isinstance(raw,list):raise Reject("请检查清单格式")
        r=[str(v or "").strip() if v!=0 else "0" for v in raw]
        if not any(r):continue
        if len(r)>150:raise Reject("采购表列数过多")
        if len(r)>1 and r[0] in ("采购预算","成交金额","踏勘地点","项目编号","项目名称","是否需要踏勘","公告截止日期","踏勘联系时间","送货/施工/服务期限"):
            meta[r[0]]=r[1][:120]
            if len(r)>3 and r[2]=="成交金额":meta["成交金额"]=r[3][:50]
            continue
        if r[0]=="技术参数要求" and len(r)>=2 and rows:
            rows[-1]["spec"]=r[1];continue
        h=[normalize(v) for v in r]
        headers={k:h.index(s) for k,labels in cols.items() for s in labels if s in h}
        if "name" in headers and "qty" in headers:
            for k in cols:
                if sum(x in cols[k] for x in h)>1:raise Reject(f"第 {n} 行有多列可能是{cols[k][0]}，请只保留一种口径")
            idx=headers;continue
        if not idx:continue
        def val(k):
            j=idx.get(k,len(r))
            return r[j] if j<len(r) else ""
        if r[0].startswith(("合计","总计","人民币大写","说明","注：","备注：")):
            if val("amount"):meta["合计"]=val("amount")
            elif hit:=re.search(r"(?:小写:?)?¥([\d,.]+)元",normalize("".join(r))):meta["合计"]=hit[1]
            continue
        if len(r)<=2 and r[0] in ("参考品牌及型号","服务要求","售后服务"):continue
        if not val("name") or not val("qty"):
            if len(r)==1 and "采购清单" in r[0]:continue
            raise Reject(f"表内第 {n} 行缺少名称或数量，请移除无关行或补齐后再导入")
        key=val("id") or f"Q{len(rows)+1:02d}"
        if key in seen:raise Reject("重复编号 "+key)
        seen.add(key)
        spec=val("spec")
        unit=val("unit")
        if not unit and normalize(spec) in ("m2","㎡","m","米","平方","平方米"):
            unit="㎡" if normalize(spec) in ("m2","平方","平方米") else "米"
            spec=""
        rows.append(dict(id=key,name=val("name"),qty=num(val("qty"),"数量"),unit=unit,spec=spec,material=val("material"),remark=val("remark"),
                         rate=num(val("rate"),"预算单价"),amount=num(val("amount"),"分项金额"),line=str(n)))
    if not rows or len(rows)>300:raise Reject("需有名称、数量两列，支持 1 至 300 项。请检查表头或下载模板。")
    terms=["原表单价为控制单价"] if any("控制单价" in normalize(v) for row in grid for v in row) else []
    for label in ("踏勘联系时间","送货/施工/服务期限"):
        if meta.get(label):terms.append(label+" "+meta[label])
    if source:
        body="".join(parser.body)
        for bit in parser.body:
            if len(bit)<=32 and bit.endswith(("比选单","采购需求表","询价单")):meta.setdefault("项目名称",bit)
        if hit:=re.search(r"(?:项目预算为|预算金额为|最高限价为)[:：￥¥]*([\d,.]+)(万?)元",body):
            meta.setdefault("采购预算",compact(D(hit[1].replace(",",""))*(10000 if hit[2] else 1)))
        if hit:=re.search(r"(?:递交要求|递交截止时间).{0,22}?(\d{4}年\d{1,2}月\d{1,2}日\d\d?:\d\d)",body):
            meta.setdefault("公告截止日期",hit[1])
        for rule in (r"[^。.\d]{1,8}服务期\d+天[^。]{0,48}",r"工期[：:][^。]{1,72}",r"以上报价包含[^。]{1,65}",r"付款方式[：:][^。]{1,85}"):
            if hit:=re.search(rule,body):terms.append(hit[0])
        for rule in (r"工期要求\d+日历天",r"承包方[^。，]{0,24}，还应承担[^。]{1,55}",r"报价文件密封[^。]{0,52}",r"经[^。，]{0,10}验收合格后，[^。，]{1,36}结清价款",r"宣传画面需双面印刷[^。；]{0,60}",r"LED灯带安装在[^。；]{1,60}"):
            if hit:=re.search(rule,body):terms.append(hit[0])
        if hit:=re.search(r"最终报价时间[^0-9]{0,20}(\d{4}年\d+月\d+日(?:上午|下午)?\d+:\d+)",body):meta.setdefault("公告截止日期",hit[1])
        if hit:=re.search(r"服务及施工地点([\u4e00-\u9fa5]{2,28}?)(?=[一二三四五六七八九十]、)",body):meta.setdefault("踏勘地点",hit[1])
    if source and "采购预算" not in meta:
        raw=" ".join(parser.body)
        cap=re.search(r"(?:最高限价|采购预算)\s*(?:不超过)?\s*[￥¥]?([\d,. ]+)\s*元",raw)
        if cap:meta["采购预算"]=cap[1]
    return {"rows":rows,"terms":"。".join(terms)[:530],"digest":digest,"venue":meta.get("踏勘地点",""),"code":meta.get("项目编号",""),
            "budget":num(meta.get("采购预算",""),"预算"),"total":num(meta.get("成交金额",meta.get("合计","")),"总额"),
            "survey":meta.get("是否需要踏勘")=="是","deadline":meta.get("公告截止日期",""),"title":meta.get("项目名称","")}

def dims(s):
    """Return unambiguous W × H × copies for printed panels, never 3D structures."""
    t=normalize(s).lower().replace("×","*").replace("x","*").replace("＊","*")
    for x,y in [("毫米","mm"),("厘米","cm"),("米","m")]:t=t.replace(x,y)
    out=[]
    for m in re.finditer(r"(?<![\d.*])(\d+(?:\.\d+)?)(mm|cm|m)?(?:\*|-)(\d+(?:\.\d+)?)(mm|cm|m)(?:\*(\d+))?(?![\d.m*])",t):
        if re.search(r"(桁架|管径|方管|型材)$",t[:m.start()]):continue
        factor={"m":1000,"mm":1,"cm":10}
        out.append((D(m[1])*factor[m[2] or m[4]],D(m[3])*factor[m[4]],int(m[5] or 1)))
    return out

def schedule(data):
    out={k:clean(data.get(k,""),label,lim,False) for k,label,lim in [
        ("terms","原文条件摘录",530),("source","采购依据",220),("code","单号",48),("deadline","报价截止",40),("digest","文件摘要",64),
        ("settle","结算与撤场",160),("surveyNote","踏勘记录",180),("power","电源与走线",100),("wind","户外固定方案",120),
        ("route","动线及障碍",160),("labor","运输与装拆",120),("structure","支撑结构",120),("basis","核价依据",140),
        ("artNote","签样与生产依据",150),("sourceCheck","差额解释",150)]}
    for k in ("archive","survey","outside"):out[k]=data.get(k) is True
    for k in ("budget","total","width","depth","height","door","margin"):
        out[k]=num(data.get(k,""),k)
    if D(out["margin"] or 0)>100:raise Reject("毛利率上限为 100%")
    rows=[]
    for r in data["rows"]:
        p={k:clean(r.get(k,""),k,n,k in ("id","name")) for k,n in [("id",24),("name",55),("spec",270),("material",60),("remark",160),("unit",12),("line",8),("resolved",150),("option",72)]}
        for k in ("qty","amount","rate","offer","cost","tax"):p[k]=num(r.get(k,""),"数量" if k=="qty" else k)
        if D(p["qty"] or 0)<=0:raise Reject(p["id"]+" 数量须大于零")
        if D(p["tax"] or 0)>100:raise Reject("请核对税率")
        from studio import file_id
        p["sheet"]=file_id(r.get("sheet",""))
        p["linked"]=file_id(r.get("linked",""))
        p["quality"]=clean(r.get("quality",""),"检查结果",120,False)
        rows.append(p)
    if not 1<=len(rows)<=300:raise Reject("需有 1 至 300 项")
    out["rows"]=rows
    return out

def build(info,data):
    a=schedule(data)
    if any(r["sheet"] or r["linked"] or r["quality"] for r in a["rows"]):raise Reject("新单请在建单后上传图稿")
    points=[]
    for r in a["rows"]:
        txt=" ".join([r["qty"]+r["unit"],r["material"],r["spec"]]).strip()
        points.append(dict(id=r["id"],name=r["name"][:24],location="待现场分区",team="待分工",note=txt[:116]+("…" if len(txt)>116 else "")))
    job=site_order(info,points);job["schedule"]=a
    return job

def unchanged(old,new):
    a,b=old.get("schedule"),new.get("schedule")
    if not a and not b:return
    def frozen(s):
        return [s.get("terms",""),s["digest"],s["source"],s["archive"],s["code"],s["deadline"],s["budget"],s["total"],
                [[r.get(k,"") for k in ("id","name","qty","spec","material","unit","amount","rate","line","remark")]for r in s["rows"]]]
    if not a or not b or frozen(a)!=frozen(b) or [p["id"] for p in new["points"]]!=[r["id"]for r in b["rows"]]:
        raise Reject("原始来表编号、项目和原值须保留。新采购版本请另建单。")

def audit(job):
    a=job["schedule"]; rows=a["rows"]; findings=[];checks=[];margins=[]
    flags=[]; pending=[]; missing=[]; art=[]; exposure=[]
    charges=[];gross=[];costs=[];net=[];actions=[]
    text=" ".join(r["name"]+" "+r["material"]+" "+r["spec"] for r in rows)
    for r in rows:
        key=r["id"];name=r["name"];issues=[]
        qty=D(r["qty"]); unit=normalize(r["unit"]); s=r["spec"]
        material=name+" "+s+" "+r["material"]
        printjob=bool(re.search("旗子布|校旗|旗帜|写真|喷绘|画面|展板|宣传|印刷|桁架|横幅|条幅|标识|手册|板材|品鉴券|铜版纸|珠光纸|KT板",normalize(material),re.I)) and not ("固定耗材" in name)
        shapes=dims(s) if printjob or "舞台" in name else []
        if len(shapes)==1 and "左右两侧" in name and shapes[0][2]==1:
            shapes=[(*shapes[0][:2],2)]
        if unit in ("平方","平方米","m2","平米") and shapes:
            calc=sum(x*y*n for x,y,n in shapes)/1000000
            if calc!=qty and r["rate"]:
                exposure.append(dict(id=key,calc=compact(calc),origin=r["qty"],difference=str(cents((qty-calc)*D(r["rate"])))))
            if calc!=qty:issues.append(f"{'按左右各一处，' if '左右两侧' in name else ''}规格展开 {compact(calc)} ㎡，列量 {compact(qty)} ㎡，相差 {compact(abs(qty-calc))} ㎡。请确认计价是否包含损耗或加放")
        if r["rate"] and r["amount"] and cents(D(r["rate"])*qty)!=D(r["amount"]):issues.append("数量乘单价与原表金额不符")
        if r["amount"]:
            amount=D(r["amount"]);charges.append(amount)
            if amount==0 or amount/qty<D("0.05"):issues.append(f"{compact(qty)}{r['unit']}，原表合计 {fmt(amount)} 元。请确认是否打包计费、借用或漏报")
        elif r["rate"]:charges.append(cents(D(r["rate"])*qty))
        if not r["unit"] and not s:issues.append("计量单位和规格均待补")
        if printjob:
            tech=[]
            if "旗" in name:tech.append("确认长宽方向、旗杆侧和缝边")
            if not shapes:tech.append("需分面尺寸和页数")
            if len(shapes)>1:tech.append("拆分不同尺寸和稿件")
            if any(max(x,y)>5000 for x,y,_ in shapes):tech.append("超整张幅面，先确认拼缝与分片")
            if re.search("穿绳|打扣|包边",material):tech.append("包边白边与孔位待签")
            if re.search("雕刻|异形",material):tech.append("刀模与正反面待签")
            if "手册" in material:tech.append("装订与内页另核")
            if qty>1 and unit not in ("平方","平方米","m2","平米"):tech.append("总件数不等于同稿份数")
            one=shapes[0] if len(shapes)==1 else None
            link=next((p for p in job["points"] if p["id"]==key),{})
            attached=bool(r.get("sheet") and r.get("linked") and link.get("ref")==r["linked"])
            if attached and not a["archive"] and "示意" in r["quality"]:checks.append(key+" 示意校样须换为定稿或解除绑定")
            art.append(dict(id=key,name=name,attached=attached,quality=r["quality"] if attached else "",
                            size=[int(x) for x in one[:2]] if one and all(x==int(x) and 30<=x<=100000 for x in one[:2]) else [],
                            shapes=[f"{compact(w)} × {compact(h)} mm × {n}"for w,h,n in shapes],
                            flags=tech or ["核对定稿与印厂要求"]))
        if r["offer"] and r["cost"] and r["tax"]:
            total=cents(qty*D(r["offer"]));sale=cents(total/(1+D(r["tax"])/100))
            cost=cents(qty*D(r["cost"]));gross.append(total);net.append(sale);costs.append(cost)
            if r["rate"] and D(r["offer"])>D(r["rate"]) and "控制单价" in a["terms"]:flags.append(key+" 超过原控制单价")
            if sale<cost:flags.append(key+" 低于成本")
            if sale==0:flags.append(key+" 对客零价，需另核")
            if a["margin"] and sale>0 and (sale-cost)*100<sale*D(a["margin"]):flags.append(key+" 低于毛利线")
            margins.append(dict(id=key,subtotal=str(total),profit=str(sale-cost),margin=str(cents((sale-cost)*100/sale)) if sale else ""))
        else:missing.append(key)
        if issues:
            findings.append(dict(id=key,name=name,issues=issues,resolved=r["resolved"]))
            if not r["resolved"]:pending.append(key+" "+name+" 待澄清")
    if len(charges)==len(rows):
        subtotal=sum(charges)
        if a["total"] and D(a["total"])!=subtotal and not a["sourceCheck"]:pending.append("公布合计与逐行合计不符，核对税点与缺项")
        if a["budget"] and subtotal>D(a["budget"]) and not a["sourceCheck"]:pending.append("来表合计超过公告预算")
    else:subtotal=None
    def need(key,label):
        if not a[key]:checks.append(label)
    for k,t in [("surveyNote","复尺与场地方确认"),("route","通道、柱位与疏散"),("labor","往返运输、安装、拆除和清场责任")]:need(k,t)
    if not all(D(a[k] or 0)>0 for k in ("width","depth")):checks.append("场地净宽和进深未实测")
    if not a["outside"] and not all(D(a[k] or 0)>0 for k in ("height","door")):checks.append("室内净高与最窄进场门宽未实测")
    if a["outside"] or re.search("户外|帐篷|室外",text):need("wind","户外固定、配重与天气预案")
    if art:need("structure","画面对应的支撑、安装面及结构责任")
    if art:need("artNote","逐款签样、色彩、出血与拆分依据")
    if re.search("灯|电源|音响|直播|音箱",text):need("power","电源、容量与走线交底")
    if missing:flags.append(f"{len(missing)} 项未录齐对客价、成本及税率")
    if not a["margin"]:flags.append("未指定公司毛利红线")
    if not a["basis"]:flags.append("未记录成本与价格来源")
    if not missing and a["budget"] and sum(gross)>D(a["budget"]):flags.append("对客报价超过预算")
    for r in rows:
        if r.get("remark"):actions.append(r["id"]+" 号"+r["name"]+"（"+r["qty"]+r["unit"]+"）"+r["remark"])
        if "音响" in r["name"] and D(r["qty"])>1 and "组" in r["spec"]:actions.append(r["id"]+" 核实音响配置是整场合计还是每套配置，避免重复乘套数。")
        if re.search(r"帐篷",r["name"]) and (m:=re.match(r"(\d+(?:\.\d+)?)m[*×](\d+(?:\.\d+)?)m",normalize(r["spec"]))):
            area=D(m[1])*D(m[2])*D(r["qty"])
            actions.append(f"{r['id']} 帐篷投影合计 {compact(area)} ㎡，不含通道、隔离、排队和配重空间。")
            if a["width"] and a["depth"] and area>D(a["width"])*D(a["depth"]):checks.append("帐篷投影已超过场地总面积，请重排或分场")
    where=sum(p["location"]=="待现场分区" or p["team"]=="待分工" for p in job["points"])
    if where:checks.append(str(where)+" 项未分区或未指定负责班组")
    from schedule_art import layout
    arrangement=layout(job)
    if arrangement:
        if a["width"] and float(a["width"])<arrangement["span"]:checks.append("按两翼并排推算，舞台超出场地净宽，请调整并复测")
        if a["depth"] and float(a["depth"])<arrangement["depth"]:checks.append("舞台超出场地净进深")
    return dict(arrangement=arrangement,exposure=exposure,issues=findings,checks=checks,pending=pending,costFlags=flags,art=art,margins=margins,actions=actions,
                sourceSum=str(cents(subtotal)) if subtotal is not None else "",offer=str(sum(gross)) if not missing else "",
                profit=str(sum(net)-sum(costs)) if not missing else "",margin=str(cents((sum(net)-sum(costs))*100/sum(net))) if not missing and sum(net) else "")

def deliver(job,kind,tasks,v,code=""):
    from press import BOLD,REG,INK,GRAY,PDF_LOCK,rect,text,page_bytes,csvfile
    from documents import wrapped,line
    from reportlab.lib.pagesizes import A4
    from xml.sax.saxutils import escape
    s=job.get("schedule",{});i=job["info"]
    t=audit(job) if s else {}
    base=re.sub(r'[/\\:*?"<>|]',"-",i["title"])[:32]+(f"-V{v}" if v else "-草稿")
    if kind=="internal":
        head=["编号","名称","材质","原规格","数量","单位","原单价","原行金额","对客含税单价","未税单位成本","销项税率%","替代方案","澄清依据","原表行","原备注","展开估算㎡","原量减展开金额（原单价）"]
        keys=("id","name","material","spec","qty","unit","rate","amount","offer","cost","tax","option","resolved","line","remark")
        byid={x["id"]:[x["calc"],D(x["difference"])] for x in t["exposure"]}
        return csvfile(head,[[r.get(k,"") for k in keys]+byid.get(r["id"],["",""]) for r in s["rows"]]),"text/csv; charset=utf-8",base+"-仅内部核价.csv"
    if kind=="art":
        rows={r["id"]:r for r in s["rows"]}
        return csvfile(["编号","项目","原数量","原单位","规格与工艺","展开尺寸与组数","核对项目","生产状态"],[
            [r["id"],r["name"],rows[r["id"]]["qty"],rows[r["id"]]["unit"]," ".join([rows[r["id"]][k]for k in ("material","spec")]),
             " / ".join(r["shapes"])," / ".join(r["flags"]),r["quality"]+" · 仅交底，请按定稿逐款签样"]for r in t["art"]]),"text/csv; charset=utf-8",base+"-设计交底.csv"
    if kind=="drawing":
        r=next((r for r in s["rows"] if r["id"]==code),None)
        if not r or not any(x["id"]==code for x in t["art"]):raise Reject("请选需制作的标牌")
        shapes=dims(r["spec"])
        if len(shapes)!=1 or not all(30<=x<=100000 for x in shapes[0][:2]):raise Reject("请先拆分多个尺寸或核对成品尺寸")
        w,h,_=shapes[0];w,h=float(w),float(h);step=min(w,h)*.05
        title=escape(r["name"]);f=min(.26*h,.77*w/max(len(r["name"]),1))
        svg=f"""<svg xmlns="http://www.w3.org/2000/svg" width="{w:g}mm" height="{h:g}mm" viewBox="0 0 {w:g} {h:g}">
<title>{escape(code)} | {title} | 成品尺寸编辑底板，未加出血、未签样</title>
<g id="background"><rect width="{w:g}" height="{h:g}" fill="#153e40"/><rect width="{step}" height="{h:g}" fill="#efa940"/></g>
<g id="editable-copy" font-family="Microsoft YaHei,sans-serif" fill="white"><text x="{w*.1}" y="{h*.57}" font-size="{f}" font-weight="bold">{title}</text>
<text x="{w*.1}" y="{h*.82}" font-size="{min(.07*h,.78*w/25)}">{escape(code)}   /   示意 · 请替换正式文案及视觉</text></g></svg>"""
        return svg.encode(),"image/svg+xml",base+f"-{code}-{w:g}x{h:g}mm-可编辑底板.svg"
    if kind=="offer" and (s["archive"] or t["costFlags"] or t["pending"] or t["checks"]):
        raise Reject("请先核实原单差异、踏勘配套、对客价、成本和毛利。历史复盘不出正式报价")
    historical=s.get("archive")
    pts=job["points"]
    done=sum(tasks.get(p["id"],{}).get("status")=="approved" for p in pts)
    final=done==len(pts) and not historical
    title={"accept":"历史资料核验记录" if historical else "完工验收确认单" if final else "现场进度确认单",
           "offer":"分项报价单","questions":"布置范围与待确认事项"}[kind]
    with PDF_LOCK:
        out=io.BytesIO();w,h=A4;c=page_bytes(out,A4);c.setTitle(i["title"]+" · "+title)
        accent="#184d43"; gold="#b34820"
        def begin(label):
            rect(c,35,789,11,11,gold)
            text(c,i["title"],55,789,11,INK,BOLD,385)
            text(c,label,w-35,789,10,accent,BOLD,95,"right")
            line(c,35,773,w-35,773)
            text(c,title,35,729,25,INK,BOLD)
            text(c,(s.get("code") or i["day"] or "日期待定")+"    /    "+i["venue"],36,705,10,GRAY,REG,520)
            return 675
        def end():
            line(c,35,49,w-35,49)
            text(c,"公开资料复盘，非实际履约及签认" if historical else "以上内容待双方书面确认",35,28,9,GRAY,REG)
            text(c,f"{c.getPageNumber():02d}",w-36,28,10,accent,BOLD,None,"right")
            c.showPage()
        if kind=="questions":
            y=begin("需求核对")
            rect(c,35,y-61,525,61,"#edf3ee")
            for x,k,vv in ((50,"清单行数",str(len(pts))),(185,"涉及画面与印件",str(len(t["art"]))+" 项"),(372,"原表预算","¥ "+fmt(s["budget"]) if s["budget"] else "待确认")):
                text(c,k,x,y-20,9,GRAY);text(c,vv,x,y-44,15,accent,BOLD,175)
            y-=94
            lines=[(x["id"]+"   "+x["name"],"。".join(x["issues"]))for x in t["issues"] if not x["resolved"]]
            if s["total"] and t["sourceSum"] and D(s["total"])!=D(t["sourceSum"]) and not s["sourceCheck"]:
                lines.append(("金额核对","原表合计与逐行汇总不同，请确认税额与未列明的费用。"))
            for r in s["rows"]:
                name=r["name"];spec=r["spec"];question=""
                if "横幅" in name and not dims(spec):
                    question="请补充横幅高度、各条文案、悬挂位置和收边要求。"
                elif "门头" in name and spec.count("*")>=2:
                    question="请标明宽、高、进深的顺序及通行净空，提供搭建面与固定条件。"
                elif "灯带" in name:
                    question="请按安装位置拆分长度，提供电源点、容量和走线限制。"
                elif "画面" in name and r["unit"] in ("㎡","平方","平方米") and not dims(spec):
                    question="请确认面积是否已含双面，列出每面净尺寸、分片、刀线和安装位置。"
                elif "店名" in name or "单位展板" in name:
                    question="请提供编号、名称、位置和每款份数对应表，标注同名与异稿。"
                elif "造型" in name and not dims(spec):
                    question="请确认左右两侧轮廓尺寸、刀模文件与结构固定方式。"
                elif "旗" in name:
                    question="请确认横竖方向、旗杆侧、缝边和使用位置，按实际数量复核。"
                elif "品鉴券" in name:
                    question="请确认正反面、纸张克重、券号规则和分装方式。"
                if question and not r["resolved"]:
                    lines.append((r["id"]+"   "+name+"    数量 "+r["qty"]+r["unit"]+("   "+spec if len(spec)<=15 else ""),question))
            if t["actions"]:lines.append(("数量与范围","。".join(x.rstrip("。") for x in t["actions"])+"。"))
            if t["arrangement"] and t["arrangement"]["chairs"]!="0":
                lines.append(("座椅布置","清单含 "+t["arrangement"]["chairs"]+" 把座椅。请确认各场人数、贵宾区、场馆自有椅和分区座位图。"))
            if not s["surveyNote"] or not s["route"]:
                lines.append(("复尺与进场","请提供可用边界、净高、门宽、立柱和禁摆区域，确认人流方向、进场及撤场时间。最终位置以现场复尺为准。"))
            if t["art"]:
                lines.append(("制作范围","请提供各编号定稿，确认单面或双面、不同文案的份数、实际展开尺寸、拼接、包边及色样。"))
            if not s["labor"]:lines.append(("责任边界","请确认运输、装拆、撤场清理、验收负责人及结算凭据。"))
            if not s["wind"] and (s["outside"] or "帐篷" in str(s["rows"])):lines.append(("现场保障","请与场地方核定用电点、安装固定方式、配重与恶劣天气预案。"))
            for k,vv in lines:
                if y<116:end();y=begin("需求核对")
                text(c,k,36,y,12,accent,BOLD,513)
                y=wrapped(c,vv,36,y-17,514,10,14,INK,4)-13
            if y>=89:
                line(c,36,y-22,555,y-22)
                text(c,"补充意见                                                                   确认人                            日期",36,y,10,GRAY)
            end()
        elif kind=="offer":
            y=begin("报价草稿")
            for r,cost in zip(s["rows"],t["margins"]):
                if y<125:end();y=begin("分项报价")
                text(c,r["id"]+"   "+r["name"],36,y,11,INK,BOLD,233)
                text(c,r["qty"]+r["unit"]+" × "+fmt(r["offer"]),390,y,10,GRAY,REG,125,"right")
                text(c,"¥ "+fmt(cost["subtotal"]),556,y,11,accent,BOLD,154,"right")
                y=wrapped(c,(r["option"] or r["material"]+" "+r["spec"])+"   含税 "+r["tax"]+"%",36,y-17,515,9,14,GRAY,6)-12
            if y<153:end();y=begin("合计")
            text(c,"含税合计   ¥ "+fmt(t["offer"]),36,y,17,accent,BOLD)
            text(c,uppercase(D(t["offer"])),36,y-26,11,INK)
            text(c,"以双方确认的范围和签样为准。",36,y-51,10,GRAY)
            end()
        else:
            y=begin("版本 "+str(v))
            rect(c,35,y-66,525,66,"#edf3ee")
            text(c,f"内部复核通过   {done} / {len(pts)} 项",49,y-27,15,accent,BOLD)
            text(c,"请对照交付范围逐项核验并签署。" if final else "尚有未核实项目。本页不作为完工证明、付款依据或验收签字。",49,y-47,10,INK)
            y-=95
            for p in pts:
                if y<110:end();y=begin("版本 "+str(v))
                tsk=tasks.get(p["id"],{});st=tsk.get("status","absent")
                label={"approved":"内部已复核","issue":"待处理","redo":"待整改","review":"待核对","suspect":"待复查","absent":"未核实"}[st]
                text(c,p["id"]+"    "+p["name"],36,y,10,INK,BOLD,236)
                text(c,p.get("location") or (str(p["x"])+" / "+str(p["y"])+" mm"),278,y,9,GRAY,REG,180)
                text(c,label,556,y,10,accent if st=="approved" else gold,BOLD,96,"right")
                line(c,36,y-8,556,y-8);y-=22
            if s and not final:
                if y<224:end();y=begin("版本 "+str(v))
                text(c,"现场还需核实",36,y-9,13,accent,BOLD)
                y-=33
                linked=[r["id"]+" "+r["name"] for r in t["art"] if r["attached"]]
                if linked:
                    y=wrapped(c,"已关联对照稿    "+"、".join(linked[:6])+"。请补正面全景、文案与接缝近照，核对尺寸及固定方式。",36,y,518,10,15,INK,3)-9
                if t["arrangement"] and t["arrangement"]["chairs"]!="0":
                    y=wrapped(c,"座椅列量 "+t["arrangement"]["chairs"]+"，请按分区提交各类实到数量与点收记录。舞台与设备须另附复尺、调试与交付记录。",36,y,518,10,15,INK,3)-9
                if historical:text(c,"报道图片不能证明现场尺寸、交付数量或签收，复核结论仅供内部复盘。",36,y,10,gold,REG,520)
            if final:
                if y<220:end();y=begin("确认")
                text(c,"验收意见    □ 通过     □ 整改后复验     □ 其他",36,y-16,12,INK,BOLD)
                line(c,35,y-67,552,y-67)
                text(c,"甲方代表签字                              乙方代表签字                              日期",36,y-112,11,INK)
            end()
        c.save()
        return out.getvalue(),"application/pdf",base+"-"+title+".pdf"



def compare(first,other):
    """Only compare matched, identical commercial scopes. Never impute a blank price."""
    left,right=({r["id"]:r for r in s["rows"]}for s in (first,other))
    result=[];differences=[];export=[]
    if first["code"] and other["code"] and first["code"]!=other["code"]:
        raise Reject("采购编号不一致，请先核对两份文件是否为同一项目")
    for key in dict.fromkeys([*left,*right]):
        a,b=left.get(key),right.get(key)
        row=a or b
        old=a["amount"] if a else "";new=b["amount"] if b else ""
        change=""
        if not a:status="新增"
        elif not b:status="缺行"
        elif any(a[k]!=b[k] for k in ("name","qty","unit","material","spec")):status="名称、规格或数量有变"
        elif not old or not new:status="金额不完整"
        else:
            change=cents(D(new)-D(old));differences.append(change)
            status="有变动" if change else "一致"
        result.append(dict(id=key,name=row["name"],old=old,new=new,diff=str(change),status=status))
        def scope(r):
            return [r[k] for k in ("name","qty","unit","material","spec","amount")] if r else [""]*6
        export.append([key,*scope(a),*scope(b),change,status])
    from press import csvfile
    header=["编号"]+[p+k for p in ("原表","对照表")for k in ("项目","数量","单位","材质","规格","金额")]+["金额变动","核对结果"]
    return dict(rows=result,delta=str(sum(differences)) if len(differences)==len(result) else "",
                changed=sum(x!=0 for x in differences),csv=csvfile(header,export).decode("utf-8-sig"))

