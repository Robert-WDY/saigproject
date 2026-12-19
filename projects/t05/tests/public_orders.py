"""Local walkthrough driven by separately saved, official source documents.
Usage: pass a directory containing yn.html, w1.html, w0.html, design.png, yn0.jpg, yn1.jpg and an empty output directory.
The input files are not redistributed with the launcher.
"""
from pathlib import Path
from datetime import datetime
import csv,json,sys,io,os,time
import pymupdf as fitz
from playwright.sync_api import sync_playwright,expect
from flow import App,ROOT,click,nav,wait,fill,m,download,waitclose,dismiss,screenshot,connect
from order_flow import snap,inside,rows,pdf
from studio import Reject
from press import csvfile
import tender
src,out=map(lambda x:Path(x).resolve(),sys.argv[1:3]);out.mkdir(parents=True,exist_ok=True)
if (out/"audit.json").exists():raise ValueError("请选择新的证据目录")
intro="https://zczx.ynnu.edu.cn/info/1023/1174.htm"
award="https://zczx.ynnu.edu.cn/info/1024/1179.htm"
news="https://www.ynnu.edu.cn/info/1061/11449.htm"
food="https://hqc.squ.edu.cn/info/1065/2656.htm"
db=out/"walk.sqlite3"
if db.exists():raise ValueError("已有数据")
trail=[]
def record(t,**more):
    print(t,flush=True);trail.append(dict(step=t,**more))
def grab(kind,code=""):
    return download(p,p.locator(f'[data-kind="{kind}"]'+(f'[data-code="{code}"]' if code else '')+':visible').first,out)
def import_html(file,url,title,place,day):
    click(p,"new");inside(p,"listInput")
    started=time.monotonic()
    p.locator("#listFile").set_input_files(src/file);inside(p,"listRead")
    p.locator("#listInfo").wait_for();elapsed=round(1000*(time.monotonic()-started));fill(p,"title",title);fill(p,"source",url)
    if place:fill(p,"venue",place)
    if day:fill(p,"day",day)
    m(p).locator("[name=archive]").check()
    m(p).locator("[name=outside]").check()
    inside(p,"listCreate");waitclose(p);p.locator(".sourceStats").wait_for()
    current=snap(base,p)
    a=current["scheduleAudit"];s=current["job"]["schedule"]
    record(file,source=url,readToFormMs=elapsed,id=current["id"],sha=s["digest"],scope=len(s["rows"]),subtotal=a["sourceSum"],cap=s["budget"],pending=a["pending"],reference=s["code"])
    assert not current["demo"] and not current["bill"]["rows"]
    assert not a["offer"] and not a["margin"]
    return current
def upload_proof():
    click(p,"new");inside(p,"newPrint");fill(p,"title","宿迁学院 · 店名板资料核验");inside(p,"startPrint")
    f=out/"原图试投尺寸表.csv";f.write_bytes(csvfile(["编号","设计稿","宽mm","高mm","出血mm","材质","交付处","份数"],
         [["3","design.png",2000,860,3,"KT 板写真","帐篷上店名",14]]))
    p.locator("#sizesFile").set_input_files(f);p.locator("#batchFiles").set_input_files(src/"design.png")
    inside(p,"checkIndependent");expect(m(p).locator(".modalError")).not_to_be_empty()
    err=m(p).locator(".modalError").inner_text()
    assert "比例" in err or "分辨率" in err,err
    screenshot(p,"04-印前拦截",out)
    record("宿迁公告中的设计附件整页试投被拒",reason=err)
    assert not snap(base,p)["job"]["batches"];dismiss(p)
