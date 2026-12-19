"""Repeatable offline checks with synthetic work orders. Uses a different PDF reader for verification."""
from pathlib import Path
import sys, os, io, csv, tempfile, json, zipfile, time, datetime, copy, random
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from decimal import Decimal
from threading import Barrier
from fractions import Fraction
from urllib.request import build_opener, ProxyHandler, Request
from urllib.error import HTTPError
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from server import App
import studio as st, press as pr, documents as doc, records as db, vision as vi
import pymupdf as independent
from PIL import Image, ImageDraw, ImageFont

entries=[]
def check(title,**facts):
    print('PASS',title,flush=True)
    entries.append(dict(check=title,**facts))

@contextmanager
def rejects(text=''):
    try:
        yield
    except st.Reject as e:
        assert text in str(e),(str(e),text)
        return
    raise AssertionError("应当拒绝 "+text)

def table(raw):
    return list(csv.reader(io.StringIO(raw.decode("utf-8-sig"))))

def read_all(raw):
    with independent.open(stream=raw,filetype="pdf") as f:
        return "\n".join(p.get_text() for p in f)

def pill(title="入口 A",size=(820,480),fmt="JPEG",fill="#194177"):
    pic=Image.new("RGB",size,fill)
    sub=min(size)
    ImageDraw.Draw(pic).text((size[0]//2,size[1]//2),title,anchor="mm",
      font=ImageFont.truetype(str(ROOT/"demo/sc760.ttf"),int(sub*.32)),fill="white")
    return pr.image_bytes(pic,fmt)

def math_checks():
    rng=random.Random(20261218)
    def half(x):
        return (2*x.numerator+x.denominator)//(x.denominator*2)
    def fen(x):
        return int(Decimal(x)*100)
    for n in range(6000):
        w,h,qty,days=[rng.randint(30,5000),rng.randint(30,5000),rng.randint(1,40),rng.randint(1,8)]
        unit=rng.choice(["米","㎡","套"])
        cost=rng.randrange(20000001)
        tax=rng.choice([0,100,300,600,900,1300,1356,10000])
        inc=bool(rng.randrange(2))
        args=dict(price=str(Decimal(cost)/100),tax=str(Decimal(tax)/100),mode="含税" if inc else "未税",unit=unit)
        r=st.calculate(args,w,h,qty,days)
        measure={"套":Fraction(1),"米":Fraction(w,1000),"㎡":Fraction(w*h,1000000)}[unit]*qty*days
        value=half(measure*cost)
        vat=half(Fraction(value*tax,10000+tax if inc else 10000))
        gross=value if inc else value+vat
        assert (Fraction(r["measure"]),fen(r["net"]),fen(r["vat"]),fen(r["gross"]))==(measure,gross-vat,vat,gross),args
    upper={"0":"零元整",".01":"零元壹分","0.21":"零元贰角壹分","12.20":"壹拾贰元贰角整",
           "101.05":"壹佰零壹元零伍分","10001":"壹万零壹元整","100010001.01":"壹亿零壹万零壹元零壹分",
           "1001000":"壹佰万零壹仟元整","6497.38":"陆仟肆佰玖拾柒元叁角捌分"}
    for v,expected in upper.items():
        assert st.uppercase(v)==expected,(v,expected,st.uppercase(v))
    for v in ("NaN","Infinity","10.234","1,00","-1","一百",True):
        with rejects():st.number(v,"价格")
    check("按整数分和有理数独立复算含税、未税和三种计价单位",lines=6000,uppercase=len(upper),invalid=7)

def spatial():
    j=st.make_project(st.ROOT_CASES["market"])
    f=st.make_project(st.ROOT_CASES["forum"])
    assert st.bill(j)["gross"]=="6497.38" and st.bill(f)["gross"]=="7359.80"
    for job in (j,f):
        assert st.check_job(job)==job and not st.warnings(job)
        points=job["points"]
        for i,p in enumerate(points):
            assert not st.collision(job["info"],p,points[:i])
        assert len({r["id"] for r in st.bill(job)["rows"]})==len(st.bill(job)["rows"])
        assert len({p["id"] for p in points})==len(points)
    check("两场样例逐点核查坐标、禁摆区、通道、物料编号及总额",points=[len(j["points"]),len(f["points"])],totals=["6497.38","7359.80"])
    with rejects("过大"):st.calculate(dict(unit="套",price="50000000",mode="未税",tax="13"),0,0,10000,100)
    with rejects("最多放"):st.make_project(dict(j['info'],count=238))
    with rejects("通道"):st.revise(j,dict(j["info"],zones=[dict(x=9900,y=2000,w=800,d=800)]))
    with rejects("交叉"):st.revise(j,dict(j["info"],calibrate=[[500,500],[6000,6000],[6000,500],[500,6000]]))
    with rejects("入口"):st.make_project(dict(j['info'],zones=[dict(x=0,y=12000,w=8700,d=2000)]))
    dup=copy.deepcopy(j)
    dup['points'][5]['id']='B01'
    with rejects("编号"):st.check_job(dup)
    small=st.revise(j,dict(j['info'],count=16))
    assert st.bill(small)["gross"]=="7459.86"
    opts=st.budget_options(small)
    assert {v['gross'] for v in opts}=={"6979.86","6978.62"} and st.bill(small)["gross"]=="7459.86"
    assert st.bill(small)["left"]=="-259.86"
    check("高金额、容量、禁摆、入口、重复编号与错误标定拦截，预算选项不改动原单")
    j["points"]=[p for p in j["points"] if p["id"] not in ("B02","R01")]
    j["info"]["count"]=11
    db.get_point(j,"B12")["art"]["text"]="陶艺师定制牌"
    x=st.revise(j,dict(j["info"],count=12))
    assert db.get_point(x,"B12")["art"]["text"]=="陶艺师定制牌"
    assert {"B02","R01"}.isdisjoint({p["id"] for p in x["points"]})
    assert st.changes(j,x)["added"]==["B13"] and not st.changes(j,x)["changed"]
    after=st.revise(x,dict(x["info"],width=21000),True)
    assert db.get_point(after,"B12")["art"]["text"]=="陶艺师定制牌"
    check("删除中间摊位后扩容和重排，旧编号及自定义画面不串位，不会擅自加回已移除点位")
    rel=st.parse_brief("下周六下午两点半，市集再加四个摊位，预算七千二百元",12)
    assert rel["count"]==16 and rel["budget"]=="7200" and rel["time"]=="14:30"
    assert datetime.date.fromisoformat(rel["day"]).weekday()==5
    mixed=st.parse_brief("12月26日举办开幕式，8:00进场，10:00开场，18:00撤场，48个座席，场地：16×12米。")
    assert mixed["time"]=="10:00" and mixed["mode"]=="forum" and mixed["count"]==48 and "venue" not in mixed
    assert "time" not in st.parse_brief("明天早上8:00进场，搭建半天")
    check("中文相对日期、时间、预算与追加摊数",extracted=rel)

def pdf_details(raw,code,a,material,marker=None):
    mm=72/25.4
    with independent.open(stream=raw,filetype="pdf") as f:
        assert len(f)==1
        page=f[0]
        trim,bleed,media=page.trimbox,page.bleedbox,page.rect
        expected=[a["w"],a["h"],a["w"]+2*a["b"],a["h"]+2*a["b"],a["w"]+2*a["b"]+28,a["h"]+2*a["b"]+28]
        actual=[trim.width,trim.height,bleed.width,bleed.height,media.width,media.height]
        errors=[abs(u-v/mm) for u,v in zip(expected,actual)]
        errors.extend(abs(abs(trim[i]-bleed[i])/mm-a["b"]) for i in range(4))
        assert max(errors)<.01,(code,expected,actual)
        lines=[o[1:] for draw in page.get_drawings() for o in draw["items"] if o[0]=='l']
        required=[]
        for x,sx in ((trim.x0,-1),(trim.x1,1)):
            for y,sy in ((trim.y0,-1),(trim.y1,1)):
                low,high=(a["b"]+1)*mm,(a["b"]+5)*mm
                required.extend([(x+sx*low,y,x+sx*high,y),(x,y+sy*low,x,y+sy*high)])
        for line in required:
            assert any(max(abs(x-y) for x,y in zip((*p,*q),line))<.08 for p,q in lines),(code,line)
        info="".join(page.get_text().split())
        assert all("".join(t.split()) in info for t in (code,material,f"出血+{a['b']}mm","1:1",f"{a['w']}×{a['h']}mm")),info
        if marker:assert "".join(marker.split()) in info,info
        fonts=page.get_fonts()
        assert fonts and all(f.extract_font(row[0])[3] for row in fonts),fonts
        scale=420/max(media.width,media.height)
        pix=page.get_pixmap(matrix=independent.Matrix(scale,scale),clip=trim,alpha=False)
        assert max(pix.samples)-min(pix.samples)>15
        return round(max(errors),6)

def print_checks():
    j=st.make_project(st.ROOT_CASES["market"])
    records=[]
    for key in ("market","forum"):
        job=st.make_project(st.ROOT_CASES[key])
        pack=pr.factory_pack(job,lambda _:None,"演练 V1")
        with zipfile.ZipFile(io.BytesIO(pack)) as z:
            assert z.testzip() is None
            lines=table(z.read("生产清单.csv"))[1:]
            seq=dict(pr.press_assets(job))
            assert set(z.namelist())=={k+".pdf" for k in seq}|{"给印厂.txt","生产清单.csv"}
            assert {row[0] for row in lines}==set(seq)
            for code,p in seq.items():
                raw=z.read(code+".pdf")
                err=pdf_details(raw,code,p["art"],job['prices'][p['kind']+'-P']['material'])
                records.append(err)
        with independent.open(stream=doc.report(job,"样例"),filetype='pdf') as f:
            assert len(f)==4
            content="\n".join(p.get_text() for p in f)
            assert "效果示意" in content and st.bill(job)["upper"] in content and st.fmt(st.bill(job)["gross"]) in content
    check("用独立 PDF 引擎核对两套全量生产包与两份客户提案",files=len(records),crop_lines=len(records)*8,max_mm_error=max(records))
    a={"w":50,"h":50,"b":3,"source":"raster"}
    good=pill("A",(662,662),"PNG")
    label,_=pr.validate_source(a,good)
    assert "300.3 ppi" in label,label
    with rejects("低于"):pr.validate_source(a,pill("A",(661,661),"PNG"))
    with rejects("长宽"):pr.validate_source(a,pill("A",(662,550),"PNG"))
    with rejects("有效"):pr.validate_source(a,pill("",(662,662),"PNG"))
    with rejects("合并"):pr.validate_source(a,pr.image_bytes(Image.new("RGBA",(662,662),'red'),"PNG"))
    with rejects("单页稿"):pr.validate_source(a,b"%PDF-invalid test")
    p=db.get_point(j,"B01")
    p["art"].update(a)
    raw,_=pr.get_press(j,p,good)
    pdf_details(raw,"B01-P",a,j["prices"]["booth-P"]["material"])
    def photo_pdf(n,scale=1,nested=False,plain_font=False):
        buf=io.BytesIO()
        side=56*pr.mm
        c=pr.page_bytes(buf,(side,side))
        if nested:
            c.beginForm("nested",0,0,side,side)
        im=pr.ImageReader(io.BytesIO(pill("A",(n,n),"PNG")))
        c.drawImage(im,0,0,side,side)
        if nested:
            c.endForm()
            c.scale(scale,scale)
            c.doForm("nested")
        if plain_font:
            c.setFont("Helvetica",10)
            c.drawString(12,22,"outlines required")
        c.showPage()
        c.save()
        return buf.getvalue()
    for nested in (False,True):
        accepted=photo_pdf(662,nested=nested)
        assert "300.3 ppi" in pr.validate_source(a,accepted)[0]
        pdf_details(pr.get_press(j,p,accepted)[0],"B01-P",a,j["prices"]["booth-P"]["material"])
        with rejects("低于"):pr.validate_source(a,photo_pdf(661,nested=nested))
    with rejects("低于"):pr.validate_source(a,photo_pdf(662,2,True))
    with rejects("字体"):pr.validate_source(a,photo_pdf(662,plain_font=True))
    custom=dict(a,minPpi=150,ppiNote="测试约定 03，仅限本款")
    with rejects("确认依据"):pr.validate_source(dict(custom,ppiNote=""),good)
    with rejects("标牌"):pr.validate_source(dict(custom,minPpi=200),good)
    for small in (pill("A",(331,331),"PNG"),photo_pdf(662,2,True)):
        with rejects("低于"):pr.validate_source(a,small)
        assert "约定 150" in pr.validate_source(custom,small)[0]
    with rejects("低于"):pr.validate_source(custom,photo_pdf(660,2,True))
    with rejects("低于"):pr.validate_source(custom,pill("A",(330,330),"PNG"))
    check("位图临界分辨率、空白、透明、比例、嵌套 PDF 放大、未嵌字体与损坏稿",accepted_px=662,rejected_px=661,effective_ppi=label)

def revision_checks():
    base=st.make_project(st.ROOT_CASES["market"])
    custom=copy.deepcopy(base)
    custom["overrides"]={"B03-P":dict(custom["prices"]["booth-P"],supply="客户自备")}
    custom=st.check_job(custom)
    assert st.bill(custom)["gross"]=="6474.06"
    assert st.changes(base,custom)["stop"]==["B03-P"]
    assert st.changes(custom,base)["prints"]==["B03-P"]
    assert len(list(pr.press_assets(custom)))==14
    spot=db.get_point(custom,"B03")
    assert "客户自备" in db.safe_view(spot,custom)["art"]["material"]
    assert not db.safe_view(spot,custom)["hasRef"]
    old=copy.deepcopy(base)
    db.get_point(old,"D01")["ref"]="a"*64
    changed=copy.deepcopy(old)
    db.get_point(changed,"D01")["art"]["arrow"]="left"
    assert st.detach_old_references(old,changed)==["D01"] and not db.get_point(changed,"D01")["ref"]
    assert db.get_point(old,"D01")["ref"]=="a"*64
    no_wall=copy.deepcopy(custom)
    no_wall["points"]=[p for p in no_wall["points"] if p["kind"] not in ("wall","sign")]
    assert not st.warnings(no_wall) and len(st.reminders(no_wall))>=2
    assert any("客户自备" in r[-1] for r in table(doc.site_csv(custom,"V2",{})))
    assert "客户自备" in read_all(doc.report(custom,"V2"))
    check("B03 台卡改为客户自备，清单留项为零，生产只出 14 款，发停印通知，现场仍有来源和核对任务")
    newer=st.revise(base,dict(base['info'],sessions=2,budget=0))
    oldcost=st.bill(newer)["gross"]
    newer["prices"]["booth-P"]["once"]=True
    assert Decimal(oldcost)-Decimal(st.bill(newer)["gross"])==Decimal("279.84")
    d=st.changes(base,newer)
    assert set(d["prints"])=={"A01-P","R01-P","D01-P"}
    with zipfile.ZipFile(io.BytesIO(pr.factory_pack(newer,lambda k:None,"V2",d["prints"],old=base))) as z:
        lines=table(z.read("生产清单.csv"))[1:]
        assert len(lines)==3 and all(r[7]=="1" for r in lines)
        assert all(r[3:6]==['1','2','1'] for r in table(z.read("改版通知.csv"))[1:])
    lesser=copy.deepcopy(base)
    lesser["points"].pop()
    lesser["info"]["count"]-=1
    d=st.changes(newer,lesser)
    assert set(d['reduced'])=={"A01-P","R01-P","D01-P"} and not d["prints"] and d["stop"]==["B12-P"]
    with zipfile.ZipFile(io.BytesIO(pr.factory_pack(lesser,lambda k:None,"V3",d['prints'],old=newer))) as z:
        assert not any(p.endswith(".pdf") for p in z.namelist())
        changes=table(z.read("改版通知.csv"))[1:]
        assert len(changes)==4 and all(r[5]=="0" for r in changes)
    sign=copy.deepcopy(lesser)
    db.get_point(sign,"D01")["art"]["arrow"]="left"
    assert st.changes(lesser,sign)["prints"]==["D01-P"]
    assert pr.print_changes(lesser,sign,"V4")[0][2].startswith("换稿")
    check("两场复用台卡只出一套，差额 279.84 元，增印只计差额，撤点停印、减量和换稿分别核对")


def triage():
    from playwright.sync_api import sync_playwright
    import base64
    # Same blue background and browser typography as the previous independent audit.
    with sync_playwright() as w:
        b=w.chromium.launch()
        p=b.new_page()
        variants=[]
        for s in ("入口 A","出口 B","","入口 A","入口 B"):
            encoded=p.evaluate("""t=>{let c=document.createElement('canvas');c.width=800;c.height=500;
             let g=c.getContext('2d');g.fillStyle='#153768';g.fillRect(0,0,800,500);g.fillStyle='white';
             g.font='bold 104px Arial';g.fillText(t,90,290);return c.toDataURL()}""",s)
            raw=base64.b64decode(encoded.split(",")[1])
            variants.append(pr.clean_image(raw)[0])
        b.close()
    reference=pr.get_image(variants[0])
    got=[vi.compare(x,reference,"入口 A") for x in variants[1:]]
    assert [t["status"] for t in got]==["suspect","suspect","review","suspect"],got
    assert all(t["status"] in ("suspect","review") for t in got)
    assert vi.compare(pill("已安装"),None)["status"]=="review"
    check("蓝底导视牌同色换字、空白、相同、末尾单字符变化，无自动验收",rows=got)
    job=st.make_project(st.ROOT_CASES["market"])
    p=db.get_point(job,"D01")
    previous=os.environ.get("T05_NO_OCR")
    os.environ["T05_NO_OCR"]="1"
    results=[]
    try:
        assert vi.compare(variants[-1],reference,"入口 A")["status"]=="suspect"
        for start,end in [("up","down"),("down","up"),("left","right"),("right","left")]:
            p["art"]["arrow"]=start
            ref=pr.render_pdf(pr.get_press(job,p)[0],820,True)
            p["art"]["arrow"]=end
            wrong=pr.render_pdf(pr.get_press(job,p)[0],820,True)
            got=vi.compare(pr.image_bytes(wrong),ref,"活动入口",start)
            assert "箭头疑似反向" in "".join(got["hints"]),got
            assert vi.compare(pr.image_bytes(ref),ref,"活动入口",start)["status"]=="review"
            results.append(start)
        assert vi.compare(pill(""),None)["status"]=="suspect"
    finally:
        if previous is None:os.environ.pop("T05_NO_OCR",None)
        else:os.environ["T05_NO_OCR"]=previous
    check("关闭本机识字后，四个方向各测试一次反向与正向模板画面，均需人工验收",directions=results)

def operations(loc):
    path=loc/"site.sqlite3"
    db.init(path)
    def release(s):
        return s.publish("market",s.read("market")["rev"],"王工","仅在临时测试库模拟签样",True)
    with db.connect(path,True) as s:
        j=s.job("market")
        j["info"].update(client="PrivateClient-test",notes="privateNoteOnly",company="演练公司",scope="不含未列服务")
        p=db.get_point(j,"D01")
        p["note"]="internalInstallNote"
        j["prices"]["chair"]["price"]="39.85"
        j["prices"]["chair"]["once"]=True
        s.save("market",1,j,"填写内部备注")
        with rejects("更新"):s.save("market",1,j,"旧窗口")
        s.audit("market",2,0)
        j["info"]["company"]="内部试排团队"
        s.save("market",3,j,"换署名")
        assert s.snapshot("market")["audit"]["issues"]==0
        j["prices"]["booth"]["price"]="206"
        s.save("market",4,j,"按单价更新")
        assert s.snapshot("market")["audit"]["stale"]
        with rejects("过期"):release(s)
        s.audit("market",5,0)
        assert release(s)==1
        v=s.read("market")["rev"]
        newjob=st.make_project(dict(st.ROOT_CASES["forum"],title="新的展会",notes="",client="",photo="",concept=""))
        other=s.create(newjob,rate_source={"id":"market","rev":v})
        x=s.snapshot(other)
        assert x["job"]["prices"]["chair"]["price"]=="39.85"
        assert not x["job"]["prices"]["chair"]["once"]
        assert "PrivateClient-test" not in db.dump(x) and not x['tasks'] and not x['version']
    check("旧窗口提交被拒，改署名保留核对记录，变更报价触发复核，跨项目只复制约定的标准价表")
    gate=Barrier(6)
    def collide(n):
        gate.wait()
        try:
            with db.connect(path,True) as s:
                s.submit("market",1,"A01",0,"搭建"+str(n),"缺配重")
            return 200
        except st.Reject as e:return e.status
    with ThreadPoolExecutor(6) as pool:ret=list(pool.map(collide,range(6)))
    assert ret.count(200)==1 and ret.count(409)==5,ret
    def parallel(n):
        with db.connect(path,True) as s:
            s.submit("market",1,"B%02d"%n,0,str(n),"缺固定夹")
    with ThreadPoolExecutor(6) as pool:list(pool.map(parallel,range(1,13)))
    with db.connect(path,True) as s:
        assert len(s.tasks("market",1))==13 and len(s.history("market","A01"))==1
        entry=s.tasks("market",1)["A01"]
        with rejects("照片"):s.review("market",1,"A01",entry["seq"],"主管","approved","")
        with rejects("不存在"):s.submit("market",1,"Z99",0,"无效","失败")
        with rejects("换版"):s.submit("market",2,"A01",0,"无效","失败")
    check("六人同时报同一点位仅一条写入，其他十二处并行报告无丢失，缺料不能当验收",same_point=ret,other_points=12)
    with db.connect(path,True) as s:
        j=s.job("market",1)
        p=db.get_point(j,"D01")
        ref=s.reference("market",j,p)
        right=pr.image_bytes(ref)
        wrong=pill(" ")
        data,hints=s.inspect("market",1,"D01",0,wrong)
        assert hints["status"]=="suspect"
        s.submit("market",1,"D01",0,"WorkerOnly","",data,hints)
        t=s.tasks("market",1)["D01"]
        with rejects("人工确认"):s.review("market",1,"D01",t["seq"],"主管","approved","")
        with rejects("已用于"):s.submit("market",1,"R01",0,"安装02","",data,hints)
        s.review("market",1,"D01",t["seq"],"主管","redo","补拍")
        seq=s.tasks("market",1)["D01"]["seq"]
        with rejects("新照片"):s.submit("market",1,"D01",seq,"WorkerOnly","",data,hints)
        with rejects():s.inspect("market",1,"D01",seq,b"not-img")
        assert s.tasks("market",1)["D01"]["photo"]==t["photo"]
        data,hints=s.inspect("market",1,"D01",seq,right)
        s.submit("market",1,"D01",seq,"WorkerOnly","",data,hints)
        seq=s.tasks("market",1)["D01"]["seq"]
        s.review("market",1,"D01",seq,"主管","approved","位置无误")
        seq=s.tasks("market",1)["D01"]["seq"]
        with rejects("先退回"):s.submit("market",1,"D01",seq,"替换","受阻")
        assert len(s.history("market","D01"))==4
    check("损坏照片、同图跨点复用、返工原图、跳过原因和验收后覆盖被拒，四次状态变化可追溯")
    with db.connect(path,True) as s:
        crew=db.dump(s.brief("market",1))
        export=read_all(doc.report(j,"V1"))
        tasks=s.tasks("market",1)
        internal=read_all(doc.report(j,"V1",tasks))
        for body in (crew,export,internal):
            assert all(k not in body for k in ("privateNoteOnly","PrivateClient-test",t["photo"]))
        for k in ("WorkerOnly","internalInstallNote"):
            assert k not in export
        assert "WorkerOnly" not in crew and "prices" not in crew and "source" not in crew and "photo" not in crew
        assert "报价" not in internal and st.fmt(st.bill(j)["gross"]) not in internal
        rows=table(doc.site_csv(j,"V1",tasks))
        assert len(rows)==16 and sum(r[12]=='已验收' for r in rows)==1
        assert all(r[0].startswith("'") for r in table(pr.csvfile(["头"],[["=1+2"],["  @code"],["-1%"]]))[1:])
        with rejects("找不到"):s.file(other,t["photo"],"evidence")
    check("报价、客户提案、施工端、内部进度表及照片隔离核对，CSV 文字防误执行")
    with db.connect(path,True) as s:
        j=s.job("market")
        j['prices']['booth']['price']="204.5"
        s.save("market",s.read('market')["rev"],j,"只改单价")
        s.audit("market",s.read('market')["rev"],0)
        assert release(s)==2
        snap=s.snapshot("market")
        assert snap["tasks"]["D01"]["status"]=="approved" and not snap["versions"][0]["delta"]["prints"]
        db.get_point(j,"D01")["art"]["arrow"]="left"
        s.save("market",s.read("market")["rev"],j,"导向变更")
        assert s.snapshot("market")["tasks"]["D01"]["status"]=="approved" and s.snapshot("market")["pending"]
        assert release(s)==3
        snap=s.snapshot("market")
        assert "D01" not in snap["tasks"] and "A01" in snap["tasks"] and snap["versions"][0]["delta"]["prints"]==["D01-P"]
        assert s.tasks("market",1)["D01"]["status"]=="approved"
        assert db.get_point(s.job("market",1),"D01")["art"]["arrow"]=="up"
        with rejects("换版"):s.submit("market",2,"D01",0,"老链接","错误")
        s.archive("market",snap["rev"])
        with rejects("关闭"):s.brief("market",3)
        s.archive("market",s.read("market")["rev"])
    check("仅改价格沿用已验收点位，草稿期间不影响旧版，改变导视方向后仅该点重新打卡，归档关闭现场")
    saved=path.parent/"backups"/db.backup(path)
    with db.connect(saved) as s:
        assert s.snapshot("market")["version"]==3
        assert s.file("market",t["photo"],"evidence")[1] and len(s.history("market","D01"))==5
    check("数据库重连及独立备份读回，包括历史版本、原验收和图片")
    with db.connect(path,True) as s:
        s.coordinate("market",s.read("market")["rev"],3,dict(gate="本次转运门"))
        j=s.job("market")
        j["info"]["venue"]="另一栋楼"
        s.save("market",s.read("market")["rev"],j,"场地变更")
        assert release(s)==4
        assert not s.instructions("market",4) and not s.tasks("market",4)
        assert s.instructions("market",3)["gate"]=="本次转运门"
    check("改场地时旧施工交底和验收不跨场沿用，历史交底保留")


def roles(loc):
    app=App(loc/"roles.sqlite3")
    try:
        with db.connect(app.path,True) as s:
            s.publish("market",1,"授权演练","演练核对",True)
        origin=app.launch("127.0.0.1",0,True).origin
        grant=app.grant('market',1,'127.0.0.1')
        tok=grant['url'].split('#')[-1]
        opener=build_opener(ProxyHandler({}))
        def get_status(token):
            req=Request(origin+"/crew-api/brief",headers=({"Authorization":"Bearer "+token} if token else {}))
            try:
                with opener.open(req,timeout=5) as resp:
                    assert json.loads(resp.read())["id"]=="market"
                    return resp.status
            except HTTPError as e:
                return e.code
        assert get_status(tok)==200 and get_status(None)==403
        with rejects("失效"):app.authorize("192.168.1.1","Bearer "+tok)
        replacement=app.grant("market",1,"127.0.0.1",True)['url'].split("#")[-1]
        assert get_status(tok)==403 and get_status(replacement)==200
        app.revoke("market")
        assert get_status(replacement)==403
        check("限项目入口、不同网卡、重发和主动关闭后的访问控制")
    finally:
        app.close()

def main():
    start=time.monotonic()
    with tempfile.TemporaryDirectory() as tmp:
        math_checks()
        spatial()
        print_checks()
        revision_checks()
        triage()
        operations(Path(tmp))
        roles(Path(tmp))
    duration=round(time.monotonic()-start,2)
    report=dict(at=datetime.datetime.now().astimezone().isoformat(),results=entries,seconds=duration,
             scope="临时库及模拟文件。未做真实工地、客户签收、准确率统计或印厂打样。")
    target=ROOT/("evidence" if "--save" in sys.argv else "tmp")
    target.mkdir(exist_ok=True)
    (target/"core.json").write_text(json.dumps(report,indent=2,ensure_ascii=False),"utf-8")
    print("结果",len(entries),"组通过，用时",duration,"秒")

if __name__=="__main__":
    main()

