"""Print the same quick guide shown inside the app, with no live project data."""
from pathlib import Path
import sys,tempfile
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from server import App
from playwright.sync_api import sync_playwright
import pymupdf
def guide():
    with tempfile.TemporaryDirectory() as temp, sync_playwright() as pw:
        app=App(Path(temp)/"guide.sqlite3")
        try:
            origin=app.launch("127.0.0.1",0,True).origin
            browser=pw.chromium.launch()
            p=browser.new_page(locale="zh-CN",viewport={"width":1000,"height":1300})
            p.goto(origin+"/help")
            p.evaluate("document.fonts.ready")
            assert p.locator(".line").count()==5
            for w in (390,360,720,1200):
                p.set_viewport_size(dict(width=w,height=850))
                assert p.evaluate("document.documentElement.scrollWidth")<=w
            p.emulate_media(media="print")
            pdf=p.pdf(print_background=True,prefer_css_page_size=True,tagged=True)
            browser.close()
        finally:app.close()
    with pymupdf.open(stream=pdf,filetype="pdf") as f:
        assert len(f)==1,len(f)
        pg=f[0]
        content=pg.get_text()
        for marker in ("12 摊","16 摊","14 摊","D01","Windows"):
            assert marker.replace(" ","") in "".join(content.split()),marker
        print(len(f),"page",pg.rect,"bottom",max(b[3] for b in pg.get_text("blocks")))
    (ROOT/"output/pdf").mkdir(exist_ok=True,parents=True)
    (ROOT/"output/pdf/场记-一页说明.pdf").write_bytes(pdf)
if __name__=="__main__":guide()
