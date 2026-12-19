"""Fictional intake from the public UI, optionally with the live deployed backend."""
from pathlib import Path
import sys,json,time,asyncio,pymupdf
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root.parent))
from saig31.interview import interview
url='https://projects.wuduoyi.cn/saig31/'
live='--live' in sys.argv
errors=[]
def route(req):
    import mimetypes
    name=req.request.url.split('/saig31/')[-1].split('?')[0] or 'index.html'
    if name=='api/dialog':
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(1) as worker:result=worker.submit(asyncio.run,interview(req.request.post_data_json,None,'offline')).result()
        return req.fulfill(json=result)
    req.fulfill(path=root/'www'/name,content_type=mimetypes.guess_type(name)[0] or 'application/octet-stream')
def act(s):p.locator('[data-act="'+s+'"]').first.click()
def fit():assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
def send(q):
    p.fill('#talk textarea',q)
    n=p.evaluate('turns.length+1')
    with p.expect_response('**/api/dialog') as ev:p.click('#talk button')
    data=ev.value.json()
    assert ev.value.ok,data
    p.wait_for_function('n=>turns.length===n',arg=n)
    print(q,data['reply'],flush=True)
    fit()
    return data['topic']
def report(real=False):
    act('quickReport' if real else 'localReport')
    p.wait_for_selector('.consultPrice',timeout=78000)
    fit()
    return p.evaluate('current.body')
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page(viewport={'width':390,'height':844})
    p.set_default_timeout(26000)
    p.set_default_navigation_timeout(65000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    if not live:p.route('**/saig31/**',route)
    start=time.monotonic()
    p.goto(url)
    assert p.locator('#talk').is_visible()
    assert send('我们是零件厂，采购单和入库单经常对不上，常常分批到货')=='discovery'
    assert send('订单号和行号都有')=='materials'
    assert send('每天核对150份，资料在ERP，需要接3个系统，只能在内网用')=='budget'
    assert send('预算三千元') is None
    assert p.evaluate('draft.slice(0,6)')==[1,1,2,2,3,0]
    p.screenshot(path=root/'tmp/advisor-chat.png',full_page=True)
    first=report(live)
    elapsed=round(time.monotonic()-start,2)
    assert first['fund']['value']==3000 and first['fund']['turn']==4
    a=first['r']['decision']
    assert a['status']=='先用现成工具' and '16,530' in a['limit'] and '采购' in a['action']
    p.screenshot(path=root/'tmp/advisor-report.png',full_page=True)
    act('trace')
    with p.expect_download() as dl:act('ledger')
    ledger=dl.value.path().read_text(encoding='utf8')
    assert '预算三千元' in ledger and '16,530' in ledger and '先用现成工具' in ledger
    with p.expect_download() as dl:act('pdf')
    with pymupdf.open(dl.value.path()) as doc:assert len(doc)==5
    act('editBrief');p.fill('#fund','25000');act('localReport')
    p.wait_for_selector('.lead')
    other=p.evaluate('current.body')
    assert other['r']['decision']['status']=='可谈小试点'
    assert other['r']['total']==first['r']['total'] and '试错上限' in ''.join(other['changes'])
    p.reload();p.click('#history')
    p.wait_for_selector('.record')
    p.select_option('#stage',label='可谈小试点')
    assert p.locator('.record').count()==1 and '25,000' in p.inner_text('.record')
    p.select_option('#stage',value='')
    p.fill('#search','先用现成工具')
    assert p.locator('.record').count()==1
    act('reopen')
    assert p.evaluate('current.body.fund.value')==3000
    p.goto(url)
    send('我们是设计工作室，新人交稿常出错，没有历史记录，预算5万')
    assert p.evaluate('draft[3]')==3
    third=report()
    assert '先补基础'==third['r']['decision']['status']
    p.goto(url)
    send('我们开餐馆，客人总问包间能坐几人')
    send('还要确认空位，记录在Excel里，先不花钱')
    fourth=report()
    assert '前台' in fourth['r']['decision']['action'] and fourth['fund']['value']==0
    for w in [320,390,768,1200]:
        p.set_viewport_size(dict(width=w,height=820));fit()
    checks=p.evaluate("""()=>[
     ['预算3000元',3000],['预算改成三万',30000],['预算3-5万',50000],['预算上限2万',20000],
     ['每月预算三千',undefined],['每天200单',undefined],['月薪5000元',undefined],['假如预算三万',undefined],['不想花钱',0],['没定预算',null],
     ['可以省五千元吗',undefined],['我最多花一万五千',15000]
    ].filter(([s,v])=>readFund(s,false)?.value!==v)""")
    assert not checks,checks
    assert not errors,errors
    if live:
        for kind in ('chat','report'):
            name=f'advisor-{kind}.png'
            (root/'验收'/name).write_bytes((root/'tmp'/name).read_bytes())
        (root/'验收/预算访谈.json').write_text(json.dumps(dict(seconds=elapsed,report=first,changed=other['changes'],same_cost_after_budget_change=True,scenarios=[x['r']['decision'] for x in [other,third,fourth]]),ensure_ascii=False,indent=2),encoding='utf8')
    print('PASS',elapsed,'s',live)
    b.close()
