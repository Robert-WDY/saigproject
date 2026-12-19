"""State coverage with recorded public event fields and simulated API states only."""
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
web=json.loads((root/'公网验收.json').read_text('utf8'))
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--no-proxy-server','--disable-quic'])
    p=b.new_page(viewport={'width':375,'height':667},is_mobile=True,has_touch=True,locale='zh-CN')
    errors=[]
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.set_default_timeout(14000)
    p.goto(web['guest'])
    p.wait_for_selector('#join')
    body=p.evaluate('a')
    assert 'members' not in body
    body['art']='pending'
    p.route('**/api/read',lambda route:route.fulfill(json=body))
    p.reload()
    p.wait_for_selector('#poster')
    assert p.evaluate('rendered.version.endsWith("basic")')
    p.fill('#nick','试读')
    p.check('#grant')
    body['art']='ready'
    p.wait_for_function('rendered && !rendered.version.endsWith("basic")')
    assert p.input_value('#nick')=='试读' and p.is_checked('#grant')
    print('pending to ready preserves form')
    body['total']=body['limit']
    p.wait_for_selector('#join',state='hidden')
    assert '名额已满' in p.inner_text('#remaining')
    body['total']=1
    body['closed']=True
    p.get_by_text('报名已截止').wait_for()
    body['closed']=False
    p.wait_for_selector('#submit')
    print('full, deadline and reopen states')
    p.route('**/api/art/*',lambda route:route.abort())
    p.reload()
    p.get_by_text('点此重试',exact=False).wait_for()
    p.unroute('**/api/art/*')
    p.tap('#zoomPoster')
    p.wait_for_selector('img#poster')
    print('failed load recovers')
    p.route('**/api/join',lambda route:route.fulfill(json={'error':'代号已使用，请换一个'},status=409))
    p.fill('#nick','小苇')
    p.check('#grant')
    p.tap('#submit')
    p.get_by_text('代号已使用',exact=False).wait_for()
    p.unroute('**/api/join')
    body['joined']=True
    p.route('**/api/join',lambda route:route.fulfill(json=body))
    p.fill('#nick','试读')
    p.tap('#submit')
    p.get_by_text('已报名',exact=True).wait_for()
    p.wait_for_selector('#poster')
    assert not errors,errors
    print('duplicate feedback then simulated success')
    b.close()
