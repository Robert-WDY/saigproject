"""Use public sample endpoints. Preview mode substitutes only the local site files."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
import os,json,zxingcpp,sys,io,base64
root=Path(__file__).resolve().parent
web=json.loads((root/'公网验收.json').read_text('utf8'))
tmp=Path(os.environ['TEMP'])/'saig24-749653-final.json'
preview='preview' in sys.argv
dest=root/('预览' if preview else '截图')
dest.mkdir(exist_ok=True)
errors=[]
def shot(page,name):
    page.wait_for_timeout(260)
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),name
    page.screenshot(path=dest/(name+'.png'),full_page=True,scale='css')
def decode(page):
    img=page.locator('#poster')
    img.wait_for()
    src=img.get_attribute('src')
    return zxingcpp.read_barcode(Image.open(io.BytesIO(base64.b64decode(src.split(',')[1])))).text
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--no-proxy-server','--disable-quic'])
    def tab(w,h,mode=''):
        ctx=b.new_context(viewport={'width':w,'height':h},is_mobile=w<790,has_touch=True,locale='zh-CN',timezone_id='Asia/Shanghai')
        p=ctx.new_page()
        def route(r):
            path=r.request.url.split('/saig24/')[-1] or 'index.html'
            if preview and path in ['index.html','app.js','events.js','brief.js','proposal.js','style.css','cover.jpg','qr.png']:
                return r.fulfill(path=root/'www'/path)
            return r.continue_()
        if preview:p.route("**/saig24/**",route)
        if mode=='host':p.add_init_script("localStorage.setItem('jiangAn-meet24-cloud-v1',"+json.dumps(tmp.read_text('utf8'))+")")
        if mode=='joined':p.add_init_script('localStorage.setItem("jiangAn-meet24-cloud-v1-ticket-'+web['guest'].split('/')[-1]+'","'+tmp.with_suffix('.ticket').read_text()+'")')
        p.on('pageerror',lambda err:errors.append(str(err)))
        p.set_default_timeout(16000)
        return p
    def load(p,link):
        for i in range(3):
            try:
                p.goto(link,timeout=26000)
                return
            except Exception:
                if i==2:raise
    g=tab(390,844)
    load(g,web['guest'])
    assert decode(g)==web['guest']
    shot(g,'08-选手报名')
    assert g.locator('#submit').bounding_box()['y']+g.locator('#submit').bounding_box()['height']<844
    g.tap('#zoomPoster')
    g.wait_for_selector('#lightbox[open]')
    g.tap('#largePoster')
    assert g.evaluate("document.querySelector('#pan').scrollWidth>document.querySelector('#pan').clientWidth")
    g.tap('#closePoster')
    g.fill('#nick','霜叶')
    g.tap('#submit')
    assert not g.is_checked('#grant') and g.is_visible('#nick')
    assert '勾选' in g.inner_text('#formError')
    g.fill('#nick','')
    g.tap('#guestLabel')
    g.set_viewport_size({'width':320,'height':568})
    shot(g,'09-小屏')
    g.set_viewport_size({'width':1366,'height':900})
    shot(g,'10-桌面报名')
    print("full guest poster, zoom, required field, 3 widths OK")
    q=tab(390,844,'joined')
    load(q,web['guest'])
    q.wait_for_selector('.success')
    assert decode(q)==web['guest']
    assert not q.locator('#due,[data-act=calendar],[data-act=demo]').count()
    assert '活动提醒' not in q.inner_text('body')
    shot(q,'06-来宾报名成功')
    x=tab(390,844)
    load(x,web['entry'])
    x.wait_for_selector('#create')
    assert not x.is_visible('nav')
    x.tap('[data-act=preset2]')
    x.fill('#n',web['title'])
    x.fill('#l','12')
    x.fill('#t','2026-12-19T16:30')
    x.locator('h2').first.tap()
    shot(x,'01-活动工作台')
    x.set_viewport_size({'width':1366,'height':900})
    x.tap('[data-act=preset0]')
    shot(x,'07-桌面入口')
    p=tab(390,844,'host')
    load(p,web['entry'])
    p.wait_for_function("!!a")
    for i,name in [(2,'02-执行清单'),(3,'03-海报文案'),(4,'04-报名签到'),(5,'05-活动复盘')]:
        p.tap('[data-act=nav'+str(i)+']')
        if i in (3,4):assert decode(p)==web['guest']
        shot(p,name)
        if i==2:
            assert '人员待补' in p.inner_text('.ledger')
            p.tap('[data-act=editBudget]')
            p.tap('[data-add=staff]')
            p.locator('.feeName').first.fill('场务')
            p.locator('.people').first.fill('2')
            p.locator('.charge').first.fill('110')
            assert p.inner_text('#staffTotal')=='¥220'
            p.once('dialog',lambda d:d.accept())
            p.tap('#exitEdit')
        if i==4:
            assert '活动提醒' not in p.inner_text('body')
            assert not p.locator('#due,[data-act=calendar],[data-act=demo]').count()
            p.fill('#find','不存在的代号')
            assert '未找到' in p.inner_text('#roster')
            p.fill('#find','小苇')
            assert '小苇' in p.inner_text('#roster')
            p.tap('#zoomPoster')
            p.keyboard.press('Escape')
            assert not p.is_visible('#lightbox')
    assert not errors,errors
    print('host views, poster, roster search and success OK')
    b.close()
