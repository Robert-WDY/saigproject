"""Uses the live gateway with fictional writing. One real image and a local encrypted backup."""
from pathlib import Path
import json,hashlib,secrets,tempfile,time
from playwright.sync_api import sync_playwright
home='https://projects.wuduoyi.cn/saig33/'
with sync_playwright() as p,tempfile.TemporaryDirectory() as tmp:
    b=p.chromium.launch()
    t=b.new_page(viewport=dict(width=1366,height=900),color_scheme='light')
    screens=sorted(Path('截图').glob('*.png'))
    errors=[];calls=[];events=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.on('request',lambda r:calls.append(r.post_data_json['style']) if r.url.endswith('/letter') or r.url.endswith('/picture') else None)
    t.set_default_timeout(23000)
    src=t.goto(home,timeout=60000).body()
    assert src==Path('index.html').read_bytes()
    def shot(n):
        mobile=n in [1,3]
        t.emulate_media(color_scheme='dark' if mobile else 'light')
        t.set_viewport_size(dict(width=390,height=844) if mobile else dict(width=1366,height=900))
        t.evaluate('window.scrollTo(0,0)');t.wait_for_timeout(250)
        assert t.evaluate('document.documentElement.scrollWidth<=innerWidth')
        t.screenshot(path=screens[n],full_page=True)
    def send(s):
        t.fill('#answer',s)
        t.press('#answer','Enter')
        t.wait_for_function("()=>!pendingReply")
        assert not t.is_visible('#retryReply'), t.inner_text('#error')
        events.append([s,t.inner_text('#question')])
        print(events[-1],flush=True)
    c=t.click
    shot(0)
    send('今天跟我爸骑车去了江边。路上他一直嫌我骑得太快，哈哈。')
    shot(1)
    send('我希望十年后我俩还能一起骑车，慢点儿也行。')
    c('#arrange');t.wait_for_selector('#letter,#retryDraft',timeout=60000)
    assert t.is_visible('#letter'),t.inner_text('#screen')
    start=time.monotonic()
    letter=t.input_value('#letter')
    brief=t.evaluate('versions.brief')
    print(letter,brief,flush=True)
    c('#compare');shot(2);c('#compare')
    c('#finish');t.wait_for_selector('#confirmArt,#retryArt',timeout=180000)
    assert t.is_visible('#confirmArt') and t.inner_text('#artName')=='随信背景',t.inner_text('#screen')
    duration=round(time.monotonic()-start,2)
    print('image',duration,flush=True)
    shot(3)
    key=secrets.token_urlsafe(20)
    t.fill('#pass',key);t.fill('#again',key);t.check('#consent')
    with t.expect_download() as dl:c('#seal')
    backup=Path(tmp)/'sample.html';dl.value.save_as(backup)
    t.wait_for_selector('#makeCard')
    c('#pictureDone')
    with t.expect_download() as image:c('#savePic')
    image.value.save_as('纪念图示例.png')
    c('#closePicture')
    t.context.set_offline(True)
    t.goto(backup.as_uri())
    t.fill('#pwd',key);c('#read');c('.flipCard')
    assert t.inner_text('#story')==letter
    shot(4)
    assert not errors,errors
    Path('全链路实测.json').write_text(json.dumps(dict(SHA256=hashlib.sha256(src).hexdigest(),请求=calls,问答=events,信稿=letter,画面描述=brief,校对到见图秒=duration,离线读回一致=True,范围='虚构问答与真实在线自动绘图，Chromium 模拟手机及电脑，封存后离线读回。'),ensure_ascii=False,indent=2),encoding='utf8')
    b.close()
