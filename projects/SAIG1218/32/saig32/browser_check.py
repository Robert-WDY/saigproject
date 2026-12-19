"""Run with Playwright Chromium installed. No phone calls or third-party navigation."""
from playwright.sync_api import sync_playwright
from pathlib import Path

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport=dict(width=1440,height=900))
    errors, sent = [], []
    page.on('pageerror',lambda error: errors.append(error))
    page.on('request',lambda req: sent.append(1) if req.url.endswith('/api/ask') else None)
    import os
    base=os.getenv('TEST_BASE','http://127.0.0.1:18332')
    external=[]
    def restrict(route):
        if route.request.url.startswith(base+'/'):route.continue_()
        else:
            external.append(route.request.url)
            route.abort()
    page.route('**/*',restrict)
    page.goto(base+'/')
    def save(name):
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.screenshot(path='delivery/'+name+'.png')
    def ask(q):
        n=page.locator('.reply').count()
        page.fill('input',q)
        page.press('input','Enter')
        page.wait_for_function('n => document.querySelectorAll(".reply").length > n',arg=n,timeout=30000)
        print(page.locator('.by small').last.inner_text(),page.locator('.reply p').last.inner_text())
        assert page.locator('.reply').last.locator('.source').count()>0
    save('01-home')
    ask('周六能睡个懒觉吗？十点一刻还赶得上早餐不？')
    assert '10:30' in page.inner_text('.reply')
    ask('那工作日呢？')
    assert '10 点' in page.locator('.reply').last.inner_text() or '10:00' in page.locator('.reply').last.inner_text()
    save('02-breakfast')
    page.click('#clear')
    page.click('#switch')
    ask('Can I drop my bags off before check-in? Is there a fee?')
    assert 'free' in page.inner_text('.reply')
    page.click('.translate')
    assert '寄存' in page.inner_text('.reply')
    page.click('.translate')
    save('03-english')
    page.click('#clear')
    page.click('#switch')
    ask('这栋楼当年谁盖的？以前就开酒店吗？')
    assert '1910' in page.inner_text('.reply')
    assert 'wuhan.gov.cn' in page.locator('.source').first.get_attribute('href')
    save('04-history')
    page.click('#clear')
    page.set_viewport_size(dict(width=390,height=844))
    page.click('#switch')
    ask('Can I speak to a real person?')
    for a in page.locator('.dial').all():
        assert a.get_attribute('href')=='tel:+862759325588'
    page.click('#number')
    assert page.is_visible('dialog')
    save('05-reception')
    page.click('#close')
    page.click('#clear')
    n=len(sent)
    ask('passport TEST00000000')
    ask('ID A1B2C3D4')
    assert n==len(sent) and 'TEST00000000' not in page.inner_text('body')
    page.click('#clear')
    for w,h in [(360,740),(390,844),(768,1024),(1280,720),(1440,900)]:
        page.set_viewport_size(dict(width=w,height=h))
        for _ in range(2):
            page.click('#switch')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth && document.querySelector("#scroll").scrollWidth<=document.querySelector("#scroll").clientWidth')
    assert not errors and not external,(errors,external)
    browser.close()
    print('PASS')
