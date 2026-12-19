from pathlib import Path
import sys,os,tempfile,json,datetime
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
os.environ['T05_DEBUG']='1'
from server import App
from playwright.sync_api import sync_playwright
from records import connect

def inspect():
    out=ROOT/'tmp/screens'
    out.mkdir(exist_ok=True,parents=True)
    errors=[];records=[]
    with tempfile.TemporaryDirectory() as t, sync_playwright() as pw:
        app=App(Path(t)/"tmp.sqlite3")
        try:
            local=app.launch("127.0.0.1",0,True)
            browser=pw.chromium.launch()
            for w,h in [(1440,950),(390,844),(1120,850),(768,1024),(360,790)]:
                ctx=browser.new_context(viewport=dict(width=w,height=h),is_mobile=w<740,has_touch=w<740,locale="zh-CN")
                p=ctx.new_page()
                p.on("pageerror",lambda exc:errors.append(str(exc)))
                p.on("console",lambda msg:errors.append(msg.text[:230]) if msg.type=="error" else None)
                p.set_default_timeout(4000)
                p.goto(local.origin)
                p.wait_for_timeout(230)
                if not p.locator("h1").count():print("No title",p.locator("body").inner_text()[:320],errors);return
                for tab in ('home','layout','cost','print','field'):
                    if tab!='home':p.locator(f"nav [data-page={tab}]").click()
                    p.wait_for_timeout(170)
                    p.evaluate("Promise.all(Array.from(document.images).filter(i=>i.loading!=='lazy'||i.getBoundingClientRect().top<innerHeight).map(i=>i.decode().catch(()=>0)))")
                    metrics=p.evaluate("""() => [innerWidth,document.documentElement.scrollWidth,Math.round(document.querySelector('main').getBoundingClientRect().right)]""")
                    if metrics[1]>w:errors.append((w,tab,metrics))
                    records.append(dict(view=w,page=tab,documentWidth=metrics[1],mainRight=metrics[2]))
                    if w in (1440,390) or tab in ("home",):p.screenshot(path=out/f"{w}-{tab}.png")
                ctx.close()
            browser.close()
        finally:app.close()
    print("Errors",errors)
    assert not errors,errors
    if "--save" in sys.argv:
        (ROOT/"evidence/界面检查.json").write_text(json.dumps(dict(at=datetime.datetime.now().astimezone().isoformat(),views=records,errors=errors,
                note="五个主要页面，在五种 Chromium 视口下核对页面总宽度及脚本、控制台错误。表格允许内部滚动，未实测实体设备。"),ensure_ascii=False,indent=2),"utf-8")

if __name__=="__main__":inspect()