def service_header():
    from press import page_bytes,text,rect,BOLD,REG,mm
    title="公费师范生专区"
    target=out/"Q11-服务区头-未签样.pdf"
    w,h=1206*mm,306*mm
    buf=io.BytesIO();c=page_bytes(buf,(w,h),trimBox=(3*mm,3*mm,w-3*mm,h-3*mm),bleedBox=(0,0,w,h))
    c.setTitle("Q11 · 服务区头 · 复盘校样，禁止投产")
    c.scale(mm,mm)
    svg=['<svg xmlns="http://www.w3.org/2000/svg" width="1206mm" height="306mm" viewBox="0 0 1206 306"><title>Q11 · 每边预留 3 mm 供试排</title>']
    for x,y,a,b,ink in [(0,0,1206,306,"#272361"),(0,0,21,306,"#ffbb52"),(48,236,45,9,"#ffbb52"),(968,49,194,54,"#ffbb52")]:
        rect(c,x,y,a,b,ink);svg.append(f'<rect x="{x}" y="{306-y-b}" width="{a}" height="{b}" fill="{ink}"/>')
    for label,x,y,pt,ink,font in [("2026   /   师范类高校毕业生双向选择洽谈会",110,230,23,"#e2dffb",REG),(title,44,70,123,"#ffffff",BOLD),("校样 · 未签样",990,65,24,"#272361",BOLD)]:
        text(c,label,x,y,pt,ink,font)
        svg.append(f'<text x="{x}" y="{306-y}" font-size="{pt}" font-family="Microsoft YaHei,sans-serif" font-weight="{700 if font==BOLD else 400}" fill="{ink}">{label}</text>')
    (out/"Q11-服务区头-可编辑.svg").write_text("\n".join(svg+["</svg>"]),"utf8")
    c.showPage();c.save();target.write_bytes(buf.getvalue())
    with fitz.open(target) as parsed:
        page=parsed[0];assert title in page.get_text()
        assert [round(n/mm) for n in (page.rect.width,page.rect.height,page.trimbox.width,page.trimbox.height)]==[1206,306,1200,300]
    click(p,"new");inside(p,"newPrint");fill(p,"title","Q11 服务区头 · 历史复盘未签样");inside(p,"startPrint")
    f=out/"Q11-单款校样.csv";f.write_bytes(csvfile(["编号","设计稿","宽mm","高mm","出血mm","材质","交付处","份数"],
         [["Q11",target.name,1200,300,3,"户外写真裱超卡板","服务区头校样",1]]))
    p.locator("#sizesFile").set_input_files(f);p.locator("#batchFiles").set_input_files(target)
    inside(p,"checkIndependent");wait(p,"调整前后对照");inside(p,"commitPreview");waitclose(p)
    state=snap(base,p);assert state["version"]==0 and len(state["job"]["batches"])==1
    nav(p,"print");click(p,"quality");wait(p,"矢量 PDF");screenshot(p,"07-单款校样",out);dismiss(p)
    record("另绘服务区头一款，仅用于校样。文案出自会后报道，不作校方原定稿",id=state["id"],trim="1200 × 300 mm",bleed="试用 3 mm",copies=1,version=0)
