"""Test the delivered archive as an end user, with a fresh profile and no dev Python on its PATH."""
from pathlib import Path,PurePosixPath
from contextlib import contextmanager
import base64,subprocess,hashlib,tempfile,time,os,io,json,zipfile,csv,re,sys,datetime,shutil
from urllib.request import build_opener,ProxyHandler
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT/"tools"),str(ROOT),str(ROOT/"tests"),str(ROOT/".deps")]
from package import DEST,TOP,digest,program_files
from flow import click,action,nav,fill,wait,waitclose,dismiss,download,publish,m
from core_test import table,pdf_details
from playwright.sync_api import sync_playwright,expect
from PIL import Image,ImageDraw
import pymupdf as fitz

opener=build_opener(ProxyHandler({}))
def get(url):
    with opener.open(url,timeout=20) as res:
        return json.loads(res.read())

def env():
    e=os.environ.copy()
    for key in list(e):
        if key.upper().startswith(("PYTHON","T05_","PIP_","VIRTUAL_ENV","CONDA")):e.pop(key)
    e['PATH']=os.pathsep.join([str(Path(os.environ["SystemRoot"])/s) for s in ("System32","System32/WindowsPowerShell/v1.0")])
    return e

def bat(where,arguments,stdin=""):
    # Never use a shell for the server's lifetime. Exercise the actual launcher
    # against the copy running on that port, where the command exits by design.
    exe=os.path.join(os.environ["SystemRoot"],"System32","cmd.exe")
    r=subprocess.run([exe,"/d","/c",*arguments],cwd=where,creationflags=subprocess.CREATE_NO_WINDOW,
      env=env(),encoding="utf-8",errors="replace",capture_output=True,input=stdin,timeout=25)
    assert not r.returncode,(r.returncode,r.stdout[-400:],r.stderr[-400:])
    return r.stdout

def unpack(folder):
    filehash=digest(DEST)
    assert filehash==DEST.with_suffix(".zip.sha256").read_text("utf-8").split()[0]
    with zipfile.ZipFile(DEST) as z:
        assert z.testzip() is None
        app=set()
        for name in z.namelist():
            path=PurePosixPath(name)
            assert path.parts[0]==TOP and ".." not in path.parts and not path.is_absolute()
            assert not re.search(r"(^|/)(state|tmp|local-eval|\.deps|backups|\.env|\.git|__pycache__)(/|$)|\.(db|sqlite3|wal|pem|key|bak|log)$",name,re.I),name
            if path.parts[1]!="runtime":app.add("/".join(path.parts[1:]))
        assert set(program_files())==app
        z.extractall(folder)
        size=len(z.namelist())
    root=folder/TOP
    for name in program_files():
        assert (root/name).read_bytes()==(ROOT/name).read_bytes(),name
    assert not (root/"state").exists()
    return root,dict(size=DEST.stat().st_size,items=size,sha256=filehash)

@contextmanager
def portable(root):
    proc=subprocess.Popen([root/"runtime/python.exe","-B","-X","utf8","server.py","--port","0","--no-browser"],
        cwd=root,encoding="utf-8",env=env(),stdout=subprocess.PIPE,stderr=subprocess.STDOUT,
        creationflags=subprocess.CREATE_NO_WINDOW)
    try:
        while True:
            line=proc.stdout.readline()
            if not line:
                raise ValueError("无法启动离线包。")
            match=re.search(r"http://127\.0\.0\.1:(\d+)",line)
            if match:break
            print(line.rstrip(),flush=True)
        origin=match[0]
        health=get(origin+"/api/health")
        assert health["name"]=="changji-t05"
        again=bat(root,["启动场记.cmd","--no-browser","--port",match[1]])
        assert origin in again and "已存在" in again,again
        yield origin
    finally:
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=12)
        proc.stdout.close()

def path_to_url(base,page):
    return base+"/api/state?pid="+page.url.split("#")[-1].split("/")[0]

