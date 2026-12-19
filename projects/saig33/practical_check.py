"""Fictional example, consent, and contextual writing. No live model call in regression."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import hashlib,sys,json
root=Path(__file__).resolve().parent
home='https://projects.wuduoyi.cn/saig33/'
live='--live' in sys.argv
report=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    for w in [390,1366]:
        t=b.new_page(viewport=dict(width=w,height=844),is_mobile=w==390,has_touch=w==390,color_scheme='dark' if w==390 else 'light')
        t.set_default_navigation_timeout(120000)
        t.set_default_timeout(8000)
        calls=[];errors=[]
        def check(label,ok):
            assert ok,label
            report.append(str(w)+' '+label)
        t.on('pageerror',lambda e:errors.append(str(e)))
        def stub(r):
            calls.append(r.request.post_data_json)
            r.fulfill(json={'body':'给十年后的你留句话。\n\n下次见面，记得说声加油。'})
        url=home+'?example=1'
        if not live:t.route(url,lambda r:r.fulfill(path=root/'index.html'))
        t.route(home+'api/letter',stub)
        assert t.goto(url).body()==(root/'index.html').read_bytes()
        check('首屏无示例',not t.is_visible('#letterExample') and not t.locator('#openExample').count())
        check('不显示话题选项',not t.locator('#topics,#composeAI').count())
        t.click('#help');t.click('#cloudAccess')
        for _ in range(16):
            if '钱' in t.inner_text('#question'):break
            t.click('#swap')
        check('收入方向关注具体用途','钱' in t.inner_text('#question'))
        def send(v):
            t.fill('#answer',v);t.click('#continue')
        send('买房')
        check('追问储蓄目标','多少' in t.inner_text('#question'))
        send('50万')
        send('每月存3000')
        t.click('#arrange')
        t.click('#openExample')
        check('仅校对时查看示例',t.is_visible('#letterExample') and t.locator('#sampleQA dt').count()==6)
        t.click('#returnToDraft')
        check('把数字和用途放在同一句', '50万，用来买房' in t.input_value('#letter') and '每月存3000' in t.input_value('#letter'))
        t.evaluate('()=>{clearChat();chat()}')
        t.click('#help');t.click('#cloudAccess')
        rows=['床上','爱人','赚钱','年龄','胆量太小','加油']
        questions=[]
        for v in rows:
            questions.append(t.inner_text('#question'));send(v)
        check('短答延续具体话题','爱人' in questions[2] and '钱' in questions[3] and '十年后' in questions[3] and '年龄' in questions[4] and '敢' in questions[5])
        check('对话未外发',not calls)
        t.click('#arrange')
        check('本机稿不会串联碎片', '爱人。赚钱。' not in t.input_value('#letter') and '我在床上' in t.input_value('#letter') and '聊聊赚钱的事' in t.input_value('#letter'))
        check('本机模式不发送问答',not calls)
        t.select_option('#version','1')
        check('原话不含提问','\n\n'.join(rows) in t.input_value('#letter') and '【问】' not in t.input_value('#letter'))
        check('无页面异常',not errors)
        t.close()
    b.close()
print(len(report),'passed')
if live:
    data=dict(SHA256=hashlib.sha256((root/'index.html').read_bytes()).hexdigest(),检查=report,范围='页面样稿为虚构素材调用实际大模型后的结果，回归过程验证本机短答模式和示例。')
    (root/'问答复测.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
