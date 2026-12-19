"""Read-only browser acceptance with isolated, temporary synthetic schedule data."""
from pathlib import Path
import json
import sys
from playwright.sync_api import sync_playwright

base=Path(__file__).resolve().parent
evidence=base/'evidence'
evidence.mkdir(exist_ok=True)
url=sys.argv[1] if len(sys.argv)>1 else (base/'index.html').as_uri()
errors=[]
results=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    p=browser.new_page(viewport=dict(width=1440,height=960),locale='zh-CN')
    p.set_default_timeout(5500)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(url+'#week',timeout=30000)
    def passed(name):
        assert not errors,errors
        print('PASS',name,flush=True)
        results.append(name)
    def fit():
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth && (!modal().open || modal().scrollWidth<=modal().clientWidth)'),(p.viewport_size,p.url,p.evaluate('document.documentElement.scrollWidth'))
    def snap(name):
        fit()
        p.mouse.move(0,0)
        p.evaluate('scrollTo(0,0)')
        p.screenshot(path=evidence/(name+'.png'),animations='disabled')
    def switch(n):
        p.click(f'.vizTools [data-visual="{n}"]')
    def close():p.keyboard.press('Escape')
    p.wait_for_selector('.wkBody')
    assert p.locator('.wkBody').count()==20 and p.locator('.wkCell').count()==140
    assert p.locator('.wkCell .booked').count()==56
    snap('08-全员周表')
    p.select_option('#viewPerson','0')
    assert p.locator('.wkBody').count()==1
    p.click('[data-person="0"]')
    assert p.locator('.detailRow').count()==7 and '08:00–14:00' in p.inner_text('#editor')
    p.click('#editor [data-edit]')
    p.click('#ranges0 [data-remove]')
    assert '超出新时段' in p.inner_text('#impact') and '周一' in p.inner_text('#impact')
    close()
    p.click('[data-page="1"]')
    p.locator('input[name=available]').first.uncheck()
    assert '周一' in p.inner_text('#quickImpact')
    p.click('[data-page="5"]')
    p.select_option('#viewPerson','-1')
    switch(1)
    p.click('[data-daypick="0"]')
    assert p.locator('.timeBody').count()==20 and p.locator('.longTrack .booked').count()==8
    snap('09-每日时间轴')
    passed('全员 140 个日格、56 班、个人筛选和详情、两种编辑预警、单日 8 班')
    switch(2)
    assert '未发现排班冲突' in p.inner_text('.auditNote')
    assert p.locator('[data-pair]').count()==28
    p.click('[data-pair="0"]')
    p.click('#editor [data-slot="0"]')
    p.select_option('#candidate','-1')
    p.click('#manualForm [type=submit]')
    assert p.locator('.missing').count()==1
    assert '手动留空' in p.inner_text('.problemLine') and '未发现排班冲突' in p.inner_text('.auditNote')
    p.click('.problemLine button')
    p.select_option('#candidate','auto')
    p.click('#manualForm [type=submit]')
    assert not p.locator('.missing').count()
    passed('28 个岗位覆盖格、手动留空独立显示、恢复自动补班')
    # Only the current test tab is changed. No save, no fixture in the site build.
    p.evaluate('''()=>{
        const w=current()
        w.windows[0][0]=[[570,840]]
        w.roster[3].id=0
        w.roster[4].id=-1
        draw()
    }''')
    text=p.inner_text('.inspection')
    for expected in ['超出可用时段','同日安排多班','缺少值班员工','青橙','09:30']:
        assert expected in text,expected
    snap('10-冲突与空缺-模拟案例')
    switch(0)
    assert p.locator('.wkCell.trouble').count()==1
    assert p.locator('.wkCell .collision').count()==2
    p.evaluate('''()=>{
        const w=current()
        w.roster[1].id=0
        w.roster.push({...w.roster[2],id:2})
        w.pins.push({...w.roster[5],id:-1})
    }''')
    switch(2)
    for expected in ['同一时间操作多台机器人','同机同一时段重复排班','与固定安排不符']:
        assert expected in p.inner_text('.inspection'),expected
    passed('临时构造超出分钟范围、同日多班、同一员工同时操作两台机器、同岗重复及固定不一致，均显示原因')
    p.reload()
    assert '未发现排班冲突' in p.inner_text('.auditNote')
    for width in [320,390,768,850,1024,1440]:
        p.set_viewport_size(dict(width=width,height=890))
        for large in [False,True]:
            if p.evaluate('s.large')!=large:p.click('#zoom')
            for mode in [0,1,2]:
                switch(mode)
                fit()
                if mode==0:
                    p.click('[data-person="0"]')
                    fit()
                    close()
                if mode==2:
                    p.click('[data-pair="0"]')
                    fit()
                    close()
    passed('3 个视图和详情弹窗在 6 种宽度、2 种字号无横向溢出')
    browser.close()
(evidence/'看板验证.json').write_text(json.dumps(dict(source=url if url.startswith('https:') else 'local',checks=results),ensure_ascii=False,indent=2),encoding='utf8')

