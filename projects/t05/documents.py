"""Customer proposal, workshop plan and foreman exports from one version."""
import io
from collections import OrderedDict
from decimal import Decimal
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from press import (ROOT, BOLD, REG, INK, GRAY, PAPER, ORANGE, PDF_LOCK, csvfile,
                   page_bytes, background, rect, text, shade, render_pdf, image_bytes)
from studio import aisle, bill, count_of, explain, fmt, item_rate, spec_text
from perspective import entrance

LABELS = {"absent":"未打卡","review":"待验收","suspect":"疑似不符","redo":"待返工","approved":"已验收","issue":"缺料 / 受阻"}
COST_FIELDS = OrderedDict(id="物料编号",site="点位",name="物料",material="材质或范围",w="宽mm",h="高或深mm",
                          qty="数量",times="场次",unit="单位",measure="计价量",price="单价",mode="口径",tax="税率%",
                          net="未税金额",vat="税额",gross="含税金额")


def quote_csv(job):
    b=bill(job)
    rows=[[r[k] for k in COST_FIELDS] for r in b["rows"]]
    rows.append(["合计"]+[""]*12+[b["net"],b["vat"],b["gross"]])
    rows.append(["人民币大写",b["upper"]]+[""]*14)
    return csvfile(COST_FIELDS.values(),rows)


def quote_differences(old,job):
    """Compare exactly the line fields on the signed sheet, even for a zero price delta."""
    left={r["id"]:r for r in bill(old)["rows"]}
    right={r["id"]:r for r in bill(job)["rows"]}
    rows=[]
    for code in dict.fromkeys([*left,*right]):
        a,b=left.get(code),right.get(code)
        if not a or not b:
            changes=[dict(label="新增" if b else "移除",before=a["name"] if a else "",after=b["name"] if b else "")]
        else:
            changes=[dict(label=title,before=a[k],after=b[k]) for k,title in COST_FIELDS.items() if a[k]!=b[k]]
        if changes:
            rows.append(dict(code=code,changes=changes))
    return rows


def received_csv(job,stamp,entries):
    rows=[]
    for p in job.get("batches",[]):
        t=entries.get(p["id"],{})
        n=t.get("total",0)
        rows.append([stamp,p["id"],p["name"],p["target"],spec_text(p["rate"]),p["qty"],n,p["qty"]-n,
                     t.get("by",""),t.get("at",""),t.get("note",""),t.get("fromVersion","")])
    return csvfile(["版本","编号","批次","交付处","材质及来源","应交份数","已收份数","待交（负数为超收）",
                    "最后经手人","最后核对时间","最后凭据或备注","沿用自版本"],rows)


def site_csv(job, stamp, tasks):
    rows=[]
    if job["info"]["mode"]=="site":
        for p in job["points"]:
            t=tasks.get(p["id"],{})
            rows.append([stamp,p["id"],p["name"],p["location"],p["team"],p["expected"],p["note"],
                         LABELS[t.get("status","absent")],t.get("worker",""),t.get("when",""),t.get("note",""),
                         " / ".join(t.get("hints",[])),t.get("decision",""),t.get("reviewer",""),t.get("checked","")])
        return csvfile(["版本","点位","说明","安装位置","小组","核对文案","安装备注","状态","打卡人","打卡时间",
                        "现场说明","辅助比对","复核说明","复核人","复核时间"],rows)
    for p in job["points"]:
        t=tasks.get(p["id"],{})
        a=p.get("art")
        rows.append([stamp,p["id"],p["name"],p["team"],p["x"],p["y"],p["w"],p["d"],p["h"],
                     (p["id"]+"-P") if a else "",a["text"] if a else "",p["note"],LABELS[t.get("status","absent")],
                     t.get("worker",""),t.get("when",""),t.get("note","")," / ".join(t.get("hints",[])),
                     t.get("decision",""),t.get("reviewer",""),t.get("checked",""),
                     spec_text(item_rate(job,p)),spec_text(item_rate(job,p,True)) if a else ""])
    return csvfile(["版本","点位","说明","小组","左距mm","上距mm","宽mm","深mm","高mm","画面编号",
                    "核对文案","安装备注","状态","打卡人","打卡时间","现场说明","辅助比对","复核说明","复核人","复核时间","实物材质与来源","画面材质与来源"],rows)


