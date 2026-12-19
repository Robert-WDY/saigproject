"""Produce shareable *fictional* exercises with no access to studio.sqlite3."""
from pathlib import Path
import sys,io,zipfile,json,hashlib,csv,copy,time,math,datetime
from decimal import Decimal
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT),str(ROOT/".deps")]
from studio import ROOT_CASES,make_project,bill,changes,revise,check_job
from press import (ROOT,INK,REG,BOLD,PDF_LOCK,mm,page_bytes,text,rect,get_press,render_pdf,
                   image_bytes,csvfile,size_table,factory_pack,press_assets)
from records import get_point
from reportlab.lib.colors import HexColor
from documents import report,site_csv,quote_csv,poly
from PIL import Image
samples=ROOT/"output/examples"
pdfs=ROOT/"output/pdf"
xls={
 "07-阅读节基准.xlsx":"C0B01C26ACC8B8774CFF0951CB49863DC26A69C38C877E4E93716EF73EBB85F3",
 "08-阅读节五改.xlsx":"4EFEA6B74DCD9392F13ED8609EDA4AFDBD4B4A29C2670DC1F89C0248CED7A09B"
}
# An explicit list of demo files doubles as the portable package allow-list.
venue_files=("物料报价.csv","施工点位.csv","画面尺寸表.csv","印刷全套.zip","进场与验收.pdf")
cases=("沿江手作市集","江城创意发布日")
source_files=[f"B{i:02d}-P.pdf" for i in range(1,11)]
exercise_files=["报价核对/"+p for p in xls]+[
  "现场演练/独立施工点位.csv","现场演练/市集调整分工.csv","试用记录表.csv",
  "报价核对/市集-原回签.csv","报价核对/市集-五处改动.csv",
  "现场演练/D01-反向.jpg","现场演练/D01-改正.jpg","现场演练/D01-缺字.jpg",
  "批量换稿/尺寸表.csv",*["批量换稿/设计稿/"+n for n in source_files]]
example_files=exercise_files+["批量换稿/十款出稿.zip","市集改版/两款增改.zip","市集改版/十四摊报价.csv",
 "演练步骤.txt",*[case+"/"+n for case in cases for n in venue_files]]
proposal_files=[t+"-客户提案.pdf" for t in cases]+["沿江手作市集-十四摊调整稿.pdf"]
pens=[("#913b26","#f6bf78"),("#214c46","#d3e1b7"),("#2d4259","#b5d8dc"),("#674360","#ecbbc4"),
      ("#7b543b","#e7c7a3"),("#355a76","#ebcb76"),("#974b34","#ffdcb2"),("#476248","#f8d077"),
      ("#513c36","#efb794"),("#803e54","#f6d6c5")]
titles=["陶器","织物","木作","花束","皮具","蓝染","香氛","绿植","咖啡","纸艺"]
sizing=[(297,210,3),(210,297,3),(320,180,3),(200,200,2),(300,180,3),(210,148,2),(250,210,3),(380,180,4),(400,250,5),(297,210,3)]

