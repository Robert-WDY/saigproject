"""Real public procurement browser replay. Record no cookies, tokens or photos in the report."""
from pathlib import Path
import sys,time,json,io,csv,hashlib
from playwright.sync_api import sync_playwright,expect
BASE="https://projects.wuduoyi.cn/t05/"
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"浙江毕业典礼走查"
TMP=ROOT/"tmp/zime"
OLD="--before" in sys.argv
SOURCE="https://www.zime.edu.cn/zcglc/info/1009/2972.htm"
file=OUT/"01-校方比选单-脱敏.html"
events=[]
def record(label,**kw):
    print(label,str(kw)[:170],flush=True);events.append(dict(step=label,**kw))
    (OUT/("04-首次公网走查.json" if OLD else "10-修复后公网走查.json")).write_text(json.dumps(dict(url=BASE,when=time.strftime("%Y-%m-%d %H:%M:%S %z"),source=SOURCE,inputSha=hashlib.sha256(file.read_bytes()).hexdigest(),events=events),ensure_ascii=False,indent=2),"utf8")
def act(t,n):
    t.locator(f'[data-action="{n}"]:visible').first.click()
def click(n):act(p,n)
def inside(n):act(m,n)
def wait(t):expect(p.locator("body")).to_contain_text(t,timeout=24000)
def fill(n,v):m.locator(f'[name="{n}"]').fill(str(v))
def close():m.locator('[data-action="close"]').last.click()
def snap(name):p.screenshot(path=OUT/(name+".png"))
def read(f):
    p.locator("#listFile").set_input_files(f)
    with p.expect_response("**/api/listRead") as res:inside("listRead")
    data=res.value.json()
    if not res.value.ok:
        record(f.name,issue=data.get("error",""))
        expect(m.locator(".modalError")).not_to_be_empty()
        return False
    p.locator("#listInfo").wait_for()
    record(f.name,qty=len(data["rows"]),budget=data["budget"],deadline=data["deadline"],title=data["title"])
    return True
def start():
    p.goto(BASE if OLD else BASE+"?intake=1",wait_until="domcontentloaded",timeout=50000)
    p.locator("#content h2").first.wait_for()
    if OLD:click("new");inside("listInput")
    else:p.locator("#listFile").wait_for()
    if not read(file):
        snap("04-首次导入失败" if OLD else "意外故障")
        if not OLD:raise AssertionError("import failed")
        if not read(OUT/"02-原始八项.csv"):
            # Correct column names only. No example project, fabricated quantity or price.
            with (OUT/"02-原始八项.csv").open(encoding="utf-8-sig") as f:rows=list(csv.reader(f))
            rows[0]=["序号","名称","规格","数量","单位","单价","小计","备注"]
            fixed=TMP/"手工重排.csv"
            with fixed.open("w",encoding="utf-8-sig",newline="") as f:csv.writer(f).writerows(rows)
            assert read(fixed)
    if not m.locator('[name=title]').input_value():fill("title","浙江机电职业技术大学学生处毕业典礼舞美项目比选单")
    fill("venue","浙江机电职业技术大学 · 场馆待确认");fill("source",SOURCE)
    m.locator("[name=archive]").check()
    inside("listCreate");expect(m).not_to_be_visible(timeout=23000)
    p.locator(".sourceStats").wait_for()
    record("空白建单",id=p.url.split("#")[-1].split("/")[0],tabs=p.locator("nav").first.inner_text()[:100])
    if OLD:
        snap("04-原版建单");click("listArt");snap("04-原版交底")
        record("设计交底",text=m.inner_text()[:560],sameOrderUpload=m.locator("input[type=file]").count())
        close();click("listCost");record("核价首行",row=m.locator("tbody tr").first.inner_text()[:90]);close()
        return
    verify()
def main():
    global p,b,m
    with sync_playwright() as pw:
        b=pw.chromium.launch(args=["--no-proxy-server"])
        p=b.new_page(viewport={"width":1390,"height":950},locale="zh-CN")
        m=p.locator("#modal");p.set_default_timeout(30000)
        errors=[];p.on("pageerror",lambda e:errors.append(str(e)[:120]))
        try:start();assert not errors,errors
        except Exception:
            print("errors",errors,m.locator(".modalError").all_text_contents()[:1])
            p.screenshot(path=TMP/"failure.png");raise
        finally:b.close()
