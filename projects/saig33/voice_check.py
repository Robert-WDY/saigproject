"""Synthetic data only. The model responses are intercepted, including on the public page."""
import hashlib,json,sys,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

home='https://projects.wuduoyi.cn/saig33/'
live='--live' in sys.argv
checks=[]
def check(msg,ok):
    assert ok,msg
    checks.append(f'{w} {msg}')

with sync_playwright() as p,tempfile.TemporaryDirectory() as tmp:
    b=p.chromium.launch()
    for w in [320,390,1366]:
        ctx=b.new_context(viewport=dict(width=w,height=844),is_mobile=w<500,has_touch=w<500,color_scheme='dark' if w==320 else 'light')
        t=ctx.new_page()
        t.set_default_timeout(7000)
        errors=[]; calls=[]
        t.on('pageerror',lambda e:errors.append(str(e)))
        if not live:t.route(home,lambda r:r.fulfill(path=Path('index.html')))
        def api(r):
            calls.append(r.request.post_data_json)
            if calls[-1]['style']=='reply':r.fulfill(json=dict(replies=['最近哪件小事让你拿不定主意？']))
            else:r.fulfill(json=dict(drafts=dict(warm='愿你不忘初心，奔赴山海。',plain='我想换工作。',brief='想换工作。')))
        ctx.route('**/api/*',api)
        t.route(home+'api/session',lambda r:r.fulfill(json={'token':'test-session'}))
        assert t.goto(home,timeout=60000).body()==Path('index.html').read_bytes()
        c=t.click
        def send(s):
            t.fill('#answer',s);t.press('#answer','Enter')
            t.wait_for_selector('#question:not(.pending)')
            return t.inner_text('#question')
        c('#swap')
        check('从同行人切入','谁' in t.inner_text('#question'))
        t.fill('#answer','朋友')
        c('#onlyHere')
        check('本机入口保留未发送文字',t.input_value('#answer')=='朋友')
        check('顺着回答聊','朋友' in send('朋友'))
        detail='她把最后一颗鱼丸夹给我了哈哈'
        last='你俩还会去那家店吃夜宵吗？'
        check('小事转向十年后','十年后' in send(detail))
        check('留完话不再追问','写成信' in send(last))
        c('#arrange')
        v=t.input_value('#letter')
        check('保留口头禅和问句且无额外收尾',detail in v and last in v and v.count('？')==1 and '朋友' in v)
        t.fill('#letter',v+'（手改）');c('#originalToggle')
        check('切回原话','朋友\n\n'+detail+'\n\n'+last in t.input_value('#letter'))
        c('#originalToggle')
        check('手改可恢复',t.input_value('#letter')==v+'（手改）')
        c('#finish')
        key='demo-only-private-voice-33'
        t.fill('#pass',key);t.fill('#again',key);t.check('#consent')
        with t.expect_download() as dl:c('#seal')
        f=Path(tmp)/'letter.html';dl.value.save_as(f)
        with t.expect_download() as dl:c('#reminder')
        cal=Path(tmp)/'read.ics';dl.value.save_as(cal)
        data=cal.read_text(encoding='utf8')
        year=t.evaluate('destination')
        check('十周年日历无口令正文',f'DTSTART;VALUE=DATE:{year}' in data and 'BEGIN:VALARM' in data and key not in data and detail not in data and last not in data)
        check('封存完成页不溢出',t.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        check('本机流程没有调用网关',not calls)
        if w==390:t.screenshot(path=str(Path(tmp).parent/'markinfo-390-done.png'),full_page=True)
        reader=b.new_context(offline=True)
        page=reader.new_page()
        page.goto(f.as_uri())
        page.fill('#pwd',key);page.click('#read')
        check('新浏览器断网读回',page.inner_text('#story')==v+'（手改）')
        reader.close()
        c('#reset')
        s='想换工作，又怕少挣点儿。算了哈哈，我还没想好。'
        send(s);c('#arrange');t.wait_for_selector('#letter')
        check('模型改写失真自动保留原意',s in t.input_value('#letter') and '奔赴山海' not in t.input_value('#letter') and t.evaluate('versions[current].preserved'))
        check('拒绝附加新事实',not t.evaluate("fitsVoice(answers[0]+'决定了。',true)"))
        check('无页面异常',not errors)
        ctx.close()
    b.close()
print(len(checks),'passed')
if live:
    Path('原声与重读复测.json').write_text(json.dumps(dict(SHA256=hashlib.sha256(Path('index.html').read_bytes()).hexdigest(),通过=checks,范围='Chromium 模拟视口和虚构内容。云端响应模拟，断网打开实测。未测试系统日历投递或实体 NFC。'),ensure_ascii=False,indent=2),encoding='utf8')
