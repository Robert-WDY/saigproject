"""Session consent, automatic model turns, tone switching and draft protection."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import hashlib,sys,json,tempfile
base=Path(__file__).resolve().parent
online='--live' in sys.argv
home='https://projects.wuduoyi.cn/saig33/'
checks=[]
def check(label,v):
    assert v,label
    checks.append(label)
with sync_playwright() as p,tempfile.TemporaryDirectory() as tmp:
    b=p.chromium.launch()
    t=b.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True)
    t.set_default_timeout(8500)
    t.set_default_navigation_timeout(120000)
    errors=[];calls=[];held=[]
    mode='ok'
    t.on('pageerror',lambda e:errors.append(str(e)))
    follow={'replies':['十年后，你希望每周能陪家人做什么？','未来十年，你想和家人留下什么回忆？','那时，你最想带家人去哪里？']}
    drafts={'warm':'想有时间陪家人，想陪妈妈散步。','plain':'我的直白版本。','brief':'我的短笺。'}
    def intercept(r):
        body=r.request.post_data_json
        calls.append(body)
        if mode=='error':r.fulfill(status=502,json={})
        elif mode=='hold':held.append(r)
        elif body['style']=='reply':r.fulfill(json=follow)
        else:r.fulfill(json=dict(drafts=drafts))
    if not online:t.route(home,lambda r:r.fulfill(path=base/'index.html'))
    t.route(home+'api/letter',intercept)
    t.route(home+'api/session',lambda r:r.fulfill(json={'token':'test-session'}))
    assert t.goto(home).body()==(base/'index.html').read_bytes()
    click=t.click
    def send(v):
        t.fill('#answer',v)
        click('#continue')
        t.wait_for_selector('#question:not(.pending)')
    check('首屏仅开放问题，未请求模型',not calls and t.locator('#topics,#composeAI,#polishOpen').count()==0 and t.is_visible('#consentNotice'))
    t.fill('#answer','想有时间陪家人')
    t.press('#answer','Enter')
    t.wait_for_selector('#question:not(.pending)')
    check('首次回车直接发送',t.locator('.mine').count()==1 and not t.input_value('#answer'))
    check('首次确认后自动调用',len(calls)==1 and calls[0]['consent'] and calls[0]['style']=='reply' and '想有时间陪家人' in calls[0]['source'])
    check('模型回复显示',t.inner_text('#question')==follow['replies'][0])
    click('#swap');click('#swap')
    check('换问法无需额外请求',len(calls)==1 and t.inner_text('#question')==follow['replies'][2])
    send('想陪妈妈散步')
    check('下一轮自动携带实际选择的追问',len(calls)==2 and follow['replies'][2] in calls[-1]['source'] and follow['replies'][0] not in calls[-1]['source'])
    mode='hold'
    with t.expect_request('**/api/letter'):click('#arrange')
    t.wait_for_selector('#preparing')
    check('生成期间不进入校对',not t.locator('#letter,#version').count())
    while not held:t.wait_for_timeout(10)
    held.pop().fulfill(json=dict(drafts=drafts))
    mode='ok'
    t.wait_for_selector('#version option[value="4"]',state='attached')
    check('一次调用返回三个版本',len(calls)==3 and calls[-1]['style']=='drafts' and t.input_value('#version')=='2')
    check('问答没有被发给别的功能',all(set(c)=={'style','source','consent'} for c in calls))
    check('默认显示原声稿',drafts['warm'] in t.input_value('#letter'))
    t.select_option('#version','3')
    check('合段版',drafts['plain'] in t.input_value('#letter'))
    t.fill('#letter','私人改稿不外发')
    t.select_option('#version','4')
    check('短笺',drafts['brief'] in t.input_value('#letter'))
    t.select_option('#version','1')
    check('原话独立','想陪妈妈散步' in t.input_value('#letter') and '【问】' not in t.input_value('#letter'))
    t.select_option('#version','3')
    check('手改版本保留且切换无需联网',t.input_value('#letter')=='私人改稿不外发' and len(calls)==3)
    click('#finish');click('#useLocalArt');key='synthetic-test-only'
    t.fill('#pass',key);t.fill('#again',key);t.check('#consent')
    with t.expect_download() as dl:click('#seal')
    file=Path(tmp)/'sealed.html';dl.value.save_as(file)
    check('封存口令和手改稿不外发',len(calls)==3 and all(key not in c['source'] and '私人改稿' not in c['source'] for c in calls))
    click('#reset')
    check('下一位写信人重新授权',t.is_visible('#consentNotice'))
    mode='error';send('想学英语')
    check('网络失败本机接续','本机' in t.inner_text('#chatTitle'))
    click('#arrange');t.wait_for_selector('#retryDraft')
    check('失败仍停留在校对前',not t.locator('#letter').count())
    click('#localDraft');t.wait_for_selector('#retryLetter')
    check('失败不自动重试',len(calls)==5 and bool(t.input_value('#letter')))
    mode='hold';click('#retryLetter')
    t.fill('#letter','正在编辑的内容')
    t.wait_for_timeout(150)
    held.pop().fulfill(json=dict(drafts=drafts))
    t.wait_for_selector('#version option[value="4"]',state='attached')
    check('晚到的结果不覆盖正在编辑的内容',t.input_value('#letter')=='正在编辑的内容')
    t.evaluate('()=>{clearChat();chat()}')
    click('#help');click('#cloudAccess')
    send('仅本机测试')
    click('#arrange')
    check('撤销后完全本机',len(calls)==6 and '仅本机测试' in t.input_value('#letter'))
    t.goto(file.as_uri());t.fill('#pwd',key);click('#read')
    check('选定的手改稿封存后正确解锁',t.inner_text('#story')=='私人改稿不外发')
    check('无运行异常',not errors)
    b.close()
print(len(checks),'passed')
if online:
    (base/'成信复测.json').write_text(json.dumps(dict(SHA256=hashlib.sha256((base/'index.html').read_bytes()).hexdigest(),检查=checks,范围='前端交互使用模拟模型。真实请求见真实模型测时。'),ensure_ascii=False,indent=2),encoding='utf8')