def grab(kind,name,code=""):
    q=f'[data-kind="{kind}"]'+(f'[data-code="{code}"]' if code else '')+':visible'
    with p.expect_download(timeout=17000) as file:p.locator(q).first.click()
    path=OUT/name
    file.value.save_as(path)
    return path
def verify():
    import pymupdf as fitz
    pid=events[-1]["id"]
    trace=[pid]
    def snapshot():
        assert p.url.split("#")[-1].split("/")[0]==pid
        j=p.evaluate("fetch(\u0027/t05/api/state?pid="+pid+"\u0027).then(x=>x.json())")
        assert j["id"]==pid
        return j
    def readable(f):
        with fitz.open(f) as doc:return "".join(pg.get_text() for pg in doc).replace(" ","").replace("\n","")
    st=snapshot();a=st["scheduleAudit"]
    assert len(st["job"]["points"])==8 and not st["demo"]
    assert not st["job"]["info"]["day"] and "6月3日" in st["job"]["schedule"]["deadline"]
    assert a["sourceSum"]=="68070.00" and st["job"]["schedule"]["budget"]=="68070"
    assert a["arrangement"]["span"]==39 and a["arrangement"]["chairs"]=="3620"
    assert [r["calc"]for r in a["exposure"]]==["227.8","44.652","134"]
    assert [r["difference"]for r in a["exposure"]]==["48.00","-26.08","240.00"]
    assert [z["id"] for z in a["art"]]==["3","4","8"]
    assert not a["offer"] and not a["margin"]
    for width in [390,768,1390]:
        p.set_viewport_size({"width":width,"height":950})
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
    snap("05-同单布置")
    proposal=grab("concept","05-首轮布置确认稿.pdf")
    assert all(x in readable(proposal) for x in ("39m","44.652","134","6月7日","6月9日"))
    questions=grab("questions","05-客户澄清单.pdf")
    for z in [questions,proposal]:
        assert not any(v in readable(z) for v in ("未税成本","毛利","电话","复核员"))
    record("布置",id=pid,span=39,seatCount=3620,dayMissing=True,area=a["exposure"])
    click("listCost")
    with p.expect_response("**/api/check") as rr:inside("tryPrices")
    assert rr.value.ok and not rr.value.json()["scheduleAudit"]["offer"]
    expect(m.locator("#pricePreview")).to_contain_text("8 项未录齐")
    cost=grab("internal","06-仅内部核价.csv")
    with cost.open(encoding="utf-8-sig") as f:rows=list(csv.reader(f))
    assert len(rows)==9 and sum(int(r[7])for r in rows[1:])==68070 and rows[3][-1]=="240.00"
    assert not m.locator('[data-kind="offer"]').count()
    snap("06-同单核价");close()
    record("核价",id=pid,sum=68070,margin=None,formalOffer=False)
    # Venue and date were only learned from the school report.
    click("siteInfo");fill("venue","浙江机电职业技术大学滨江校区");fill("day","2025-06-10")
    inside("editSiteInfo");inside("saveSite");expect(m).not_to_be_visible()
    click("listArt")
    assert m.locator('[data-action="linkSheet"][data-code="4"]').count()==0
    grab("drawing","07-主背景可编辑底板.svg","3")
    m.locator('[data-action="linkSheet"][data-code="3"]').click()
    # Negative test: the published venue view cannot stand in for original artwork.
    p.locator("#linkedFile").set_input_files(TMP/"event0.jpg")
    inside("attachFile");expect(m.locator(".modalError")).to_contain_text("比例",timeout=30000)
    err=m.locator(".modalError").inner_text()
    assert "分辨率" in err and not snapshot()["job"]["points"][2]["ref"]
    snap("07-错稿拦截")
    p.locator("#linkedFile").set_input_files([])
    fill("sheetCaption","浙江机电职业技术大学2025届学生毕业典礼")
    inside("makeStudy");expect(m).to_contain_text("示意 1:10",timeout=28000)
    snap("07-同单印前")
    proof=grab("sheet","07-主背景净面校样-未签样.pdf","3")
    grab("art","07-设计交底.csv")
    close()
    with fitz.open(proof) as doc:
        assert [round(x*25.4/72) for x in (doc[0].rect.width,doc[0].rect.height)]==[2680,500]
        assert "禁止生产" in doc[0].get_text()
    p.reload(wait_until="domcontentloaded");wait("1 / 3 项已关联校样")
    state=snapshot();row=state["job"]["schedule"]["rows"][2]
    assert row["sheet"] and row["linked"]==state["job"]["points"][2]["ref"]
    assert row["amount"]=="5600" and state["scheduleAudit"]["sourceSum"]=="68070.00"
    record("印前",id=pid,ref=row["linked"][:10],problem=err,sheet=row["quality"],newPrintOrder=False)
    click("publish");fill("who","资料复核");fill("note","仅按校方报道核对节目现场，无签样验收依据")
    m.locator('[name="confirm"]').check();inside("publishNow");wait("施工打卡入口")
    click("share")
    crew=p.locator("#localCrew").get_attribute("href")
    phone=b.new_page(viewport={"width":390,"height":844},locale="zh-CN",is_mobile=True,has_touch=True)
    phone.set_default_timeout(30000)
    phone.goto(crew,wait_until="domcontentloaded")
    act(phone,"anonymous")
    expect(phone.locator("body")).to_contain_text("历史资料复核")
    phone.locator(".taskInfo[data-code='3']").click()
    phone.locator("#crewRef img").wait_for()
    expect(phone.locator("#modal")).to_contain_text("浙江机电职业技术大学2025届学生毕业典礼")
    assert "5600" not in phone.locator("body").inner_text() and "68070" not in phone.locator("body").inner_text()
    phone.screenshot(path=OUT/"08-手机自动带图.png")
    phone.locator('#modal [data-action=close]').last.click()
    with phone.expect_file_chooser() as ch:phone.locator('h3[data-action=quickShoot][data-code="3"]').click()
    ch.value.set_files(TMP/"event0.jpg")
    expect(phone.locator("#toast")).to_contain_text("已提交",timeout=40000)
    inside("revoke");expect(m).not_to_be_visible()
    phone.close()
    p.reload(wait_until="domcontentloaded");wait("施工打卡入口")
    state=snapshot();assert len(state["tasks"])==1 and state["tasks"]["3"]["status"] in ("review","suspect")
    p.locator('tr[data-code="3"]').click()
    expect(m).to_contain_text("历史公开资料")
    assert not m.locator("[data-status=approved]").count()
    close()
    page=grab("accept","08-现场核验记录.pdf")
    assert "0/8" in readable(page) and "未核实" in readable(page)
    assert "68070" not in readable(page)
    record("现场",id=pid,version=state["version"],ref=state["job"]["points"][2]["ref"][:10],status=state["tasks"]["3"]["status"],approved=0,photos=1,unverified=7,linkClosed=True)
    assert state["job"]["schedule"]["rows"][2]["sheet"]==row["sheet"]
    assert not p.evaluate("fetch(\u0027/t05/api/projects\u0027).then(x=>x.json())")[-1]["demo"]
    record("走查完成",id=pid,oneProject=True,downloaded=True)
if __name__=="__main__":
    if "--local" in sys.argv:
        import tarfile,os,threading
        folder=ROOT/"tmp/cloud/stage"
        with tarfile.open(ROOT/"tmp/cloud/next.tar.gz") as t:t.extractall(folder,filter="data")
        sys.path[:0]=[str(folder),str(ROOT/".deps")]
        os.environ["STATE_DIRECTORY"]=str(ROOT/"tmp/cloud/rooms")
        import cloud
        class Local(cloud.Handler):
            def dispatch(self,post):
                self.path=self.path[4:]
                return super().dispatch(post)
        srv=cloud.server.HTTP(("127.0.0.1",0),Local)
        cloud.PORT=srv.server_port
        cloud.ORIGIN=srv.origin=f"http://127.0.0.1:{cloud.PORT}"
        srv.local=True
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        BASE=srv.origin+"/t05/"
        OUT=TMP/"local";OUT.mkdir(exist_ok=True)
    main()
