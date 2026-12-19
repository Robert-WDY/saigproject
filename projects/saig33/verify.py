"""Browser acceptance with fictional inputs. Run after build.py with Playwright Chromium installed."""
import json,hashlib,time,tempfile
import ndef,zxingcpp
from PIL import Image
from pathlib import Path
from playwright.sync_api import sync_playwright

base=Path(__file__).resolve().parent
src=base/'index.html'
shots=base/'截图'
shots.mkdir(exist_ok=True)
outcomes=[]
errors=[]
def check(name,value):
    if not value: raise AssertionError(name)
    outcomes.append(name)

def fit(page,name):
    check(name,page.evaluate("""document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('.selector,header,ol,.actions')].every(e=>e.scrollWidth<=e.clientWidth+1)"""))

def capture(page,name):
    page.mouse.move(0,0)
    page.wait_for_timeout(230)
    page.screenshot(path=str(shots/(name+'.png')),full_page=True,animations='disabled')

answers=['我在武汉上班，最近开始骑车去公司。','周日和外婆一起包饺子，她还是嫌我的褶子太少。','十年后的我，你还记得她教你的手法吗？']
pw='demo-only-'+str(time.time_ns())
durations=[]
home=zxingcpp.read_barcode(Image.open(base/'手机扫码.png').convert('RGB')).text
check('扫码入口直达空白工具',home=='https://projects.wuduoyi.cn/saig33/')
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as p:
    browser=p.chromium.launch()
    for width,height in [(1440,900),(390,844),(320,680),(375,720),(768,1024),(844,390),(1024,768),(1280,720),(1920,1080)]:
        desktop=width==1440
        phone=width==390
        night=width in (390,320,768,1024,1920)
        ctx=browser.new_context(viewport={'width':width,'height':height},color_scheme='dark' if night else 'light',reduced_motion='reduce',has_touch=width<=844,is_mobile=width<=844)
        page=ctx.new_page()
        page.set_default_timeout(4000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda e:print(e.text[:120],flush=True) if e.type=='error' else None)
        page.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
        page.goto(src.as_uri())
        click=page.click
        fill=page.fill
        val=page.input_value
        txt=page.inner_text
        check(f'{width} 系统主题',page.get_attribute('html','data-dark')==str(night).lower())
        fit(page,f'{width} 写信首屏')
        if desktop:capture(page,'01-电脑浅色-山水来信')
        click('#phone')
        check(f'{width} 可查看二维码',page.is_visible('#qrImg') and page.evaluate("document.getElementById('qrImg').naturalWidth>0"))
        click('#closeQr')
        click('#help');click('#close')
        fill('#answer','不知道怎么写');click('#continue')
        check(f'{width} 引导卡住的用户','抬起头' in txt('#question') and not page.evaluate('turns.length'))
        click('#continue')
        check(f'{width} 空答拦截',bool(txt('#error')))
        fill('#answer',answers[0])
        click('#swap');click('#inspire')
        click('#next')
        fit(page,f'{width} 星轨封面')
        click('#next')
        fit(page,f'{width} 灯塔封面')
        click('[aria-label="浅色主题"]')
        check(f'{width} 手动浅色',page.get_attribute('html','data-dark')=='false')
        click('[aria-label="深色主题"]')
        check(f'{width} 重问及主题切换保留原话',val('#answer')==answers[0] and page.get_attribute('html','data-dark')=='true')
        click('[aria-label="跟随系统"]')
        click('#next')
        if phone:
            click('#continue')
            fill('#answer',answers[1]);click('#continue')
            capture(page,'02-手机深色-第二问')
            click('#back');fill('#answer','');click('#back')
        if not (desktop or phone or width in (320,768,1024,844,375)):
            ctx.close()
            continue
        start=time.perf_counter()
        for i,a in enumerate(answers):
            fill('#answer',a)
            if i==1:check(f'{width} 接续提问','工作' in txt('#question'))
            click('#continue')
        check(f'{width} 多轮对话历史',page.locator('.mine').count()==3 and '不知道怎么写' not in txt('#thread'))
        click('#arrange')
        expected=val('#letter')
        check(f'{width} 本机成信含具体细节','外婆' in expected and '饺子' in expected and expected.startswith('十年后的我：') and answers[-1] in expected)
        page.select_option('#version','1')
        check(f'{width} 三句原话按序呈现','\n\n'.join(answers) in val('#letter'))
        page.select_option('#version','0')
        check(f'{width} 书信版本切换',expected==val('#letter'))
        fit(page,f'{width} 校对')
        check(f'{width} 校对无预览',not page.is_visible('#print') and not page.is_visible('#confirmArt'))
        click('#compare')
        check(f'{width} 原话对照',txt('#source')=='\n'.join(answers))
        if desktop:capture(page,'03-电脑浅色-校对原话')
        click('#compare')
        click('#finish');click('#backArt')
        check(f'{width} 确认前只预览',page.is_hidden('#savePic'))
        before=page.evaluate('variation')
        click('#shuffle')
        check(f'{width} 重新生成图案',page.evaluate('variation')!=before)
        click('#closePicture');click('#back')
        if width==320:expected+='\n🍀 </textarea><img src=x> & '+('测试'*400)
        else:expected=expected.replace('你还记得','你还记不记得')
        fill('#letter',expected)
        click('#finish')
        click('#back')
        check(f'{width} 校对稿返回保留',val('#letter')==expected)
        click('#finish')
        fit(page,f'{width} 封存')
        downloads=[]
        page.on('download',lambda d:downloads.append(d))
        fill('#pass',pw)
        fill('#again',pw+'x')
        click('#seal')
        check(f'{width} 口令不一致拒绝','不一致' in txt('#error'))
        fill('#again',pw)
        click('#seal')
        check(f'{width} 未授权无下载','勾选' in txt('#error') and not downloads)
        page.check('#consent')
        selectedScene=page.evaluate('themes[scene]')
        click('#backArt');click('#shuffle');click('#closePicture')
        check(f'{width} 换图撤销同意',not page.is_checked('#consent'))
        page.check('#consent')
        if phone:capture(page,'04-手机深色-本人确认')
        if desktop:
            page.evaluate("""async()=>{const p=seal();document.getElementById('consent').click();await p}""")
            check('加密途中撤回同意禁止保存',not downloads and not page.evaluate('sealed'))
            page.check('#consent')
        with page.expect_download() as result:
            click('#seal')
        dur=time.perf_counter()-start
        durations.append(round(dur,2))
        file=Path(tmp)/f'{width}.html'
        result.value.save_as(file)
        raw=file.read_text(encoding='utf8')
        check(f'{width} 单次加密下载无用户明文及口令',len(downloads)==1 and all(a not in raw for a in answers+[pw]))
        check(f'{width} 无缓存草稿或持久存储',page.evaluate('!letter && !answers.join("") && !localStorage.length && !sessionStorage.length'))
        click('#pictureDone')
        with page.expect_download(timeout=10000) as png:click('#savePic')
        with Image.open(png.value.path()) as art:check(f'{width} 纪念图尺寸',art.size==(1080,1440))
        click('#closePicture')
        if desktop:page.evaluate('()=>{window.NDEFReader=class {};outputCard()}')
        click('#makeCard')
        fit(page,f'{width} 加密链接面板')
        url=page.get_attribute('#testCard','href')
        check(f'{width} 卡片地址无明文',url.startswith((home+'#m1.',home+'#m2.')) and pw not in url and all(a not in url for a in answers))
        with page.expect_download() as card:click('#fileCard')
        decoded=list(ndef.message_decoder(card.value.path().read_bytes()))
        check(f'{width} NDEF 独立解析链接一致',len(decoded)==1 and decoded[0].iri==url)
        linkpage=ctx.new_page()
        linkpage.goto(src.as_uri()+'#'+url.split('#')[1])
        linkpage.fill('#pwd',pw)
        linkpage.click('#read')
        linkpage.click('.flipCard');linkpage.wait_for_selector('#story',timeout=3500)
        check(f'{width} 从卡内密文还原信件',linkpage.text_content('#story')==expected)
        linkpage.close()
        if desktop:
            page.evaluate('()=>{window.NDEFReader=class {async write(msg,opts){window.directWritten=[msg,opts.overwrite]}}}')
            click('#directWrite')
            check('贴卡前单独确认',not page.evaluate('window.directWritten'))
            page.check('#blank')
            click('#directWrite')
            check('模拟贴卡写入不覆盖原卡',page.evaluate('window.directWritten')==[{'records':[{'recordType':'url','data':url}]},False])
        click('#direct summary')
        click('#nfc summary')
        fit(page,f'{width} NFC')
        if desktop:
            fill('#url','http://example.test')
            click('#write')
            check('拒绝 HTTP','HTTPS' in txt('#error'))
            fill('#url','https://example.test/me')
            click('#write')
            check('无授权不访问网址','同意' in txt('#error'))
            page.check('#ok')
            page.evaluate("""() => {
              window.NDEFReader=class {async write(msg,opts){window.written=[msg,opts.overwrite]}};
              window.fetch=async()=>new Response('other',{headers:{'Content-Type':'text/html'}})
            }""")
            click('#write')
            page.wait_for_selector('#write:enabled')
            check('模拟不同文件拒绝写卡',not page.evaluate('window.written') and '不一致' in txt('#error'))
            page.evaluate("""window.fetch=async()=>new Response(sealed,{headers:{'Content-Type':'text/html'}})""")
            click('#write')
            page.wait_for_selector('#write:enabled')
            check('模拟同文件只写 URL 且禁止覆盖',page.evaluate('window.written')==[{'records':[{'recordType':'url','data':'https://example.test/me'}]},False])
        page.goto(file.as_uri())
        check(f'{width} 下载文件可独立打开',page.locator('#modes button').count()==3 and txt('#scene')==selectedScene and answers[0] not in txt('body'))
        fill('#pwd','not-the-passphrase')
        click('#read')
        page.wait_for_selector('#error:not(:empty)')
        check(f'{width} 错口令拒绝','不正确' in txt('#error') and answers[0] not in txt('body'))
        fill('#pwd',pw)
        click('#read')
        page.click('.flipCard');page.wait_for_selector('#story')
        check(f'{width} 正确口令逐字还原',page.text_content('#story')==expected)
        fit(page,f'{width} 解锁阅读')
        if desktop:capture(page,'05-电脑浅色-本人解锁')
        click('#lock')
        check(f'{width} 手动重新上锁',answers[0] not in txt('body') and not val('#pwd'))
        if phone:
            fill('#pwd',pw);click('#read');page.click('.flipCard');page.wait_for_selector('#story')
            page.evaluate("window.dispatchEvent(new Event('pagehide'))")
            check('模拟离开页面后重新上锁',answers[0] not in txt('body') and not val('#pwd'))
        ctx.close()
    browser.close()
check('无未授权联网和页面异常',not errors)
data={'浏览器':'Playwright Chromium','文件SHA256':hashlib.sha256(src.read_bytes()).hexdigest(),'通过数':len(outcomes),'检查':outcomes,'自动填写至下载秒数（含校对和错误检查，非真人）':durations,'范围':'虚构输入、本地文件及模拟 NFC，未接入实卡或托管服务。'}
(base/'实测.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
print('PASS',len(outcomes),durations)



