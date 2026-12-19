from pathlib import Path
import sys, time, json, shutil
from playwright.sync_api import sync_playwright
from PIL import Image
import pymupdf
root=Path(__file__).resolve().parent
sys.path.append(str(root.parent/'state/saig30-qa'))
import zxingcpp

base='https://projects.wuduoyi.cn/saig31/'
out=root/'交付'
pics=out/'截图'
pdfs=out/'样例报告'
result={}
errors=[]
def checkpdf(path,pages):
    with pymupdf.open(path) as doc:
        assert len(doc)==pages,(path,len(doc))
        for page in doc:
            pix=page.get_pixmap(matrix=pymupdf.Matrix(.5,.5))
            assert len(set(pix.samples))>70
        if pages==1:doc[0].get_pixmap().save(root/'guide-preview.png')
def shot(label):
    page.screenshot(path=pics/(label+'.png'),animations='disabled')
def press(s):
    page.locator('[data-act="'+s+'"]').first.click()
def fit():
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
def save(target=None):
    with page.expect_download(timeout=8000) as download:press('pdf')
    file=target or pdfs/download.value.suggested_filename
    download.value.save_as(file)
    checkpdf(file,5)
    with pymupdf.open(file) as doc:assert len(doc[4].get_links())>=3
    return file.name
def visit(path=''):
    assert page.goto(base+path,wait_until='networkidle').status==200
    fit()
