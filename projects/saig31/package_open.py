from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf, json,shutil,zipfile,sys,hashlib
root=Path(__file__).parent.resolve()
out=root/'开放版交付'
out.mkdir(exist_ok=True)
base='https://projects.wuduoyi.cn/saig31/'
audit=out/'自查'
audit.mkdir(exist_ok=True)
for file in ['问策使用说明.pdf','五分钟现场演示.pdf','问策公网二维码.png']:
 shutil.copyfile(root/'交付'/file,out/file)
def act(s):p.locator('[data-act="'+s+'"]').first.click()
def fit():
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.url
def download(actid,file):
 with p.expect_download() as e:act(actid)
 e.value.save_as(out/file)
 return out/file
with sync_playwright() as pw:
 browser=pw.chromium.launch()
 p=browser.new_page()
 p.set_default_timeout(18000)
 errors=[];records=[]
 p.on('pageerror',lambda e:(errors.append(str(e)),print(e,flush=True)))
 for online in (True,False):
    url=base if online else (root/'www/index.html').as_uri()
    p.goto(url)
    p.click('#examples')
    assert p.locator('#modal .sample').count()==3
    p.locator('#modal details summary').first.click()
    assert p.locator('#cases .caseTabs button').count()==3
    p.locator('#cases .caseTabs button').last.click()
    act('close')
    for i in range(1,4):
        p.goto(url+'?sample='+str(i))
        p.wait_for_selector('#openReport')
        entry=p.evaluate('current')
        r=entry['body']['r']
        a=r['agent']
        assert len(r['plans'])==3 and len(a['sources'])>=2
        assert all(p['daily']==1085 and p['days']==sum(p['parts']) and p['high']==-(-p['days']*5//4) for p in r['plans'])
        for w in (320,390,800,1366):
            p.set_viewport_size(dict(width=w,height=920))
            p.emulate_media(color_scheme='light' if w in (390,1366) else 'dark')
            p.locator('details').evaluate_all('ds=>ds.forEach(d=>d.open=true)');fit()
        if online:
            name=str(i)+'-'+r['name']
            with pymupdf.open(download('pdf',name+'.pdf')) as doc:
                links=[link['uri'] for pg in doc for link in pg.get_links()]
                assert all(s['url'] in links for s in a['sources']) and any('#page=13' in u for u in links)
                pages=len(doc)
                for j,pg in enumerate(doc):
                    pg.get_pixmap(matrix=pymupdf.Matrix(.85,.85)).save(root/f'tmp/sample-{i}-{j}.png')
            html=download('ledger',name+'-含原文.html').read_text(encoding='utf8')
            assert all(s['hash'] in html for s in a['sources']) and '<script' not in html and all(k['title'] in html for k in r['plans'])
            records.append(dict(name=name,pages=pages,sourceCount=len(a['sources']),links=links,report=a['title']))
            print(name,pages,len(links),flush=True)
    p.goto(url)
    p.click('#history')
    assert p.locator('.record').count()==0
    act('close')
    act('selectMode')
    for i in [1,1,1,1,0,0]:act('opt-'+str(i))
    act('anonymous')
    act('localReport' if online else 'generate')
    p.wait_for_selector('[data-act=pdf]')
    assert p.evaluate('current.body.r.localOnly')
    fit()
    print('selection',online,flush=True)
 assert not errors,errors
 browser.close()
(audit/'三份样例导出.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf8')
