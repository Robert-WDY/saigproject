"""Multi-turn UI regression tests, with a virtual NFC adapter only for physical I/O."""
import json, hashlib, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
live='--live' in sys.argv
url='https://projects.wuduoyi.cn/saig33/' if live else (root/'index.html').as_uri()
rows=[]
def check(name,ok):
    if not ok:raise AssertionError(name)
    rows.append(name)
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,reduced_motion='reduce')
    t=ctx.new_page()
    t.set_default_timeout(8500)
    t.set_default_navigation_timeout(90000)
    errors=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    resp=t.goto(url)
    if t.url.startswith('https:'):
        t.click('#help');t.click('#cloudAccess')
    if live:check('线上与本地版本相同',resp.body()==(root/'index.html').read_bytes())
    def send(v):
        t.fill('#answer',v);t.click('#continue')
        return t.inner_text('#question') if t.locator('#question').count() else ''
    example='我现在不开心，我未来想要赚1个亿'
    q=send(example)
    check('情绪目标同时保留',all(x in q for x in ['赚1个亿','不开心','改变']) and '在场' not in q)
    check('接着回答自由时回到原目标','除了赚1个亿' in send('我想要自由'))
    check('主动转向家人','父母' in send('我想有空陪父母'))
    away=send('我不想回答这个问题')
    check('拒绝后切换','父母' not in away and '换个' not in away and t.locator('.mine').count()==3)
    check('主动转到工作','工作' in send('我不想聊钱了，想聊工作'))
    send('就这些')
    letter=t.input_value('#letter')
    check('本机整理保留否定和具体金额','不开心' in letter and '赚1个亿' in letter and '就这些' not in letter and '不想回答' not in letter)
    t.select_option('#version','1')
    letter=t.input_value('#letter')
    check('收尾不保存控制指令',example in letter and '就这些' not in letter and '不想回答' not in letter and '想聊工作' in letter)
    t.evaluate("()=>{clearChat();chat()}")
    if t.url.startswith('https:'):
        t.click('#help');t.click('#cloudAccess')
    send(example)
    check('同一开场另一回答走财务压力分支','手头紧' in send('因为我现在没钱'))
    t.click('#back')
    check('撤回恢复上一问',q==t.inner_text('#question'))
    original=t.input_value('#answer')
    t.click('#swap')
    check('换问法不丢输入',q!=t.inner_text('#question') and t.input_value('#answer')==original)
    for s,want,avoid in [
        ('我不开心','不开心','好心情'),('今天一点也不高兴','不高兴','好心情'),
        ('我开心不起来','开心不起来','好心情'),('之前很难过，不过我现在很开心','好心情','挂心'),
        ('我没有不开心','记得','你提到「不开心」'),('我不想赚1个亿，我想开一家面馆','开一家面馆','赚'),
        ('我不开心但我想赚钱','赚钱','好心情'),('今天我很开心','好心情','压力'),
        ('我想攒钱带爸妈去看海','爸妈','好心情'),('我想开一家花店','花店','在场'),
        ('我和外婆去海边散步','外婆','工作'),('我很焦虑','焦虑','好心情')]:
        t.evaluate('()=>{clearChat();chat()}')
        if t.url.startswith('https:'):
            t.click('#help');t.click('#cloudAccess')
        answer=send(s)
        check(s,want in answer and avoid not in answer)
    check('无私人内容的自测入口',t.get_attribute('#demoLink','href')=='?nfc=1')
    t.goto(url+'?nfc=1')
    t.wait_for_selector('#tryDemo')
    href=t.get_attribute('#tryDemo','href')
    check('测试链接不携带口令或明文','Mark2036Test' not in href and '#m1.' in href and '看一次海' not in href)
    reader=ctx.new_page()
    reader.set_default_timeout(9000)
    reader.set_default_navigation_timeout(90000)
    reader.goto(href if live else url+'#'+href.split('#',1)[1])
    reader.fill('#pwd','incorrect')
    reader.click('#read')
    reader.wait_for_selector('#error:not(:empty)')
    check('测试信错密拒绝','不正确' in reader.inner_text('#error'))
    reader.fill('#pwd','Mark2036Test')
    reader.click('#read')
    check('测试信正确口令通过','十年后，记得去看一次海。' in reader.inner_text('#story'))
    reader.close()
    t.click('#direct summary')
    with t.expect_download() as d:t.click('#fileCard')
    t.set_input_files('#loadTag',d.value.path())
    t.wait_for_function("document.getElementById('cardStatus').textContent.includes('文件校验通过')")
    check('校验本次导出文件',True)
    t.set_input_files('#loadTag',{'name':'bad.ndef','mimeType':'application/octet-stream','buffer':b'bad'})
    t.wait_for_function("document.getElementById('cardStatus').textContent.includes('不一致')")
    check('不同文件不通过',True)
    t.add_init_script("""window.NDEFReader=class {
        async scan(){window.scanTarget=this}
        async write(msg,opts){window.testWrite=opts.overwrite===false?msg.records[0].data:'unsafe'}
    }""")
    t.reload()
    t.click('#direct summary')
    t.check('#blank')
    t.click('#directWrite')
    check('模拟写入并拒绝覆盖',t.evaluate("window.testWrite===document.getElementById('tryDemo').href"))
    for match in [True,False]:
        t.click('#compareTag')
        t.evaluate("""same=>window.scanTarget.onreading({message:{records:[{recordType:'url',data:new TextEncoder().encode(same?window.testWrite:'https://example.invalid/other')}]}})""",match)
        check('模拟读回相同' if match else '模拟读回不同',('核对通过' if match else '不一致') in t.inner_text('#cardStatus'))
    check('没有页面异常',not errors)
    b.close()
print(len(rows),'passed',q)
if live:
    (root/'对话与制卡自测.json').write_text(json.dumps({'SHA256':hashlib.sha256((root/'index.html').read_bytes()).hexdigest(),'核验项':rows,'限度':'NFC 硬件为模拟接口，示例信为虚构内容，未使用实体标签。'},ensure_ascii=False,indent=2),encoding='utf8')

