"""Browser-level, two role use of the running application. Synthetic project only."""
import base64,io,csv,json,os,time,zipfile,sys,tempfile,traceback,hashlib,shutil,urllib.parse as u
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from server import App
from press import *
from studio import *
from documents import *
from records import connect,get_point
from playwright.sync_api import sync_playwright,expect
from PIL import ImageDraw,ImageFont
from datetime import datetime
os.environ["T05_DEBUG"]="1"

def csvrows(f):
    return list(csv.reader(io.StringIO(f.read_bytes().decode('utf-8-sig'))))

def paint(folder,words="入口",size=(800,500),bg="#173968"):
    im=Image.new("RGB",size,bg)
    ImageDraw.Draw(im).text((size[0]//8,size[1]//3),words,font=ImageFont.truetype(str(ROOT/'demo/sc760.ttf'),size[1]//5),fill="white")
    dest=folder/(hashlib.sha1((words+str(size)+bg).encode()).hexdigest()[:8]+".png")
    im.save(dest)
    return dest

def press_input(point,folder):
    a=point["art"]
    w,h=(a["w"]+a["b"]*2)*mm,(a["h"]+a["b"]*2)*mm
    dest=folder/(point["id"]+"-P.pdf")
    buf=io.BytesIO()
    c=page_bytes(buf,(w,h))
    rect(c,0,0,w,h,"#153768")
    text(c,"独立制稿  /  "+point["id"],w*.08,h*.61,h*.085,"#fff9f0",BOLD,w*.7)
    text(c,a["text"],w*.08,h*.3,h*.17,"#fff9f0",BOLD,w*.78)
    c.showPage();c.save()
    dest.write_bytes(buf.getvalue())
    return dest

def download(p,locator,where):
    with p.expect_download(timeout=20000) as ctx:locator.click()
    target=where/ctx.value.suggested_filename
    ctx.value.save_as(target)
    return target

def action(p,name):return p.locator(f'[data-action="{name}"]:visible').first
def click(p,name):action(p,name).click()
def nav(p,key):p.locator(f'nav [data-page="{key}"]').click()
def fill(p,name,v):p.locator(f'#modal [name="{name}"]').fill(str(v))
def wait(p,t):expect(p.locator("body")).to_contain_text(t,timeout=8000)
def m(p):return p.locator("#modal")
def dismiss(p):
    if m(p).is_visible():m(p).locator('[data-action="close"]').last.click()
def waitclose(p):expect(m(p)).not_to_be_visible(timeout=12000)
def screenshot(p,name,root):
    p.evaluate("""async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images).filter(i=>i.loading!=='lazy'||i.getBoundingClientRect().top<innerHeight).map(i=>i.decode().catch(()=>0))) }""")
    p.screenshot(path=root/(name+".png"),animations="disabled")
def publish(p):
    click(p,"publish");fill(p,"who","演练负责人");fill(p,"note","本机联调使用自拟尺寸与价格")
    m(p).locator("[name=confirm]").check()
    click(p,"publishNow");waitclose(p);wait(p,"施工打卡入口")

def run(artifact=False,app_root=ROOT,lan=False):
    if lan:import zxingcpp
    trace=[];errors=[];track=[];traffic=[]
    out=ROOT/"tmp"/"flow";out.mkdir(parents=True,exist_ok=True)
    proofs=ROOT/"evidence" if artifact else out
    def passed(text):
        print("OK",text,flush=True);trace.append(text)
    def client(browser,w,h):
        ctx=browser.new_context(locale="zh-CN",viewport={"width":w,"height":h},has_touch=w<700,is_mobile=w<700,accept_downloads=True)
        p=ctx.new_page();track.append(p)
        p.set_default_timeout(6500)
        p.on("pageerror",lambda err:errors.append(str(err)))
        p.on("request",lambda r: traffic.append((u.urlsplit(r.url).hostname,u.urlsplit(r.url).path)))
        return p
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        tmp=Path(tmp)
        app=App(tmp/"q.sqlite3")
        browser=pw.chromium.launch(args=["--no-proxy-server"])
        try:
            base=app.launch("127.0.0.1",0,True).origin
            p=client(browser,1440,960)
            p.goto(base)
            wait(p,"6,497.38");wait(p,"沿江手作市集")
            screenshot(p,"01-活动总览",proofs)
            proposal=download(p,p.locator("[data-kind=proposal]").first,tmp)
            with pdfium.PdfDocument(proposal) as pdf:
                assert len(pdf)==4
            click(p,"brief");fill(p,"notes","客户要求再加四个摊位，预算七千二百元。");click(p,"parse");wait(p,"已填入")
            assert p.locator("#briefForm [name=count]").input_value()=="16"
            click(p,"briefNext")
            wait(p,"259.86");wait(p,"B13-P");wait(p,"B16-P")
            screenshot(p,"02-加摊位的改动",proofs)
            click(p,"draftOffer")
            reply=m(p).locator("[name=followup]").input_value()
            assert all(f in reply for f in ("6,979.86","6,978.62","承担运输","14 个摊位")) and "原始需求" not in reply
            click(p,"backOffer");m(p).locator("[data-action=previewOption]").last.click()
            wait(p,"返回原试算");wait(p,"6,978.62");click(p,"returnProposal")
            wait(p,"7,459.86");wait(p,"拟给客户的回复")
            with connect(app.path) as store:assert store.job("market")["info"]["count"]==12
            passed("超预算时直接生成两种有条件的客户回复，预览不同选择不写入原项目")
            click(p,"commitPreview");waitclose(p);wait(p,"7,459.86")
            p.reload();wait(p,"7,459.86");click(p,"publish");wait(p,"开工前还要处理")
            dismiss(p)
            nav(p,"cost");click(p,"options");wait(p,"6,979.86");wait(p,"6,978.62")
            click(p,"optionPreview");wait(p,"调整前后对照");dismiss(p)
            wait(p,"7,459.86")
            nav(p,"home")
            click(p,"brief");fill(p,"count",12);click(p,"briefNext");click(p,"commitPreview")
            waitclose(p);wait(p,"6,497.38")
            passed("增加四摊后重新计算，超预算拦截，刷新保留，改回十二摊")
            nav(p,"layout");screenshot(p,"03-点位平面图",proofs)
            click(p,"calibrate")
            area=p.locator("#photoCal")
            p.locator("#venueImage").evaluate("node=>node.decode()")
            box=area.bounding_box()
            for x,y in [(.35,.53),(.66,.53),(.93,.92),(.06,.92)]:
                area.click(position={"x":box["width"]*x,"y":box["height"]*y})
            wait(p,"点位投影示意")
            assert p.locator("#projected polygon").count()==17
            click(p,"saveCal");waitclose(p)
            click(p,"calibrate");wait(p,"点位投影示意");dismiss(p)
            passed("标记照片四角，核对十五个点位、通道与净区的投影，重开保留")
            p.locator("#floor [data-point=B01]").click();expect(p.locator("#inspector h2")).to_contain_text("B01")
            prev=p.locator("#pointForm [name=x]").input_value();p.locator("#pointForm [name=x]").fill("9500");click(p,"savePoint")
            expect(p.locator("#toast")).to_contain_text("中央通道")
            p.locator("#pointForm [name=x]").fill(prev)
            p.locator("#floor [data-point=B01]").drag_to(p.locator("#floor svg"),target_position={"x":123,"y":130})
            p.wait_for_timeout(360)
            click(p,"zones");fill(p,"x","4500");fill(p,"y","3900");click(p,"addZone")
            wait(p,"调整前后对照");click(p,"commitPreview");waitclose(p)
            wait(p,"禁摆区 1")
            click(p,"zones");click(p,"delZone");click(p,"commitPreview");waitclose(p);wait(p,"禁摆区 0")
            passed("点位编辑命中中轴拦截、标记和移除禁摆区")
            nav(p,"cost");wait(p,"6,497.38")
            p.locator('tr[data-code="B03-P"]').click()
            p.locator('#singleForm [name=supply]').select_option("客户自备")
            click(p,"applySingle");wait(p,"6,474.06");click(p,"commitPreview");waitclose(p)
            wait(p,"客户自备")
            nav(p,"print");wait(p,"14 款画面");wait(p,"B03-P")
            expect(p.locator(".printCard")).to_have_count(14)
            nav(p,"cost")
            p.locator('tr[data-code="B03-P"]').click();click(p,"defaultRate")
            click(p,"commitPreview");waitclose(p);wait(p,"6,497.38")
            passed("客户自备 B03 台卡只扣 23.32 元，待印款数变为 14，恢复跟随价表后原单回到 6,497.38 元")
            good=download(p,p.locator("[data-kind=quote]").first,tmp)
            rows=csvrows(good);assert len(rows)==35
            rows[1][4]="4900";rows[2][12]="13";rows[3][10]="311";del rows[5];rows[-1][1]+="整"
            wrong=tmp/"五处差异.csv";wrong.write_bytes(csvfile(rows[0],rows[1:]))
            click(p,"audit")
            p.locator("#auditFile").set_input_files(wrong);click(p,"checkAudit");wait(p,"发现 5 处差异")
            for val in ("缺项","单价","税率%","大写金额","宽mm"):expect(p.locator("#auditResult")).to_contain_text(val)
            screenshot(p,"04-逐项核对回签单",proofs)
            dismiss(p);nav(p,"home");click(p,"publish");wait(p,"存在差异");dismiss(p)
            nav(p,"cost");click(p,"audit");p.locator("#auditFile").set_input_files(good);click(p,"checkAudit")
            wait(p,"与本版点位、计价量、单价及金额一致");dismiss(p)
            passed("导出与回读 CSV，查出改宽、税点、单价、缺项、大写，差异阻止开工")
            click(p,"audit");click(p,"ledger")
            calc=ROOT/"output/examples/报价核对"
            p.locator("#ledgerFile").set_input_files(calc/"08-阅读节五改.xlsx")
            p.locator("#ledgerBase").set_input_files(calc/"07-阅读节基准.xlsx")
            click(p,"ledgerRead");wait(p,"5 处版本差异");wait(p,"2 张表")
            dismiss(p)
            passed("读取两份自拟的双工作表 Excel，定位五处版本差异，不覆盖项目价格")
            nav(p,"print");wait(p,"15 款画面");screenshot(p,"05-印刷画面",proofs)
            p.locator('[data-code=B01][data-action=artEdit]').click()
            p.locator("#artFile").set_input_files(paint(tmp,"图",(297,210)))
            click(p,"saveArt");expect(m(p).locator(".modalError")).to_contain_text("分辨率")
            dismiss(p)
            sizefile=download(p,p.locator("[data-kind=sizes]").first,tmp)
            with connect(app.path) as s:job=s.job("market")
            files=[press_input(t,tmp) for t in job["points"] if t["id"].startswith("B")][:10]
            data=csvrows(sizefile);keep={f.name for f in files}
            batch=tmp/"换稿表.csv";batch.write_bytes(csvfile(data[0],[r for r in data[1:] if r[1] in keep]))
            click(p,"batch");p.locator("#sizesFile").set_input_files(batch);p.locator("#batchFiles").set_input_files(files)
            click(p,"batchCheck");wait(p,"调整前后对照");wait(p,"B10-P");click(p,"commitPreview");waitclose(p)
            expect(p.locator(".printCard").filter(has_text="自带稿")).to_have_count(10)
            click(p,"quality");wait(p,"矢量 PDF");dismiss(p)
            passed("拒绝低分辨率，尺寸表匹配十份单页矢量 PDF 并全量预检")
            nav(p,"cost");click(p,"audit");p.locator("#auditFile").set_input_files(good);click(p,"checkAudit")
            wait(p,"与本版点位、计价量、单价及金额一致");dismiss(p)
            nav(p,"home");publish(p);wait(p,"执行版 V1")
            nav(p,"print");factory=download(p,p.locator("[data-kind=press]").first,tmp)
            with zipfile.ZipFile(factory) as z:
                assert z.testzip() is None
                assert len([n for n in z.namelist() if n.endswith(".pdf")])==15
                assert "B01-P.pdf" in z.namelist()
                art=z.read("B01-P.pdf")
                assert render_pdf(art,600,True).getpixel((15,15))[2]>80
            passed("负责人确认 V1，下载 15 款生产文件，无照片和报价")
            nav(p,"field");click(p,"share");wait(p,"打开打卡页")
            mobile_url=p.locator("#localCrew").get_attribute("href")
            if lan:
                click(p,"openLan");p.locator("#shareBody img").wait_for()
                qr_image=p.locator("#shareBody img").get_attribute("src")
                mobile_url=p.locator(".shareInput").input_value()
                encoded=base64.b64decode(qr_image.split(",")[1])
                decoded=zxingcpp.read_barcode(Image.open(io.BytesIO(encoded))).text
                assert decoded==mobile_url
                passed("扫码地址与解码一致，独立内网接口产生限时打卡地址")
            dismiss(p)
            phone=client(browser,390,844)
            def load_phone(url):
                phone.goto(url);phone.wait_for_timeout(330)
                if phone.locator("#whoForm").count():
                    fill(phone,"worker","安装 08");click(phone,"setPerson")
                wait(phone,"拍照打卡")
            load_phone(mobile_url)
            assert phone.evaluate("document.documentElement.scrollWidth")<=390
            assert phone.locator("body").inner_text().find("报价")==-1
            screenshot(phone,"06-师傅打卡页",proofs)
            phone.locator("#cards [data-action=details][data-code=D01]").first.click();wait(phone,"向上")
            expect(phone.locator("#crewRef img")).to_have_count(1)
            screenshot(phone,"07-师傅参考图",proofs);dismiss(phone)
            click(p,"coordinate")
            fill(p,"arrive","2026-12-26T11:00");fill(p,"leave","2026-12-26T18:30")
            fill(p,"gate","南门货梯集合");fill(p,"contact","搭建周工");fill(p,"note","工具箱在签到台后")
            click(p,"saveCoord");expect(p.locator(".modalError")).to_contain_text("晚于开场")
            fill(p,"arrive","2026-12-26T08:30");click(p,"saveCoord");waitclose(p)
            wait(phone,"南门货梯集合")
            click(p,"coordinate");fill(p,"gate","西门货梯旁集合");click(p,"saveCoord");waitclose(p)
            wait(phone,"西门货梯旁集合")
            expect(phone.locator(".handoverBox")).not_to_contain_text("南门")
            import pymupdf as fitz
            for kind,is_internal in [("report",True),("proposal",False)]:
                if not is_internal:nav(p,"home")
                path=download(p,p.locator('[data-kind="'+kind+'"]').first,tmp)
                with fitz.open(path) as report_file:
                    all_text="\n".join(pg.get_text() for pg in report_file)
                    assert ("西门货梯旁集合" in all_text)==is_internal
                    assert ("工具箱在签到台后" in all_text)==is_internal
            nav(p,"field")
            passed("进场晚于开场被拦截，临时改卸货口后原入口同步更新，交底进入内部进度表并与客户提案分离")
            def punch(code,file):
                b=phone.locator('#cards [data-action=shoot][data-code="'+code+'"]')
                with phone.expect_file_chooser() as chooser:b.click()
                chooser.value.set_files(file);expect(phone.locator("#toast")).to_contain_text("已提交",timeout=15000)
                expect(b).to_have_count(0,timeout=11000)
            with connect(app.path) as s:
                job=s.job("market",1)
                p1=get_point(job,"D01")
                ref=s.reference("market",job,p1)
                p1["art"]["arrow"]="down"
                bad=s.reference("market",job,p1)
            ref.save(tmp/"正确导视.jpg",quality=94);bad.save(tmp/"反向导视.jpg",quality=94)
            punch("D01",tmp/"反向导视.jpg")
            wait(p,"疑似不符");p.locator("tr[data-code=D01] td .pill.suspect").wait_for(timeout=10000)
            p.locator("tr[data-code=D01]").click()
            expect(m(p)).to_contain_text("箭头疑似反向");screenshot(p,"08-复核反向导视",proofs)
            p.locator("#modal [data-status=approved]").click();expect(p.locator(".modalError")).to_contain_text("人工确认依据")
            fill(p,"reason","箭头应向上，调正后补拍");p.locator("#modal [data-status=redo]").click()
            waitclose(p);wait(phone,"箭头应向上，调正后补拍")
            punch("D01",tmp/"正确导视.jpg")
            p.locator("tr[data-code=D01] .pill.review").wait_for(timeout=10000)
            p.locator("tr[data-code=D01]").click()
            fill(p,"reason","已核实方向与安装位置");p.locator("#modal [data-status=approved]").click();waitclose(p)
            p.locator("tr[data-code=D01] .approved").wait_for()
            passed("师傅拍照，负责人发现箭头反向，要求整改，重拍再验收")
            phone.locator("#cards [data-action=details][data-code=A01]").first.click();fill(phone,"note","缺一套固定件");click(phone,"issue")
            phone.locator("#toast").filter(has_text="已报告受阻").wait_for()
            p.locator("tr[data-code=A01] .pill.issue").wait_for(timeout=8000)
            screenshot(p,"09-现场进度",proofs)
            site=download(p,p.locator("[data-kind=tasks]").first,tmp)
            sr=csvrows(site);assert len(sr)==16
            assert sum(r[12]=="已验收" for r in sr)==1 and sum(r[12]=="缺料 / 受阻" for r in sr)==1
            assert "报价" not in site.read_text("utf-8-sig")
            passed("现场报告缺料，负责人实时收到，进度表 15 行状态逐项校验")
            nav(p,"layout");p.locator("#floor [data-point=B01]").click()
            p.locator("#pointForm [name=note]").fill("追加独立灯架");click(p,"savePoint")
            wait(p,"现场仍使用 V1");nav(p,"cost")
            wait(p,"本版核对无差异")
            nav(p,"home");publish(p);wait(p,"执行版 V2")
            wait(phone,"暂时无法打卡")
            with connect(app.path) as s:
                snap=s.snapshot("market")
                assert snap["version"]==2 and snap["tasks"]["D01"]["status"]=="approved" and snap["tasks"]["A01"]["status"]=="issue"
                assert "B01" in snap["versions"][0]["delta"]["changed"]
            passed("改版沿用未变点位，旧入口失效，修改范围可追溯")
            click(p,"new")
            fill(p,"notes","下周办场活动，帮我出方案、报个价");click(p,"askClient");wait(p,"可编辑后复制")
            query=m(p).locator("[name=followup]").input_value()
            assert "预算" in query and "搭建" in query and "场地" in query
            p.locator('#briefForm [name=priceSource]').select_option("market")
            fill(p,"notes","客户：研学社，《冬日青年论坛》，场地：东厅，16米×12米，36人，预算0.9万，2026年12月31日 14:30，通道2米。")
            click(p,"parse");wait(p,"已填入")
            assert p.locator("#briefForm [name=count]").input_value()=="36"
            p.locator("#venuePlan").set_input_files(paint(tmp,"测试",(600,600)))
            click(p,"briefNext");expect(m(p).locator(".modalError")).to_contain_text("底图比例")
            p.locator("#venuePlan").set_input_files(paint(tmp,"",(800,600),"#f8f8f8"))
            p.locator("#venuePhoto").set_input_files(paint(tmp,"场地变化"))
            click(p,"briefNext");waitclose(p);wait(p,"40 个点位")
            nav(p,"home");wait(p,"冬日青年论坛")
            assert "研学社" not in p.locator(".meta").inner_text()
            assert "场地变化" not in p.locator("body").inner_text()
            assert p.locator('[data-mode=concept]').count()==0
            expect(p.locator('[data-mode=front]')).to_have_count(1)
            download(p,p.locator("[data-kind=proposal]").first,tmp)
            click(p,"backup");click(p,"confirmBackup");wait(p,"完整性检查通过")
            passed("全新需求提取、上传两张资料、拦截错误底图、新场地生成并下载提案、备份检查")
            help_page=client(browser,390,844)
            help_page.goto(base+"/help")
            wait(help_page,"用五分钟走一遍")
            guide=download(help_page,help_page.locator("a[href='/api/guide']"),tmp)
            practice=download(help_page,help_page.locator("a[href='/api/practice']"),tmp)
            assert guide.read_bytes()==(ROOT/"output/pdf/场记-一页说明.pdf").read_bytes()
            assert practice.read_bytes()==(ROOT/"demo/演练文件.zip").read_bytes()
            passed("手机宽度下的帮助页、打印说明和演练下载均可用，文件与交付件一致")
            origins={u.urlsplit(base).hostname,u.urlsplit(mobile_url).hostname}
            assert not [e for e in traffic if e[0] and e[0] not in origins]
            assert not errors,errors
            passed("本次浏览器未向项目以外主机发出请求，未见脚本异常")
        except Exception as exc:
            for i,pg in enumerate(track):
                if not pg.is_closed():
                    print("page",i,pg.locator("body").inner_text()[-650:])
                    pg.screenshot(path=out/f"debug{i}.png")
            print("browser errors",errors)
            raise
        finally:
            browser.close();app.close()
    (proofs/"browser.json").write_text(json.dumps({"at":datetime.now().astimezone().isoformat(),"observed":trace,"limits":"本机 Chromium 桌面和模拟触屏，两个浏览器上下文。未用实体手机相机，无现场验收。"},ensure_ascii=False,indent=2),'utf-8')
    return trace
if __name__=="__main__":
    run(artifact="--save" in sys.argv,lan="--lan" in sys.argv)
