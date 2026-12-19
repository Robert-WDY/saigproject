"""Check the first question, interactive cases and report with fictional messages."""
from pathlib import Path
import sys,json,time,asyncio,pymupdf
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parent))
from saig31.interview import interview
url='https://projects.wuduoyi.cn/saig31/?mode=chat'
live='--live' in sys.argv
tmp=root/'tmp/cases'
tmp.mkdir(parents=True,exist_ok=True)
errors=[];results=[]
def route(req):
    import mimetypes
    name=req.request.url.split('/saig31/')[-1].split('?')[0] or 'index.html'
    if name=='api/dialog':
        data=req.request.post_data_json
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(1) as worker:result=worker.submit(asyncio.run,interview(data,None,'offline')).result()
        return req.fulfill(json=result)
    req.fulfill(path=root/'www'/name,content_type=mimetypes.guess_type(name)[0] or 'application/octet-stream')
def act(s):p.locator('[data-act="'+s+'"]').first.click()
def fit():
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
def send(q=None,quick=None):
    if q:p.fill('#talk textarea',q)
    with p.expect_response('**/api/dialog') as ev:
        if q:p.click('#talk button')
        else:p.get_by_role('button',name=quick,exact=True).click()
    result=ev.value.json()
    p.wait_for_function('n=>turns.length===n',arg=result['turn'])
    results.append(dict(q=q or quick,reply=result['reply'],route=result['route']))
    print(results[-1],flush=True)
    fit()
def save(name):
    p.screenshot(path=tmp/(name+'.png'),full_page=True,animations='disabled')
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    p=browser.new_page(viewport={'width':390,'height':844})
    p.set_default_timeout(26000)
    p.set_default_navigation_timeout(65000)
    p.on('pageerror',lambda err:errors.append(str(err)))
    if not live:p.route('**/saig31/**',route)
    start=time.monotonic()
    p.goto(url,wait_until='load')
    send('采购单和入库单对不上，常常分批到货')
    assert '编号' in p.inner_text('.say') and not p.locator('#cases,[data-act=quickReport]').count()
    save('ask')
    send(quick='订单号和行号都有')
    assert p.locator('.caseTabs button').count()==3
    assert '96' in p.inner_text('.outcome')
    p.click('.themeOpener');p.click('[data-mode="dark"]')
    assert p.evaluate("document.documentElement.dataset.theme==='dark' && turns.length===2")
    save('batch')
    p.locator('#caseInput').press('ArrowRight')
    assert '97' in p.inner_text('.outcome')
    for _ in range(3):p.locator('#caseInput').press('ArrowRight')
    assert '数量一致' in p.inner_text('.outcome')
    p.locator('.caseTabs button').nth(1).click()
    p.select_option('#caseInput','2')
    assert '待补' in p.inner_text('.outcome')
    fit()
    p.locator('.caseTabs button').nth(2).click()
    assert '重复' in p.inner_text('.outcome')
    p.select_option('#caseInput','2')
    assert '100' in p.inner_text('.outcome')
    assert p.evaluate('draft[2]===null && turns.length===2')
    p.set_viewport_size({'width':1440,'height':890})
    p.click('[data-mode="light"]')
    assert '100' in p.inner_text('.outcome')
    p.locator('.caseTabs button').first.click()
    assert '数量一致' in p.inner_text('.outcome')
    save('cases')
    p.click('[data-mode="dark"]')
    save('cases-dark')
    act('quickReport' if live else 'localReport')
    p.wait_for_selector('.online.focus' if live else '.lead',timeout=76000)
    assert '试算' in p.inner_text('.ready')
    act('trace')
    p.locator('.references').screenshot(path=tmp/'sources.png')
    p.click('[data-mode="light"]')
    assert p.locator('#sourcesFold').evaluate('d=>d.open')
    with p.expect_download() as dl:act('pdf')
    with pymupdf.open(dl.value.path()) as doc:
        assert len(doc)==5 and len(doc[-1].get_links())>=3
    print('download_s',round(time.monotonic()-start,2),flush=True)
    act('resumeChat');act('reset')
    send('采购单和入库单对不上，常常分批到货')
    send(quick='编号不统一')
    assert '缺订单号' in p.inner_text('.outcome')
    act('quickReport' if live else 'localReport')
    p.wait_for_selector('.online.focus' if live else '.lead',timeout=76000)
    assert '仓管' in p.inner_text('.lead') and '确认' in p.inner_text('.lead')
    act('resumeChat');act('reset')
    send('我们开餐馆，客人总问包间能坐几人')
    send(quick='还要确认空位')
    assert '前台确认' in p.inner_text('.outcome')
    p.set_viewport_size({'width':320,'height':740});fit()
    act('reset')
    send('新人总把没校对的稿发给客户')
    send(quick='先看案例')
    assert '校对' in p.inner_text('.outcome')
    assert not errors,errors
    browser.close()
if live:(root/'cases-live.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
print('cases OK',live)
