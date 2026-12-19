"""Order-centred regression. All projects, statements, counts and evidence are synthetic."""
from pathlib import Path
import datetime,sys,os,zipfile,io,csv,json,tempfile,urllib.request,time
from contextlib import closing
import pymupdf as fitz
from playwright.sync_api import sync_playwright,expect
from flow import (App,ROOT,wait,fill,nav,click,publish,dismiss,download,waitclose,
                  screenshot,paint,m,connect)
from studio import Reject

def get(url):
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(url,timeout=15) as req:
        return json.loads(req.read())
def rows(data):
    return list(csv.reader(io.StringIO(data.decode("utf-8-sig"))))
def pdf(data):
    with fitz.open(stream=data,filetype="pdf") as doc:
        return "".join(page.get_text() for page in doc).replace(" ","").replace("\n","")
def inside(p,name):
    m(p).locator(f'[data-action="{name}"]:visible').first.click()
def row(p,code):
    return p.locator(f'#orderRows [data-code="{code}"]')
def token(p):
    return p.url.split("#")[-1].split("/")[0]
def snap(base,p):
    return get(base+"/api/state?pid="+token(p))
def sheet(p,path):
    p.locator("#sizesFile").set_input_files(path/"尺寸表.csv")
    p.locator("#batchFiles").set_input_files(sorted((path/"设计稿").glob("*.pdf")))
def new_client(p,base,root,out,add):
    nav(p,"home");click(p,"new")
    fill(p,"notes","下周做亲子活动，先报个价。内部专用甲乙")
    inside(p,"askClient")
    expect(m(p).locator("[name=followup]")).to_have_value(__import__("re").compile("主要邀请"))
    fill(p,"audience","亲子家庭")
    fill(p,"goal","让大家逛遍两个展区")
    p.locator("#venuePhoto").set_input_files(root/"demo/hall.jpg")
    p.locator("#venuePlan").set_input_files(paint(out,"示例净区",(800,600)))
    inside(p,"saveEnquiry");wait(p,"继续补充");dismiss(p);p.reload();wait(p,"待补询价")
    s=snap(base,p)
    assert len(s["enquiries"])==1
    initial=s["enquiries"][0]["body"]
    assert not initial["count"] and not initial["width"] and not initial["budget"]
    assert initial["photo"] and initial["plan"]
    click(p,"leads");inside(p,"resumeLead")
    expect(p.locator("[name=audience]")).to_have_value("亲子家庭")
    for key,value in dict(title="亲子冬日集",venue="北厅",count=6,width=16,depth=16,day="2027-01-06",time="11:00").items():fill(p,key,value)
    inside(p,"briefNext");expect(m(p).locator(".modalError")).to_contain_text("底图比例")
    assert len(snap(base,p)["enquiries"])==1
    fill(p,"depth",12);inside(p,"briefNext");waitclose(p);wait(p,"9 个点位")
    s=snap(base,p)
    assert not s["enquiries"] and s["id"]!= "market"
    assert all(s["job"]["info"][k]==initial[k] for k in ("goal","audience","photo","plan","notes"))
    nav(p,"home");wait(p,"逛遍两个展区")
    proposal=download(p,p.locator('[data-kind="proposal"]').first,out)
    txt=pdf(proposal.read_bytes())
    assert "内部专用甲乙" not in txt and "亲子家庭" in txt and "逛遍两个展区" in txt
    add("一句询价带照片和底图暂存，刷新续填，错误底图保留草稿，转活动后客户版有来宾及目标，无内部原话")
    return s["id"]

