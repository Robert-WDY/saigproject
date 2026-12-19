"""Run with Python 3.10+ and Playwright Chromium on Windows with Chinese speech."""
import csv
import datetime
import io
import json
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright
import server

root=Path(__file__).resolve().parent
screens=root/'screens'
evidence=root/'evidence'
screens.mkdir(exist_ok=True)
evidence.mkdir(exist_ok=True)
report=[]
def passed(text):
    report.append(text)
    print('PASS',text,flush=True)

http=server.serve(0)
threading.Thread(target=http.serve_forever,daemon=True).start()
url='http://127.0.0.1:%d/'%http.server_port
original=server.recognize
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    p=browser.new_page(viewport=dict(width=1440,height=940),locale='zh-CN',timezone_id='Asia/Shanghai')
    p.set_default_timeout(4500)
    errors=[]
    p.on('request',lambda r:errors.append(r.url) if not r.url.startswith(url) else None)
    p.on('pageerror',lambda e:errors.append(str(e)))
    def fits():
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.viewport_size
    def snap(name):
        assert not errors,errors
        fits()
        p.mouse.move(3,3)
        p.evaluate('window.scrollTo(0,0)')
        p.screenshot(path=screens/(name+'.png'),full_page=True,animations='disabled')
    def click(n):p.click('[data-a="'+n+'"]')
    def tab(n):
        sel='[data-page="%d"]'%n
        if not p.locator(sel).is_visible():p.click('#role')
        p.click(sel)
    def state():return p.evaluate('s')
    def roster():return p.evaluate('current().roster')
    def download(action):
        with p.expect_download() as d:click(action)
        return list(csv.reader(io.StringIO(d.value.path().read_text('utf-8-sig'))))
    def speech(i):
        server.recognize=lambda ready=None:original(i,ready)
        p.click('#mic')
        p.wait_for_selector('#mic:enabled',timeout=30000)
        assert '未听清' not in p.inner_text('#msg'),i
    tz=datetime.timezone(datetime.timedelta(hours=8))
    p.clock.install(time=datetime.datetime(2026,12,18,8,10,0,tzinfo=tz))
    p.clock.pause_at(datetime.datetime(2026,12,18,8,10,2,tzinfo=tz))
    p.goto(url)
    p.wait_for_selector('table')
    assert p.evaluate('document.images[0].naturalWidth>0')
    p.keyboard.press('Tab')
    assert p.evaluate("document.activeElement.className==='skip'")
    p.keyboard.press('Enter')
    assert p.evaluate('document.activeElement.id==="main"')
    snap('01-一周排班')
    click('plan')
    rows=roster()
    assert len(rows)==56 and len({(r['d'],r['t'],r['bot']) for r in rows})==56
    seen=set()
    for r in rows:
        i,d,t=r['id'],r['d'],r['t']
        assert 0<=i<20 and (i,d) not in seen and (i+d)%7<5 and t in [i%4,(i+1)%4]
        seen.add((i,d))
    assert len({i for i,d in seen})==20
    assert len(download('export'))==57
    click('mine')
    assert p.locator('.roster .me').count()==3
    click('all')
    click('next')
    assert p.inner_text('h1')=='下周排班'
    click('this')
    assert roster()==rows
    passed('56 岗、20 人、可用时段、每天唯一、机器人时段唯一、筛选、跨周切换、CSV 56 行')
    assert p.evaluate("plan(defaults().map(w=>w.map(day=>day.map(()=>false)))).every(r=>r.id===-1)")
    tab(1)
    grid=p.locator('[name=available]')
    assert grid.count()==28
    grid.nth(0).focus()
    p.keyboard.press('Space')
    assert not grid.nth(0).is_checked()
    click('save')
    assert not any(r['id']==0 and r['d']==0 and r['t']==0 for r in roster())
    snap('02-逐日时段')
    click('clear')
    click('save')
    assert not any(r['id']==0 for r in roster())
    for d in range(5):
        for t in range(2):grid.nth(d*4+t).check()
    click('save')
    assert all(r['id']>=0 for r in roster()) and p.evaluate('own().length')>=2
    passed('单格取消、全部休息、恢复、全员不可用均无越界分配')
    tab(3)
    assert not p.locator('[data-a=start]').count()
    click('learn')
    p.click('[value=go]')
    click('pass')
    assert not state()['trained']
    p.click('[value=stop]')
    click('pass')
    assert '0' in state()['trained']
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
    assert p.inner_text('#timer')=='00:00:45'
    tab(0)
    click('plan')
    assert '先结束' in p.inner_text('#msg')
    tab(3)
    click('resume')
    p.clock.fast_forward(15000)
    click('advance')
    assert p.inner_text('#timer')=='00:16:00'
    snap('04-演练计时')
    click('finish')
    rec=state()['ledger'][0]
    assert (rec['ms'],rec['fee'])==(960000,960)
    data=download('bill')
    assert data[1][-3:]==['960000','36','9.60']
    passed('未培训、错题、班外实计、值班中改排均拦截；暂停 120 秒并刷新，演练有效 16 分钟，9.60 元及明细 CSV')
    speech(8)
    assert state()['large'] and p.locator('html.large').count()
    ax=p.locator('body').aria_snapshot()
    assert 'button "语音操作"' in ax and 'heading "本周结算明细"' in ax and '9.60' in ax
    (evidence/'读屏结构.txt').write_text(ax,encoding='utf8')
    snap('05-大字结算')
    speech(1)
    assert p.inner_text('h1')=='我的班次'
    p.click('#zoom')
    tab(3)
    p.once('dialog',lambda d:d.dismiss())
    speech(3)
    assert state()['active'] is None
    p.once('dialog',lambda d:d.accept())
    speech(3)
    assert state()['active']['demo']
    passed('Windows 中文合成 WAV 经识别引擎、HTTP 和语音按钮打开大字、我的班次，语音开始上岗取消和确认；键盘跳过导航、空格勾选、读屏结构')
    p.clock.fast_forward(30000)
    for _ in range(12):click('advance')
    assert state()['ledger'][0]['fee']==10800 and not state()['active']
    actual=next(r for r in roster() if r['d']==4 and r['t']==0)
    p.select_option('#user',str(actual['id']))
    tab(2)
    p.click('[value=stop]')
    click('pass')
    click('clock')
    p.click('[value=live]')
    click('start')
    a=state()['active']
    assert a and not a['demo']
    p.clock.fast_forward(10800000)
    rec=state()['ledger'][0]
    ms=a['end']-a['start']
    assert rec['ms']==ms and rec['fee']==(ms+500)//1000 and not rec['demo'] and not state()['active']
    tab(1)
    click('clear')
    click('save')
    assert actual in roster() and grid.locator('xpath=self::*[@disabled]').count()==1
    passed(f'封顶 108 元；固定时钟班内自动结算 {ms} 毫秒、{rec["fee"]} 分，重排保留实计岗位')
    for width in (320,390,768,1024,1440):
        p.set_viewport_size(dict(width=width,height=844))
        for _ in range(2):
            p.click('#zoom')
            for n in range(4):
                tab(n)
                fits()
    assert not errors,errors
    passed('Chromium 320、390、768、1024、1440 宽度四页标准及大字无页面横向溢出，本机版未发起外站请求')
    q=browser.new_page()
    q.goto((root/'index.html').as_uri())
    assert q.locator('.roster td').count()==56
    q.click('[data-page="1"]')
    assert q.locator('[name=available]').count()==28
    passed('直接打开 index.html 可见 56 岗和 28 个时段复选框')
    q.set_viewport_size(dict(width=1440,height=940))
    q.set_default_timeout(4000)
    q.on('pageerror',lambda e:errors.append(str(e)))
    def tap(action):q.click(f'[data-a="{action}"]')
    def submit():q.click('#editor [type=submit]')
    def change(k,val):
        q.click(f'.roster [data-slot="{k}"]')
        q.select_option('#candidate',val)
        submit()
    def shot(n):
        q.mouse.move(2,3)
        q.screenshot(path=evidence/(n+'.png'),animations='disabled')
    q.evaluate('''()=>{
        const w=current()
        delete w.windows
        delete w.pins
        delete s.staff
        s.trained[2]=12345
        w.grid[1][1][1]=false
        w.roster=plan(w.grid)
        save()
    }''')
    q.reload()
    assert q.evaluate('names.length===20&&s.trained[2]===12345&&!toGrid(current().windows[1])[1][1]')
    passed('旧版存储升级保留自定义周时段和培训记录')
    q.click('[data-page="0"]')
    tap('next')
    tap('this')
    tap('team')
    assert q.locator('section.staffRow').count()==20
    tap('addStaff')
    q.fill('#nickname','青橙')
    submit()
    assert '已有' in q.inner_text('#issue')
    q.fill('#nickname','榛果')
    submit()
    assert '至少一个' in q.inner_text('#issue')
    q.click('[data-add="0"]')
    q.fill('#ranges0 input >> nth=0','09:30')
    q.fill('#ranges0 input >> nth=1','09:00')
    submit()
    assert '晚于' in q.inner_text('#issue')
    q.fill('#ranges0 input >> nth=1','16:00')
    assert '可匹配 1 个时段' in q.inner_text('#eligible')
    q.focus('#nickname')
    shot('06-新增员工')
    submit()
    assert q.evaluate('names.length===21&&own().length===1&&own()[0].t===1')
    q.click('[data-edit="20"]')
    q.fill('#nickname','榛果拿铁')
    q.click('[data-add="2"]')
    q.click('[data-add="2"]')
    q.fill('#ranges2 input >> nth=2','14:00')
    q.fill('#ranges2 input >> nth=3','17:00')
    q.check('#usual')
    submit()
    assert q.evaluate('names[20]==="榛果拿铁" && current().grid[20][2].join()==="true,false,true,false"')
    tap('overview')
    tap('manual')
    assert q.locator('#candidate option[value="20"]').count()==0
    q.select_option('#manualTime','1')
    q.select_option('#candidate','20')
    shot('07-手动调班')
    submit()
    assert q.evaluate('current().roster[2].id===20')
    q.click('.roster [data-slot="3"]')
    assert not q.locator('#candidate option[value="20"]').count()
    q.keyboard.press('Escape')
    tap('plan')
    q.reload()
    assert q.evaluate('current().roster[2].id===20&&current().pins.length===1')
    tap('team')
    q.click('[data-edit="20"]')
    q.click('[data-fill=rest]')
    submit()
    assert '固定' in q.inner_text('#issue')
    q.keyboard.press('Escape')
    tap('overview')
    q.click('.roster [data-slot="2"]')
    q.select_option('#candidate','-1')
    submit()
    tap('plan')
    assert q.evaluate('current().roster[2].id===-1')
    change(2,'auto')
    assert q.evaluate('current().roster[2].id>=0&&!current().pins.length')
    tap('next')
    assert q.evaluate('current().grid[20].flat().every(x=>!x)')
    tap('this')
    tap('prev')
    assert q.evaluate('current().grid[20][2][2]')
    tap('this')
    passed('第 21 人增改、重复昵称及反向时间拦截、分钟窗口及多段、常用时段与已建周独立、同日冲突、指定与留空、重排刷新保留、解除固定')
    for width in (320,390,768,1024,1440):
        q.set_viewport_size(dict(width=width,height=844))
        for _ in range(2):
            q.click('#zoom')
            if not q.locator('[data-a=team]').is_visible():q.click('#role')
            for route in ['team','manual']:
                tap(route)
                if route=='team':q.click('[data-edit="20"]')
                assert q.evaluate('document.documentElement.scrollWidth<=innerWidth&&modal().scrollWidth<=modal().clientWidth')
                q.keyboard.press('Escape')
                if route=='team':tap('overview')
    assert not errors,errors
    passed('管理页及员工、调班弹窗五种宽度、两种字号无横向溢出')
    browser.close()
http.shutdown()
http.server_close()
(evidence/'验证结果.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')

