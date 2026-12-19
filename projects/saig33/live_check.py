"""Check the live blank entry and the NFC reader using a fictional letter."""
import hashlib, json, time
from pathlib import Path
from tempfile import TemporaryDirectory
from PIL import Image
from playwright.sync_api import sync_playwright
import zxingcpp, ndef

base=Path(__file__).resolve().parent
home=zxingcpp.read_barcode(Image.open(base/'手机扫码.png').convert('RGB')).text
assert home=='https://projects.wuduoyi.cn/saig33/'
test=['不知道怎么写','我在海边。','我在想外婆，她带我去过海边。','还记得那些一起捡的贝壳吗？','我想陪家里人多走走。']
pw='test-qr-'+str(time.time_ns())
with sync_playwright() as p, TemporaryDirectory() as tmp:
    browser=p.chromium.launch()
    context=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,color_scheme='dark')
    errors=[]
    req=[]
    context.on('request',lambda r:req.append(r.url.split('#')[0]))
    page=context.new_page()
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_default_timeout(12000)
    page.set_default_navigation_timeout(90000)
    response=page.goto(home)
    if page.url.startswith('https:'):
        page.click('#help');page.click('#cloudAccess')
    assert response.status==200 and response.body()==(base/'index.html').read_bytes()
    page.click('#phone')
    qr=page.locator('#qrImg')
    qr.screenshot(path=str(Path(tmp)/'qr.png'))
    assert zxingcpp.read_barcode(Image.open(Path(tmp)/'qr.png').convert('RGB')).text==home
    page.click('#closeQr')
    for text in test:
        page.fill('#answer',text)
        page.click('#continue')
    assert page.locator('.mine').count()==4
    page.click('#arrange')
    body=page.input_value('#letter')
    assert test[0] not in body and '海边' in body and '外婆' in body
    page.select_option('#version','1')
    assert all(t in page.input_value('#letter') for t in test[1:])
    page.select_option('#version','0')
    assert page.evaluate("scene===2 && visualPlan(letter).place==='海岸'")
    assert not page.is_visible('#print') and not page.is_visible('#confirmArt')
    page.click('#finish')
    page.fill('#pass',pw)
    page.fill('#again',pw)
    page.check('#consent')
    with page.expect_download() as saved:page.click('#seal')
    assert test[-1] not in saved.value.path().read_text(encoding='utf8')
    page.click('#pictureDone')
    with page.expect_download() as pic:page.click('#savePic')
    assert Image.open(pic.value.path()).size==(1080,1440)
    page.click('#closePicture')
    page.click('#makeCard')
    with page.expect_download() as tag:page.click('#fileCard')
    record=tag.value.path().read_bytes()
    link=list(ndef.message_decoder(record))[0].iri
    assert link.startswith((home+'#m1.',home+'#m2.')) and pw not in link
    other=browser.new_context(viewport={'width':1280,'height':800})
    other.on('request',lambda r:req.append(r.url.split('#')[0]))
    read=other.new_page()
    read.on('pageerror',lambda e:errors.append(str(e)))
    read.set_default_timeout(12000)
    read.set_default_navigation_timeout(90000)
    read.goto(link)
    read.fill('#pwd','wrong-demo')
    read.click('#read')
    read.wait_for_selector('#error:not(:empty)')
    assert read.locator('#story').count()==0
    read.fill('#pwd',pw)
    read.click('#read')
    read.click('.flipCard');read.wait_for_selector('#story')
    assert read.text_content('#story')==body
    assert not errors,errors
    assert all(url==home or url.startswith(('data:','blob:')) for url in req)
    result={'入口':home,'SHA256':hashlib.sha256(response.body()).hexdigest(),'检查':['文件二维码和网页弹窗二维码解码一致','线上文件与本地字节一致','手机视口发送四段原话并排除求助语','个性封面与 PNG 导出','NDEF 解析与全新浏览器上下文打开链接','错密拒绝、正确口令逐字还原'],'本次模拟记录字节数':len(record),'范围':'虚构内容，Chromium 模拟手机视口，未使用实体卡或真实手机。'}
    (base/'公网复测.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print(result)
    browser.close()
