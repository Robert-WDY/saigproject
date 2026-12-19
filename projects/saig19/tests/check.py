"""Run with Playwright for Python and Chromium. Writes five screenshots with --capture."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
extra = [line.split('\t') for line in (ROOT/'tests/extra.tsv').read_text(encoding='utf-8').splitlines() if line]
with sync_playwright() as p:
    browser = p.chromium.launch()
    t = browser.new_page(viewport={'width':1440,'height':900})
    errors,requests = [],[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.on('request',lambda r:requests.append(r.url) if not r.url.startswith('file:') else None)
    t.goto((ROOT/'index.html').as_uri())
    def capture(name):
        if '--capture' in sys.argv:
            t.wait_for_timeout(240)
            t.screenshot(path=ROOT/'screens'/(name+'.png'))
    ev=t.evaluate
    def click(name):
        t.get_by_role('button',name=name,exact=True).click(timeout=3000)
    def count():
        return ev('log.length')
    assert ev("samples.length===50 && samples.every(s=>core.classify(s[1])===expected(s))")
    assert ev("samples.every(s=>core.reply(s[1])!==core.reply(s[1],1))")
    print('Built-in 50/50, draft alternatives for all 50')
    failures=ev("cases=>cases.filter(([k,s])=>core.classify(s)!==k)",extra)
    print('Extra',len(extra)-len(failures),'/',len(extra),failures)
    assert len(failures)<=len(extra)*.1
    assert ev("document.body.scrollHeight<940 && $('list').scrollHeight>$('list').clientHeight")
    capture('01-workbench')
    click('导入评价')
    assert t.locator('#ok').is_disabled()
    for value in ['\n   ','字'*501,'行\n'*201]:
        t.fill('#input',value)
        assert t.locator('#ok').is_disabled()
    click('填入 3 条示例')
    click('导入并分类')
    assert ev('rows.length===53 && current().result.kind==="bad" && focusId===51')
    assert '新增 1 条差评' in t.inner_text('#toast')
    capture('02-alert')
    click('立即处理')
    assert ev("visible().length===15 && visible().every(r=>r.result.kind==='bad')")
    before=t.inner_text('#detail .draft')
    click('换个说法')
    assert before!=t.inner_text('#detail .draft')
    click('致谢')
    click('核对并发送')
    assert t.locator('#ok').is_disabled() and count()==0
    capture('03-confirm')
    click('取消')
    assert count()==0
    click('核对并发送')
    t.check('#owner')
    t.keyboard.press('Escape')
    assert count()==0
    click('核对并发送')
    assert t.locator('#ok').is_disabled()
    t.check('#owner')
    ev("()=>{const b=$('ok'); b.click(); b.click()}")
    assert count()==1 and ev("!todo().some(r=>r.id===51)")
    click('评价工作台')
    for item in ['#052','#053']:
        t.locator('.item').filter(has_text=item).click()
        click('核对并发送')
        t.check('#owner')
        click('确认模拟发送')
    assert count()==3
    click('发送记录')
    capture('04-log')
    click('分类自测')
    assert t.locator('.tr').count()==51
    capture('05-evaluation')
    click('评价工作台')
    click('导入评价')
    payload='姓名：虚构甲，电话：13000000000，地址：演示路123号，少送了一份卤蛋！<img src=x onerror=alert(1)>'
    t.set_input_files('#file',{'name':'input.txt','mimeType':'text/plain','buffer':payload.encode()})
    t.wait_for_selector('#ok:enabled',timeout=2000)
    click('导入并分类')
    assert t.locator('img').count()==0
    for secret in ['虚构甲','13000000000','演示路','img']:
        assert secret not in t.inner_text('#detail')
    assert ev("""s=>[0,1].every(i=>!/(虚构甲|13000000000|演示路|img|alert)/.test(core.reply(s,i)))""",payload)
    click('调整分类')
    t.locator('dialog button').filter(has_text='中评').click()
    assert ev("current().manual && current().result.kind==='mid'")
    click('核对并发送')
    t.check('#owner')
    ev('swap()')
    click('确认模拟发送')
    assert count()==3
    click('取消')
    t.fill('#q','不存在的食物')
    assert t.locator('#review').count()==0
    click('重置演示')
    with t.expect_navigation():
        click('确认重置')
    assert count()==0 and ev('rows.length===50')
    for w,h in [(1366,768),(1024,768),(768,1024),(390,844),(320,640)]:
        t.set_viewport_size({'width':w,'height':h})
        assert ev('document.documentElement.scrollWidth<=innerWidth'),w
        t.locator('.item').first.click()
        assert t.locator('#review').is_visible()
        assert ev('document.documentElement.scrollWidth<=innerWidth'),w
        if w<740:
            click('核对并发送')
            assert t.locator('#ok').is_disabled()
            click('取消')
            click('返回评价列表')
    assert not errors and not requests,(errors,requests)
    print('OK: paste, file, alert, review, cancel, stale draft, duplicate, privacy, reset, mobile and desktop; zero network requests')
    browser.close()