def qa_exercises(browser,base,where,dest):
    ctx=browser.new_context(locale="zh-CN",viewport=dict(width=1366,height=820),accept_downloads=True)
    p=ctx.new_page()
    p.set_default_timeout(10000)
    errs=[]
    ctx.on("page",lambda pg:pg.on("pageerror",lambda err:errs.append(str(err))))
    p.on("pageerror",lambda err:errs.append(str(err)))
    p.goto(base)
    wait(p,"6,497.38")
    assert len(get(base+"/api/projects"))==2
    guide=ctx.new_page();guide.goto(base+"/help")
    archive=download(guide,guide.locator("a[href='/api/practice']"),dest)
    with zipfile.ZipFile(archive) as pack:
        pack.extractall(dest/"练手")
    suite=dest/"练手/场记演练"
    nav(p,"cost")
    for name,result in [("市集-五处改动.csv","发现 5 处差异"),("市集-原回签.csv","与本版点位、计价量、单价及金额一致")]:
        click(p,"audit")
        p.locator("#auditFile").set_input_files(suite/"报价核对"/name)
        click(p,"checkAudit");wait(p,result);dismiss(p)
    nav(p,"print");click(p,"batch")
    art=suite/"批量换稿"
    p.locator("#sizesFile").set_input_files(art/"尺寸表.csv")
    p.locator("#batchFiles").set_input_files(sorted((art/"设计稿").glob("*.pdf")))
    click(p,"batchCheck");wait(p,"调整前后对照");wait(p,"总价没变");wait(p,"旧回签将过期")
    m(p).locator(".lineDiff summary").click();wait(p,"B02-P");wait(p,"297 → 210")
    click(p,"commitPreview");waitclose(p)
    expect(p.locator(".printCard").filter(has_text="自带稿")).to_have_count(10)
    click(p,"quality");wait(p,"矢量 PDF");dismiss(p)
    click(p,"publish");wait(p,"开工前还要处理");wait(p,"触发重新核对")
    revised=download(p,m(p).locator("[data-kind=quote]"),dest)
    click(p,"audit");p.locator("#auditFile").set_input_files(revised);click(p,"checkAudit")
    wait(p,"与本版点位、计价量、单价及金额一致");dismiss(p)
    publish(p)
    nav(p,"print")
    download_pack=download(p,p.locator('[data-kind=press]').first,dest)
    with zipfile.ZipFile(download_pack) as z:
        assert z.testzip() is None and len([n for n in z.namelist() if n.endswith(".pdf")])==15
        sizes=table((art/"尺寸表.csv").read_bytes())[1:]
        for code,name,w,h,b,material,site,qty in sizes:
            pdf_details(z.read(name),code,dict(w=int(w),h=int(h),b=int(b)),material)
    nav(p,"field");click(p,"share")
    url=p.locator("#localCrew").get_attribute("href")
    dismiss(p)
    mobile=browser.new_context(locale="zh-CN",is_mobile=True,has_touch=True,viewport=dict(width=375,height=812))
    phone=mobile.new_page()
    phone.on("pageerror",lambda err:errs.append(str(err)))
    phone.goto(url);fill(phone,"worker","演练工号");click(phone,"setPerson")
    for photo,status in [("反向","suspect"),("改正","review")]:
        phone.locator('#cards [data-action=details][data-code=D01]').first.click()
        with phone.expect_file_chooser(timeout=8000) as selected:
            click(phone,"choose")
        selected.value.set_files(suite/f"现场演练/D01-{photo}.jpg")
        expect(phone.locator("#toast")).to_contain_text("已提交",timeout=16000)
        p.locator(f"tr[data-code=D01] .pill.{status}").wait_for(timeout=18000)
        p.locator("tr[data-code=D01]").click()
        if photo=="反向":
            wait(p,"箭头疑似反向")
            fill(p,"reason","请调成向上")
            p.locator("#modal [data-status=redo]").click();waitclose(p)
            wait(phone,"请调成向上")
        else:
            p.locator("#modal [data-status=approved]").click();waitclose(p)
    assert get(base+"/api/state?pid=market")["tasks"]["D01"]["status"]=="approved"
    nav(p,"home");click(p,"brief");fill(p,"count",14);click(p,"briefNext")
    wait(p,"6,978.62");click(p,"commitPreview");waitclose(p)
    nav(p,"cost");wait(p,"旧回签已过期")
    # Simulate receiving a newly signed copy with the updated total.
    changed=download(p,p.locator("[data-kind=quote]").first,dest)
    click(p,"audit");p.locator("#auditFile").set_input_files(changed);click(p,"checkAudit")
    wait(p,"与本版点位、计价量、单价及金额一致");dismiss(p)
    nav(p,"home");publish(p);wait(p,"执行版 V2");nav(p,"print")
    diff=download(p,p.locator('[data-kind=delta]').first,dest)
    with zipfile.ZipFile(diff) as z:
        assert set(n for n in z.namelist() if n.endswith(".pdf"))=={"B13-P.pdf","B14-P.pdf"}
        assert len(table(z.read("改版通知.csv")))==3
    assert get(base+"/api/state?pid=market")["tasks"]["D01"]["status"]=="approved"
    assert not errs,errs
    mobile.close();ctx.close()
    return "按交付包内演练文件完成回签、十款换稿、15 份全量、D01 退回补拍验收、十四摊重签与两款增印"

