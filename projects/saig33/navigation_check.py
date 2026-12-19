"""Same-tab regression for NFC self-test and the letter writer."""
from pathlib import Path
import sys,json,hashlib
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
live='--live' in sys.argv
url='https://projects.wuduoyi.cn/saig33/' if live else (root/'index.html').as_uri()
tests=[]
def check(name,ok):
    print(name,'PASS' if ok else 'FAIL',flush=True)
    assert ok,name
    tests.append(name)

with sync_playwright() as p:
    b=p.chromium.launch()
    for width in (390,1366):
        ctx=b.new_context(viewport={'width':width,'height':844},is_mobile=width<600,has_touch=width<600)
        t=ctx.new_page()
        errors=[]
        t.on('pageerror',lambda e:errors.append(str(e)))
        t.set_default_timeout(12000)
        t.set_default_navigation_timeout(120000)
        resp=t.goto(url+'?nfc=1')
        digest=hashlib.sha256((root/'index.html').read_bytes()).hexdigest()
        if live:assert hashlib.sha256(resp.body()).hexdigest()==digest
        def test(name,ok):
            check(f'{width} {name}',ok)
        sample=t.get_attribute('#tryDemo','href')
        t.click('#tryDemo')
        t.wait_for_selector('#pwd')
        test('NFC 自测原页进入试读',len(ctx.pages)==1)
        test('试读页有返回写信入口',t.get_by_role('link',name='写信',exact=True).is_visible())
        t.fill('#pwd','Mark2036Test')
        t.click('#read')
        test('测试信解锁','看一次海' in t.inner_text('#story'))
        t.click('#returnLink')
        test('返回原测试卡',t.get_attribute('#tryDemo','href')==sample)
        t.go_back()
        test('浏览器后退再上锁',t.input_value('#pwd')=='' and not t.is_visible('#story'))
        t.go_forward()
        t.click('#home')
        if t.url.startswith('https:'):
            t.click('#help');t.click('#cloudAccess')
        test('自测返回写信',t.is_visible('#answer'))
        msg='十年后，我想和朋友去爬山。'
        t.fill('#answer',msg)
        t.click('#demoLink')
        t.click('#writeLink')
        test('写信和自测往返保留未发内容',t.input_value('#answer')==msg)
        t.click('#continue')
        t.click('[data-step="2"]')
        content='未来的我，祝你一路顺风。'
        t.fill('#letter',content)
        t.click('#demoLink')
        t.click('#writeLink')
        test('手改信件未丢失',t.input_value('#letter')==content)
        t.click('[data-step="3"]')
        key='navigation-test-only'
        t.fill('#pass',key)
        t.check('#consent')
        t.click('#demoLink')
        t.wait_for_selector('#tryDemo')
        t.go_back()
        test('回到封存清除口令和确认',t.input_value('#pass')=='' and not t.is_checked('#consent'))
        t.click('[data-step="2"]')
        test('从封存返回校对',t.input_value('#letter')==content)
        t.go_back()
        test('浏览器恢复封存',t.is_visible('#pass'))
        t.fill('#pass',key)
        t.fill('#again',key)
        t.check('#consent')
        with t.expect_download() as dl:t.click('#seal')
        t.click('#makeCard')
        real=t.get_attribute('#testCard','href')
        t.click('#testCard')
        t.fill('#pwd',key)
        t.click('#read')
        test('私人制卡原页试读',t.inner_text('#story')==content and len(ctx.pages)==1)
        t.click('#returnLink')
        test('返回制卡页',t.is_visible('#testCard') and t.get_attribute('#testCard','href')==real)
        t.click('#demoLink')
        test('测试卡与私人卡隔离',t.get_attribute('#tryDemo','href')==sample!=real)
        t.click('#writeLink')
        test('可回到封好的私人信件',t.get_attribute('#testCard','href')==real)
        test('历史状态只含页面及步骤',t.evaluate('Object.keys(history.state).sort().join()')=='mark,step')
        t.click('#reset')
        test('清空后可重新写信',t.input_value('#answer')=='')
        t.go_back()
        t.click('#writeLink')
        test('后退不会恢复已清空的内容',t.input_value('#answer')=='' and not t.is_visible('#testCard'))
        reader=ctx.new_page()
        reader.set_default_navigation_timeout(120000)
        reader.on('pageerror',lambda e:errors.append(str(e)))
        from tempfile import TemporaryDirectory
        with TemporaryDirectory() as tmp:
            file=Path(tmp)/'test.html'
            dl.value.save_as(file)
            reader.goto(file.as_uri())
            test('下载的加密网页有写信和自测入口',reader.is_visible('#pwd') and reader.is_visible('#writeLink') and reader.is_visible('#demoLink'))
        if live:
            reader.goto(sample)
            reader.click('#returnLink')
            reader.wait_for_selector('#answer',timeout=120000)
            test('从碰卡链接返回空白写信页',not reader.input_value('#answer') and '#m1.' not in reader.url)
        test('页面无运行错误',not errors)
        ctx.close()
    b.close()
if live:
    (root/'导航复测.json').write_text(json.dumps({'SHA256':digest,'网址':url,'通过':tests,'范围':'Chromium 手机和桌面视口，未使用实体标签。'},ensure_ascii=False,indent=2),encoding='utf8')
