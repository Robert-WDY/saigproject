"""Theme & layout checks. No production content is required."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import threading,http.server,functools,sys,json
base='https://projects.wuduoyi.cn/saig31/'
root=Path(__file__).resolve().parent
tmp=root/'tmp/mono'
tmp.mkdir(exist_ok=True,parents=True)
live='--live' in sys.argv
if not live:
    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*args):pass
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(root/'www')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base='http://127.0.0.1:'+str(server.server_port)+'/'
def palette(name,p):
    p.wait_for_function('name=>document.documentElement.dataset.theme===name',arg=name,timeout=3000)
def choose(name):
    if p.locator('.themeOpener').is_visible():p.click('.themeOpener')
    p.click('[data-mode='+name+']')
def fit():
    bad=p.evaluate("""()=>[...document.querySelectorAll('main,header,nav,dialog[open],button,summary,.line,article,.sheet,.compose,select,.option,.home h1,.chat')].filter(el=>{
        const {x,width,right}=el.getBoundingClientRect();return width&&(x< -1||right>innerWidth+1||el.scrollWidth>el.clientWidth+3)
    }).map(el=>[el.tagName,el.className,el.scrollWidth,el.clientWidth,el.innerText.slice(0,16)])""")
    assert not bad,(p.url,p.viewport_size,bad)
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
def action(a):p.locator('[data-act="'+a+'"]').first.click()
def shot(name):
    p.screenshot(path=tmp/(name+'.png'),animations='disabled',full_page=True)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    ctx=b.new_context(color_scheme='light',viewport=dict(width=1440,height=900))
    ctx.set_default_timeout(10000 if live else 3000)
    ctx.set_default_navigation_timeout(65000)
    p=ctx.new_page();errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(base,wait_until='load')
    assert p.locator('#talk').is_visible()
    action('selectMode')
    palette('light',p)
    p.emulate_media(color_scheme='dark')
    palette('dark',p)
    choose('light')
    p.fill('textarea','核对前保留这条未发送的描述')
    action('opt-1')
    p.fill('textarea','未发送的描述')
    choose('dark')
    assert p.input_value('textarea')=='未发送的描述' and p.evaluate('draft[0]===1')
    p.emulate_media(color_scheme='light')
    palette('dark',p)
    p.reload(wait_until='load');palette('dark',p)
    shot('desktop-dark')
    other=ctx.new_page()
    other.goto(base+'help.html',wait_until='load')
    palette('dark',other)
    choose('light');palette('light',other)
    other.close()
    shot('desktop-light')
    widths=[320,360,390,430,768,820,834,1024,1280,1440]
    for path in ['','?mode=chat','?sample=2','help.html','guide.html']:
        if path:p.goto(base+path,wait_until='load')
        if 'sample' in path:
            action('trace')
            p.evaluate("document.querySelectorAll('details').forEach(e=>e.open=true)")
        for w in widths:
            p.set_viewport_size(dict(width=w,height=844))
            fit()
            if w==390:
                choose('dark');palette('dark',p)
                if not path:
                    p.click('.themeOpener');fit();shot('picker')
                    p.keyboard.press('Escape')
                    assert not p.is_visible('#themeMenu')
                elif 'mode' in path:shot('mobile-chat')
                elif 'sample' in path:shot('report-mobile')
                else:shot(path.split('.')[0]+'-mobile')
                choose('auto');palette('light',p)
                if 'sample' in path:assert p.evaluate("document.querySelector('#sourcesFold').open")
        print(path or 'index','ok',flush=True)
    p.goto(base,wait_until='load')
    assert p.locator('#talk').is_visible()
    action('selectMode')
    p.set_viewport_size(dict(width=320,height=680))
    choose('dark')
    for i in [1,1,2,2,3,0]:
        fit();action('opt-'+str(i))
    fit();action('anonymous');fit();action('localReport')
    p.wait_for_selector('.lead')
    fit();action('trace');fit()
    p.click('#history');p.wait_for_selector('.record');fit()
    action('reopen');p.wait_for_selector('.lead')
    p.emulate_media(media='print')
    assert p.evaluate("getComputedStyle(document.body).backgroundColor")=='rgb(255, 255, 255)'
    assert not errors,errors
    print('theme states, storage sync, print, mobile selection, history passed',flush=True)
    if live:(root/'theme-qa.json').write_text(json.dumps(dict(url=base,widths=widths,errors=errors,pages=['index','chat','sample','help','guide'],tests=['theme','persistence','system change','storage sync','selection','history','print']),indent=2),encoding='utf8')
    b.close()