def order_checks(browser,base,root,out,proofs,add):
    context=browser.new_context(viewport=dict(width=1440,height=960),locale="zh-CN",accept_downloads=True)
    errors=[]
    context.on("page",lambda p:p.on("pageerror",lambda e:errors.append(str(e))))
    p=context.new_page();p.set_default_timeout(8000);p.goto(base);wait(p,"整单清单")
    p.locator('[data-mode="map"]').click()
    p.locator('#overviewVisual [data-code=B03]').click()
    expect(m(p)).to_contain_text("B03-P");expect(m(p)).to_contain_text("217.30")
    expect(m(p)).to_contain_text("23.32");expect(m(p)).to_contain_text("240.62")
    screenshot(p,"10-一行联查",proofs)
    inside(p,"jumpPoint")
    expect(p.locator("#inspector")).to_contain_text("B03")
    nav(p,"home");p.locator("#orderSearch").fill("往返")
    expect(row(p,"X01")).to_have_count(1);expect(row(p,"B03")).to_have_count(0)
    row(p,"X01").click();expect(m(p)).to_contain_text("480.00");expect(m(p)).to_contain_text("整单核算");dismiss(p)
    p.locator("#orderSearch").fill("")
    add("从首页点位图和清单联查 B03 报价、台体、画面及位置。X01 单独计价，仅列一次")
    new_client(p,base,root,out,add)
    p.goto(base+"/#market/home");p.reload();wait(p,"6,497.38")
    start=time.monotonic()
    click(p,"newLot")
    for k,v in dict(name="活动折页",target="签到处",qty=400,material="铜版纸",price="1.20",tax="6",w=297,h=210).items():fill(p,k,v)
    if proofs.name=="evidence":screenshot(p,"11-批量物料",proofs)
    p.locator("#lotFile").set_input_files(root/"output/examples/批量换稿/设计稿/B01-P.pdf")
    inside(p,"saveLot");wait(p,"6,977.38");inside(p,"lotBack")
    expect(m(p)).to_contain_text("B01-P.pdf");expect(m(p).locator("[name=qty]")).to_have_value("400")
    inside(p,"saveLot");wait(p,"6,977.38");inside(p,"commitPreview");waitclose(p)
    s=snap(base,p)
    assert len(s["job"]["points"])==15 and len(s["job"]["batches"])==1 and len(s["bill"]["rows"])==33
    assert s["bill"]["gross"]=="6977.38"
    p.locator("[data-tab=logistics]").click();row(p,"M01").click()
    expect(m(p)).to_contain_text("M01 × 400");expect(m(p)).to_contain_text("480.00")
    inside(p,"artEdit");expect(m(p)).to_contain_text("B01-P.pdf")
    proof=download(p,m(p).locator("[data-action=proofFile]"),out)
    assert proof.name=="M01-校样.pdf";dismiss(p)
    click(p,"deliver");wait(p,"给核价人");wait(p,"给施工和验收组");dismiss(p)
    publish(p);nav(p,"print");wait(p,"16 款画面")
    pack=download(p,p.locator('[data-kind=press]').first,out)
    with zipfile.ZipFile(pack) as z:
        assert len([k for k in z.namelist() if k.endswith(".pdf")])==16
        r=next(r for r in rows(z.read("生产清单.csv")) if r[0]=="M01")
        assert r[1]=="M01.pdf" and r[6:8]==["签到处","400"]
        assert "铜版纸" in pdf(z.read("M01.pdf"))
    add("400 份按整单计 480 元，只新增 1 个印件和 1 行报价。生产清单 400 份，安装任务仍为 15 个",round(time.monotonic()-start,3))
    nav(p,"home");row(p,"M01").click();inside(p,"openReceipt")
    fill(p,"qty",260);fill(p,"by","收货人甲");fill(p,"note","首批送货单 A12")
    inside(p,"saveReceipt");expect(m(p)).to_contain_text("还有 140 份")
    inside(p,"openReceipt");screenshot(p,"12-实收差额",proofs);dismiss(p)
    assert snap(base,p)["receipts"]["M01"]["total"]==260
    row(p,"M01").click();inside(p,"editLot");fill(p,"qty",450)
    inside(p,"saveLot");wait(p,"7,037.38");inside(p,"commitPreview");waitclose(p)
    assert snap(base,p)["delta"]["prints"]==["M01"]
    publish(p);nav(p,"print")
    delta=download(p,p.locator("[data-kind=delta]").first,out)
    with zipfile.ZipFile(delta) as z:
        notice=rows(z.read("改版通知.csv"))
        assert len(notice)==2 and notice[1][1]=="M01" and notice[1][3:6]==["400","450","50"]
        assert set(k for k in z.namelist() if k.endswith(".pdf"))=={"M01.pdf"}
    nav(p,"home");row(p,"M01").click();expect(m(p)).to_contain_text("还有 190 份")
    inside(p,"openReceipt")
    fill(p,"qty",190);fill(p,"by","收货人乙");fill(p,"note","第二车送货单 C13")
    inside(p,"saveReceipt");expect(m(p)).to_contain_text("已收齐")
    dismiss(p);click(p,"deliver")
    received=download(p,m(p).locator("[data-kind=received]"),out)
    assert rows(received.read_bytes())[1][5:8]==["450","450","0"]
    report=download(p,m(p).locator("[data-kind=report]"),out)
    rep=pdf(report.read_bytes())
    assert "批量物料交接" in rep and "已收齐" in rep and "7,037.38" not in rep
    dismiss(p)
    add("首批 260 份，订单 400 改 450。上版全印时补印 50，实收待补 190，二次到货后进度 PDF 与实收清单均收齐")
    print_only(p,base,root,out,proofs,add)
    assert not errors,errors
    context.close()

