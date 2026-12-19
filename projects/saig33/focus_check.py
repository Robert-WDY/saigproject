"""Regression with controlled model latency. No real writer data or paid calls."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,hashlib,json,time
home='https://projects.wuduoyi.cn/saig33/'
live='--live' in sys.argv
root=Path(__file__).resolve().parent
page=(root/'index.html').read_bytes()
report=[]
def check(label,ok):
    assert ok,label
    report.append(str(w)+' '+label)
with sync_playwright() as p:
    b=p.chromium.launch()
    for w in (390,1366):
        t=b.new_page(viewport=dict(width=w,height=844),is_mobile=w==390,has_touch=w==390)
        t.set_default_timeout(8000)
        t.set_default_navigation_timeout(120000)
        errors=[]
        t.on('pageerror',lambda e:errors.append(str(e)))
        if not live:t.route(home,lambda r:r.fulfill(body=page,content_type='text/html; charset=utf-8'))
        held=[]
        t.route(home+'api/letter',lambda r:held.append(r))
        t.route(home+'api/session',lambda r:r.fulfill(json={'token':'test-session'}))
        assert t.goto(home).body()==page
        def send(value):
            t.fill('#answer',value)
            with t.expect_request('**/api/letter'):
                t.click('#continue')
            while not held:t.wait_for_timeout(10)
            return held[0].request.post_data_json['source']
        def deliver(*questions):
            held.pop(0).fulfill(json={'replies':questions})
            for _ in range(100):
                if t.evaluate('pendingReply===null'):return
                t.wait_for_timeout(30)
            raise AssertionError('request did not settle')
        def current():return t.inner_text('#question')
        send('我站在舞台上')
        deliver('站在舞台上的这一刻，你想对十年后的自己说什么？')
        check('明确的地点可以保留','舞台' in current())
        src=send('赚钱')
        q=current()
        check('短答无需等模型，追问十年后的用途','十年后' in q and '钱' in q and '舞台' not in q and not t.locator('.pending').count())
        check('追问只发送新的明确话题',src=='【答】赚钱')
        deliver('十年后，你希望在哪个舞台演出赚钱？','十年后，想用哪笔收入实现一个愿望？')
        check('慢回复不替换已展示的问题',current()==q)
        t.click('#swap')
        check('切换到相关的模型备选','收入' in current() and '舞台' not in current())
        t.click('#swap')
        check('保留本机备选','钱' in current() and current()!=q)
        shown=current()
        src=send('买房')
        check('沿用实际显示的问句，不再带入旧场景',shown in src and '赚钱' in src and '舞台' not in src)
        deliver('十年后，希望家里有哪个专属于你的角落？')
        check('自然回答交给模型追问','角落' in current())
        src=send('我不想赚钱，只想多陪爸妈')
        deliver('十年后，想和爸妈一起去哪儿散步？')
        check('否定不触发赚钱快捷问题','爸妈' in current() and '钱' not in current())
        send('公园')
        t.wait_for_selector('#question:not(.pending)',timeout=3200)
        q=current()
        deliver('十年后，你最想在公园和谁散步？')
        check('网络延迟时不更换已展示问题',q==current() and '十年' in q)
        send('换工作')
        check('转向职业','工作' in current() and '十年' in current())
        t.click('#back')
        held.pop(0).fulfill(json={'replies':['十年后，你还想做哪份工作？']})
        t.wait_for_timeout(80)
        check('撤回后旧请求失效',current()==q and t.input_value('#answer')=='换工作')
        t.fill('#answer','')
        t.click('#arrange')
        while not held:t.wait_for_timeout(10)
        body=held.pop(0)
        source=body.request.post_data_json['source']
        check('写信保留完整问答及用户实际所选的问题','舞台' in source and '赚钱' in source and shown in source and '买房' in source and '换工作' not in source)
        body.fulfill(status=502,json={})
        t.evaluate('()=>{clearChat();chat()}')
        send('赚钱')
        deliver('十年后，你最想用赚来的钱实现什么心愿？')
        send('给爸妈换个有电梯的房子')
        deliver('十年后，你想记住爸妈的哪个表情？')
        check('换房需求没有被人物关系覆盖','电梯' in current() and '爸妈' in current())
        t.evaluate('()=>{clearChat();chat()}')
        send('钓鱼')
        check('兴趣短答不等待模型',current()=='十年后，你还想常常钓鱼吗？')
        deliver('十年后，你希望在哪片水域钓鱼时感到开心？')
        for _ in range(3):
            t.click('#swap')
            check('换问法不追问水域','钓鱼' in current() and '水域' not in current())
        check('没有页面错误',not errors)
        t.close()
    b.close()
if live:
    (root/'十年追问复测.json').write_text(json.dumps({'SHA256':hashlib.sha256(page).hexdigest(),'说明':'线上网页，模型接口使用模拟延迟与虚构问答','通过':report},ensure_ascii=False,indent=2),encoding='utf8')
print(len(report),'passed')
