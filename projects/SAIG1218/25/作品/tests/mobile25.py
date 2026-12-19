"""Exercise the actual HTTPS model, plus browser-local history in two fresh profiles."""
import hashlib, io, sys, csv, json
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
import zxingcpp

site='https://projects.wuduoyi.cn/saig/25/'
root=Path(__file__).resolve().parents[1]
staged=root.parents[2]/'deploy/public-projects/saig23-34/www/25'
pre='--preview' in sys.argv
out=root.parent/('预检记录' if pre else '云端验收')
out.mkdir(exist_ok=True)
errors=[]
results=[]
def qr(raw):
    code=zxingcpp.read_barcode(Image.open(io.BytesIO(raw)))
    assert code and code.text==site

def stub(route):
    path=route.request.url[len(site):].split('?')[0] or 'index.html'
    if path=='check' or '..' in path: route.continue_()
    else: route.fulfill(path=staged/path)
def fit(page):
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),page.evaluate('[innerWidth,document.documentElement.scrollWidth]')
def upload(page,button,files):
    with page.expect_file_chooser() as handle:
        page.click(button)
    assert handle.value.is_multiple()==(button=='#upload')
    handle.value.set_files(files)
    page.wait_for_function('items.length>0 && !busy && items.every(r=>r.done)')
    statuses=page.evaluate('items.map(r=>[r.name,r.elapsed,r.assessment?.verdict,r.err,r.scaled])')
    print(statuses,flush=True)
    assert all(s[2] in ['ai','photo','uncertain'] and not s[3] for s in statuses)
    results.append(statuses)
    fit(page)

with sync_playwright() as p:
    browser=p.chromium.launch()
    for mobile in [False,True]:
        profile='手机' if mobile else '电脑'
        ctx=browser.new_context(viewport={'width':390,'height':844} if mobile else {'width':1400,'height':940},is_mobile=mobile,has_touch=mobile,locale='zh-CN')
        page=ctx.new_page()
        page.set_default_timeout(30000)
        page.on('dialog',lambda d:d.accept())
        page.on('pageerror',lambda err:errors.append(str(err)))
        if pre: page.route(site+'**',stub)
        assert page.goto(site).ok
        assert page.inner_text('#historyCount')=='0'
        fit(page)
        page.screenshot(path=out/(profile+'-入口.png'))
        page.click('#shareOpen')
        qr(page.locator('#qr').screenshot())
        page.click('#shareClose')
        if not mobile and not pre:
            for filename in ['index.html','app.js','qr.png','report.html','case17.jpg','case18.jpg','case19.jpg','case20.png']:
                resp=ctx.request.get(site+('' if filename=='index.html' else filename))
                assert resp.ok and resp.body()==(staged/filename).read_bytes(),filename
                if filename=='qr.png':qr(resp.body())
        upload(page,'#upload',[root/'mixed/m01.jpg',root/'mixed/m02.png'])
        page.fill('#source','检测登记验证')
        page.screenshot(path=out/(profile+'-两张结果.png'))
        page.click('#clear')
        if mobile:
            # Synthetic oversized JPEG to exercise the capture input without using a physical camera.
            buffer=io.BytesIO()
            Image.new('RGB',(4032,3024),'#584532').save(buffer,'JPEG')
            upload(page,'#camera',[dict(name='testCamera.jpg',mimeType='image/jpeg',buffer=buffer.getvalue())])
            assert page.evaluate('items[0].scaled') and page.is_disabled('#write')
            assert page.evaluate('items[0].hash')==hashlib.sha256(buffer.getvalue()).hexdigest()
        page.reload()
        count=3 if mobile else 2
        assert int(page.inner_text('#historyCount'))==count
        page.click('#historyOpen')
        page.locator('#historyRows summary').last.click()
        assert '检测登记验证' in page.inner_text('#historyRows')
        page.screenshot(path=out/(profile+'-历史.png'))
        page.fill('#historySearch','检测登记验证')
        assert page.locator('#historyRows article').count()==1
        with page.expect_download() as export:
            page.click('#historyExport')
        records=list(csv.DictReader(io.StringIO(export.value.path().read_text('utf-8-sig'))))
        assert len(records)==1 and records[0]['文件名']=='m01.jpg'
        page.click('#historyRows .link')
        assert int(page.inner_text('#historyCount'))==count-1
        page.click('#erase')
        page.reload()
        assert page.inner_text('#historyCount')=='0'
        assert page.goto(site+'report.html').ok
        assert page.locator('.card').count()==20
        fit(page)
        page.screenshot(path=out/(profile+'-报告.png'))
        page.click('#one')
        assert page.locator('.single').count()==20
        fit(page)
        page.locator('.single').last.click()
        page.wait_for_function("document.querySelector('#full').naturalWidth>0")
        fit(page)
        assert not errors,errors
        ctx.close()
    browser.close()
(out/'核验.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),'utf8')
print('PASS',site,pre)
