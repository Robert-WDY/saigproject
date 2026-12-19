from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json,pymupdf,time
root=Path(__file__).resolve().parent
base='https://projects.wuduoyi.cn/saig31/'
live='--live' in sys.argv
errors=[];requests=[]
def route(req):
    import mimetypes
    name=req.request.url.split('/saig31/')[-1].split('?')[0] or 'index.html'
    if name.startswith('api/'):return req.continue_()
    req.fulfill(path=root/'www'/name,content_type=mimetypes.guess_type(name)[0] or 'application/octet-stream')
def act(s):p.locator('[data-act="'+s+'"]').first.click()
def wait():
    p.wait_for_function("document.querySelector('.online.focus')||document.querySelector('.searchState b')?.innerText.includes('未生成')",timeout=76000)
    assert p.locator('.online.focus').count(),p.inner_text('.searchState')
def new():
    p.goto(base);act('selectMode')
    for i in [1,1,2,2,3,0]:act('opt-'+str(i))
    p.fill('#name input','审计试用工厂');p.click('#name button')
def fail(req):
    requests.append(req.request.post_data_json)
    req.fulfill(status=503,json={'error':'sources'})
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(viewport={'width':390,'height':850})
 p.on('pageerror',lambda err:errors.append(str(err)))
 if not live:p.route('**/saig31/**',route)
 p.route('**/api/research',fail)
 new();act('generate')
 p.get_by_text('本次未生成联网报告').wait_for()
 assert not p.locator('.lead').count()
 assert requests==[{'values':[1,1,2,2,3,0],'notes':[]}]
 assert p.evaluate('allRecords().then(x=>x.length)')==0
 act('localReport');p.wait_for_selector('.lead')
 assert '未联网' in p.inner_text('.lead') and not p.locator('.online').count()
 assert not p.evaluate("publicUrl('https://learn.microsoft.com.evil.com/zh-cn/a')")
 assert not p.evaluate("publicUrl('javascript:alert(1)')")
 p.unroute('**/api/research',fail)
 p.goto(base+'?mode=chat')
 for phrase in ['我们是做制造的，采购单和入库单对不上，常常分批到货','订单号和行号都有']:
    p.fill('#talk textarea',phrase)
    with p.expect_response('**/api/dialog') as response:p.click('#talk button')
    assert response.value.ok
    p.wait_for_function('n=>turns.length===n',arg=response.value.json()['turn'])
 pending=[]
 def park(req):pending.append(req)
 p.route('**/api/research',park)
 act('quickReport')
 p.wait_for_selector('.searchState');act('cancelResearch')
 for held in pending:held.abort()
 p.unroute('**/api/research',park)
 p.wait_for_function('pending===null')
 assert p.evaluate('allRecords().then(x=>x.length)')==1
 start=time.time()
 with p.expect_response('**/api/research',timeout=76000) as res:act('quickReport')
 data=res.value.json()
 assert res.value.ok,data
 wait()
 act('trace')
 assert '订单' in p.inner_text('.lead')
 assert p.locator('.references blockquote').count()==3
 assert p.evaluate('current.body.r.plans.every(x=>factText(current.body,x.fact))')
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 record=p.evaluate('current.body.r.web')
 assert record['at']==data['at'] and record['sources']==data['sources']
 assert len(set(row['url'] for row in data['sources']))>=2
 print('live chat',round(time.time()-start,1),data['title'],data['queries'],[x['title'] for x in data['sources']],flush=True)
 p.locator('.references').screenshot(path=root/'tmp/research-sources.png',animations='disabled')
 p.reload()
 p.click('#history');act('reopen')
 p.wait_for_selector('.online.focus')
 assert p.evaluate('current.body.r.web')==record
 act('trace')
 with p.expect_download() as ledger:act('ledger')
 text=ledger.value.path().read_text(encoding='utf8')
 assert p.evaluate('current.hash') in text and all(s['hash'] in text for s in record['sources'])
 assert '未说明' in text and '试算' in text
 with p.expect_download() as dl:act('pdf')
 with pymupdf.open(dl.value.path()) as pdf:
    assert len(pdf)==5 and len(pdf[4].get_links())==4
    links=[l['uri'] for l in pdf[4].get_links()]
    assert links[:-1]==[data['sources'][plan['ref']]['url'] for plan in data['plans']]
    assert links[-1].endswith('#page=13')
 if live:
    (root/'research-live.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
 print('checked failure, privacy, cancel, sources, history and download',errors)
 assert not errors
 b.close()
