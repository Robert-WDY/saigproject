"""Verify public release, using a link read from its QR code as the input."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
import sys

base=Path(__file__).resolve().parent
url=sys.argv[1]
assert url=='https://projects.wuduoyi.cn/yixi34/'
evidence=base/'evidence'
evidence.mkdir(exist_ok=True)
result={'url':url}
with sync_playwright() as pw:
    b=pw.chromium.launch()
    ctx=b.new_context(**pw.devices['iPhone 13'],locale='zh-CN',timezone_id='Asia/Shanghai')
    p=ctx.new_page()
    p.set_default_timeout(10000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('response',lambda r:errors.append([r.url,r.status]) if r.status>=400 else None)
    response=p.goto(url,wait_until='load',timeout=35000)
    assert response.ok and p.url==url and p.evaluate('window.isSecureContext')
    def tap(a):p.tap(f'[data-a="{a}"]')
    def nav(n):
        sel=f'[data-page="{n}"]'
        if not p.locator(sel).is_visible():p.tap('#role')
        p.tap(sel)
    def check():
        assert not errors,errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    check()
    assert p.locator(".shiftHome").is_visible()
    nav(0)
    assert p.locator('.mobile .slotBtn').count()==56
    assert p.locator('#user option').count()==20
    result['mobile']=p.viewport_size
    p.screenshot(path=evidence/'手机公网首页.png')
    nav(5)
    assert p.locator('.wkBody').count()==20
    p.tap('[data-person="0"]')
    assert p.locator('.detailRow').count()==7
    p.locator('#editor [data-cancel]').first.tap()
    p.tap('.vizTools [data-visual="1"]')
    p.tap('[data-daypick="0"]')
    assert p.locator('.longTrack .booked').count()==8
    check()
    p.tap('.vizTools [data-visual="2"]')
    p.tap('[data-pair="0"]')
    assert p.locator('#editor [data-slot]').count()==2
    p.locator('#editor [data-cancel]').first.tap()
    check()
    result['dashboard']='手机触控周表、员工详情、每日时间轴、覆盖格与机器人详情通过'
    nav(0)
    tap('team')
    tap('addStaff')
    p.fill('#nickname','榛果')
    p.tap('[data-add="0"]')
    p.fill('#ranges0 input >> nth=0','09:30')
    p.fill('#ranges0 input >> nth=1','16:00')
    p.tap('#staffForm [type=submit]')
    assert p.locator('section.staffRow').count()==21
    p.tap('[data-edit="20"]')
    p.fill('#nickname','榛果拿铁')
    p.tap('#staffForm [type=submit]')
    tap('overview')
    tap('manual')
    assert not p.locator('#candidate option[value="20"]').count()
    p.select_option('#manualTime','1')
    p.select_option('#candidate','20')
    p.tap('#manualForm [type=submit]')
    tap('plan')
    assert '榛果拿铁' in p.inner_text('.mobile [data-slot="2"]')
    nav(2)
    p.tap('[value=stop]')
    tap('pass')
    tap('clock')
    tap('start')
    tap('advance')
    tap('pause')
    check()
    tap('finish')
    assert '¥9.' in p.inner_text('.ledger')
    p.tap('#zoom')
    check()
    p.reload()
    nav(0)
    assert p.locator('#user option').count()==21
    assert '固定' in p.inner_text('.mobile [data-slot="2"]')
    result['mobile_flow']='新增、修改、个人时段、手动与自动排班、培训、演练计时结算、大字、刷新保留通过'
    print(result,flush=True)
    desk=b.new_page(viewport={'width':1440,'height':960})
    desk.goto(url)
    assert desk.locator('#user option').count()==20
    desk.click('#share')
    assert desk.locator('#qrModal a').get_attribute('href')==url
    desk.locator('#qrModal img').screenshot(path=evidence/'网页二维码.png')
    result['files']=[]
    for f in (base/'www').iterdir():
        r=ctx.request.get(url+f.name)
        assert r.ok and r.body()==f.read_bytes(),f
        result['files'].append(f.name)
    result['http']=response.status
    assert not errors,errors
    print(result)
    (evidence/'公网复测.json').write_text(json.dumps(result,indent=2,ensure_ascii=False),encoding='utf8')
    b.close()

