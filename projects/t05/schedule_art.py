"""Procurement artwork, annotated stage layout and site reference on one versioned job."""
import io,math,re
from decimal import Decimal as D
from studio import Reject,fmt,compact,clean
from tender import dims,audit
from press import mm,page_bytes,text,rect,PDF_LOCK,INK,REG,BOLD,GRAY,render_pdf,validate_source,get_image
from documents import wrapped,line
from reportlab.lib.pagesizes import A4

def select(job,code):
    entry=next((x for x in audit(job)["art"] if x["id"]==code),None)
    if not entry or not entry["size"]:raise Reject("请先确认单张画面的成品宽高，不可将采购面积用作尺寸")
    return entry

def study(job,e,caption):
    w,h=e["size"]
    ratio=10 if max(w,h)>5000 else 1
    if max(w,h)/min(w,h)>16 or max(w,h)/ratio>5000:raise Reject("画面过长，请先确认分片")
    W,H=w*mm/ratio,h*mm/ratio
    out=io.BytesIO()
    with PDF_LOCK:
        c=page_bytes(out,(W,H));c.setTitle("版式校样 · "+e["name"])
        bg="#9b3028";accent="#f5d592"
        rect(c,0,0,W,H,bg);rect(c,0,0,W,H*.035,accent)
        rect(c,W*.07,H*.67,W*.065,H*.012,accent)
        text(c,"版式校样  /  未签样  /  禁止生产",W*.15,H*.65,H*.067,accent,BOLD,W*.75)
        text(c,caption,W*.07,H*.38,H*.17,"#ffffff",BOLD,W*.86)
        text(c,f'{e["id"]}   {e["name"]}    /    成品 {w} × {h} mm    /    1 : {ratio}    /    净面示意，待分片及工艺确认',W*.07,H*.17,H*.061,accent,REG,W*.86)
        c.showPage();c.save()
    return out.getvalue(),ratio

def attach(db,pid,data,raw):
    code=data["code"]
    db.read(pid,rev=data["rev"])
    job=db.job(pid)
    e=select(job,code)
    r=next(r for r in job["schedule"]["rows"] if r["id"]==code)
    p=next(p for p in job["points"] if p["id"]==code)
    if p.get("ref") and data.get("replace") is not True:raise Reject("请确认替换当前施工对照图")
    caption=clean(data.get("caption",""),"现场核对文案",48,False)
    if not raw:
        if data.get("mode")!="study" or not caption:raise Reject("请填写校样文案或选择对应的单页文件")
        raw,ratio=study(job,e,caption)
        note=f"示意 1:{ratio} · "
    else:note="送审 · "
    w,h=e["size"]
    quality,_=validate_source(dict(w=w,h=h,b=0,source="input"),raw)
    quality=quality.replace("含出血","净面").replace("居中扩边","净面")
    if raw.startswith(b"%PDF-"):image=render_pdf(raw,1500)
    else:image=get_image(raw)
    image.thumbnail((1500,1500))
    render=io.BytesIO();image.convert("RGB").save(render,format="JPEG",quality=90)
    r["sheet"]=db.upload(pid,"design",raw)["key"]
    p["ref"]=r["linked"]=db.upload(pid,"ref",render.getvalue())["key"]
    p["expected"]=caption
    r["quality"]=note+quality+" · 未签样"
    db.save(pid,data["rev"],job,code+" · 校核净面并绑定现场对照图",sheet_change=True)
    return dict(quality=r["quality"],id=code)

def file(db,pid,job,code):
    e=select(job,code)
    if not e["attached"]:raise Reject("校样已解除关联，请重新核对资料")
    r=next(r for r in job["schedule"]["rows"] if r["id"]==code)
    mime,raw=db.file(pid,r["sheet"],"design")
    ext={"image/png":"png","image/jpeg":"jpg","application/pdf":"pdf"}[mime]
    name=re.sub(r'[/\\:*?"<>|]',"-",r["name"])
    w,h=e["size"]
    return raw,mime,f"{code}-{name}-{w}x{h}mm-未签样.{ext}"

def layout(job):
    s=job["schedule"];rows=s["rows"]
    def find(rule):
        return next((r for r in rows if re.search(rule,r["name"]) and len(dims(r["spec"]))==1),None)
    main=find("主舞台|中心舞台")
    side=find("左右两侧舞台|左右侧台|两侧舞台")
    wall=find("主背景|主背板")
    def size(row):
        return tuple(float(x/1000) for x in dims(row["spec"])[0][:2]) if row else (0,0)
    w,d=size(main);sw,sd=size(side);bw,bh=size(wall)
    total=w+2*sw
    if not w or not d:return None
    chairs=sum(D(r["qty"]) for r in rows if "椅" in r["name"] and r["unit"] in ("张","把","个"))
    return dict(span=total,depth=max(d,sd),w=w,d=d,sw=sw,sd=sd,bw=bw,bh=bh,chairs=compact(chairs),main=main["id"],
        side=side["id"] if side else "",wall=wall["id"] if wall else "")

