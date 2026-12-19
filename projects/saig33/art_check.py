"""Offline and browser checks using a replay of a real illustration response. No billable requests."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import hashlib, json, base64, sys, tempfile
base=Path(__file__).resolve().parent
live='--live' in sys.argv
home='https://projects.wuduoyi.cn/saig33/'
sample=base/'sample.jpg'
prompt='十年后的周末，一位成年人和年长的父母共三人并肩沿着海岸散步，背影，沙滩上留着三行脚印，远处有一艘小帆船。'
checks=[]
def check(name,v):
    if not v:raise AssertionError(name)
    checks.append(name)
with sync_playwright() as p,tempfile.TemporaryDirectory() as td:
    b=p.chromium.launch()
    t=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    t.set_default_timeout(5500)
    t.set_default_navigation_timeout(90000)
    errs=[];calls=[]
    t.on('pageerror',lambda e:errs.append(str(e)))
    if not live:t.route(home,lambda r:r.fulfill(path=base/'index.html'))
    def replay(r):
        calls.append(r.request.post_data_json)
        if len(calls)==1:r.fulfill(json={'image':base64.b64encode(sample.read_bytes()).decode()})
        else:r.fulfill(status=502,json={})
    t.route(home+'api/picture',replay)
    t.route(home+'api/session',lambda r:r.fulfill(json={'token':'test-session'}))
    res=t.goto(home)
    if t.url.startswith('https:'):
        t.click('#help');t.click('#cloudAccess')
    check('入口与构建文件对应',res.body()==(base/'index.html').read_bytes())
    def send(v):
        t.fill('#answer',v);t.click('#continue')
        return t.inner_text('#question')
    check('开场未来导向','十年后' in t.inner_text('#question'))
    for value,anchor in [('我想开一家花店','花店'),('满屋的白玫瑰','白玫瑰'),('外婆','外婆')]:
        q=send(value)
        check(value,'十年后' in q and anchor in q)
    check('跨轮沿用花店','花店' in q)
    t.click('#arrange');t.click('#finish');t.click('#backArt')
    check('画面包含门店和亲人',all(x in t.input_value('#artText') for x in ['花店','外婆','白玫瑰']))
    t.click('#closePicture')
    t.reload()
    if t.url.startswith('https:'):
        t.click('#help');t.click('#cloudAccess')
    for value,anchor in [('我想赚一亿','一亿'),('我想要自由','自由'),('我想带爸妈去看海','海边')]:
        q=send(value)
        check(value,'十年后' in q and anchor in q)
    t.click('#arrange');t.click('#finish');t.click('#backArt')
    initial=t.input_value('#artText')
    check('优先画后来的海边愿望','爸妈' in initial and '海' in initial and '城市' not in initial and '计划本' not in initial)
    check('默认未联网',not calls and not t.is_checked('#allowImage') and t.is_disabled('#paintAI'))
    t.check('#allowImage');t.fill('#artText',prompt)
    check('改素材撤销授权',not t.is_checked('#allowImage'))
    t.check('#allowImage');t.select_option('#artStyle','film')
    check('改风格撤销授权',not t.is_checked('#allowImage'))
    t.select_option('#artStyle','ink');t.check('#allowImage')
    t.click('#paintAI');t.wait_for_selector('#localToggle')
    check('只发送确认后的描述和画风',calls==[dict(consent=True,source=prompt,style='ink')])
    check('再次生成需重新同意',not t.is_checked('#allowImage') and t.is_disabled('#paintAI'))
    check('画面装入选中稿',t.evaluate('versions[current].useAI && versions[current].painting.naturalWidth>0'))
    t.check('#allowImage');t.click('#paintAI')
    t.wait_for_selector('#allowImage:enabled')
    check('模拟失败保留原图且未自动重试','未完成' in t.inner_text('#artStatus') and t.evaluate('!!versions[current].painting') and len(calls)==2)
    t.click('#closePicture')
    t.click('#back');t.select_option('#version','1')
    check('换稿不会混用绘图',not t.evaluate('!!versions[current].painting'))
    t.select_option('#version','0');t.click('#finish')
    check('确认页可查看选中图',t.evaluate('document.getElementById("confirmArt").naturalWidth===1080'))
    poster=t.get_attribute('#confirmArt','src')
    key='demo-private-key-2036'
    t.fill('#pass',key);t.fill('#again',key);t.check('#consent')
    with t.expect_download() as download:t.click('#seal')
    f=Path(td)/'receipt.html';download.value.save_as(f)
    content=f.read_text(encoding='utf8')
    check('文件没有原图明文和画面描述',poster[100:230] not in content and prompt not in content and key not in content)
    t.click('#pictureDone')
    with t.expect_download() as png:t.click('#savePic')
    png.value.save_as(base/'纪念图示例.png')
    t.goto(f.as_uri())
    check('解锁前不可见',not t.locator('.readArt').count())
    t.fill('#pwd',key);t.click('#read');t.wait_for_selector('.readArt')
    check('下载文件还原完整纪念图',t.get_attribute('.readArt','src')==poster)
    t.click('#lock')
    check('重新上锁后移除图片',not t.locator('.readArt').count())
    check('无浏览器异常',not errs)
print(len(checks),'passed')
if live:
    (base/'配图复测.json').write_text(json.dumps(dict(SHA256=hashlib.sha256((base/'index.html').read_bytes()).hexdigest(),检查=checks,范围='虚构场景曾单独请求正式绘图接口，未同意时 403，授权生成约 91 秒。浏览器复用该样图验证选择、加密与解锁，第二次请求模拟 502。'),ensure_ascii=False,indent=2),encoding='utf8')

