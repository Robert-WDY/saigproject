"""Synthetic opt-in backup, independent browser recovery, deletion and isolation."""
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
import json
base='https://projects.wuduoyi.cn/saig31/'
def act(page,name):
    page.locator('[data-act="'+name+'"]').first.click()
def history(page):
    page.click('#history')
    page.wait_for_selector('#items')
with sync_playwright() as p:
    b=p.chromium.launch()
    a=b.new_page()
    other=b.new_page(viewport={'width':390,'height':844})
    errors=[]
    requests=[]
    for page in (a,other):
        page.set_default_timeout(22000)
        page.set_default_navigation_timeout(60000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(base,wait_until='networkidle')
    a.on('request',lambda r: requests.append(r.post_data_json) if r.url.endswith('/archive') else None)
    act(a,'selectMode')
    for n in [2,2,0,0,0,0]:act(a,'opt-'+str(n))
    act(a,'anonymous')
    assert not a.locator('#cloud').count()
    act(a,'edit-5');act(a,'opt-1')
    assert not a.is_checked('#cloud')
    a.check('#cloud')
    act(a,'generate')
    expect(a.locator('#saved')).to_contain_text('本机及加密备份',timeout=78000)
    assert len(requests)==1 and requests[0]['op']=='put'
    assert '匿名企业' not in json.dumps(requests[0],ensure_ascii=False)
    rid=a.evaluate('current.id')
    oldhash=a.locator('#trace code').text_content()
    history(a);act(a,'code')
    code=a.locator('dialog input').input_value()
    assert len(code)==64 and code not in json.dumps(requests)
    history(other)
    assert not other.locator('.record').count()
    act(other,'restore')
    other.fill('#secret',code)
    act(other,'import')
    other.wait_for_selector('.lead')
    assert other.evaluate('current.id')==rid and other.locator('#trace code').text_content()==oldhash
    assert '岗位带教助手' in other.inner_text('.ready')
    other.reload()
    history(other);act(other,'reopen')
    other.wait_for_selector('.lead')
    assert other.locator('#trace code').text_content()==oldhash
    act(a,'close');history(a);act(a,'remove');act(a,'confirm')
    a.wait_for_selector('#items .empty')
    assert a.request.post(base+'api/archive',data={'op':'get','token':requests[0]['token']}).status==404
    assert not errors,errors
    print('Opt-in, isolated histories, encrypted transfer, recovery, hash, reload and removal passed.')
    b.close()
