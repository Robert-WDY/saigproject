"""Verify the photo / generation contrast set separately from the simulated labels."""
import csv,io,json,sys,threading,zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from server import Handler,ThreadingHTTPServer
public='--public' in sys.argv
if public:
    url='https://projects.wuduoyi.cn/saig/25/'
else:
    srv=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{srv.server_port}/'
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page(viewport={'width':1366,'height':900})
    p.set_default_timeout(210000 if public else 90000)
    p.on('dialog',lambda d:d.accept())
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    def download(target):
        with p.expect_download() as item:p.click(target)
        return item.value.path().read_bytes()
    p.goto(url)
    assert p.evaluate('cloud') == public
    assert p.evaluate('async()=> (await sources).size')==20
    data=download('#mixedKit')
    assert data==(root/'mixed/mixed-20.zip').read_bytes()
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        assert len(z.namelist())==23 and not z.testzip()
        assert z.read('CDLA-Permissive-2.0.txt')==(root/'mixed/CDLA-Permissive-2.0.txt').read_bytes()
        cases=list(csv.DictReader(io.StringIO(z.read('来源与预期结果.csv').decode('utf-8-sig'))))
    if '--upload' in sys.argv:
        p.locator('#files').set_input_files([root/'mixed'/x['文件名'] for x in cases])
    else:p.click('#compare')
    p.wait_for_selector('#export:enabled')
    results=download('#export')
    target=root/'evidence'/('public-mixed.csv' if public else 'mixed.csv')
    target.write_bytes(results)
    rows=list(csv.DictReader(io.StringIO(results.decode('utf-8-sig'))))
    assert len(rows)==len(cases)==20 and sum(r['样本来源类型']=='实拍' for r in rows)==10
    for x,y in zip(rows,cases):
        assert not x['错误'] and x['SHA256']==y['SHA256'],x
        assert x['样本模型']==y['模型'] and x['样本来源类型']==y['来源类型（依据公开记录）'] and x['样本出处']==y['来源页']
        assert x['显式判断']=='未检出',x
        assert ('C2PA' in x['元数据线索（未验签）'])==(y['C2PA容器']=='有'),x
    print('20/20 source matches, 20 without visible AI declarations, 2 C2PA containers',flush=True)
    assert 'Seedream' in p.inner_text('#refName')
    p.locator('.item').nth(1).click()
    assert '实拍' in p.inner_text('#refName')
    p.locator('.item').nth(2).click()
    assert 'OpenAI' in p.inner_text('#meta') and '未验签' in p.inner_text('#meta') and p.is_disabled('#write')
    p.screenshot(path=root/'evidence'/('compare-web.png' if public else 'compare.png'),full_page=True)
    p.set_viewport_size({'width':390,'height':844})
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.screenshot(path=root/'evidence'/('compare-web390.png' if public else 'compare390.png'),full_page=True)
    p.click('#clear')
    p.locator('#files').set_input_files([
        {'name':'m01.jpg','mimeType':'image/jpeg','buffer':(root/'samples/904f25f2.jpg').read_bytes()},
        {'name':'改名.png','mimeType':'image/png','buffer':(root/'mixed/m03.png').read_bytes()}])
    p.wait_for_selector('#export:enabled')
    assert p.is_hidden('#refLink') and 'Seedream' not in p.inner_text('#refName')
    p.locator('.item').last.click()
    assert 'ChatGPT' in p.inner_text('#refName') and 'C2PA' in p.inner_text('#meta')
    assert not errors,errors
    print('Renamed file, same-name unrelated image, write protection and mobile width OK')
    b.close()
if not public:srv.shutdown()
