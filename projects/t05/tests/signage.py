"""Verify opt-in large-format preflight, proof appearance, packaging, and cancelling the last print."""
from pathlib import Path
import sys,zipfile,json,datetime,tempfile
from playwright.sync_api import sync_playwright,expect
from flow import App,ROOT,click,wait,fill,nav,m,waitclose,dismiss,download,paint
from order_flow import inside,get,rows,pdf,row,snap
from core_test import pdf_details
def run(browser,origin,td):
    p=browser.new_page(locale="zh-CN",viewport=dict(width=1340,height=870),accept_downloads=True)
    p.set_default_timeout(6500)
    p.goto(origin);wait(p,"整单清单")
    click(p,"new");inside(p,"newPrint");fill(p,"title","东侧展会标牌");inside(p,"startPrint")
    wait(p,"按原编号导入印单")
    # Size already includes 3 mm of bleed on each edge. 3600 / (600 mm ÷ 25.4) = 152.4 ppi.
    spot=paint(td,"标牌",(3600,2400))
    spec=td/"标牌.csv"
    spec.write_text("编号,设计稿,宽mm,高mm,出血mm,材质,交付处,份数\n展区E-7,"+spot.name+",594,394,3,哑光板,东门,2\n","utf-8-sig")
    p.locator("#sizesFile").set_input_files(spec);p.locator("#batchFiles").set_input_files(spot)
    inside(p,"checkIndependent");expect(m(p).locator(".modalError")).to_contain_text("低于当前 300")
    m(p).locator(".specialPpi summary").click();p.locator("#signProfile").check()
    inside(p,"checkIndependent");expect(m(p).locator(".modalError")).to_contain_text("确认依据")
    fill(p,"ppiNote","内测凭据-1173");inside(p,"checkIndependent");wait(p,"调整前后对照")
    inside(p,"commitPreview");waitclose(p);wait(p,"1 款印件")
    nav(p,"print");click(p,"quality");wait(p,"152.4 ppi");wait(p,"约定 150");dismiss(p)
    click(p,"publish");fill(p,"who","模拟签样人");fill(p,"note","假设指定标牌已签样")
    m(p).locator("[name=confirm]").check();inside(p,"publishNow");waitclose(p)
    pack=download(p,p.locator("[data-kind=press]"),td)
    with zipfile.ZipFile(pack) as z:
        item=z.read("展区E-7.pdf")
        pdf_details(item,"展区E-7",dict(w=594,h=394,b=3),"哑光板")
        sheet=rows(z.read("生产清单.csv"))[1]
        assert "约定 150" in sheet[8] and "152.4" in sheet[8] and sheet[7]=="2"
        assert "内测凭据" not in pdf(item) and "内测凭据" not in str(sheet)
    nav(p,"home");row(p,"展区E-7").click();inside(p,"editLot")
    inside(p,"removeLot");wait(p,"停印");inside(p,"commitPreview");waitclose(p)
    click(p,"publish");fill(p,"who","模拟签样人");fill(p,"note","取消印单")
    m(p).locator("[name=confirm]").check();inside(p,"publishNow");waitclose(p)
    cancel=download(p,p.locator("[data-kind=delta]"),td)
    with zipfile.ZipFile(cancel) as z:
        assert not [f for f in z.namelist() if f.endswith(".pdf")]
        assert rows(z.read("改版通知.csv"))[1][3:6]==["2","0","0"]
    return dict(sizeMm=[594,394],bleed=3,signInputPx=[3600,2400],effectivePpi=152.4,defaultAccepted=False,
                recordedSpecPpi=150,files=1,copies=2,stopPdfs=0,scope="模拟印厂规格和回执，不代替印厂打样")
if __name__=="__main__":
    with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
        td=Path(tmp);app=App(td/"test.sqlite3");browser=pw.chromium.launch()
        try:
            obj=run(browser,app.launch("127.0.0.1",0,True).origin,td)
            print(obj)
            if "--save" in sys.argv:
                obj["at"]=datetime.datetime.now().astimezone().isoformat()
                (ROOT/"evidence/标牌签样.json").write_text(json.dumps(obj,ensure_ascii=False,indent=2),"utf-8")
        finally:
            browser.close();app.close()
