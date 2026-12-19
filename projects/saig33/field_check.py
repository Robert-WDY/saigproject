"""Live synthetic hosted card. Never submit actual correspondence or real passphrases."""
from playwright.sync_api import sync_playwright
import json,hashlib,secrets,tempfile,sys
from pathlib import Path
import ndef
if '--live' not in sys.argv:sys.exit('Use --live to create and remove a synthetic hosted card.')
home='https://projects.wuduoyi.cn/saig33/'
src=Path('index.html').read_bytes()
checks=[]
def check(label,v):
    assert v,label
    checks.append(label)
def hidden(page,state):
    page.evaluate("""s=>{Object.defineProperty(document,'hidden',{configurable:true,value:s});document.dispatchEvent(new Event('visibilitychange'))}""",state)
with sync_playwright() as p,tempfile.TemporaryDirectory() as tmp:
    b=p.chromium.launch()
    ctx=b.new_context(viewport=dict(width=375,height=812),has_touch=True,is_mobile=True,user_agent='Fixture MicroMessenger iPhone')
    t=ctx.new_page()
    ctx.set_default_timeout(12500)
    errors=[];uploads=[]
    t.on('pageerror',lambda e:errors.append(str(e)))
    t.add_init_script("""const send=window.fetch;window.cipherUploads=[];
    window.fetch=async function(url,options){
      if(String(url).endsWith('/api/store'))window.cipherUploads.push(await new Response(options.body).arrayBuffer());
      return send.apply(this,arguments)
    }""")
    check('公网入口一致',t.goto(home,timeout=60000).body()==src)
    c=t.click
    c('#onlyHere')
    sentence='下午五点和朋友吃了碗面，还是原来的味道。'
    t.fill('#answer',sentence);c('#continue')
    check('未授权无历史草稿',not t.evaluate("archiveRequest('readonly',s=>s.getAllKeys())"))
    check('手写模式无自动追问',not t.is_visible('#question') and not t.is_visible('#inspire'))
    c('#historyLink');t.wait_for_selector('#oldFiles',state='attached')
    hidden(t,True);hidden(t,False)
    check('文件选择时保留弹窗',t.is_visible('#importOld'));c('#postClose')
    c('#saveDraft')
    key=secrets.token_urlsafe(20)
    t.fill('#draftPass',key);t.fill('#draftAgain',key);c('#draftSubmit')
    t.wait_for_selector('#postDialog',state='hidden')
    check('持久化草稿不含可直接使用的密钥',t.evaluate("""async()=>{const [row]=await archiveRequest('readonly',s=>s.getAll());return row.working&&row.salt&&!row.localKey&&row.data instanceof ArrayBuffer}"""))
    c('#arrange')
    text=sentence*25
    t.fill('#letter',text);c('#finish');t.fill('#pass',key)
    hidden(t,True);hidden(t,False)
    check('切换保留封存输入',t.input_value('#pass')==key)
    t.fill('#again',key);t.check('#consent')
    with t.expect_download():c('#seal')
    c('#makeCard')
    check('无 Web NFC 隐藏写卡按钮',not t.is_visible('#directWrite') and not t.is_visible('#compareTag') and not t.is_visible('#blank') and '核对网页内容'==t.text_content('#write'))
    check('微信备份指引',t.is_visible('#mobileTip'))
    direct=t.get_attribute('#testCard','href')
    check('长信压缩',direct.startswith(home+'#m2.'))
    t.select_option('#cardSize','144')
    check('选卡显示容量',bool(t.inner_text('#capacity')))
    check('未同意不托管',t.evaluate('cipherUploads.length===0') and t.is_disabled('#makeShort'))
    reader=b.new_page()
    reader.on('pageerror',lambda e:errors.append(str(e)))
    reader.set_default_timeout(15000)
    reader.goto(direct,timeout=60000)
    reader.fill('#pwd',key)
    hidden(reader,True);hidden(reader,False)
    check('切换保留解锁输入',reader.input_value('#pwd')==key)
    reader.click('#read');reader.click('.flipCard')
    check('压缩链接还原原文',reader.inner_text('#story')==text)
    hidden(reader,True);hidden(reader,False)
    check('已读信件切走上锁',reader.is_visible('#pwd') and not reader.locator('#story').count())
    t.check('#hostConsent')
    with t.expect_response('**/api/store',timeout=36000) as posted:c('#makeShort')
    assert posted.value.status==200,posted.value.status
    receipt=posted.value.json()
    try:
        t.wait_for_selector('#hostLink',timeout=24000)
        link=t.input_value('#hostLink')
        check('云端仅收到密文',t.evaluate("""tokens=>cipherUploads.length===1&&cipherUploads[0].byteLength>1000&&tokens.every(x=>!new TextDecoder().decode(cipherUploads[0]).includes(x))""",[key,sentence,link.split('.')[-1]]))
        check('卡内无口令',key not in link and receipt['revoke'] not in link and '#h1.' in link)
        with t.expect_download() as record:c('#fileCard')
        msg=record.value.path().read_bytes()
        check('独立解析 NDEF 并计入 TLV 小于 144 字节',len(msg)+3<=144 and list(ndef.message_decoder(msg))[0].iri==link)
        check('手机无横向溢出',t.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        t.evaluate("document.getElementById('hostLink').value='图文短链接已生成（测试已隐藏）'")
        t.screenshot(path='现场短链.png',full_page=True)
        reader.goto(home+'?new=1',timeout=60000)
        reader.goto(link,timeout=60000)
        reader.wait_for_selector('#pwd,#tryHosted',timeout=42000)
        if not reader.locator('#pwd').count():raise AssertionError((errors,reader.inner_text('#screen')))
        reader.fill('#pwd',key);reader.click('#read')
        reader.wait_for_selector('.postFront img')
        check('短链完整图片一致',reader.get_attribute('.postFront img','src')==t.evaluate("unlock(privatePacket.illustration,"+json.dumps(key)+")"))
        reader.click('.flipCard')
        check('短链异浏览器读回',reader.inner_text('#story')==text)
        with reader.expect_download() as saved:reader.click('#saveCopy')
        backup=Path(tmp)/'copy.html';saved.value.save_as(backup)
        t.once('dialog',lambda d:d.accept());c('#deleteHosted')
        t.wait_for_selector('#hostStatus:text("已删除")')
        reader.reload();reader.wait_for_selector('#tryHosted',timeout=35000)
        check('撤销使短链失效',not reader.locator('#pwd').count())
        offline=b.new_context(offline=True).new_page()
        offline.set_default_timeout(10000);offline.goto(backup.as_uri());offline.fill('#pwd',key);offline.click('#read');offline.click('.flipCard')
        check('撤销后离线文件独立可读',offline.inner_text('#story')==text)
        check('无脚本异常',not errors)
    finally:
        r=ctx.request.post(home+'api/remove',headers={'Origin':'https://projects.wuduoyi.cn'},data=receipt)
        assert r.status in (404,200)
    b.close()
report=dict(SHA256=hashlib.sha256(src).hexdigest(),通过=checks,短链NDEF字节=len(msg),范围='仅上传并删除虚构信的密文，Chromium 模拟手机与切屏，未用实体卡和真实微信。')
Path('现场复测.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(len(checks),'passed',len(msg),'bytes')
