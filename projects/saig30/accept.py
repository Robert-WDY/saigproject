from playwright.sync_api import sync_playwright,expect
from pathlib import Path
from PIL import Image
import json,io,time,sys
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'state/saig30-qa'))
import zxingcpp
base='https://projects.wuduoyi.cn/saig30/'
screen=here/'screens'
errors=[]
def snap(page,name):
    page.screenshot(path=screen/(name+'.png'),full_page=True,animations='disabled')
    print(name,flush=True)
def open_url(page,url):
    for n in range(6):
        try:
            page.goto(url,wait_until='load',timeout=22000)
            page.wait_for_selector('#story,#share,#start',timeout=8000)
            return
        except Exception:
            if n==5:raise
            time.sleep(1.5)
def ask(page,q):
    page.locator('#send input').fill(q)
    with page.expect_response('**/api/chat',timeout=45000) as info:
        page.locator('#send button').click()
    d=info.value.json()
    expect(page.locator('#send button')).to_be_enabled(timeout=5000)
    print(q,d,flush=True)
    return d
def fits(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-proxy-server','--disable-quic'])
    pc=b.new_page(viewport={'width':1440,'height':960},locale='zh-CN')
    pc.on('pageerror',lambda e:errors.append(str(e)))
    open_url(pc,base)
    expect(pc.locator('.tile')).to_have_count(5,timeout=15000)
    pc.locator('#story').fill(pc.locator('#story').input_value().replace('老街书签12','老街书签13'))
    snap(pc,'01-create')
    start=time.perf_counter()
    pc.locator('#generate').click()
    pc.wait_for_selector('#edit',timeout=50000)
    print(pc.locator('.step').inner_text(),flush=True)
    snap(pc,'02-check')
    assert pc.locator('[aria-label="单价（元）"]').evaluate_all('(xs)=>xs.map(x=>x.value)')==['8','13','28']
    pc.click('#demoPhone')
    pc.locator('#edit .primary').click()
    pc.wait_for_selector('#share',timeout=40000)
    seconds=time.perf_counter()-start
    link=pc.url
    print(link,seconds,flush=True)
    snap(pc,'03-shop')
    pc.locator('#share').click()
    pc.wait_for_selector('#download[href]',timeout=15000)
    qr=pc.locator('canvas').screenshot()
    decoded=zxingcpp.read_barcode(Image.open(io.BytesIO(qr))).text
    assert decoded==link
    snap(pc,'05-share')
    pc.locator('#close').click()
    report=[]
    for q in ['我就揣了二十块，能买点啥？','江景那张咋卖呀？','那来俩呢？','再搭一个书签够不？']:
        if q.startswith('那'):
            open_url(pc,link)
            expect(pc.locator('.me')).to_have_count(2)
        report.append(ask(pc,q))
    snap(pc,'04-memory')
    phone=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,locale='zh-CN')
    phone.on('pageerror',lambda e:errors.append(str(e)))
    open_url(phone,decoded)
    assert phone.locator('.me').count()==0
    assert phone.locator('.goods b').nth(1).inner_text()=='¥13'
    report.append(ask(phone,'你们在哪块儿摆到几点？'))
    fits(phone)
    snap(phone,'mobile')
    report.append(ask(pc,'你们现在还有现货吗，能打折吗？'))
    pc.locator('#forget').click()
    open_url(pc,link)
    assert pc.locator('.me').count()==0
    open_url(phone,base)
    phone.wait_for_selector('.tile')
    snap(phone,'mobile-home')
    for w in [320,375,430,768,1024]:
        phone.set_viewport_size({'width':w,'height':850})
        fits(phone)
    for key in ['paper','flower','coffee','clay','bag']:
        open_url(phone,base+'?s='+key)
        expect(phone.locator('article')).to_have_count(3)
        fits(phone)
    open_url(pc,base+'guide.html')
    pc.locator('#start').click()
    expect(pc.locator('#time')).to_have_text('04:59',timeout=3000)
    pc.locator('#reset').click()
    pc.pdf(path=here/'五分钟演示指南.pdf',prefer_css_page_size=True,print_background=True)
    result=dict(url=link,seconds=round(seconds,2),qr=decoded,turns=report,errors=errors)
    (here/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    assert '16' in report[2]['a'] and '29' in report[3]['a'] and '9' in report[3]['a']
    assert '黎黄陂' in report[4]['a'] and '确认' in report[5]['a']
    assert not errors,errors
    print('passed',flush=True)
