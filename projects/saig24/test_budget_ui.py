"""Exercise a private demo event. No changes to user-created events."""
from pathlib import Path
import json,sys,os
from playwright.sync_api import sync_playwright
root=Path(__file__).parent
base='https://projects.wuduoyi.cn/saig24/'
preview='preview' in sys.argv
shots=root/('预览' if preview else '截图')
tmp=Path(os.environ['TEMP'])/'saig24-749653-cost.json'
hosts=tmp.read_text('utf8')
def shot(p,f):
    p.wait_for_timeout(280)
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    p.screenshot(path=shots/(f+'.png'),scale='css',full_page=not p.is_visible('#editor'))
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--no-proxy-server','--disable-quic'])
    errors=[]
    p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,locale='zh-CN',timezone_id='Asia/Shanghai')
    p.on("pageerror",lambda exc:errors.append(str(exc)))
    p.add_init_script("localStorage.setItem('jiangAn-meet24-cloud-v1',"+json.dumps(hosts)+")")
    def route(r):
        path=r.request.url.split('/saig24/')[-1] or 'index.html'
        if preview and path in ['index.html','app.js','events.js','brief.js','proposal.js','style.css','cover.jpg','qr.png']:
            return r.fulfill(path=root/'www'/path)
        return r.continue_()
    if preview:p.route("**/saig24/**",route)
    p.goto(base)
    p.wait_for_function('!!a')
    p.tap('[data-act=nav2]')
    p.wait_for_selector('.ledger')
    print(p.inner_text('.ledger'))
    assert '木刻版画' in p.inner_text('.planHead')
    shot(p,'15-人员与物料')
    p.tap('[data-act=editBudget]')
    p.wait_for_selector('#staffTotal')
    assert p.evaluate("document.querySelector('.editBody').scrollWidth<=document.querySelector('.editBody').clientWidth")
    shot(p,'16-编辑预算')
    p.set_viewport_size({'width':320,'height':640})
    assert p.evaluate("document.querySelector('.editBody').scrollWidth<=document.querySelector('.editBody').clientWidth")
    p.set_viewport_size({'width':390,'height':844})
    p.tap('[data-add=staff]')
    p.locator('#staffLines .remove').last.tap()
    p.tap('[data-add=materials]')
    p.locator('#materialsLines .remove').last.tap()
    p.tap('#exitEdit')
    p.tap('[data-act=editPlan]')
    p.fill('#proposalName','江岸木刻版画体验课 · 执行版（演示）')
    p.fill('#purpose','用泡沫板安全体验版画拓印，每位参加者带走一张手作版画。')
    p.fill('#precautions','不使用刻刀，先示范压印方法。备好清水与桌垫，结束后清点工具。')
    p.fill('#ceiling','1000')
    p.locator('#staffLines .charge').first.fill('310.50')
    p.locator('#staffLines .people').nth(1).fill('3')
    p.locator('#materialsLines .charge').first.fill('155')
    assert p.inner_text('#staffTotal')=='¥550.50' or p.inner_text('#staffTotal')=='¥550.5'
    assert p.inner_text('#liveTotal') in ['¥955.5','¥955.50']
    print('edited totals',p.inner_text('.editBottom'))
    if preview:
        p.on('dialog',lambda d:d.accept())
        p.tap('#exitEdit')
        assert '超出' in p.inner_text('.ledger')
    else:
        p.tap('#saveProposal')
        p.wait_for_selector('#editor',state='hidden',timeout=13000)
        p.reload()
        p.wait_for_function('!!a')
        p.tap('[data-act=nav2]')
        assert '955.5' in p.inner_text('.mainTotal') and '44.5' in p.inner_text('.leftover')
        assert '清水' in p.inner_text('.backup')
        assert '主办方修改' in p.locator('.origin').text_content()
        with p.expect_download() as d:p.tap('[data-act=plan]')
        text=d.value.path().read_text('utf8')
        assert '¥955.5' in text and '¥550.5' in text and '¥405' in text
        d.value.save_as(root/'人员费用-策划案样例.txt')
        anon=p.evaluate("""async()=>await (await fetch('api/read',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:a.id})})).json()""")
        assert 'plan' not in anon and 'staff' not in anon and '执行版' not in anon['name']
    p.set_viewport_size({'width':1400,'height':940})
    shot(p,'17-桌面策划案')
    print('errors',errors)
    assert not errors
    b.close()