def print_only(p,base,root,out,proofs,add):
    started=time.monotonic()
    click(p,"new");inside(p,"newPrint");fill(p,"title","独立展会印单");fill(p,"day","2027-01-04")
    inside(p,"startPrint");wait(p,"按原编号导入印单")
    sheet(p,root/"output/examples/批量换稿");inside(p,"checkIndependent");wait(p,"调整前后对照")
    inside(p,"commitPreview");waitclose(p);wait(p,"10 款印件")
    s=snap(base,p)
    assert not s["job"]["points"] and not s["bill"]["rows"] and len(s["job"]["batches"])==10
    assert not p.locator("nav [data-page=cost]").count()
    assert "含税" not in p.locator("#content").inner_text()
    nav(p,"print");click(p,"quality");wait(p,"矢量 PDF");dismiss(p)
    click(p,"publish");wait(p,"确认印单");fill(p,"note","本机模拟第十版签样");fill(p,"who","印前检查员")
    m(p).locator("[name=confirm]").check();inside(p,"publishNow");waitclose(p)
    zfile=download(p,p.locator("[data-kind=press]").first,out)
    with zipfile.ZipFile(zfile) as z:
        assert z.testzip() is None
        assert {n for n in z.namelist() if n.endswith(".pdf")}=={f"B{k:02d}-P.pdf" for k in range(1,11)}
        assert len(rows(z.read("生产清单.csv")))==11
    nav(p,"home")
    p.set_viewport_size(dict(width=390,height=844));row(p,"B03-P").click()
    expect(m(p)).to_contain_text("320 × 180")
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    screenshot(p,"13-独立印单",proofs)
    dismiss(p)
    add("新建独立印单，直接导入原编号的尺寸表与十份矢量稿。签样后按原编号打包，没有虚构场地或报价",round(time.monotonic()-started,3))

def main():
    results=[]
    def add(label,secs=None):
        results.append(dict(check=label,browserSeconds=secs))
        print("OK",label,flush=True)
    evidence=ROOT/("evidence" if "--save" in sys.argv else "tmp/order")
    evidence.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as folder,sync_playwright() as pw:
        out=Path(folder)
        app=App(out/"new.sqlite3")
        browser=pw.chromium.launch(args=["--no-proxy-server"])
        try:
            origin=app.launch("127.0.0.1",0,True).origin
            order_checks(browser,origin,ROOT,out,evidence,add)
            with connect(app.path,True) as store:
                try:
                    store.receive("market",2,"M01",0,110,"经手","前次的重复提交")
                    raise AssertionError("旧版收货序号被接受")
                except Reject as error:
                    assert error.status==409
                current=store.receipts("market",2)["M01"]
                assert current["total"]==450
                store.receive("market",2,"M01",current["seq"],440,"更正人","10 份破损退回",True)
                assert store.receipts("market",2)["M01"]["total"]==440
                assert len(store.receipt_history("market","M01"))==4
                job=store.job("market")
                jv=store.read("market")["rev"]
                job["batches"][0]["target"]="外场入口"
                store.save("market",jv,job,"变更交接地点")
                assert not store.snapshot("market")["delta"]["keepReceipts"]
                store.publish("market",jv+1,"演练","改交付处",True)
                assert not store.receipts("market",3)
                assert store.receipts("market",2)["M01"]["total"]==440
                add("重复登记拦截，损坏退货可留痕更正，更换交付处后旧记录不计入新版")
        finally:
            browser.close();app.close()
    rec=dict(at=datetime.datetime.now().astimezone().isoformat(),checks=results,scope="虚构数据，本机 Chromium 自动流程。时长不含真实沟通、备稿、工厂和人工判断。")
    (evidence/"order.json").write_text(json.dumps(rec,ensure_ascii=False,indent=2),"utf8")
if __name__=="__main__":main()