def source_design(ix,code,art):
    """Draw a stand-alone bleed-inclusive file, independent from the app's linked design."""
    w,h,b=(art[k]*mm for k in ("w","h","b"))
    buf=io.BytesIO()
    c=page_bytes(buf,(w+2*b,h+2*b))
    c.setTitle(code+" / 手作市集分区牌 / 设计原稿")
    col,light=pens[ix-1]
    c.translate(b,b)
    cream="#fbf2e6"
    rect(c,-b,-b,w+2*b,h+2*b,cream)
    rect(c,-b,h*.775,w+2*b,h*.225+b,col)
    rect(c,-b,-b,w+2*b,h*.125+b,col)
    text(c,"沿江手作市集",w*.065,h*.856,h*.073,cream,BOLD,w*.55)
    text(c,"MAKERS   /   "+str(ix).zfill(2),w*.933,h*.864,h*.038,light,BOLD,w*.285,"right")
    text(c,art["text"],w*.066,h*.607,h*.081,col,REG,w*.403)
    text(c,titles[ix-1],w*.056,h*.337,h*.205,col,BOLD,w*.425)
    text(c,"W U H A N    /    D E C    2 0 2 6",w*.068,h*.207,h*.032,col,REG,w*.437)
    text(c,code+"     /     手作 · 沿江",w*.066,h*.045,h*.04,cream,REG,w*.8)
    size=min(h*.26,w*.202)
    c.saveState()
    c.translate(w*.727,h*.445)
    c.setFillColor(HexColor(light))
    c.circle(0,0,size,fill=1,stroke=0)
    def circle(x,y,r,color):
        c.setFillColor(HexColor(color))
        c.circle(x*size,y*size,r*size,fill=1,stroke=0)
    if ix in (1,7):
        for t,s in ((-.25,.75),(.34,.54)):
            outline=[(-.26,0),(-.42,.15),(-.52,.65),(-.23,1.12),(-.23,1.5),(.23,1.5),(.23,1.12),(.52,.65),(.42,.15),(.26,0)]
            poly(c,[((t+dx*s)*size,(dy*s-.58)*size) for dx,dy in outline],col if t<0 else cream)
            rect(c,(t-.415*s)*size,(s*.52-.58)*size,.83*s*size,.073*size,light)
    elif ix in (4,8,10):
        for k in range(8+ix%4):
            theta=2*math.pi*k/(8+ix%4)
            circle(.44*math.cos(theta),.44*math.sin(theta),.235,col if k%2 else cream)
        circle(0,0,.26,cream)
        circle(0,0,.12,col)
    elif ix==9:
        circle(.435,-.02,.31,col)
        circle(.435,-.02,.19,light)
        rect(c,-size*.58,-size*.44,size*1.01,size*.69,col)
        rect(c,-size*.73,-size*.54,size*1.35,size*.07,col)
        for n in (-1,0,1):
            circle((n*.21-.04),.4+(n%2)*.1,.06,cream)
    else:
        for k in range(7):
            c.saveState()
            c.rotate((-1)**k*(ix+4))
            rect(c,-size*.64,size*(-.62+k*.18),size*1.28,size*.098,cream if k%2 else col)
            c.restoreState()
    c.restoreState()
    c.showPage()
    c.save()
    return buf.getvalue()

def put(where,raw):
    where.parent.mkdir(exist_ok=True,parents=True)
    where.write_bytes(raw)

def read_csv(raw):
    return list(csv.reader(io.StringIO(raw.decode("utf-8-sig"))))

