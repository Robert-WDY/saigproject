"""Test the question rotation and cardless trial with fictional content only."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import hashlib,json,sys,io
from PIL import Image
import zxingcpp,ndef
root=Path(__file__).resolve().parent
live='--live' in sys.argv
home='https://projects.wuduoyi.cn/saig33/' if live else (root/'index.html').as_uri()
sha=hashlib.sha256((root/'index.html').read_bytes()).hexdigest()
checks=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    for width in (390,1366):
        ctx=b.new_context(viewport=dict(width=width,height=844),is_mobile=width<600,has_touch=width<600,color_scheme='dark' if width<600 else 'light')
        ctx.set_default_navigation_timeout(120000)
        t=ctx.new_page()
        errors=[]
        t.on('pageerror',lambda e:errors.append(str(e)))
        res=t.goto(home)
        if t.url.startswith('https:'):
            t.click('#help');t.click('#cloudAccess')
        if live:assert hashlib.sha256(res.body()).hexdigest()==sha
        def check(name,value):
            assert value,name
            checks.append(f'{width} {name}')
        def swap(n):
            return t.evaluate("""n=>Array.from({length:n},(_,i)=>{
                if(i)$('swap').click();return $('question').textContent
            })""",n)
        def send(text):
            t.fill('#answer',text)
            t.click('#continue')
        t.fill('#answer','未发内容')
        check('开场连续 16 问不重复',len(set(swap(16)))==16 and t.input_value('#answer')=='未发内容')
        send('我想开一家花店')
        qs=swap(10)
        check('花店话题十问不重复',len(set(qs))==10 and all('花店' in q or '店门' in q for q in qs))
        send('换个问法')
        check('指令不入信',t.locator('.mine').count()==1)
        send('我想给妈妈看我插的花')
        check('继续追问来店的人','妈妈' in t.inner_text('#question') and '花店' in t.inner_text('#question'))
        check('家人话题十问不重复',len(set(swap(10)))==10)
        t.click('#detail')
        check('允许主动换方向','妈妈' not in t.inner_text('#question'))
        t.evaluate('()=>{clearChat();chat()}')
        if t.url.startswith('https:'):
            t.click('#help');t.click('#cloudAccess')
        send('我现在不开心，我未来想要赚1个亿')
        qs=swap(10)
        check('情绪与目标换问十次保留目标',len(set(qs))==10 and all('赚1个亿' in q for q in qs))
        send('我想要自由')
        check('保留前文目标','赚1个亿' in t.inner_text('#question'))
        t.click('#demoLink')
        t.wait_for_selector('#tryDemo')
        href=t.get_attribute('#tryDemo','href')
        record=bytes(t.evaluate("Array.from(demoPacket.record)"))
        check('独立解析模拟卡网址',list(ndef.message_decoder(record))[0].uri==href)
        t.click('#otherPhone summary')
        t.wait_for_selector('#trialQr[data-ready=yes]')
        decoded=zxingcpp.read_barcode(Image.open(io.BytesIO(t.locator('#trialQr').screenshot())).convert('RGB'))
        check('手机与电脑二维码等于卡内链接',decoded and decoded.text==href)
        t.click('#otherPhone summary')
        t.click('#tryDemo')
        t.click('#autoTrial')
        t.wait_for_selector('#story')
        check('无需输入，原页两次点击通过',len(ctx.pages)==1 and '无卡自测通过' in t.inner_text('#screen') and '看一次海' in t.inner_text('#story'))
        t.click('#lock')
        t.fill('#pwd','wrong')
        t.click('#read')
        t.wait_for_selector('#error:not(:empty)')
        check('错密不显示正文',not t.is_visible('#story'))
        t.click('#autoTrial')
        t.click('#tryWrite')
        check('返回写信，保留原对话',t.locator('.mine').count()==2)
        t.click('#demoLink')
        t.wait_for_selector('#tryDemo')
        t.evaluate('demoPacket.record[0]=0')
        t.click('#tryDemo')
        check('损坏记录不通过','没有读到完整' in t.inner_text('#screen') and not t.is_visible('#autoTrial'))
        check('无运行异常',not errors)
        ctx.close()
    b.close()
print(len(checks),'passed')
if live:
    (root/'无卡复测.json').write_text(json.dumps(dict(SHA256=sha,检查=checks,范围='Chromium 手机和电脑视口，软件解码二维码及 NDEF 记录。未测真实硬件。'),ensure_ascii=False,indent=2),encoding='utf8')
