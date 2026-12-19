"""Exercise the actual client, with local fixtures for private and billable operations."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
import base64,sys,json,hashlib
base=Path(__file__).resolve().parent
home='https://projects.wuduoyi.cn/saig33/'
live='--live' in sys.argv
sample=base/'sample.jpg'
data=(base/'index.html').read_bytes()
checks=[]
with sync_playwright() as p,TemporaryDirectory() as td:
    b=p.chromium.launch()
    for width in (390,1366):
        ctx=b.new_context(viewport={'width':width,'height':844},is_mobile=width<600,has_touch=width<600,color_scheme='dark' if width<600 else 'light')
        ctx.set_default_navigation_timeout(150000)
        t=ctx.new_page()
        t.set_default_timeout(8000)
        errors=[];calls=[];files=[]
        t.on('pageerror',lambda e:errors.append(str(e)))
        t.on('download',lambda d:files.append(d))
        if not live:t.route(home,lambda r:r.fulfill(path=base/'index.html'))
        def fake(r):
            calls.append(r.request.post_data_json)
            r.fulfill(json={'image':base64.b64encode(sample.read_bytes()).decode()})
        t.route(home+'api/picture',fake)
        t.route(home+'api/session',lambda r:r.fulfill(json={'token':'test-session'}))
        assert t.goto(home).body()==data
        if t.url.startswith('https:'):
            t.click('#help');t.click('#cloudAccess')
        def check(s,v):
            assert v,s
            checks.append(str(width)+' '+s)
        def poster():
            return t.evaluate("document.getElementById('poster').toDataURL('image/jpeg',.88)")
        t.fill('#answer','十年后，我想开一家花店，和妈妈一起种白玫瑰。')
        t.click('#continue');t.click('#arrange')
        originalText=t.input_value('#letter')
        t.click('#finish');t.click('#backArt')
        first=poster()
        t.click('#clearBrief')
        brief='月亮下的自行车，远处能看到山谷'
        t.fill('#artText',brief)
        t.click('#shuffle')
        second=poster()
        check('自定义关键词改变主题',second!=first and t.evaluate('selectedArt(activeArt()).plan.kind')=='bike')
        check('两个可见缩略图',t.locator('#choices button:visible').count()==2)
        t.click('#choices button:first-child')
        check('选回原图完全一致',poster()==first)
        t.click('#choices button:last-child')
        check('恢复第二张',poster()==second)
        t.set_input_files('#photoFile',sample)
        t.wait_for_selector('#choices button:nth-child(3)')
        photo=poster()
        check('照片仅在浏览器内使用',photo!=second and not calls and '我的图片' in t.inner_text('#picNote'))
        t.set_input_files('#photoFile',{'name':'bad.jpg','mimeType':'image/jpeg','buffer':b'bad'})
        t.locator('#artStatus').filter(has_text='无法打开').wait_for()
        check('坏图不覆盖前一张',poster()==photo)
        for i,desc in enumerate(['海岸，父母牵手散步','十年后，爸妈在沙滩上捡贝壳']):
            t.fill('#artText',desc)
            t.select_option('#artStyle','film')
            check('每次需重新同意 '+str(i),t.is_disabled('#paintAI') and not t.is_checked('#allowImage'))
            t.check('#allowImage');t.click('#paintAI')
            t.wait_for_selector('#choices button:nth-child('+str(4+i)+')')
            check('只发送自定画面和所选画风 '+str(i),calls[-1]==dict(consent=True,source=desc,style='film'))
        t.click('#choices button:nth-child(4)')
        check('可选回上一张 AI 图和提示词',t.input_value('#artText')=='海岸，父母牵手散步' and t.evaluate('activeArt().useAI'))
        for i in range(3):t.click('#shuffle')
        check('最多六张，无横向溢出',t.locator('#choices button:visible').count()==6 and t.evaluate("$('picture').scrollWidth<=$('picture').clientWidth+1"))
        t.click('#choices button:first-child')
        check('轮换后原图仍可用',poster()==first)
        t.set_input_files('#photoFile',sample)
        t.locator('#picNote').filter(has_text='我的图片').wait_for()
        t.click('#useArt')
        t.click('#back');t.select_option('#version','1');t.click('#finish');t.click('#backArt')
        check('不同稿件的候选图互相独立',t.locator('#choices button').count()==1)
        t.click('#closePicture');t.click('#back');t.select_option('#version','0');t.click('#finish')
        check('封存确认图与所选照片一致',t.get_attribute('#confirmArt','src')==photo)
        key='test-only-gallery-example'
        t.fill('#pass',key);t.fill('#again',key);t.check('#consent')
        with t.expect_download() as dl:t.click('#seal')
        f=Path(td)/'first.html';dl.value.save_as(f)
        link=t.get_attribute('#testCard','href')
        t.click('#pictureDone')
        check('封存后隐藏旧描述与其余候选',t.input_value('#artText')=='' and t.locator('#choices button').count()==1 and poster()==photo)
        t.fill('#artText','海边的灯塔');t.click('#shuffle')
        new=poster()
        check('封存后可按新描述重画',new!=photo)
        t.click('#newFile summary')
        t.fill('#verifyPass',key);t.click('#newDownload')
        check('本人未确认不下载',len(files)==1 and '勾选' in t.inner_text('#revisionStatus'))
        t.fill('#verifyPass','wrong');t.check('#replaceOk');t.click('#newDownload')
        t.locator('#revisionStatus').filter(has_text='未能保存').wait_for()
        check('错误口令未下载',len(files)==1)
        t.fill('#verifyPass',key);t.check('#replaceOk')
        with t.expect_download() as updated:t.click('#newDownload')
        newfile=Path(td)/'new.html';updated.value.save_as(newfile)
        check('无口令、描述和原图明文',all(key not in path.read_text(encoding='utf8') and brief not in path.read_text(encoding='utf8') and image[180:400] not in path.read_text(encoding='utf8') for path,image in [(f,photo),(newfile,new)]))
        check('更新后 NFC 直链不变',link==t.get_attribute('#testCard','href'))
        for path,art in [(f,photo),(newfile,new)]:
            t.goto(path.as_uri());t.fill('#pwd',key);t.click('#read')
            t.wait_for_selector('.readArt')
            check(path.name+' 解密后正文不变且图像一致',t.text_content('#story')==originalText and t.get_attribute('.readArt','src')==art)
        check('无额外绘制或脚本异常',len(calls)==2 and not errors)
        ctx.close()
    b.close()
print(len(checks),'passed')
if live:
    (base/'换图复测.json').write_text(json.dumps(dict(SHA256=hashlib.sha256(data).hexdigest(),检查=checks,范围='线上前端、Chromium 两种视口和虚构信件。云端绘图用样例返回测试。'),ensure_ascii=False,indent=2),encoding='utf8')