def backup_request(base):
    from urllib.request import Request
    req=Request(base+"/api/backup",data=b"{}",headers={"Content-Type":"application/json","X-Requested-With":"Changji","Origin":base})
    with opener.open(req,timeout=45) as r:return json.loads(r.read())["name"]

def visit_new_orders(browser,base,where,dest,checks):
    from order_flow import new_client,print_only
    logs=[]
    def add(txt,secs=None):
        logs.append(txt)
    ctx=browser.new_context(locale="zh-CN",viewport=dict(width=1366,height=850),accept_downloads=True)
    p=ctx.new_page();p.set_default_timeout(12000);errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(base);wait(p,"整单清单")
    mid=new_client(p,base,where,dest,add)
    click(p,"new")
    fill(p,"notes","客户：创意社，《冬季说明会》，场地：蓝厅，净区 18 米 × 12 米，60人，预算 20000 元，2027年1月3日 14:30，通道2米。")
    click(p,"parse");wait(p,"已填入")
    expect(p.locator('#briefForm [name=count]')).to_have_value("60")
    filename=dest/"第二份图纸.png"
    plan=Image.new("RGB",(900,600),"#fffdfa")
    pen=ImageDraw.Draw(plan)
    pen.rectangle((0,0,899,599),outline="#bbbbbb",width=5)
    pen.line((450,599,450,100),fill="#dfe8e6",width=75)
    plan.save(filename)
    p.locator("#venuePlan").set_input_files(filename)
    p.locator("#venuePhoto").set_input_files(where/"demo/seating.jpg")
    click(p,"briefNext");waitclose(p);wait(p,"64 个点位");nav(p,"home")
    new=get(path_to_url(base,p))
    assert len(new["job"]["points"])==64 and new["job"]["info"]["mode"]=="forum"
    assert new["job"]["info"]["photo"] and new["job"]["info"]["plan"]
    pdf=download(p,p.locator("[data-kind=proposal]").first,dest)
    with fitz.open(pdf) as doc:
        assert len(doc)>=4
        txt="".join(pg.get_text() for pg in doc).replace(" ","")
        assert "冬季说明会" in txt and "蓝厅" in txt and "平面布置" in txt and "效果示意" in txt and "含税合计" in txt
        assert "创意社" not in txt
    # 64 fixtures, 3 associated graphics and 2 project services. The quote
    # contains a header and 2 footer rows in addition to the 69 line items.
    assert len(new["bill"]["rows"])==69
    for kind,section,expected in [("quote","cost",72),("sizes","print",4)]:
        nav(p,section)
        f=download(p,p.locator(f"[data-kind={kind}]").first,dest)
        assert len(table(f.read_bytes()))==expected,(kind,len(table(f.read_bytes())),len(new["bill"]["rows"]))
    logs.append("便携包新建第二处场地并上传底图和照片，60 席 64 点位，下载提案、报价和尺寸表")
    print_only(p,base,where,dest,dest,add)
    nav(p,"home")
    print_id=get(path_to_url(base,p))["id"]
    p.set_viewport_size(dict(width=1366,height=850))
    click(p,"new");click(p,"newSite");fill(p,"title","装台协作");fill(p,"venue","试用一馆");fill(p,"day","2027-01-03")
    jobs=dest/"练手/场记演练/现场演练/独立施工点位.csv"
    p.locator("#workSheet").set_input_files(jobs)
    click(p,"parseSite");wait(p,"读取 4 个点位");click(p,"startSite");waitclose(p);wait(p,"安装清单")
    publish(p)
    site=get(path_to_url(base,p))
    assert len(site["job"]["points"])==4 and site["version"]==1 and not site["bill"]["rows"]
    assert len(table((dest/"练手/场记演练/试用记录表.csv").read_bytes()))==17
    logs.append("使用包内四个已有点位创建独立施工单并确认，验证演练记录空表")
    # Hold an incomplete enquiry across a real command-line backup and restore too.
    p.set_viewport_size(dict(width=1366,height=850))
    click(p,"new");fill(p,"notes","已咨询，尚未确认场地")
    click(p,"saveEnquiry");wait(p,"继续补充");dismiss(p)
    assert not errors,errors
    ctx.close()
    checks.extend(logs)
    return [mid,new["id"],print_id,site["id"]]

