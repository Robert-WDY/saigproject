from playwright.sync_api import sync_playwright
from pathlib import Path
import sys, json,mimetypes,pymupdf,time
root=Path(__file__).resolve().parent
out=root/'开放版交付/截图';out.mkdir(exist_ok=True,parents=True)
base='https://projects.wuduoyi.cn/saig31/'
live='--live' in sys.argv
local='--fixture' in sys.argv
def route(req):
    name=req.request.url.split('/saig31/')[-1].split('?')[0] or 'index.html'
    if name.startswith('api/'):
        if not local:return req.continue_()
        if name=='api/dialog':
            n=len(req.request.post_data_json['turns'])
            return req.fulfill(json=dict(reply='测试回复',topic='test',ready=True,question='',focus='温度记录延迟',turn=n,updates={}))
        return req.fulfill(json=json.loads((root/'tmp/open-1.json').read_text(encoding='utf8'))['result'])
    req.fulfill(path=root/'www'/name,content_type=mimetypes.guess_type(name)[0] or 'application/octet-stream')
def act(s):p.locator('[data-act="'+s+'"]').first.click()
def fit():assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.url
def send(q):
    n=p.evaluate('turns.length+1')
    p.fill('#talk textarea',q)
    with p.expect_response('**/api/dialog') as ev:p.click('#talk button')
    assert ev.value.ok,ev.value.text()
    p.wait_for_function('n=>turns.length===n',arg=n)
    print(ev.value.json()['reply'],ev.value.json()['question'],flush=True)
    fit()
def download(target,file=None):
    with p.expect_download() as dl:act(target)
    if file:dl.value.save_as(file)
    return dl.value.path()
def check():
    p.wait_for_selector('#openReport')
    entry=p.evaluate('current')
    r=entry['body']['r']
    a=r['agent']
    print(a['title'],a['audit']['reason'],flush=True)
    assert len(a['plans'])==3
    assert len(set(s['url'] for s in a['sources']))>=2
    assert a['audit']['attempted']<=12 and a['audit']['seconds']<29 and len(a['audit']['log'])<=6
    for w in (320,390,800,1366):
        p.set_viewport_size(dict(width=w,height=930));fit()
        p.locator('#openReport details').evaluate_all('ds=>ds.forEach(d=>d.open=true)');fit()
    p.locator('#openReport details').evaluate_all('ds=>ds.forEach(d=>d.open=false)')
    p.locator('.chapter summary').first.click()
    p.locator('.design .cite').first.click()
    assert p.locator('.sourceRow').first.is_visible()
    with pymupdf.open(download('pdf')) as doc:
        links=[l['uri'] for page in doc for l in page.get_links()]
        assert all(s['url'] in links for s in a['sources']) and any('#page=13' in u for u in links)
        print('PDF',len(doc),len(links))
        for i,pg in enumerate(doc):pg.get_pixmap().save(root/f'tmp/open-pdf-{i}.png')
    text=download('ledger').read_text(encoding='utf8')
    assert all(s['hash'] in text for s in a['sources']) and '<script' not in text and all(p['title'] in text for p in r['plans'])
    return entry
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page(viewport={'width':390,'height':844})
    p.set_default_timeout(28000)
    p.set_default_navigation_timeout(65000)
    errors=[]
    p.on('response',lambda res:print('api error',res.status,res.text()[:320],flush=True) if '/api/' in res.url and not res.ok else None)
    p.on('pageerror',lambda e:(errors.append(str(e)),print(e,flush=True)))
    if not live:p.route('**/saig31/**',route)
    start=time.monotonic()
    p.goto(base)
    assert p.locator('#talk').count()
    if live:
        p.set_viewport_size(dict(width=1440,height=900));p.screenshot(path=out/'01-对话入口.png')
        p.set_viewport_size(dict(width=390,height=844))
    send('我们卖小家电，最近总被催发货，两个仓库经常同时把最后一件货卖掉。店员各记各的表，客户下单后才知道缺货。')
    send('接单时看不到另一边刚卖掉的货。两个库存表能导出，有统一商品编码，只想用现有表格，试错预算三千元。')
    if live:p.screenshot(path=out/'02-手机访谈.png',full_page=True)
    if not p.locator('.searchState').count() and not p.locator('#openReport').count():act('quickReport')
    p.wait_for_function("document.querySelector('#openReport')||document.querySelector('.searchState b')?.innerText.includes('未生成')||document.querySelector('.searchState .auditBlock')",timeout=75000)
    if not p.locator('#openReport').count():raise AssertionError(p.inner_text('.searchState'))
    seconds=round(time.monotonic()-start,1)
    print('elapsed',seconds)
    if live:
        (root/'验收/开放耗时.json').write_text(json.dumps(dict(seconds=seconds)))
        p.set_viewport_size(dict(width=1366,height=960))
        p.locator('#openReport').evaluate("e=>e.scrollIntoView()")
        p.screenshot(path=out/'03-对话内报告.png')
    assert p.locator('.conversationLog .agentReport').count()==1
    entry=check()
    assert entry['body']['fund']['value']==3000
    p.locator('#openReport').evaluate('el=>el.scrollIntoView()')
    p.screenshot(path=root/'tmp/open-result.png')
    if live:
        for i,key in [(0,'04-实施方案'),(2,'05-原文与检索记录')]:
            el=p.locator('.chapter').nth(i);el.evaluate('e=>e.open=true')
            el.screenshot(path=out/(key+'.png'))
    send('你说的开发人日是什么意思？')
    assert p.locator('.conversationLog #openReport').count()==1 and len(p.evaluate('turns'))==3
    p.reload();p.click('#history');p.wait_for_selector('.record')
    act('reopen')
    assert p.evaluate('current.id')==entry['id']
    assert p.locator('#openReport').count() and p.locator('#talk').count()
    if live:(root/'验收/开放访谈.json').write_text(json.dumps(entry,ensure_ascii=False,indent=2),encoding='utf8')
    assert not errors,errors
    print('PASS',live)
    b.close()
