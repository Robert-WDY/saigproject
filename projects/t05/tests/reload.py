"""Repeated cold navigation and immediate shutdown while a scene image may still be in flight."""
from pathlib import Path
import os,sys,tempfile,time,json,datetime,statistics
from playwright.sync_api import sync_playwright
from flow import App,ROOT,connect,revise
def check():
    timings=[];errors=[]
    with tempfile.TemporaryDirectory() as td,sync_playwright() as pw:
        app=App(Path(td)/"test.sqlite3");browser=pw.chromium.launch(args=["--no-proxy-server"])
        try:
            url=app.launch("127.0.0.1",0,True).origin
            with connect(app.path,True) as s:
                j=s.job("market");s.save("market",1,revise(j,dict(j["info"],count=16)),"改版刷新")
            p=browser.new_page()
            p.on("requestfailed",lambda r:errors.append((r.url.split("/")[-1].split("?")[0],r.failure)) if r.failure!="net::ERR_ABORTED" else None)
            p.on("pageerror",lambda e:errors.append(str(e)))
            p.on("response",lambda r:errors.append(r.status) if r.status>=400 else None)
            p.set_default_timeout(5000)
            p.goto(url)
            for i in range(60):
                start=time.perf_counter()
                p.reload();p.locator("h1").wait_for()
                assert "7,459.86" in p.locator(".bigPrice").inner_text()
                timings.append((time.perf_counter()-start)*1000)
        finally:
            browser.close();app.close()
        assert app.working==0 and not errors,errors
    return dict(at=datetime.datetime.now().astimezone().isoformat(),cycles=len(timings),errors=errors,
        medianMs=round(statistics.median(timings),1),p95Ms=round(sorted(timings)[56],1),maxMs=round(max(timings),1),
        scope="临时本机新库，16 摊草稿，Chromium 连续刷新，计到出现标题和正确报价，不含重绘示意图。随即关闭并正常释放临时目录。")
if __name__=="__main__":
    obj=check()
    print(obj)
    if "--save" in sys.argv:
        (ROOT/"evidence/刷新稳定性.json").write_text(json.dumps(obj,ensure_ascii=False,indent=2),"utf-8")
