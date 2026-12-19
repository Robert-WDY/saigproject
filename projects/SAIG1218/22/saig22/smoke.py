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
    assert pg.locator('.card').count()==3
    snap('01-三套图案')
    for i,title in enumerate(('拱窗','梧桐','江风')):
        pg.locator('nav button').first.click()
        pg.locator('.card').nth(i).click()
        assert pg.locator('section.show .scene').count()==3
        assert 'AI 生成' in pg.locator('section.show').inner_text()
        snap(f'0{i+2}-'+title)
    pg.locator('nav button').last.click()
    assert pg.locator('tbody tr').count()==10
    snap('05-印刷清单')
    from urllib.parse import unquote
    for href in pg.locator('a').evaluate_all('(a)=>a.map(x=>x.getAttribute("href"))'):
        assert (root/unquote(href)).is_file()
    pg.set_viewport_size({'width':390,'height':840})
    for i in range(5):
        pg.locator('nav button').nth(i).click()
        assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print('PASS mobile navigation and all link targets')
    assert not errors and not outside,(errors,outside)
    b.close()
with pdf.open(root/'一页说明.pdf') as d:
    assert len(d)==1 and abs(d[0].rect.height-842)<2,len(d)
    print('PASS A4 one page, local gallery, 5 screens')