def concept(job):
    i=job["info"];s=job["schedule"];rows=s["rows"];g=layout(job);t=audit(job)
    accent="#164d48";gold="#a04322";out=io.BytesIO()
    with PDF_LOCK:
        c=page_bytes(out,A4);c.setTitle(i["title"]+" · 布置范围确认稿")
        rect(c,35,790,11,11,gold);text(c,"布置范围确认稿    /    首轮沟通",54,790,11,accent,BOLD)
        text(c,"公开资料复盘" if s["archive"] else "待确认",559,790,10,gold,BOLD,None,"right")
        text(c,i["title"],35,745,23,INK,BOLD,520)
        text(c,(i["day"] or "活动日期待定")+"   /   "+i["venue"],36,721,11,GRAY,REG,515)
        rect(c,35,651,525,50,"#edf4ef")
        text(c,"原清单  "+str(len(rows))+" 项",49,670,12,accent,BOLD)
        text(c,"采购预算  "+("¥ "+fmt(s["budget"]) if s["budget"] else "待确认"),201,670,12,accent,BOLD,197)
        text(c,"待核差异  "+str(len(t["pending"]))+" 项",437,670,12,accent,BOLD)
        if g:
            text(c,"舞台平面关系   /   观众面向舞台",35,624,14,INK,BOLD)
            total=g["span"];w=g["w"];d=g["d"];sw=g["sw"]
            scale=min(490/max(total,g["bw"]),100/g["depth"])
            mid=297.5;y=576
            if g["bw"]:
                rect(c,mid-g["bw"]*scale/2,y+4,g["bw"]*scale,6,gold)
                text(c,f'主背景   {g["bw"]:g} × {g["bh"]:g} m（宽 × 高）',mid,y+16,10,gold,BOLD,470,"center")
            for center,width,depth,label in [(mid,w,d,"主台"),(mid-(w+sw)*scale/2,sw,g["sd"],"左翼"),(mid+(w+sw)*scale/2,sw,g["sd"],"右翼")]:
                if not width:continue
                h=depth*scale;length=width*scale
                rect(c,center-length/2,y-h,max(length-1,0.1),h,accent if center==mid else "#46847a")
                text(c,f"{label}  {width:g} × {depth:g} m",center,y-h/2-3,min(11,h*.42),"#ffffff",BOLD,max(1,length-6),"center")
            text(c,"观众席方向   ↑    座椅列量 "+g["chairs"]+"（按清单合计，须核分场与排距）" if g["chairs"]!="0" else "观众席方向   ↑",mid,453,10,GRAY,REG,490,"center")
            text(c,(f"若两翼各一处、与主台并排，台面总宽约 {total:g} m。" if sw else f"主台宽度 {w:g} m。")+"未计台阶、后撑、净空和通道。",35,427,11,INK,BOLD,520)
            text(c,"请核对场馆净尺寸、两翼位置、出入口、承载与供电。此图供沟通，不能据此放样。",35,407,10,GRAY,REG,520)
            y=375
        else:
            text(c,"待核对的物料范围   /   尚无可用舞台尺寸",35,621,14,INK,BOLD)
            y=593
            for r in rows[:5]:
                text(c,r["id"]+"   "+r["name"],35,y,11,INK,BOLD,162)
                text(c,r["qty"]+r["unit"]+"   "+r["spec"],207,y,10,GRAY,REG,348);y-=25
            if len(rows)>5:text(c,"仅列前五项，完整数量请见原表。",35,y,10,GRAY);y-=22
        line(c,35,y,559,y);y-=27
        text(c,"确认后再定尺寸与价格",35,y,14,accent,BOLD);y-=24
        for r in [x for x in t["issues"] if not x["resolved"]][:3]:
            text(c,r["id"]+"   "+r["name"],35,y,10,INK,BOLD,111)
            y=wrapped(c,r["issues"][0],151,y,402,10,14,INK,2)-9
        if t["art"]:
            text(c,"分稿范围    "+"、".join(r["id"]+" "+r["name"] for r in t["art"][:5])+"    /    请确认分片、收边、色样与各款份数。",35,y,10,GRAY,REG,520);y-=23
        if s["terms"]:
            text(c,"公告要求摘录",35,y,11,accent,BOLD);y-=18
            y=wrapped(c,s["terms"][:170],35,y,521,9,14,INK,4)-10
        text(c,"请补充场地图、进撤场安排及确认人。采购预算仅供核对，本页未经确认，不能据此下单。",35,86,10,INK,REG,519)
        line(c,35,66,559,66)
        text(c,"补充意见                                                              对接人                                    日期",35,43,10,GRAY)
        c.showPage();c.save()
    return out.getvalue(),"application/pdf","布置范围确认稿.pdf"
