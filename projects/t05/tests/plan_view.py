"""Check the offline review and its desktop-only URL, without following outside links."""
from pathlib import Path
import sys,tempfile,os
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT),str(ROOT/".deps")]
from server import App
from playwright.sync_api import sync_playwright,expect
def main():
    out=ROOT/"tmp/screens";out.mkdir(exist_ok=True,parents=True)
    with tempfile.TemporaryDirectory() as t,sync_playwright() as pw:
        app=App(Path(t)/"check.sqlite3");browser=pw.chromium.launch()
        try:
            base=app.launch("127.0.0.1",0,True).origin
            for label,url in [("file",(ROOT/"产品规划与市场调研.html").as_uri()),("server",base+"/plan")]:
                p=browser.new_page(locale="zh-CN",viewport=dict(width=1440,height=960))
                errors=[]
                p.on("pageerror",lambda e:errors.append(str(e)))
                p.on("request",lambda r:errors.append(r.url[:90]) if r.url.startswith("http") and not r.url.startswith(base) else None)
                p.goto(url)
                assert not p.evaluate("""() => [...document.querySelectorAll('a[href^="#"]')].filter(a=>!document.getElementById(a.hash.substring(1))).map(a=>a.hash)""")
                assert p.locator("table").count()>=10
                assert p.locator("#cases section").count()==4
                p.set_default_timeout(2800)
                for w,h in ((1440,960),(1080,840),(390,844),(360,800)):
                    p.set_viewport_size(dict(width=w,height=h));p.evaluate("window.scrollTo(0,0)")
                    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),w
                    if label=="server" and w in (390,1440):p.screenshot(path=out/f"plan-{w}.png")
                    for k,amount in enumerate(["6,497.38","7,459.86","6,979.86","6,978.62"]):
                        p.locator(".sim label").nth(k).click()
                        expect(p.locator(".result:visible")).to_contain_text(amount)
                    assert p.locator(".gallery label").count()==7
                    for k in range(7):
                        p.locator(".gallery label").nth(k).click()
                        img=p.locator(".frame:visible img")
                        img.scroll_into_view_if_needed()
                        assert img.evaluate("async el=>{await el.decode();return el.naturalWidth>=1100}")
                    p.locator("nav a[href='#p3']").click()
                    expect(p.locator("#p3")).to_be_in_viewport()
                print(label,p.locator('a[href^="https://"]').count(),"external source links",len(errors),"errors")
                assert not errors,errors
                p.close()
        finally:
            browser.close();app.close()
if __name__=="__main__":main()