def line(c,x1,y1,x2,y2,color="#d7dbd3",weight=.65):
    c.setLineWidth(weight)
    c.setStrokeColor(HexColor(color))
    c.line(x1,y1,x2,y2)


def wrapped(c, s, x, y, w, size=11, spacing=18, color=GRAY, limit=5):
    lines=[""]
    for ch in str(s):
        if pdfmetrics.stringWidth(lines[-1]+ch,REG,size)>w:
            lines.append("")
        lines[-1]+=ch
    if len(lines)>limit:
        lines=lines[:limit]
        lines[-1]=lines[-1][:-2]+"…"
    for n,chunk in enumerate(lines):
        text(c,chunk,x,y-n*spacing,size,color,REG,w)
    return y-len(lines)*spacing


def poly(c, pts, color, border=None, width=.5):
    path=c.beginPath()
    path.moveTo(*pts[0])
    for t in pts[1:]:
        path.lineTo(*t)
    path.close()
    c.setFillColor(HexColor(color))
    if border:
        c.setStrokeColor(HexColor(border))
        c.setLineWidth(width)
    c.drawPath(path,fill=1,stroke=int(bool(border)))


def axon(c,job,x,y,width,height):
    """Project the approved widths, depths and heights into an oblique vector sketch."""
    i = job["info"]
    w,d=i["width"]/1000,i["depth"]/1000
    top=max([p["h"]/1000 for p in job["points"]]+[3])
    maxw, maxh=w+d*.64,w*.22+d*.53+top*1.06+.35
    color=i["color"]
    c.saveState()
    scale=min(width/maxw,height/maxh)
    c.translate(x+(width-maxw*scale)/2, y+(height-maxh*scale)/2+.3*scale)
    c.scale(scale,scale)
    def pt(a,b,h=0):
        return a+(d-b)*.64, (d-b)*.53+(w-a)*.22+h*1.06
    def face(x0,y0,z,a,b):
        return [pt(x0,y0,z),pt(x0+a,y0,z),pt(x0+a,y0+b,z),pt(x0,y0+b,z)]
    def block(x0,y0,z,a,b,h,side,front,cap,outline=None):
        corners=face(x0,y0,z,a,b)
        surface=face(x0,y0,z+h,a,b)
        poly(c,[corners[3],corners[2],surface[2],surface[3]],front)
        poly(c,[corners[0],corners[3],surface[3],surface[0]],side)
        poly(c,surface,cap,outline,.014)
    block(0,0,-.24,w,d,.24,"#9c9180","#c9bba5","#eee8dc")
    poly(c,[pt(0,0),pt(w,0),pt(w,0,2.9),pt(0,0,2.9)],"#e2dcd1")
    poly(c,[pt(0,0),pt(0,d),pt(0,d,2.9),pt(0,0,2.9)],"#d7d4ca")
    for n in range(max(2,round(d/2))):
        step=d/max(2,round(d/2))
        lo,hi=n*step+.06,(n+1)*step-.06
        poly(c,[pt(0,lo,.5),pt(0,hi,.5),pt(0,hi,2.65),pt(0,lo,2.65)],"#adc4c5","#fcfbf0",.06)
        poly(c,[pt(0,lo,.5),pt(0,hi,.5),pt(0,hi,1.19)],"#ccdbda")
    for xx in range(2,int(w),2):
        line(c,*pt(xx,0),*pt(xx,d),"#dfd8cb",.014)
    for yy in range(2,int(d),2):
        line(c,*pt(0,yy),*pt(w,yy),"#dfd8cb",.014)
    a=aisle(i)
    poly(c,face(a["x"]/1000,a["y"]/1000,0,a["w"]/1000,a["d"]/1000),"#f7f4e9")
    for y0 in range(2,int(d)-3,3):
        b=d-y0
        poly(c,[pt(w/2-.33,b),pt(w/2,b-.39),pt(w/2+.33,b),pt(w/2,b-.22)],"#bdab95")
    for z in i["zones"]:
        x0,y0,ww,dd=(z[k]/1000 for k in ("x","y","w","d"))
        poly(c,face(x0,y0,0,ww,dd),"#d6a69a","#b85641",.038)
    order=sorted(job["points"],key=lambda p:(p["y"]+p["d"]-.36*p["x"],-p["x"]))
    for p in order:
        xx,yy,ww,dd,hh=(p[k]/1000 for k in ("x","y","w","d","h"))
        k=p["kind"]
        poly(c,face(xx-.08,yy+.13,0,ww,dd),"#d6cdbd")
        if k=="chair":
            for xleg in (xx+.05,xx+ww-.085):
                for yleg in (yy+.06,yy+dd-.09):
                    block(xleg,yleg,0,.035,.035,hh*.5,"#252e34","#373f42","#252e34")
            block(xx,yy,hh*.48,ww,dd,hh*.11,"#243340",color,color,"#fff")
            block(xx,yy+dd-.073,hh*.52,ww,.073,hh*.48,"#344652",color,"#647994","#f7f5ed")
        elif k in ("booth","desk","table"):
            block(xx,yy,0,ww,dd,hh,"#a57450","#d3a572","#f0c793","#f7d7ae")
            if k=="booth":
                for n,h0 in enumerate((.17,.33,.23)):
                    block(xx+ww*(.46+.14*n),yy+.32*dd,hh,.105,.11,h0,"#8b5338",("#9b5036","#faefcf",color)[n],"#edd3af")
                if "art" in p:
                    block(xx+.12*ww,yy+.70*dd,hh,p["art"]["w"]/1000,.045,p["art"]["h"]/1000,color,color,"#ffffff")
            elif k=="desk":
                block(xx+.04*ww, yy+dd, .06*hh,ww*.92,.01,hh*.86,color,color,color)
        elif k=="stage":
            block(xx,yy,0,ww,dd,hh,"#2a353a","#3a474a","#647073")
        else:
            block(xx,yy,0,ww,dd,hh,"#454441",color,"#efcaa1")
            if k in ("wall","sign","board"):
                c.saveState()
                u,v=pt(xx,yy+dd)
                c.transform(1,-.22,0,1.06,u,v)
                c.setFillColor(HexColor("#efb568"))
                c.circle(ww*.82,hh*.77,min(ww*.09,hh*.092),stroke=0,fill=1)
                text(c,p["art"]["text"],.07*ww,hh*.55,min(ww*.15,hh*.15),shade(color),BOLD,ww*.71)
                for n in range(5):
                    path=c.beginPath()
                    path.moveTo(0,hh*(.2+n*.02))
                    path.curveTo(ww*.2,hh*(.36+n*.02),ww*.7,hh*(.01+n*.02),ww,hh*(.22+n*.02))
                    c.setStrokeColor(HexColor("#f7c896"))
                    c.setLineWidth(.007)
                    c.drawPath(path)
                c.restoreState()
    c.restoreState()


