"""Run against an ephemeral Windows server or explicitly test the published #25 page."""
import csv
import hashlib
import io
import json
from pathlib import Path
import sys
import tempfile
import threading
import zipfile
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from server import ThreadingHTTPServer, Handler
from engine import metadata

cloud = '--public' in sys.argv
if cloud:
    url = 'https://projects.wuduoyi.cn/saig/25/'
else:
    server = ThreadingHTTPServer(('127.0.0.1',0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/'

with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={'width':1366,'height':900})
    page.set_default_timeout(120000 if cloud else 90000)
    errors = []
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto(url)
    assert page.evaluate('cloud') == cloud
    def finished():
        page.wait_for_selector('#export:enabled')
    def download(selector):
        with page.expect_download() as dl:
            page.click(selector)
        return dl.value.path().read_bytes()
    def export():
        return list(csv.DictReader(io.StringIO(download('#export').decode('utf-8-sig'))))
    def width():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    width()
    payload = download('#kit')
    assert payload == (root/'demo/test-20.zip').read_bytes()
    with zipfile.ZipFile(io.BytesIO(payload)) as z:
        truth = list(csv.DictReader(io.StringIO(z.read('素材来源与预期结果.csv').decode('utf-8-sig'))))
        paths = []
        for row in truth:
            path = Path(temp)/row['文件名']
            path.write_bytes(z.read('图片/'+path.name))
            assert hashlib.sha256(path.read_bytes()).hexdigest() == row['SHA256']
            paths.append(path)
    assert len(paths)==20
    if cloud and '--upload' not in sys.argv:
        page.click('#sample20')
    else:
        with page.expect_file_chooser() as chooser:
            page.click('#upload')
        chooser.value.set_files(paths)
    finished()
    rows = export()
    assert len(rows) == 20
    for actual, expected in zip(rows,truth):
        assert not actual['错误'], actual
        assert actual['SHA256']==expected['SHA256'] and actual['素材来源']==expected['素材来源']
        assert (actual['显式判断']=='发现声明')==(expected['显式声明']=='有'), actual
        assert bool(actual['原图隐式'])==(expected['隐式标识']=='有'), actual
    print('20/20 visible, 20/20 embedded, 20/20 sources matched downloaded key',flush=True)
    page.locator('.item').nth(2).click()
    assert page.is_disabled('#write') and '模拟服务' in page.inner_text('#meta')
    page.locator('.item').first.click()
    page.select_option('#rights','原创自有')
    page.fill('#author','墨检模拟服务')
    page.click('#write')
    page.wait_for_selector('#download')
    copy = download('#download')
    assert metadata(copy)['ContentProducer']=='墨检模拟服务'
    page.locator('#files').set_input_files({'name':'副本.jpg','mimeType':'image/jpeg','buffer':copy})
    finished()
    page.locator('.item').last.click()
    assert page.is_disabled('#write') and '墨检模拟服务' in page.inner_text('#meta')
    page.click('#clear')
    assert page.locator('.item').count()==0
    page.click('#sample')
    finished()
    assert page.locator('.item').count()==2 and page.evaluate('!!items[0].hit && !items[1].hit')
    page.click('#clear')
    others = sorted((root/'samples').glob('*.png'))[:3]
    page.locator('#files').set_input_files(others[:2])
    page.locator('#files').set_input_files([others[2],root/'samples/truth.json'])
    assert page.locator('.item').count()==4
    finished()
    page.fill('#source','保留已有来源')
    page.fill('#proof','凭证 A-12')
    page.click('#missing')
    assert page.input_value('#source')==''
    page.select_option('#rights','限制使用')
    page.fill('#batch','测试组, 素材')
    page.click('#apply')
    rows=export()
    assert [row['素材来源'] for row in rows]==['保留已有来源','测试组, 素材','测试组, 素材','']
    assert rows[0]['原始链接或授权凭证']=='凭证 A-12' and rows[1]['授权']=='限制使用'
    assert rows[-1]['错误'] and rows[-1]['来源登记状态']=='无法登记'
    page.set_viewport_size({'width':390,'height':844})
    width()
    page.reload()
    if cloud: page.screenshot(path=root/'evidence/public-mobile.png',full_page=True)
    width()
    page.locator('#files').set_input_files(others[0])
    finished()
    assert page.input_value('#proof')=='凭证 A-12' and page.input_value('#source')=='保留已有来源'
    width()
    assert not errors, errors
    browser.close()
    print('Copy roundtrip, append, invalid file, fill blanks, evidence retention, CSV, reload and 390px layout passed')
if not cloud:
    server.shutdown()
