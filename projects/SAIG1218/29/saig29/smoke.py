from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as pdf
from PIL import Image
root=Path(__file__).resolve().parent
out=root/'screens';out.mkdir(exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch()
    pg=b.new_page(offline=True,viewport={'width':1440,'height':940})
    errors=[];outside=[]
    pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.on('request',lambda r:outside.append(r.url) if r.url.startswith(('http:','https:')) else None)
    pg.goto((root/'说明.html').as_uri())
    pg.pdf(path=root/'一页说明.pdf',prefer_css_page_size=True,print_background=True)
    pg.goto((root/'index.html').as_uri())
    def snap(name):
        assert pg.evaluate("document.body.scrollWidth<=innerWidth && Array.from(document.images).every(i=>i.complete&&i.naturalWidth>0)")
        pg.screenshot(path=out/(name+'.png'),full_page=True)
    assert pg.locator('.card').count()==10
    snap('01-成品')
    pg.locator('nav button').nth(1).click();snap('02-尺寸表')
    for n,key in [(0,'03-竖稿'),(8,'04-横稿')]:
        pg.locator('nav button').first.click()
        pg.locator('.card').nth(n).click()
        assert f'JK-{n+1:02}' in pg.locator('article.show').inner_text()
        snap(key)
    pg.locator('nav button').last.click();snap('05-预检')
    assert not errors and not outside,(errors,outside)
    b.close()
with pdf.open(root/'一页说明.pdf') as d:
    assert len(d)==1 and abs(d[0].rect.height-842)<2,len(d)
    print('PASS A4 one page, local gallery, 5 screens')