def scene(job,front=False):
    with PDF_LOCK:
        f=io.BytesIO()
        c=page_bytes(f,(930,524))
        rect(c,0,0,930,524,"#f6f4ed")
        if front:
            entrance(c,job,0,0,930,524)
            rect(c,16,476,124,29,"#263531")
            text(c,"入口视角 · 效果示意",27,486,11,"#fffdf9",BOLD,105)
        else:
            axon(c,job,42,37,850,461)
            text(c,"空间效果示意",25,493,14,INK,BOLD)
            text(c,"俯视  /  颜色与陈列仅供参考",25,19,10,GRAY)
        c.showPage()
        c.save()
        return image_bytes(render_pdf(f.getvalue(),1650),"PNG")


def floor(c,job,x,y,width,height):
    info=job["info"]
    w,d=info["width"],info["depth"]
    sc=min((width-44)/w,(height-44)/d)
    ox=x+(width-w*sc)/2
    oy=y+(height-d*sc)/2
    rect(c,ox,oy,w*sc,d*sc,"#faf9f4")
    for off in range(0,w,1000):
        line(c,ox+off*sc,oy,ox+off*sc,oy+d*sc,"#e1e2da",.42)
    for off in range(0,d,1000):
        line(c,ox,oy+off*sc,ox+w*sc,oy+off*sc,"#e1e2da",.42)
    def box(r,fill,label,fg):
        xx=ox+r["x"]*sc
        yy=oy+(d-r["y"]-r["d"])*sc
        ww,hh=r["w"]*sc,r["d"]*sc
        rect(c,xx,yy,ww,hh,fill)
        if label:
            fs=min(10,hh*.74,ww/(.72*len(label)))
            text(c,label,xx+ww/2,yy+hh/2-fs*.34,fs,fg,BOLD,ww*.91,"center")
    box(aisle(info),"#deebe2","",INK)
    for n,z in enumerate(info["zones"],1):
        box(z,"#eac3b9","禁"+str(n),"#852c21")
    for p in job["points"]:
        fill={"chair":"#415b67","booth":"#946441","desk":"#156f61","stage":"#475153","table":"#126e5e"}.get(p["kind"],info["color"])
        box(p,fill,p["id"],shade(fill))
    c.setStrokeColor(HexColor("#6c7569"))
    c.setLineWidth(.9)
    c.rect(ox,oy,w*sc,d*sc,fill=0,stroke=1)
    text(c,f"{w/1000:g} m",ox+w*sc/2,oy+d*sc+8,9,GRAY,BOLD,None,"center")
    text(c,f"{d/1000:g} m",ox-6,oy+d*sc/2,8,GRAY,BOLD,None,"right")
    text(c,f"↑  入口     /     中轴 {info['aisle']/1000:g} m",ox+w*sc/2,oy-15,9,"#136457",BOLD,width*.64,"center")


