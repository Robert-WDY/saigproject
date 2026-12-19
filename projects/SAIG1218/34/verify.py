from playwright.sync_api import sync_playwright
import threading,server,datetime,time,json
from pathlib import Path
root=Path(__file__).parent
http=server.serve(0)
threading.Thread(target=http.serve_forever,daemon=True).start()
url='http://127.0.0.1:%d/'%http.server_port
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page(viewport=dict(width=1280,height=960))
    p.set_default_timeout(5000)
    errors=[]
    p.on('request',lambda r:errors.append(r.url) if not r.url.startswith(url) else None)
    p.on('pageerror',lambda e:errors.append(str(e)))
    def snap(name):
        assert not errors,errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.screenshot(path=root/'screens'/(name+'.png'),full_page=True)
    def click(n):p.click('[data-a="'+n+'"]')
    def tab(n):p.click('[data-page="%d"]'%n)
    def state():return p.evaluate('s')
    p.clock.install(time=datetime.datetime(2026,12,18,8,10,0))
    p.clock.pause_at(datetime.datetime(2026,12,18,8,10,1))
    p.goto(url)
    p.wait_for_selector('table')
    click('plan')
    s=state()
    assert len(s['workers'])==20 and len(s['roster'])==56
    seen=set()
    for r in s['roster']:
        i,d,t=r['id'],r['d'],r['t']
        assert i>=0 and (i,d) not in seen and (i+d)%7<5 and t in [i%4,(i+1)%4]
        seen.add((i,d))
    assert len({(r['d'],r['t'],r['bot']) for r in s['roster']})==56
    assert len({i for i,d in seen})==20
    print('PASS 56 slots, 20 employees, availability, unique worker/day and robot slots')
    snap('01-一周排班')
    tab(1)
    snap('02-时段偏好')
    for el in p.locator('[name=times]').all():el.uncheck()
    click('save')
    assert all(r['id']!=0 for r in state()['roster'])
    assert p.evaluate("plan(s.workers.map(w=>({...w,times:[false,false,false,false]}))).every(r=>r.id===-1)")
    print('PASS zero availability and no forced assignment')
    p.locator('[name=times]').nth(0).check()
    p.locator('[name=times]').nth(1).check()
    click('save')
    tab(3)
    assert not p.locator('[data-a=start]').count()
    click('learn')
    p.click('[value=go]')
    click('pass')
    assert not state()['trained']
    p.click('[value=stop]')
    click('pass')
    snap('03-培训打卡')
    click('clock')
    p.click('[value=live]')
    click('start')
    assert not state()['active']
    p.click('[value=demo]')
    click('start')
    p.clock.fast_forward(45000)
    click('pause')
    p.clock.fast_forward(120000)
    p.reload()
    tab(3)
    assert p.inner_text('#timer')=='00:00:45'
    click('resume')
    p.clock.fast_forward(15000)
    click('advance')
    snap('04-演练计时')
    click('finish')
    assert state()['ledger'][0]['fee']==960 and state()['ledger'][0]['ms']==960000,state()['ledger']
    print('PASS training gate, outside slot rejected, reload during pause, 16 min = 9.60')
    original=server.recognize
    server.recognize=lambda:original(8)
    p.click('#mic')
    p.wait_for_selector('html.large',timeout=20000)
    ax=p.locator("body").aria_snapshot()
    assert 'button "语音操作"' in ax and 'heading "本周结算明细"' in ax
    (root/'evidence/accessibility.txt').write_text(ax,encoding='utf8')
    snap('05-大字结算')
    p.set_viewport_size(dict(width=390,height=844))
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),p.evaluate('document.documentElement.scrollWidth')
    p.set_viewport_size(dict(width=1280,height=960))
    print("PASS System.Speech WAV command #8 => local HTTP voice button => zoom; Chromium accessibility snapshot; mobile width")
    click('start')
    p.clock.fast_forward(30000)
    for _ in range(12):click('advance')
    assert state()['ledger'][0]['fee']==10800,state()['ledger'][0]
    print('PASS demo hard cap, max 108.00')
    actual=next(r for r in state()['roster'] if r['d']==4 and r['t']==0)
    p.select_option('#user',str(actual['id']))
    if not str(actual['id']) in state()['trained']:
        tab(2)
        p.click('[value=stop]')
        click('pass')
        click('clock')
    k=[r for r in state()['roster'] if r['id']==actual['id']].index(actual)
    p.select_option('#slot',str(k))
    p.click('[value=live]')
    click('start')
    active=state()['active']
    assert not active['demo']
    p.clock.fast_forward(10800000)
    rec=state()['ledger'][0]
    assert rec['ms']==active['end']-active['start'] and not rec['demo'] and state()['active'] is None
    print("PASS actual shift: auto-stop exactly at shift end",rec['ms'],rec['fee'])
    assert not errors,errors
    b.close()
http.shutdown()
http.server_close()