def main():
    checks=[]
    with tempfile.TemporaryDirectory(prefix="场记 离线试用 ") as td,sync_playwright() as pw:
        where=Path(td)
        root,info=unpack(where/"试用一")
        checks.append("核对校验和、压缩包完整性、发布清单及程序字节，未带入项目库或历史测试目录")
        dest=where/"试运行 导出";dest.mkdir()
        browser=pw.chromium.launch(args=["--no-proxy-server"])
        try:
            with portable(root) as base:
                checks.append("清理开发工具环境变量后用包内运行时启动，实际双击入口调用复用同目录服务")
                checks.append(qa_exercises(browser,base,root,dest))
                other=visit_new_orders(browser,base,root,dest,checks)
                previous={k:get(base+"/api/state?pid="+k) for k in ("market","forum",*other)}
                assert previous["market"]["version"]==2
                assert previous["market"]["tasks"]["D01"]["status"]=="approved"
                src=root/"state/backups"/backup_request(base)
                archive_hash=digest(src)
                assert src.stat().st_size>50000
            second,_=unpack(where/"试用二")
            reply=bat(second,["恢复备份.cmd",str(src)],"\n")
            assert "已在当前目录恢复" in reply,reply
            target=second/"state/studio.sqlite3"
            init_hash=digest(target)
            reply=bat(second,["恢复备份.cmd",str(src)],"\n")
            assert "已有工作数据" in reply and init_hash==digest(target) and digest(src)==archive_hash,reply
            with portable(second) as fresh:
                restored={k:get(fresh+"/api/state?pid="+k) for k in previous}
                assert restored==previous
                assert len(get(fresh+"/api/projects"))==6
                assert len(restored["market"]["enquiries"])==1 and restored["market"]["enquiries"][0]["body"]["notes"]=="已咨询，尚未确认场地"
                assert get(fresh+"/api/interfaces?pid=market")["enabled"]==[]
                for purpose,key in [("evidence",restored["market"]["tasks"]["D01"]["photo"])]:
                    with opener.open(fresh+"/api/image?pid=market&type="+purpose+"&key="+key,timeout=8) as photo:
                        frame=Image.open(io.BytesIO(photo.read()));frame.load();assert frame.width>100
                checks.append("第二个干净目录用恢复备份.cmd 恢复六单及一条询价，核对六份项目快照、旧版照片和新旧目录隔离，再次恢复被拒")
                p=browser.new_page(locale="zh-CN")
                p.goto(fresh);wait(p,"整单清单");click(p,"projects");click(p,"endDesk")
                click(p,"endNow");wait(p,"正在关闭场记")
                for _ in range(15):
                    try:get(fresh+"/api/health")
                    except OSError:break
                    time.sleep(.2)
                else:raise AssertionError("本机工作台未退出")
                p.close()
                checks.append("在已恢复的工作台中退出并确认本机接口停止")
        finally:browser.close()
    report=dict(checked=datetime.datetime.now().astimezone().isoformat(),archive=DEST.name,**info,
        checks=checks,scope="同一台 Windows x64 的不同临时目录。使用模拟输入和 Chromium，不代表另一台电脑、真实签单或实体手机通过。")
    if "--save" in sys.argv:(ROOT/"evidence/便携包复验.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),"utf8")
    print(json.dumps(report,ensure_ascii=False,indent=2))

if __name__=="__main__":main()

