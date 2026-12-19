"""Phone-size live creation, task trace, instant poster, signup and guarded illustration replacement."""
import io,base64,os,time,json,sys,datetime,hashlib
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
import zxingcpp
root=Path(__file__).resolve().parent
shots=root/'截图'
tmp=Path(os.environ['TEMP'])/'saig24-749653-brief-ui.json'
report=root/'手机生成耗时.json'
base='https://projects.wuduoyi.cn/saig24/'
def shot(p,file):
    p.wait_for_timeout(250)
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),file
    p.screenshot(path=shots/file,scale='css',full_page=True)
def image_data(p):
    return base64.b64decode(p.locator('#poster').get_attribute('src').split(',')[1])
def code(data):
    return zxingcpp.read_barcode(Image.open(io.BytesIO(data))).text
def store():
    report.write_text(json.dumps(results,ensure_ascii=False,indent=2),'utf8')
err=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--no-proxy-server','--disable-quic'])
    def mobile():
        p=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,locale='zh-CN',timezone_id='Asia/Shanghai').new_page()
        p.set_default_timeout(22000)
        p.on('pageerror',lambda exc:err.append(str(exc)))
        return p
    p=mobile()
    if not tmp.exists():
        p.goto(base)
        p.tap('[data-act=preset2]')
        p.tap('#more summary')
        dt=(datetime.datetime.now()+datetime.timedelta(days=1)).strftime('%Y-%m-%d')+'T16:00'
        fields={'n':'江岸小小自然笔记会（演示）','p':'武汉江滩草坪入口（示例）','t':dt,'l':'15','duration':'75','budget':'200','organizer':'江岸自然社（演示）','audience':'亲子家庭','bring':'请自带一支铅笔。','resources':'已有 15 本观察册、3 位志愿者。','requirements':'每组 5 人，只观察落叶，不采摘。每组画出一片叶子的叶脉。','reference':'演示场地须知第 2 条，不是实际授权'}
        for k,v in fields.items():p.fill('#'+k,v)
        p.reload()
        p.tap('#more summary')
        assert all(p.input_value('#'+k)==v for k,v in fields.items())
        shot(p,'11-活动补充信息.png')
        t=time.monotonic()
        p.tap('#create')
        p.wait_for_selector('#task0',timeout=108000)
        results=dict(planUI=round(time.monotonic()-t,2))
        tmp.write_text(p.evaluate("localStorage.getItem(key)"),encoding='utf8')
        p.tap('[data-act=nav3]')
        p.wait_for_selector('#download')
        results['basicUI']=round(time.monotonic()-t,2)
        store()
        assert p.evaluate("rendered.version.endsWith('basic')")
        data=image_data(p)
        link=code(data)
        assert link==p.evaluate('joinUrl()')
        (root/'即时版海报.png').write_bytes(data)
        shot(p,'12-简版海报.png')
        print('initial ready',results,flush=True)
        q=mobile();q.goto(link)
        q.wait_for_selector('#nick')
        assert '请自带一支铅笔' in q.inner_text('main')
        assert '演示场地须知' not in q.inner_text('main')
        assert q.evaluate("!a.plan && !a.members && a.duration===75")
        q.fill('#nick','叶子')
        q.check('#grant')
        q.tap('#submit')
        q.wait_for_selector('.success')
        assert not q.locator('[data-act=calendar],#due').count()
        print('real registration ok',flush=True)
    else:
        results=json.loads(report.read_text('utf8'))
        p.add_init_script("localStorage.setItem('jiangAn-meet24-cloud-v1',"+json.dumps(tmp.read_text('utf8'))+")")
        p.goto(base)
        p.wait_for_function('!!a')
        link=p.evaluate('joinUrl()')
    p.tap('[data-act=nav2]')
    p.tap('#task0 summary')
    p.wait_for_selector('#note0')
    assert '演示场地须知' in p.inner_text('#task0') and 'AI 建议' in p.inner_text('#task0')
    if not p.input_value('#note0'):
        p.fill('#note0','演练 · 观察册 15 本已核对，见物料登记表第 1 行')
        p.tap('[data-act=note0]')
        p.wait_for_function("!busy && lastChange(0).note.length>0")
    if 'adjust' in sys.argv:
        p.fill('#role0','物料志愿者')
        p.fill('#body0','检查 15 本观察册，按物料预算备 2 支铅笔，确认草坪入口无杂物。')
        p.fill('#note0','演练 · 按物料登记表第 1 行核对 15 本观察册，按本场物料预算统一备用铅笔数。')
        p.tap('[data-act=note0]')
        p.wait_for_function("!busy && lastChange(0).role==='物料志愿者'")
    if not p.is_checked('[data-task="0"]'):
        p.check('[data-task="0"]')
        p.wait_for_function('!busy && lastChange(0).done')
    p.reload()
    p.wait_for_function('!!a')
    p.tap('[data-act=nav2]')
    p.tap('#task0 summary')
    assert p.is_checked('[data-task="0"]')
    assert '物料登记表' in p.inner_text('#task0')
    if 'adjust' in sys.argv:
        assert '物料志愿者' in p.inner_text('#task0') and '3支备用铅笔' in p.inner_text('#task0')
        assert '主办方调整' in p.inner_text('#task0')
    shot(p,'13-执行依据.png')
    with p.expect_download() as d:p.tap('[data-act=plan]')
    text=d.value.path().read_text('utf8')
    assert '物料登记表' in text and '演示场地须知' in text and '叶子\n报名' not in text
    (root/'执行清单与依据.txt').write_text(text,'utf8')
    p.tap('[data-act=nav3]')
    print('trace and export ok',flush=True)
    p.wait_for_function("a.art==='ready' && rendered?.version.endsWith(a.artVersion)",timeout=230000)
    if 'adjust' in sys.argv:
        assert p.evaluate('a.total')==1
    results['aiSeconds']=p.evaluate('(a.artEnded-a.artStarted)/1000')
    results['serverPlanSeconds']=p.evaluate('(a.plan.trace.generated-a.plan.trace.requested)/1000')
    if 't' in locals():results['artUI']=round(time.monotonic()-t,2)
    results['link']=link
    assert code(image_data(p))==link
    assert not err,err
    (root/'自然笔记会-插画海报.png').write_bytes(image_data(p))
    shot(p,'14-最终海报.png')
    store()
    print(results)
    b.close()