with sync_playwright() as pl:
    browser=pl.chromium.launch()
    page=browser.new_page(viewport={'width':1440,'height':950})
    page.set_default_timeout(18000)
    page.set_default_navigation_timeout(65000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    result['qr']=zxingcpp.read_barcode(Image.open(root/'www/qr.png')).text
    assert result['qr']==base
    shutil.copyfile(root/'www/qr.png',out/'问策公网二维码.png')
    visit()
    assert page.locator('#talk').is_visible()
    shot('01-访谈入口');press('selectMode')
    assert page.locator('#parse').is_visible()
    assets=list((root/'www').iterdir())
    import hashlib
    digests=page.evaluate("""async names=>Object.fromEntries(await Promise.all(names.map(async n=>{
      const res=await fetch('./'+n);
      if(!res.ok)throw Error(n);
      return [n, Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await res.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('')];
    })))""",[f.name for f in assets])
    assert all(digests[f.name]==hashlib.sha256(f.read_bytes()).hexdigest() for f in assets)
    result['published_files']=len(list((root/'www').iterdir()))
    start=time.perf_counter()
    page.locator('textarea').fill('我们是一家零件制造厂，采购单和入库单经常对不上。每天核对150份，资料在ERP，要对接3个系统，只能在内网用。')
    with page.expect_response('**/api/parse',timeout=24000) as res:
        page.click('#parse button')
    detected=res.value.json()
    result['model_s']=round(time.perf_counter()-start,2)
    result['model']=detected
    print('model',detected,flush=True)
    assert detected.get('0')==1 and detected.get('1')==1
    page.wait_for_selector('[data-act=accept]')
    page.locator('#feedback').scroll_into_view_if_needed()
    shot('02-识别业务描述')
    expected=[1,1,2,2,3,0]
    for key,value in detected.items():
        if value!=expected[int(key)]:page.locator('#feedback input[value="'+key+'"]').uncheck()
    press('accept')
    for n in expected:
        k=page.evaluate('pos')
        if k==6:break
        press('opt-'+str(expected[k]))
    page.fill('#name input','青禾零件厂')
    page.click('#name button')
    assert page.locator('.line').count()==7
    shot('03-核对访谈')
    press('generate')
    page.wait_for_selector('.online.focus',timeout=76000)
    result['automated_interview_s']=round(time.perf_counter()-start,2)
    assert '¥19,530–¥24,955' in page.inner_text('.summary')
    assert page.locator('.plans .option').count()==3
    assert '¥29,295–¥37,975' in page.locator('.sum').text_content()
    assert page.locator('.fold[open]').count()==0
    page.locator('#plansFold summary').first.click()
    page.set_viewport_size({'width':1440,'height':1350})
    shot('04-诊断和三个试点')
    page.set_viewport_size({'width':1440,'height':880})
    page.locator('#cost>summary').click()
    page.locator('#cost').evaluate('el=>el.scrollIntoView()')
    shot('05-预算依据')
    press('trace')
    first_id=page.evaluate('current.id')
    assert 'AI 识别后确认' in page.inner_text('#trace')
    page.locator('#trace details').first.locator('summary').click()
    assert '入库单' in page.inner_text('#trace')
    press('back');press('edit-4');press('opt-0');press('generate')
    page.wait_for_selector('.online.focus',timeout=76000)
    assert '12–15' in page.inner_text('.summary') and '¥13,020–¥16,275' in page.inner_text('.summary')
    result['modified']=page.inner_text('.summary')
    press('trace')
    changed_id=page.evaluate('current.id')
    assert first_id!=changed_id and first_id in page.inner_text('#trace .delta')
    assert '接 3 个系统 → 先不接系统' in page.inner_text('.delta')
    assert '手动选择' in page.inner_text('#trace')
    assert len(page.locator('#trace code').text_content())==64
    page.reload(wait_until='networkidle')
    page.click('#history')
    page.wait_for_selector('.record')
    assert page.locator('.record').count()==2
    page.screenshot(path=out/'历史记录.png')
    page.fill('#search',first_id)
    assert page.locator('.record').count()==1
    press('reopen')
    assert '¥19,530–¥24,955' in page.inner_text('.summary')
    assert first_id==page.evaluate('current.id')
    page.click('#history')
    page.wait_for_selector('.record')
    press('reopen')
    assert page.evaluate('current.id')==changed_id
    press('trace')
    page.locator('#trace').screenshot(path=out/'报告溯源.png')
    result['historical_versions']=2
    press('back');press('reset')
    assert not page.locator('[data-act=pdf]').count()
    page.route('**/api/parse',lambda route:route.fulfill(status=503,body='{}'))
    page.fill('textarea','咨询')
    page.click('#parse button')
    page.get_by_text('暂未识别到',exact=False).wait_for()
    result['offline_choice']=True
    page.set_viewport_size({'width':390,'height':844})
    for n in [3,1,1,3,4,2]:
        fit();press('opt-'+str(n))
    page.fill('#name input','保底收益翻倍')
    page.click('#name button')
    assert page.is_visible('#notice') and not page.locator('[data-act=generate]').count()
    press('anonymous');fit();press('localReport');fit()
    assert '本次诊断' in page.inner_text('.lead')
    assert '单据核对助手' in page.inner_text('.ready')
    save(root/'mobile-check.pdf')
    result['mobile']='390x844 Chromium'
    page.click('#history')
    page.wait_for_selector('.record')
    assert page.locator('.record').count()==3
    assert page.locator('dialog').evaluate('d=>d.scrollWidth<=d.clientWidth')
    press('remove');press('confirm')
    page.wait_for_selector('.record')
    assert page.locator('.record').count()==2
    press('close')
    page.set_viewport_size({'width':1440,'height':950})
    result['samples']=[]
    for i,name in enumerate(['江岸日杂铺','青禾零件厂','汉水设计室']):
        page.click('#examples');press('sample-'+str(i))
        assert name in page.inner_text('.lead')
        result['samples'].append(save())
        visit('?sample='+str(i+1))
        assert name in page.inner_text('.lead')
    visit('guide.html')
    page.click('#start')
    page.wait_for_function("document.querySelector('time').textContent==='04:59'")
    page.click('#reset')
    assert page.inner_text('time')=='05:00'
    guide=out/'五分钟现场演示.pdf'
    page.pdf(path=guide,print_background=True,prefer_css_page_size=True)
    checkpdf(guide,1)
    result['guide']=True
    visit()
    page.click('#history');page.wait_for_selector('.record')
    assert page.locator('.record').count()==2
    result['samples_excluded']=True
    browser.close()
assert not errors,errors
result['errors']=errors
(root/'result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
print(result)
