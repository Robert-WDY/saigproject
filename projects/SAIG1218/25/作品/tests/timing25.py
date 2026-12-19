"""Replay the previously correct demonstration set through the public file chooser."""
from pathlib import Path
from datetime import datetime
import csv,io,json,hashlib,sys,statistics,shutil
from PIL import Image
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
dest=root.parent/'批量与单张实测'
photos=dest/'01-批量上传'
logs=dest/'03-测试记录'
for folder in [photos,logs]:
    folder.mkdir(exist_ok=True,parents=True)
url='https://projects.wuduoyi.cn/saig/25/'

def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def readrows(p):
    with p.open('r',encoding='utf-8-sig',newline='') as f:
        return list(csv.DictReader(f))

def freeze():
    samples=json.loads((root/'mixed/sources.json').read_text('utf8'))
    contrasts=json.loads((root/'evidence/model-contrast.json').read_text('utf8'))
    old=readrows(root/'evidence/模型盲测.csv')
    selected=[]
    for i,(x,y) in enumerate(zip(samples,contrasts),1):
        assert x['name']==y['name']
        if y['verdict']!=('ai' if x['kind']=='AI 生成' else 'photo'):continue
        selected.append((root/'mixed'/x['name'],x['title'],x['kind'],x['model'] or x['author'],x['source'],x['license'],x['sha']))
    for idx,title,model in [(2,'自行车','Seedream 3.0'),(15,'海滩上的狗','Wikimedia Commons'),(12,'公园烧烤','Seedream 3.0'),(1,'人造行星','ChatGPT')]:
        x=old[idx-1]
        assert x['核对结果']=='符合'
        selected.append((root.parent/'像素模型盲测/图片'/x['编号'],title,'实拍' if idx==15 else 'AI 生成',model,
            x['样本地址'].split(' image')[0], 'CC0 1.0' if idx in (1,15) else 'CDLA-Permissive-2.0',x['SHA256']))
    assert len(selected)==20 and sum(x[2]=='实拍' for x in selected)==10
    out=[]
    for i,(p,title,kind,src,link,lic,sha) in enumerate(selected,1):
        filename=f'{i:02}'+p.suffix
        assert digest(p)==sha
        f=photos/filename
        shutil.copyfile(p,f)
        with Image.open(f) as img:
            size=' × '.join(map(str,img.size))
        out.append(dict(file=filename,title=title,kind=kind,source=src,link=link,license=lic,sha=sha,size=size,bytes=f.stat().st_size))
    assert len({x['sha'] for x in out})==20
    (logs/'样本清单.json').write_text(json.dumps(out,ensure_ascii=False,indent=2),'utf8')
    shutil.copyfile(root/'mixed/CDLA-Permissive-2.0.txt',dest/'CDLA-Permissive-2.0.txt')

def stamp():return datetime.now().astimezone().isoformat(timespec='seconds')
def save(name,obj):
    (logs/name).write_text(json.dumps(obj,ensure_ascii=False,indent=2),'utf8')
def run():
    records=json.loads((logs/'样本清单.json').read_text('utf8'))
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        p=browser.new_page(viewport={'width':1440,'height':1000})
        p.set_default_timeout(300000)
        p.on('dialog',lambda d:d.accept())
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.route('**/mixed/sources.json',lambda r:r.abort())
        p.route('**/demo/catalog.csv',lambda r:r.abort())
        http=[]
        def check(res):
            if res.url==url+'check':
                http.append(res.status)
        p.on('response',check)
        p.goto(url)
        assert p.evaluate('async()=>[(await sources).size,(await catalog).size,localStorage.length]')==[0,0,0]
        p.evaluate("""()=>{
          const confirmUpload=window.confirm.bind(window);
          window.confirm=msg=>{
            const ok=confirmUpload(msg);
            if(ok&&msg.includes('上传本站')) {
              window.timer25={start:performance.now(),first:null,elapsed:null};
              const step=()=>{
                if(!window.timer25.first&&document.querySelector('#record:not([hidden])'))window.timer25.first=performance.now()-timer25.start;
                if(!document.getElementById('export').disabled)window.timer25.elapsed=performance.now()-timer25.start;
                else requestAnimationFrame(step);
              }
              requestAnimationFrame(step)
            }
            return ok;
          }
        }""")
        def bench(data,idx):
            if p.locator('#clear').is_visible():p.click('#clear')
            p.evaluate('window.timer25=null')
            files=[photos/x['file'] for x in data]
            assert all(digest(f)==x['sha'] for f,x in zip(files,data))
            when=stamp()
            n=len(http)
            with p.expect_file_chooser() as c:p.click('#upload')
            c.value.set_files(files)
            p.wait_for_function('window.timer25?.elapsed>0')
            timing=p.evaluate('timer25')
            rows=p.evaluate("""items.map(r=>[r.name,r.hash,r.assessment?.verdict,r.assessment?.score,r.err,r.source,r.reference,r.hit,r.hints])""")
            assert len(data)==len(rows)
            result=[]
            for x,(name,h,v,score,err,source,ref,hit,hints) in zip(data,rows):
                assert not err and name==x['file'] and h==x['sha'] and not source and not ref,(name,err,source,ref)
                assert v in ['ai','photo','uncertain'] and score is not None
                result.append(dict(file=name,verdict=v,score=score,hit=hit,hints=hints,correct=v==('ai' if x['kind']=='AI 生成' else 'photo')))
            assert not errors,errors
            if not idx:
                p.screenshot(path=logs/'批量完成.png',full_page=True)
                with p.expect_download() as dl:p.click('#export')
                dl.value.save_as(logs/'批量导出.csv')
                assert len(readrows(logs/'批量导出.csv'))==20
            elif idx in (1,2,20):p.screenshot(path=logs/f'单张-{idx:02}.png',full_page=True)
            print(when,idx or 'batch',len(data),round(timing['elapsed']/1000,2),sum(x['correct'] for x in result),http[n:],flush=True)
            return dict(time=when,first_ms=timing['first'],elapsed_ms=timing['elapsed'],rows=result,http=http[n:])
        if '--cats' in sys.argv:
            reruns=[]
            for i in range(4):
                reruns.append(bench([records[i%2]],i+21))
                save('双猫复测.json',reruns)
            browser.close()
            return
        if '--single-only' not in sys.argv:
            batch=bench(records,0)
            save('批量实测.json',batch)
        singles=[]
        for i,x in enumerate(records,1):
            singles.append(bench([x],i))
            save('单张实测.json',singles)
        browser.close()
if __name__=='__main__':
    if '--freeze' in sys.argv:freeze()
    run()
