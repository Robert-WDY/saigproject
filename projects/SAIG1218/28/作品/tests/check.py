from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops,ImageEnhance
from io import BytesIO,StringIO
import csv,json,base64
base=Path(__file__).resolve().parents[1]
url=(base/'index.html').as_uri()
sample=base/'samples'
sample.mkdir(exist_ok=True)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    errors=[]
    p.on('request',lambda r:errors.append(r.url) if not r.url.startswith(('file:','blob:','data:')) else None)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(4000)
    p.goto(url)
    p.wait_for_selector('.card')
    def snap(n):
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        p.screenshot(path=base/'screens'/(n+'.png'))
    def counts(ok,miss,bad):
        assert p.locator('#summary b').all_inner_texts()==[f'{ok/24:.1%}',str(ok),str(miss),str(bad)],p.locator('#summary b').all_inner_texts()
    counts(12,8,4)
    snap('01-手机打卡入口')
    print('demo 24 = 12 + 8 + 4')
    def img(i,kind='normal'):
        data=p.evaluate("([i,k])=>design(i,k).toDataURL()",[i,kind])
        return Image.open(BytesIO(base64.b64decode(data.split(',')[1]))).convert('RGB')
    for i in [0,1]:
        img(i).save(sample/f'A0{i+1}-效果图.jpg')
        img(i,'wrong').save(sample/f'A0{i+1}-换色.jpg')
        img(i,'absent').save(sample/f'A0{i+1}-缺主体.jpg')
        ImageEnhance.Brightness(ImageChops.offset(img(i),6,4)).enhance(.94).save(sample/f'A0{i+1}-现场近似.jpg',quality=80)
    def upload(id,name,status):
        card=p.locator('[data-id="'+id+'"]')
        assert card.locator('input').get_attribute('capture')=='environment'
        with p.expect_file_chooser() as fc:card.locator('label').click()
        fc.value.set_files(sample/name)
        p.wait_for_selector('#export:enabled')
        assert card.locator('.badge').inner_text()==status,(name,card.inner_text())
        print(name,status)
    upload('A01','A01-现场近似.jpg','已完成')
    counts(13,7,4)
    snap('02-完成打卡')
    upload('A02','A02-换色.jpg','不符待核')
    counts(13,6,5)
    p.locator('[data-id="A02"] button').click()
    snap('03-对比不符')
    p.locator('dialog .close').click()
    upload('A02','A02-缺主体.jpg','不符待核')
    upload('A02','A01-效果图.jpg','不符待核')
    upload('A02','A02-现场近似.jpg','已完成')
    counts(14,6,4)
    p.reload()
    p.wait_for_selector('.card')
    counts(14,6,4)
    p.set_viewport_size({'width':1390,'height':940})
    p.locator('#tools button').nth(2).click()
    assert p.locator('.card').count()==6
    snap('04-六处缺项')
    p.locator('#tools button').nth(0).click()
    with p.expect_download() as d:p.click('#export')
    raw=d.value.path().read_bytes()
    (base/'evidence/progress.csv').write_bytes(raw)
    assert b'data:' not in raw and b'base64' not in raw
    records=list(csv.DictReader(StringIO(raw.decode('utf-8-sig'))))
    assert len(records)==24 and len(set(r['编号'] for r in records))==24
    for i,r in enumerate(records):
        assert r['状态']==('缺项' if i>=18 else '不符待核' if i in (2,7,12,17) else '已完成')
    snap('05-进度总览')
    p.select_option('#mode','field')
    p.wait_for_selector('#mode:enabled')
    counts(0,24,0)
    p.locator('[data-id="A01"] button').click()
    p.locator('[data-kind="reference"]').set_input_files(sample/'A02-效果图.jpg')
    p.wait_for_selector('#export:enabled')
    upload('A01','A02-现场近似.jpg','已完成')
    counts(1,23,0)
    p.select_option('#mode','demo')
    p.wait_for_selector('#mode:enabled')
    counts(14,6,4)
    p.set_viewport_size({'width':360,'height':800})
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    print('reload, all 24 CSV records, field isolation and custom reference, mobile and local requests passed')
    report=p.evaluate("""()=>points.flatMap(p=>['normal','wrong','absent'].map(k=>({id:p.id,test:k,...compare(design(p.i),design(p.i,k))})))""")
    (base/'evidence/compare.json').write_text(json.dumps(report,indent=2),encoding='utf8')
    print('grid matrix',sum(r['s']==(1 if r['test']=='normal' else 2) for r in report),len(report))
    assert len(report)==72 and all(r['s']==(1 if r['test']=='normal' else 2) for r in report)
    b.close()