def grouped(job, b):
    groups=OrderedDict()
    for r in b["rows"]:
        key=tuple(r[k] for k in ("sku","name","material","w","h","unit","price","mode","tax","times"))
        if key not in groups:
            groups[key]=dict(r,sites=[],qty=0,measure=0,gross=0,net=0,vat=0)
        g=groups[key]
        g["sites"].append(r["site"])
        for k in ("measure","gross","net","vat","qty"):
            g[k]+=Decimal(r[k])
    return list(groups.values())


def ranges(ids):
    arr=[]
    for val in sorted(ids):
        if arr and arr[-1][-1][0]==val[0] and val[1:].isdigit() and arr[-1][-1][1:].isdigit() and int(val[1:])==1+int(arr[-1][-1][1:]):
            arr[-1].append(val)
        else:
            arr.append([val])
    return "、".join(v[0]+("–"+v[-1] if len(v)>1 else "") for v in arr)


def report(job,stamp,tasks=None,handover=None,receipts=None):
    """If tasks is given, omit all commercial and artwork data and render a site report."""
    with PDF_LOCK:
        buf=io.BytesIO()
        W,H=landscape(A4)
        c=page_bytes(buf,(W,H))
        i=job["info"]
        internal=tasks is not None
        color=i["color"]
        accent=color if shade(color).startswith("#ff") else INK
        title="进场与验收" if internal else "活动布置提案"
        c.setTitle(f"{i['title']} | {title} | {stamp}")
        def begin(heading,sub=""):
            rect(c,0,0,W,H,"#ffffff")
            rect(c,34,H-42,9,9,accent)
            agency=i.get("company") if not internal else ""
            text(c,(agency or "场记")+"    /    "+title,51,H-42,11,INK,BOLD,455)
            text(c,stamp,W-35,H-42,10,accent,BOLD,220,"right")
            line(c,34,H-56,W-34,H-56)
            text(c,heading,34,H-99,26,INK,BOLD,W-80)
            if sub:
                text(c,sub,35,H-123,10,GRAY,REG,W-76)
        def end():
            line(c,34,44,W-34,44)
            text(c,i["title"]+"   /   "+i["venue"],34,23,9,GRAY,REG,W*.55)
            text(c,("内部使用     ·     " if internal else "")+stamp+"     /     "+str(c.getPageNumber()).zfill(2),W-35,23,9,GRAY,BOLD,W*.34,"right")
            c.showPage()
        def table(y,cols,rows,height=26,fs=9):
            for r,data in enumerate([[k[0] for k in cols]]+rows):
                x=35
                rect(c,x,y-height,sum(k[1] for k in cols),height,("#e9eee9" if r==0 else ("#f7f8f5" if r%2==0 else "#ffffff")))
                for (head,w,align),cell in zip(cols,data):
                    text(c,cell,x+w-6 if align=="right" else x+6,y-height*.63,fs,INK,
                         BOLD if r==0 or x==35 else REG,w-12,align)
                    x+=w
                y-=height
            return y
        detail=f"{i['day'] or '日期待定'}  {i['time']}     /     {i['venue'] or '场地待定'}"
        if i["mode"]!="site":
            detail+=f"     /     {i['width']/1000:g} × {i['depth']/1000:g} m     /     {i['sessions']} 场"
        elif not internal:
            raise ValueError("施工单仅提供内部进度报告")
        if not internal:
            b=bill(job)
            begin(i["title"], detail)
            rect(c,35,124,506,321,"#f5f3eb")
            if i["concept"] in ("a.png","b.png"):
                background(c,(ROOT/"demo"/i["concept"]).read_bytes(),35,124,506,321)
            else:
                entrance(c,job,35,124,506,321)
            text(c,"效果示意   /   视觉方向仅供参考，数量及位置见点位图。",35,102,9,GRAY)
            if i["concept"]=="b.png":
                text(c,"展厅参考图改绘  ·  Cory Doctorow  /  CC BY-SA 2.0  ·  点击查看原图与许可",35,81,8,GRAY)
                c.linkURL("https://commons.wikimedia.org/wiki/File:Empty_exhibits_hall,_ALA_Liblearnx,_convention_center,_warehouse_district,_New_Orleans,_Louisiana,_USA.jpg",(34,76,192,92),relative=0)
                c.linkURL("https://creativecommons.org/licenses/by-sa/2.0/",(193,76,436,92),relative=0)
            else:
                text(c,"场地尺寸及安装条件须经现场复核。",35,81,8,GRAY)
            text(c,"布置思路",563,420,16,accent,BOLD)
            narrative=explain(job)
            wrapped(c,narrative,563,392,236,10.5 if len(narrative)>115 else 11.5,17 if len(narrative)>115 else 19,INK,8)
            line(c,563,244,805,244)
            text(c,"活动规模",563,219,10,GRAY)
            text(c,f"{count_of(job)} {'个摊位' if i['mode']=='market' else '席'}    /    {len(job['points'])} 个点位",563,192,16,INK,BOLD,231)
            text(c,"含税报价  /  元",563,156,10,GRAY)
            text(c,"¥ "+fmt(b["gross"]),563,119,26,accent,BOLD,232)
            wrapped(c,i.get("scope") or "按本次清单计价，未列项目需另行确认。",563,92,230,9,14,limit=3)
            end()
        if i["mode"]!="site":
            begin("点位与进场安排" if internal else "平面布置",detail)
            rect(c,35,67,515,382,"#f3f4ef")
            floor(c,job,40,77,500,361)
            text(c,"放样说明",570,426,15,accent,BOLD)
            wrapped(c,"图上方为主背景，底部为入口。左上角为坐标原点，向右为 X，向下为 Y。浅绿为中央通道，粉色为禁摆区。",570,400,225,10.5,17,GRAY,5)
            y=312
            for k in dict.fromkeys(p["kind"] for p in job["points"]):
                group=[p for p in job["points"] if p["kind"]==k]
                name={"booth":"展售摊位","chair":"观众席"}.get(k,group[0]["name"])
                text(c,name,570,y,10,INK,BOLD,82)
                text(c,ranges([p["id"] for p in group]),798,y,10,GRAY,REG,130,"right")
                line(c,570,y-8,799,y-8)
                y-=25
            wrapped(c,"净区为排布依据，进场前复核实际柱位、通道、用电与承重。",570,98,227,9,15)
            end()
        if not internal:
            begin("空间效果示意","依据本版点位和尺寸绘制。墙面、采光、装饰和陈列为示意，定制画面以签样为准。")
            rect(c,35,62,W-70,388,"#f6f4ed")
            axon(c,job,55,77,W-110,356)
            end()
            rows=grouped(job,b)
            cols=[("点位",88,"left"),("物料 / 服务",101,"left"),("材质或范围",110,"left"),("规格 mm",79,"left"),
                  ("数量×场次",64,"right"),("计价量",70,"right"),("单价",66,"right"),("口径",44,"left"),("税率",48,"right"),("含税金额",100,"right")]
            for start in range(0,len(rows),10):
                begin("物料与报价","人民币元  /  规格为宽 × 高，地台为宽 × 深。逐行取分再汇总。数量 × 计费场次，复用项仅计一次。")
                data=[]
                for r in rows[start:start+10]:
                    size=f"{r['w']}×{r['h']}" if r["w"] else "—"
                    data.append([ranges(r["sites"]),r["name"],r["material"],size,f"{r['qty']} × {r['times']}",f"{r['measure']:f} {r['unit']}",
                                 fmt(r["price"]),r["mode"],r["tax"]+"%",fmt(r["gross"])])
                table(450,cols,data,24)
                if start+10>=len(rows):
                    line(c,35,170,W-35,170)
                    text(c,"未税  "+fmt(b["net"])+"     +     税额  "+fmt(b["vat"]),36,139,11,GRAY)
                    text(c,"含税合计   ¥ "+fmt(b["gross"]),W-38,134,19,accent,BOLD,330,"right")
                    text(c,"人民币大写    "+b["upper"],W-38,106,11,INK,BOLD,W-70,"right")
                    text(c,"本报价限表内物料与服务。数量、工期、运输或施工条件变化时须重新确认。",36,73,9,GRAY)
                end()
        else:
            complete=sum(t["status"]=="approved" for t in tasks.values())
            total=len(job["points"])
            lots=job.get("batches",[])
            for start in range(0,len(lots),12):
                begin("批量物料交接","按确认版本逐批核实。差额为应交减去实收，负数表示超收。交接不计入点位打卡。")
                cols=[("批次",84,"left"),("品名",111,"left"),("交付处",106,"left"),("应交",58,"right"),
                      ("实收",58,"right"),("差额",58,"right"),("经手人",76,"left"),("最后核对时间",139,"left"),("状态",80,"left")]
                data=[]
                for p in lots[start:start+12]:
                    t=(receipts or {}).get(p["id"],{})
                    n=t.get("total",0)
                    diff=p["qty"]-n
                    data.append([p["id"],p["name"],p["target"],str(p["qty"]),str(n),str(diff),t.get("by","—"),
                                 t.get("at","—")[:16].replace("T"," "),"已收齐" if diff==0 else "待补" if diff>0 else "超收待核"])
                table(450,cols,data)
                end()
            if handover:
                begin("施工交底",detail)
                rect(c,35,327,772,115,"#eff3ee")
                for key,title,x in (("arrive","进场搭建",54),("start","活动开始",312),("leave","撤场",569)):
                    value=(i["day"]+" "+i["time"]) if key=="start" else handover.get(key,"").replace("T"," ")
                    text(c,title,x,404,11,GRAY,REG)
                    text(c,value or "待确认",x,362,18,INK,BOLD,215)
                text(c,"卸货与集合",35,285,11,accent,BOLD)
                text(c,handover.get("gate") or "待确认",155,283,14,INK,REG,643)
                text(c,"现场负责人",35,242,11,accent,BOLD)
                text(c,handover.get("contact") or "待确认",155,240,14,INK,BOLD,643)
                line(c,35,217,W-35,217)
                text(c,"现场注意事项",35,187,11,accent,BOLD)
                wrapped(c,handover.get("note") or "按施工单逐点核对，遇到缺料及时上报。",155,187,644,12,20,INK,5)
                text(c,"内部安排    /    上次更新 "+handover.get("updated","").replace("T"," ")[:16],35,68,9,GRAY)
                end()
            cols=[("点位",54,"left"),("名称 / 小组",124,"left"),("左距， 上距 mm",105,"left"),("宽×深×高 mm",110,"left"),
                  ("验收状态",80,"left"),("打卡人",68,"left"),("现场跟进",225,"left")]
            priority=["issue","redo","suspect","absent","review","approved"]
            pts=sorted(job["points"],key=lambda p:priority.index(tasks.get(p["id"],{}).get("status","absent")))
            if i["mode"]=="site":
                for start in range(0,total,5):
                    begin(f"现场进度    {complete} / {total} 已验收",detail)
                    widths=(145,163,252,210)
                    table(454,[(k,w,"left") for w,k in zip(widths,("点位 / 名称","班组 / 位置","核对文案与安装要求","状态与跟进"))],[])
                    for n,p in enumerate(pts[start:start+5]):
                        t=tasks.get(p["id"],{})
                        label=LABELS[t.get("status","absent")]
                        msg=t.get("decision") or t.get("note") or " / ".join(t.get("hints",[])) or "待到场核对"
                        what=("「"+p["expected"]+"」 " if p["expected"] else "")+p["note"]
                        y=413-n*72
                        if n%2==0:
                            rect(c,35,y-57,770,72,"#f7f8f5")
                        yy=wrapped(c,p["id"],41,y,132,9,12,INK,2)
                        wrapped(c,p["name"],41,yy-4,132,9,12,GRAY,2)
                        wrapped(c,p["team"]+"  /  "+p["location"],186,y,149,9,12,INK,6)
                        wrapped(c,what or "按位置与参考图复核",349,y,238,8,11,INK,6)
                        text(c,label+"   "+t.get("worker",""),601,y,10,accent,BOLD,197)
                        wrapped(c,msg,601,y-15,197,9,11,GRAY,4)
                    text(c,"按受阻、返工和待复核优先排列。长备注及完整操作记录见施工清单与项目历史。",35,56,9,GRAY,REG)
                    end()
            for start in range(0,total if i["mode"]!="site" else 0,13):
                begin(f"现场进度    {complete} / {total} 已验收","先处理缺料、返工与疑似不符。照片仅在项目内查看。本表不含照片或费用。")
                data=[]
                for p in pts[start:start+13]:
                    t=tasks.get(p["id"],{})
                    msg=t.get("decision") or t.get("note") or " / ".join(t.get("hints",[])[:1]) or p["note"] or "—"
                    data.append([p["id"],p["name"]+" / "+p["team"],f"{p['x']}, {p['y']}",f"{p['w']}×{p['d']}×{p['h']}",
                                 LABELS[t.get("status","absent")],t.get("worker","—"),msg[:22]+("…" if len(msg)>22 else "")])
                table(452,cols,data,27)
                end()
        c.save()
        return buf.getvalue()