def walk():
    p.goto(base)
    # Launch against an empty, temporary DB. No example project is used as an input.
    wait(p,"整单清单")
    s=import_html("w0.html",food,"民族特色美食嘉年华","宿迁学院","")
    assert len(s["job"]["points"])==7 and s["job"]["schedule"]["budget"]=="20000" and not s["job"]["info"]["day"]
    assert not s["scheduleAudit"]["sourceSum"]
    assert "双面" in s["job"]["schedule"]["terms"] and "下午3:30" in s["job"]["schedule"]["deadline"]
    grab("questions");click(p,"listArt");grab("art");grab("drawing","3");dismiss(p)
    screenshot(p,"01-宿迁来表",out)
    upload_proof()
    a=import_html("yn.html",intro,"师范类毕业生双向选择洽谈会","","2026-03-26")
    info=a["job"]["info"]
    assert info["venue"].endswith("西区篮球场") and len(a["job"]["points"])==33
    check=a["scheduleAudit"]
    assert check["sourceSum"]=="99000.00" and [i["id"] for i in check["issues"]]==["Q07","Q08","Q18"]
    assert "2430" in check["actions"][0] and "1日内" in a["job"]["schedule"]["terms"]
    for w in [390,768,1440]:
        p.set_viewport_size({"width":w,"height":985});assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),w
    screenshot(p,"02-原表核对",out)
    notes=grab("questions");text=pdf(notes.read_bytes())
    assert "19.2" in text and "57.6" in text and "毛利" not in text
    click(p,"listCost");f=grab("internal");assert len(rows(f.read_bytes()))==34
    with p.expect_response("**/api/check") as checked:p.locator("#bidPrices").set_input_files(f)
    assert checked.value.ok
    expect(m(p).locator("#pricePreview")).to_contain_text("33 项未录齐")
    dismiss(p)
    click(p,"listArt");grab("art");grab("drawing","Q11");screenshot(p,"03-交接与分稿",out);dismiss(p)
    click(p,"diffList");p.locator("#compareFile").set_input_files(src/"w1.html");inside(p,"doCompare")
    expect(m(p)).to_contain_text("14 项金额变化")
    diff=download(p,p.locator("#saveDiff"),out)
    table=rows(diff.read_bytes());assert len(table)==34 and sum(tender.D(z[-2])for z in table[1:])==-27580
    screenshot(p,"06-两版核对",out);dismiss(p)
    click(p,"publish");fill(p,"who","资料复核");fill(p,"note","仅核对学校公开报道，不代表现场验收")
    m(p).locator("[name=confirm]").check();inside(p,"publishNow");waitclose(p);wait(p,"施工打卡入口")
    with connect(app.path) as store:
        brief=store.brief(a["id"],1)
        assert "99000" not in str(brief) and "margin" not in str(brief)
    click(p,"share");link=p.locator("#localCrew").get_attribute("href");dismiss(p)
    phone.goto(link);click(phone,"anonymous");wait(phone,"历史资料复核")
    assert phone.evaluate("document.documentElement.scrollWidth<=innerWidth")
    for code,file in [("Q03","yn0.jpg"),("Q19","yn1.jpg")]:
        phone.locator("#keyword").fill(code)
        with phone.expect_file_chooser() as ch:phone.locator("#cards h3[data-action=quickShoot]").first.click()
        ch.value.set_files(src/file)
        expect(phone.locator("#toast")).to_contain_text("已提交",timeout=15000)
    p.reload();wait(p,"施工打卡入口");p.locator('tr[data-code=Q03]').click()
    expect(m(p)).to_contain_text("历史公开资料");assert m(p).locator("[data-status=approved]").count()==0
    screenshot(p,"05-公开照片待核",out);dismiss(p)
    with connect(app.path,True) as store:
        tasks=store.tasks(a["id"],1)
        assert len(tasks)==2 and all(t["status"]=="review" for t in tasks.values())
        try:store.review(a["id"],1,"Q03",tasks["Q03"]["seq"],"资料复核","approved","报道页")
        except Reject as e:assert "历史资料" in str(e)
        else:raise AssertionError("历史照片不应验收")
    page=grab("accept");text=pdf(page.read_bytes())
    assert "0/33" in text and "历史资料" in text and "99000" not in text and "资料复核员" not in text
    with fitz.open(page) as doc:assert not any(pg.get_images() for pg in doc)
    record("两张活动报道照片进入待核，0 项签收。前后端均禁止冒充现场验收",source=news,photos=["yn0.jpg","yn1.jpg"])
    phone.close()
    b=import_html("w1.html",award,"师范类洽谈会 · 公布成交复核","","2026-03-26")
    assert b["scheduleAudit"]["sourceSum"]=="71420.00"
    click(p,"listCost");grab("internal");dismiss(p)
    pairs=[]
    for x,y in zip(a["job"]["schedule"]["rows"],b["job"]["schedule"]["rows"],strict=True):
        assert all(x[k]==y[k] for k in ("id","name","qty","unit","spec"))
        pairs.append([x["id"],x["name"],x["qty"],x["unit"],x["spec"],x["amount"],y["amount"],tender.D(y["amount"])-tender.D(x["amount"])])
    assert sum(tender.D(s[-1]) for s in pairs)==-27580
    assert [tender.D(row[-2]) for row in table[1:]]==[r[-1] for r in pairs]
    record("逐行对照原采购和结果，单位、数量、名称与规格一致",changed=sum(tender.D(r[-1])!=0 for r in pairs),difference=-27580)
    service_header()
if __name__=="__main__":
    with sync_playwright() as pw:
        app=App(db);base=app.launch("127.0.0.1",0,True).origin
        b=pw.chromium.launch(args=["--no-proxy-server"]);errors=[]
        p=b.new_page(viewport=dict(width=1440,height=985),locale="zh-CN")
        phone=b.new_page(viewport=dict(width=390,height=844),locale="zh-CN",is_mobile=True,has_touch=True)
        for tab in (p,phone):
            tab.on("pageerror",lambda e:errors.append(str(e)))
            tab.set_default_timeout(6500)
        try:
            walk();assert not errors,errors
            (out/"audit.json").write_text(json.dumps(dict(time=datetime.now().astimezone().isoformat(),steps=trail),ensure_ascii=False,indent=2),"utf8")
        except Exception:
            print(errors,p.locator(".modalError").all_text_contents()[:1]);p.screenshot(path=out/"error.png");raise
        finally:b.close();app.close()
