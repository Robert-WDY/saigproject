from pathlib import Path
import json,sys,io,threading,base64,csv
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from engine import marked,metadata,decode,visible
from server import ThreadingHTTPServer,Handler
from PIL import Image,PngImagePlugin
for ext in ['PNG','JPEG']:
    im=Image.new('RGB',(560,320),'#abcdef')
    b=io.BytesIO()
    tags=PngImagePlugin.PngInfo()
    tags.add_text('Author','Original')
    exif=Image.Exif()
    exif[315]='Original'
    im.save(b,format=ext,pnginfo=tags,exif=exif)
    raw=b.getvalue()
    out=marked(raw,'墨检 & A / 试用')
    assert metadata(out)['ContentProducer']=='墨检 & A / 试用'
    assert decode(raw).tobytes()==decode(out).tobytes()
    assert decode(out).getexif()[315]=='Original'
    if ext=='PNG':assert decode(out).text['Author']=='Original'
    try:marked(out,'Override')
    except ValueError:pass
    else:raise AssertionError
    print(ext,'pixels unchanged, original tags retained, re-mark denied')
for t in ['非AI生成','AI技术','AI大会','NO AI','TRAIN','AID','SAIG','AI 公开课']:
    assert not visible(t),t
for t in ['AI generated','AIGC','AI生成','AI合成','AI创作','人工智能生成','created by AI']:
    assert visible(t),t
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(server.server_port)+'/'
cases=json.loads((root/'holdout/truth.json').read_text('utf8'))
cases.sort(key=lambda x:(not x['visible'],x['name']))
with sync_playwright() as pw:
    b=pw.chromium.launch()
    page=b.new_page(viewport={'width':1440,'height':1110})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:errors.append(r.url) if not r.url.startswith((url,'blob:','data:')) else None)
    page.on('dialog',lambda d:d.accept())
    page.set_default_timeout(90000)
    page.goto(url)
    def snap(n):
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.screenshot(path=root/'screens'/(n+'.png'),full_page=True)
    page.locator('#files').set_input_files([root/'holdout'/c['name'] for c in cases])
    page.wait_for_selector('#export:enabled')
    hits=page.evaluate('items.map(r=>!!r.hit)')
    print('UI OCR',sum(h==c['visible'] for h,c in zip(hits,cases)),'/ 20')
    assert hits==[c['visible'] for c in cases]
    snap('01-批量标识检测')
    page.locator('.item').nth(10).click()
    snap('02-未检出需复核')
    page.locator('.item').first.click()
    page.locator('#write').click()
    assert '登记' in page.locator('#info').inner_text()
    page.fill('#source','自绘测试素材 / 样本 001（演示）')
    page.select_option('#rights','原创自有')
    page.fill('#author','模拟生成服务')
    snap('03-来源登记')
    page.locator('#write').click()
    page.wait_for_selector('#download')
    snap('04-副本元数据回读')
    with page.expect_download() as log:page.locator('#download').click()
    data=log.value.path().read_bytes()
    assert metadata(data)['ContentProducer']=='模拟生成服务'
    page.locator('#files').set_input_files(log.value.path())
    page.wait_for_selector('#export:enabled')
    page.locator('.item').last.click()
    assert '模拟生成服务' in page.locator('#meta').inner_text()
    assert page.locator('#write').is_disabled()
    snap('05-重新导入副本')
    page.fill('#source','=1+2,测试')
    with page.expect_download() as d:page.click('#export')
    csvdata=d.value.path().read_bytes()
    (root/'evidence/export.csv').write_bytes(csvdata)
    rows=list(csv.reader(io.StringIO(csvdata.decode('utf-8-sig'))))
    assert len(rows)==22 and '自绘' in rows[1][6] and rows[-1][6].startswith("'=")
    page.set_viewport_size({'width':390,'height':820})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.reload()
    page.locator('#files').set_input_files(root/'holdout'/cases[0]['name'])
    page.wait_for_selector('#source')
    assert '自绘' in page.input_value('#source')
    assert not errors,errors
    print('21 rows CSV, formula guard, download/reload, mobile width, local-only requests passed')
    b.close()
server.shutdown()

