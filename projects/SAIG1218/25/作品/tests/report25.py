"""Produce a portable visual summary from captured browser timings without changing image bytes."""
import base64,csv,hashlib,json,statistics,shutil,zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright
here=Path(__file__).resolve().parent
base=here.parents[1]/'批量与单张实测'
logs=base/'03-测试记录'
def read(file):
    return json.loads((logs/file).read_text('utf8'))
rows=read('样本清单.json')
batch=read('批量实测.json')
singles=read('单张实测.json')
assert len(rows)==len(singles)==len(batch['rows'])==20
assert batch['http']==[200]*20 and all(x['http']==[200] for x in singles)
summary={'first':batch['first_ms'],'elapsed':batch['elapsed_ms'],'date':batch['time'][:10],
         'size':round(sum(r['bytes'] for r in rows)/1e6,2),'rows':rows}
times=[x['elapsed_ms']/1000 for x in singles]
print('Batch',batch['first_ms'],batch['elapsed_ms'],'single min,mean,median,P95,max',min(times),statistics.mean(times),statistics.median(times),sorted(times)[18],max(times))
labels={'ai':'疑似 AI 生成','photo':'偏向非 AI','uncertain':'证据不足'}
with (base/'02-单张速度与准确率.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f)
    w.writerow(['文件名','题材','来源类型','模型或作者','文件大小（字节）','分辨率','批量判断','批量特征分','批量结果','单张用时（秒）','单张判断','单张特征分','单张结果','来源','许可','SHA256'])
    for r,b,s in zip(rows,batch['rows'],singles):
        single=s['rows'][0]
        assert r['file']==b['file']==single['file']
        payload=(base/'01-批量上传'/r['file']).read_bytes()
        assert hashlib.sha256(payload).hexdigest()==r['sha']
        r.update(batch=b,single=single,ms=s['elapsed_ms'])
        def values(result):
            return [labels[result['verdict']],round(result['score']*100,2),'正确' if result['correct'] else '需复核']
        w.writerow([r['file'],r['title'],r['kind'],r['source'],r['bytes'],r['size'],*values(b),round(r['ms']/1000,3),*values(single),r['link'],r['license'],r['sha']])
        r['src']='data:image/'+('png' if r['file'].endswith('png') else 'jpeg')+';base64,'+base64.b64encode(payload).decode('ascii')
        print(r['file'],r['title'],round(r['ms']/1000,2),single['verdict'],single['correct'])
print('Correct, batch/single',sum(x['batch']['correct'] for x in rows),sum(x['single']['correct'] for x in rows))
extra=read('双猫复测.json')
assert len(extra)==4
for r in rows[:2]:
    more=[entry for entry in extra if entry['rows'][0]['file']==r['file']]
    assert len(more)==2 and all(x['http']==[200] for x in more)
    r['runs']=[r['ms']]+[x['elapsed_ms'] for x in more]
    r['count']=int(r['single']['correct'])+sum(int(x['rows'][0]['correct']) for x in more)
    print(r['title'],r['count'],r['runs'],statistics.median(r['runs']))
report=base/'00-先看实测.html'
html=(here/'timing25.html').read_text('utf8').replace('__DATA__',json.dumps(summary,ensure_ascii=False,separators=(',',':')).replace('</','<\\/'))
report.write_text(html,'utf8')
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    page=browser.new_page(viewport={'width':1320,'height':900})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_default_timeout(8000)
    page.goto(report.resolve().as_uri())
    def verify(selector):
        page.wait_for_function('Array.from(document.querySelectorAll("#list img")).every(im=>im.complete && im.naturalWidth>0)')
        assert page.locator(selector).count()==20 and not errors,errors
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    verify('.card')
    page.screenshot(path=logs/'批量结果总览.png',full_page=True)
    page.locator('.card').first.click()
    assert page.locator('#modal').is_visible() and '单张上传' in page.inner_text('#detail')
    page.click('#close')
    page.click('#one')
    verify('.single')
    page.screenshot(path=logs/'逐张速度总览.png',full_page=True)
    page.select_option('#sort','slow')
    assert page.locator('.single').first.locator('b').inner_text()==f'{max(times):.2f} 秒'
    page.locator('.toggles button').nth(1).click()
    assert page.locator('.single').count()==10
    page.locator('.toggles button').first.click()
    page.set_viewport_size({'width':390,'height':844})
    verify('.single')
    page.click('#batch')
    verify('.card')
    browser.close()
out=base.parent/'墨检-20张已验证演示图与速度报告.zip'
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
    for p in sorted(base.rglob('*')):
        if p.is_file():z.write(p,p.relative_to(base))
with zipfile.ZipFile(out) as z:
    assert not z.testzip() and sum(s.startswith('01-批量上传/') for s in z.namelist())==20
print('Zip validated',out.stat().st_size)