def prepare():
    for name,digest in xls.items():
        p=samples/"报价核对"/name
        if not p.exists():
            put(p,(ROOT.parent/"saig27/samples"/name).read_bytes())
        assert hashlib.sha256(p.read_bytes()).hexdigest().upper()==digest
    start=time.perf_counter()
    traces=[]
    for key in ("market","forum"):
        before=time.perf_counter()
        job=make_project(ROOT_CASES[key])
        name=job['info']['title']
        folder=samples/name
        tag="样例 · 执行版 V1"
        put(pdfs/(name+"-客户提案.pdf"),report(job,tag))
        put(folder/"物料报价.csv",quote_csv(job))
        put(folder/"施工点位.csv",site_csv(job,tag,{}))
        put(folder/"画面尺寸表.csv",size_table(job))
        put(folder/"印刷全套.zip",factory_pack(job,lambda _:None,tag))
        handover=dict(arrive=job["info"]["day"]+"T08:00",leave=job["info"]["day"]+"T18:00",
             gate="北侧装卸口，按编号分区卸货",contact="现场统筹（演练）",
             note="先复尺并标出通道。导视组核对入口箭头，搭建组核对支架与配重。若有缺料，请在对应点位报告受阻。",updated="演练安排")
        put(folder/"进场与验收.pdf",report(job,tag,{},handover))
        traces.append(dict(name=name,points=len(job['points']),bill_lines=len(bill(job)["rows"]),
                           gross=bill(job)["gross"],artworks=len(dict(press_assets(job))),
                           seconds=round(time.perf_counter()-before,3)))
    base=make_project(ROOT_CASES["market"])
    q=quote_csv(base)
    put(samples/"报价核对/市集-原回签.csv",q)
    rows=read_csv(q)
    rows[1][4]="4900"
    rows[2][12]="13"
    rows[3][10]="311"
    del rows[5]
    rows[-1][1]+="整"
    put(samples/"报价核对/市集-五处改动.csv",csvfile(rows[0],rows[1:]))
    for key,arrow in (("反向","down"),("改正","up")):
        p=copy.deepcopy(get_point(base,"D01"))
        p["art"]["arrow"]=arrow
        ref=render_pdf(get_press(base,p)[0],820,True)
        put(samples/f"现场演练/D01-{key}.jpg",image_bytes(ref,quality=94))
    put(samples/"现场演练/D01-缺字.jpg",image_bytes(Image.new("RGB",ref.size,base["info"]["color"])))
    put(samples/"现场演练/独立施工点位.csv",csvfile(["点位编号","点位名称","安装位置","施工班组","安装要求","核对文案"],[
        ["E01","入口导视牌","东门内侧立柱旁","标识组","正面朝向大门，箭头向上","入口"],
        ["展区-02","合影背景板","中庭北墙","搭建组","检查两侧收口，左侧留出排队空间",""],
        ["R12","手册发放台","扶梯东侧","接待组","折页分两批送达，按交货单清点",""],
        ["W09","饮水点","走廊尽头","后勤组","备纸杯 100 只",""]]))
    put(samples/"现场演练/市集调整分工.csv",csvfile(["点位编号","班组","安装要求"],[
        ["B03","支援一组",""],["B04","支援二组","两人复核台卡朝向和位置"]]))
    measures=["轮次","方式","角色","任务","起始条件","用时秒","重复录入次数","需要协助次数","返工次数","漏项个数",
              "误报个数","下游可直接用（是或否）","发现问题与对应编号","失败或放弃原因","证据代号","改进建议"]
    pairs=[("客户经理","回应询价","原话缺尺寸与时间"),("设计师","形成客户提案","净区与照片已确认"),
           ("项目经理","调整规模并解释价差","12 改 16，预算 7200"),("报价员","核对回签","已封存的变更与基准"),
           ("制作负责人","十件送印前检查","交接原稿和尺寸表"),("现场主管","分工、退回与重拍","两部手机和一个错误方向"),
           ("收货人","核对还欠数","400 份实收 260，追加 50"),("项目经理","收尾与追溯","查看历史需求与变更依据")]
    put(samples/"试用记录表.csv",csvfile(measures,[["",mode,*item]+[""]*(len(measures)-5)
        for item in pairs for mode in ("原流程","场记")]))
    files={}
    incoming=copy.deepcopy(base)
    for ix,(w,h,b) in enumerate(sizing,1):
        p=get_point(incoming,f"B{ix:02d}")
        code=p["id"]+"-P"
        a=p["art"]
        a.update(w=w,h=h,b=b,file=code+".pdf")
        raw=source_design(ix,code,a)
        a["source"]=hashlib.sha256(raw).hexdigest()
        files[a["source"]]=raw
        put(samples/"批量换稿/设计稿"/a["file"],raw)
    incoming=check_job(incoming)
    keep={n.removesuffix(".pdf") for n in source_files}
    size=read_csv(size_table(incoming))
    put(samples/"批量换稿/尺寸表.csv",csvfile(size[0],[r for r in size[1:] if r[0] in keep]))
    put(samples/"批量换稿/十款出稿.zip",factory_pack(incoming,files.get,"换稿演练",keep))
    more=revise(base,dict(base["info"],count=14))
    diff=changes(base,more)
    assert diff["prints"]==["B13-P","B14-P"]
    put(pdfs/"沿江手作市集-十四摊调整稿.pdf",report(more,"样例 · 执行版 V2"))
    put(samples/"市集改版/十四摊报价.csv",quote_csv(more))
    put(samples/"市集改版/两款增改.zip",factory_pack(more,lambda _:None,"样例 · 执行版 V2",diff["prints"],base))
    steps="""场记  /  沿江手作市集演练
这里都是自拟数据。请先在示例项目试用。练习改动也会保存，切勿在真实项目上传这些测试照片。

1. 选“沿江手作市集”，保持默认 12 摊。导出客户 PDF，含税 6,497.38 元。
2. 在“物料报价 → 核对回签单”选“报价核对 / 市集-五处改动.csv”。五处为背板改宽、画面改税点、签到台改单价、入口导视底座缺行和大写多一字。再核对“市集-原回签.csv”，恢复无差异。
3. 单独测试旧式报价时，在“其他格式 Excel”把 08 作为新报价，07 作为原报价。两份都是自拟阅读节样表，供查漏和版本比较，不改变市集账单。
4. 在“印刷出稿 → 批量换稿”选“批量换稿 / 尺寸表.csv”和“设计稿”内十份 PDF。预览后可取消，或保存并先核查 B01 至 B10。台卡按块计价，总价不变，规格已变。保存后原回签过期。到物料报价导出新明细，演练时把它当模拟回签再核对，真实订单须取得对方重新确认的表，另核供应商单价。
5. 在样例中确认开工，确认依据可填“本机演练”。打开“施工打卡入口 → 打开打卡页”，输入工号。D01 选“定位与参考 → 选照片”，上传“现场演练 / D01-反向.jpg”。回负责人端写明“箭头朝上”并退回。再上传“D01-改正.jpg”，复核后验收。以上是生成的演练图，未在工地拍摄。
6. 在负责人端把摊位数从 12 改到 16，预览含税 7,459.86 元，超出 259.86 元。返回改为 14 摊，含税 6,978.62 元。保存草稿，导出新明细，再按第 4 步重核。确认改版后，旧链接失效，D01 的记录继续沿用，只需新增 B13-P 和 B14-P。\n7. 独立试用时，从“新建项目 → 只做印单”使用同一尺寸表和十份 PDF，保留原编号，不用填活动场地。在既有项目中也可添加一批 400 份折页，单独上传一张匹配尺寸的单页稿，分别登记到货和补交。
8. 已有现场点位时，点“新建项目 → 已有点位表”，使用“现场演练 / 独立施工点位.csv”。先核对四行文字位置和负责班组。可点 E01 上传参考图。另在市集的“现场验收 → 同步分工”导入“市集调整分工.csv”。B03 只换人，B04 改安装要求，确认后仅 B04 需复验。
9. 真实试用用“试用记录表.csv”记录原流程和场记。请轮换先后顺序，使用难度相近的两单。若任务无法完成，请如实登记。仅用项目代号，避免记录原始照片、客户姓名、电话或商业报价。"""
    put(samples/"演练步骤.txt",steps.replace("\n","\r\n").encode("utf-8-sig"))
    pack=io.BytesIO()
    with zipfile.ZipFile(pack,"w",zipfile.ZIP_DEFLATED) as z:
        for f in ["演练步骤.txt",*exercise_files]:
            z.writestr("场记演练/"+f,(samples/f).read_bytes())
    put(ROOT/"demo/演练文件.zip",pack.getvalue())
    meta=dict(cases=traces,seconds=round(time.perf_counter()-start,3),
        limits="已有样例参数与示意素材，从程序生成文件开始计时。未含客户沟通、测量、排版改稿、签样或生产。")
    put(ROOT/"evidence/产出记录.json",json.dumps(meta,ensure_ascii=False,indent=2).encode())
    print(json.dumps(meta,ensure_ascii=False))
    assert all((samples/name).is_file() for name in example_files)

if __name__=="__main__":
    prepare()
