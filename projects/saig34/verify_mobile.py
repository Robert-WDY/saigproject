"""Mobile employee workflow with a fixed local clock and synthetic staff only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import datetime as dt
import sys

url = sys.argv[1] if len(sys.argv)>1 else (Path(__file__).resolve().parent/'www/index.html').as_uri()
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    errors=[]
    t=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,timezone_id='Asia/Shanghai',locale='zh-CN')
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.set_default_timeout(5000)
    t.clock.set_fixed_time(dt.datetime.fromisoformat('2026-12-14T07:30:00+08:00'))
    t.goto(url,timeout=45000)
    assert t.locator('.ticket').is_visible()
    assert '08:00' in t.inner_text('.ticket')
    assert t.locator('nav button:visible').count()==3
    assert t.locator('.matrix').is_hidden()
    for w in [320,375,390,430,768]:
        t.set_viewport_size({'width':w,'height':812})
        for size in [True,False]:
            t.tap('#zoom')
            assert t.evaluate('s.large')==size
            for theme in ['tea','contrast','garden']:
                t.tap('#theme')
                t.tap('[data-style="'+theme+'"]')
                assert t.evaluate('document.documentElement.dataset.theme')==theme
                assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
                assert t.evaluate("""Array.from(document.querySelectorAll('header button,.ticket button')).filter(e=>e.offsetWidth).every(e=>e.offsetHeight>=44&&e.scrollWidth<=e.clientWidth+1)"""),(w,size,theme)
            t.tap('.prefs summary')
            assert t.locator('.matrix').is_visible()
            assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,size)
            t.tap('.prefs summary')
    print('PASS 5 widths × 2 font sizes × 3 themes, touch targets, folded hours',flush=True)
    t.tap('#zoom')
    t.tap('#theme')
    t.tap('[data-style=contrast]')
    t.reload()
    assert t.evaluate('s.large&&s.theme==="contrast"&&page===1')
    with t.expect_download() as file:
        t.tap('.ticket [data-ics]')
    event=file.value.path().read_text('utf8')
    assert 'DTSTART:20261214T000000Z' in event and 'DTEND:20261214T030000Z' in event and 'TRIGGER:-PT15M' in event
    before=t.evaluate('current().roster')
    def request():
        t.tap('.ticket [data-request]')
        t.tap('#sendCover')
    request()
    assert t.evaluate('pending().length')==1 and before==t.evaluate('current().roster')
    request()
    assert t.evaluate('pending().length')==0
    request()
    t.reload()
    t.tap('#role')
    t.tap('[data-cover]')
    assert t.locator('#assign').is_disabled()
    t.tap('#agreed')
    t.tap('#assign')
    after=t.evaluate('current().roster')
    assert [i for i,x in enumerate(after) if x!=before[i]]==[0]
    assert t.evaluate('pending().length===0&&!current().grid[0][0][0]&&current().pins.length===1&&!inspectWeek(current()).issues.length')
    t.tap('#role')
    assert '接班' in t.inner_text('.receipt')
    assert not errors,errors
    print('PASS calendar start/end/alarm, persistence, request/revoke, confirmation, one changed shift, zero conflicts',flush=True)
    browser.close()

