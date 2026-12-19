"""Synthetic external installation sheet and team changes on an existing event."""
from pathlib import Path
import datetime,json,sys,tempfile,csv
from openpyxl import Workbook
from playwright.sync_api import sync_playwright,expect
from flow import (App,ROOT,wait,fill,nav,click,publish,dismiss,download,waitclose,screenshot,m,connect)
from order_flow import pdf,rows,snap,token,inside

def case(browser,app,base,out,proof,ok):
    errors=[]
    p=browser.new_page(locale="zh-CN",viewport=dict(width=1366,height=900))
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.set_default_timeout(6500)
    p.goto(base+"/#market/home")
    wait(p,"整单清单")
    nav(p,"field")
    click(p,"syncSite")
    sync=out/"分工.csv"
    def upload(lines):
        sync.write_text(lines,"utf-8-sig")
        p.locator("#workSheet").set_input_files(sync)
        inside(p,"parseSite")
    before=snap(base,p)
    upload("点位,班组,宽mm\nB03,甲组,\nB04,乙组,100000\nX404,丙组,")
    expect(p.locator(".modalError")).to_contain_text("第 3 行")
    expect(p.locator(".modalError")).to_contain_text("X404")
    assert snap(base,p)["rev"]==before["rev"]
    upload("点位,班组,安装备注,状态\nB03,甲组,,已验收\nB04,乙组,,")
    expect(m(p)).to_contain_text("逐项更改")
    inside(p,"saveSite");waitclose(p)
    expect(p.locator("tr[data-code=B03]")).to_contain_text("甲组")
    after=snap(base,p)
    assert before["bill"]==after["bill"] and not after["tasks"]
    assert sum(p1!=p2 for p1,p2 in zip(before["job"]["points"],after["job"]["points"]))==2
    ok("整单按编号同步班组，不改报价或状态。错尺寸和陌生编号拦截整表")
    click(p,"new");inside(p,"newSite")
    template=download(p,m(p).locator("[data-action=siteTemplate]"),out)
    assert len(rows(template.read_bytes()))==3
    fill(p,"title","冬日展 · 施工交接");fill(p,"venue","会展中心东馆");fill(p,"day","2027-01-08")
    upload("编号,点位名称,安装位置,班组\nE1,地贴,一号门,门厅组\ne1,墙,外厅,搭建组")
    expect(p.locator(".modalError")).to_contain_text("编号重复")
    book=Workbook()
    w=book.active;w.append(["施工交底·虚构练习"])
    w.append(["点位编号","点位名称","安装位置","班组","安装要求","核对文案","旧状态","内部单价"])
    w.append([7,"入口导视牌","东门内侧立柱旁","标识组","正面朝向东门","入口","已验收","不对外9988"])
    w["A3"].number_format="000"
    w.append(["展区-02","合影背景板","二层中庭北墙","搭建组","核实两侧收口和接缝","","完成","内部1234"])
    w.append(["R12","收资料台","中庭东侧电梯口","接待组","朝向签到通道","","",""])
    w.append(["W09","饮水点","走廊尽头","后勤组","备纸杯 100 只","","",""])
    w.append(["西门1","地贴","西门与通道交界","标识组","注意方向","展区","",""])
    w.append(["C09","签到手册","南侧服务台","后勤组","按箱清点，缺数上报","","",""])
    sheet=out/"现有点位表.xlsx";book.save(sheet)
    p.locator("#workSheet").set_input_files(sheet);inside(p,"parseSite")
    expect(p.locator("#siteParsed")).to_contain_text("007")
    expect(p.locator("#siteParsed")).to_contain_text("以下列不导入")
    inside(p,"startSite");waitclose(p);wait(p,"安装清单")
    pid=token(p)
    assert pid!="market"
    new=snap(base,p)
    assert len(new["job"]["points"])==6 and not new["bill"]["rows"] and not new["tasks"]
    assert "不对外9988" not in json.dumps(new,ensure_ascii=False)
    assert p.locator("nav button").count()==2 and "报价" not in p.locator("#content").inner_text()
    ok("Excel 格式化编号 007、汉字和横线保留，内部单价与旧状态不落入施工单")
    photo=ROOT/"output/examples/现场演练/D01-改正.jpg"
    p.locator("[data-action=sitePoint][data-code='007']").click()
    p.locator("#workRef").set_input_files(photo)
    inside(p,"editSitePoint");inside(p,"saveSite");waitclose(p)
    p.locator(".siteRef img").first.wait_for()
    expect(p.locator("#toast")).not_to_have_class("show",timeout=5500)
    screenshot(p,"14-已有点位表",proof)
    for width in (390,768,1366):
        p.set_viewport_size(dict(width=width,height=870))
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
    publish(p)
    assert p.locator("[data-action=fieldMode]:visible").count()==0
    p.locator("tr[data-code='展区-02']").click()
    expect(m(p)).to_contain_text("二层中庭北墙")
    assert "undefined" not in m(p).inner_text()
    dismiss(p)
    with connect(app.path) as store:
        brief=store.brief(pid,1)
        assert not {"budget","photo","prices","width"}.intersection(brief["info"])
        assert all("ref" not in t and "x" not in t for t in brief["points"])
    q=app.grant(pid,1,"127.0.0.1")
    phone=browser.new_page(locale="zh-CN",viewport=dict(width=375,height=812),is_mobile=True,has_touch=True)
    phone.on("pageerror",lambda e:errors.append(str(e)))
    phone.goto(q["url"]);fill(phone,"worker","甲-1");click(phone,"setPerson");wait(phone,"正面朝向东门")
    assert phone.locator("[data-action=map]").count()==0
    assert phone.evaluate("document.documentElement.scrollWidth<=innerWidth")
    phone.locator("#keyword").fill("东门内侧")
    assert phone.locator("#cards .task").count()==1
    phone.locator(".taskInfo").first.click()
    phone.locator("#crewRef img").wait_for(timeout=7500)
    assert "undefined" not in m(phone).inner_text()
    dismiss(phone)
    with phone.expect_file_chooser(timeout=6000) as fc:
        phone.locator('#cards [data-action=shoot][data-code="007"]').click()
    fc.value.set_files(photo)
    expect(phone.locator("#toast")).to_contain_text("已提交",timeout=20000)
    p.reload()
    p.locator("tr[data-code='007']").click()
    fill(p,"reason","已核对入口方向与现场要求")
    m(p).locator("[data-status=approved]").click();waitclose(p)
    expect(p.locator("#statusBlock h2")).to_contain_text("1 / 6")
    report=download(p,p.locator("button[data-kind=report]").first,out)
    text=pdf(report.read_bytes())
    assert "二层中庭北墙" in text and "签到手册" in text and "已验收" in text and "不对外" not in text,text[:180]
    tasks=download(p,p.locator("button[data-kind=tasks]").first,out)
    lines=rows(tasks.read_bytes())
    assert lines[1][1]=="007" and lines[1][7]=="已验收" and len(lines)==7
    assert "不对外" not in tasks.read_text("utf-8-sig")
    ok("施工单参考图与文字定位，模拟手机拍照复核。进度 1/6，两页 PDF 和清单无内部金额")
    click(p,"syncSite")
    lines[1][4]="增援组"
    with tasks.open("w",encoding="utf-8-sig",newline="") as f:
        csv.writer(f).writerows(lines)
    p.locator("#workSheet").set_input_files(tasks);inside(p,"parseSite")
    expect(m(p)).to_contain_text("增援组");inside(p,"saveSite");waitclose(p)
    nav(p,"home");publish(p)
    s2=snap(base,p)
    assert s2["version"]==2 and s2["tasks"]["007"]["status"]=="approved" and s2["tasks"]["007"]["fromVersion"]==1
    click(p,"syncSite")
    p.locator("#workSheet").set_input_files(tasks);inside(p,"parseSite")
    expect(p.locator(".modalError")).to_contain_text("版本与当前执行版不符")
    upload("点位编号,安装要求\n007,改为向北")
    expect(m(p)).to_contain_text("变更要求")
    inside(p,"saveSite");waitclose(p)
    assert snap(base,p)["tasks"]["007"]["status"]=="approved"
    nav(p,"home");publish(p)
    s3=snap(base,p)
    assert s3["version"]==3 and not s3["tasks"]
    with connect(app.path) as store:
        assert store.tasks(pid,1)["007"]["status"]=="approved"
        assert store.tasks(pid,2)["007"]["status"]=="approved"
        assert store.job(pid,3)["points"][0]["note"]=="改为向北"
    ok("修改班组沿用 V1 验收，拒绝旧版回填。改要求只在确认 V3 后重置该点，保留历史记录")
    nav(p,"home");p.locator("[data-action=sitePoint][data-code='007']").click()
    fill(p,"location","另一个馆");inside(p,"editSitePoint")
    expect(m(p)).to_contain_text("旧对照图已解除关联")
    inside(p,"saveSite");waitclose(p)
    assert not snap(base,p)["job"]["points"][0]["ref"]
    assert not errors,errors
    ok("改变安装位置后旧对照图解除关联。桌面 3 种宽度、手机 375 像素无整页横向溢出或脚本报错")

def main():
    checks=[]
    def ok(t):checks.append(t);print("OK",t,flush=True)
    proof=ROOT/("evidence" if "--save" in sys.argv else "tmp/site")
    proof.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as folder,sync_playwright() as pw:
        app=App(Path(folder)/"现场.sqlite3")
        browser=pw.chromium.launch(args=["--no-proxy-server"])
        try:
            base=app.launch("127.0.0.1",0,True).origin
            case(browser,app,base,Path(folder),proof,ok)
        finally:
            browser.close();app.close()
    rec={"at":datetime.datetime.now().astimezone().isoformat(),"scope":"合成 Excel 与 CSV、本机 Chromium 及模拟触屏，未接入真实工地","checks":checks}
    (proof/"施工清单.json").write_text(json.dumps(rec,ensure_ascii=False,indent=2),"utf8")

if __name__=="__main__":main()
