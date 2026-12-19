"""Build and verify the portable edition and the delivery archive."""
from pathlib import Path
import os,base64,json,zipfile,tempfile,hashlib,subprocess
from html import escape
from playwright.sync_api import sync_playwright
os.chdir(Path(__file__).resolve().parent)
read=lambda name: Path(name).read_text('utf8')
report=json.loads(read('本机实测.json'))
assert not report['failures']
for name,digest in report['hashes'].items():
    assert hashlib.sha256(Path(name).read_bytes()).hexdigest()==digest
data=json.loads(subprocess.check_output(['node','-p',"JSON.stringify(require('./data.js'))"]))
reg=read('data.js').split("'")[1]
refs="""<!doctype html><html lang="zh-CN"><meta charset=utf-8><title>听见江岸 · 出处清单</title><meta name=viewport content="width=device-width,initial-scale=1">
<style>body{margin:auto;background:#faf7ef;color:#283f39;max-width:850px;font:16px/1.7 system-ui;padding:4vw}section{border-top:1px solid #b7b7a9;break-inside:avoid}h2{font-size:19px}a{color:#994025}p{margin:5px 0 15px}</style>
<a href="index.html">返回听见江岸</a><h1>江岸十栋 · 出处清单</h1>
<p>江岸区文化和旅游局《江岸区文物保护单位名录》（页面标注 2025 年 10 月 31 日）是登记信息的依据。每条下方另列讲稿和特色回答使用的报道或考证文章。PDF 可用文中给出的关键词检索。核对日期为 2026 年 12 月 18 日。</p>"""
for p in data:
    level='省' if p['id']<50 else '市'
    refs+=f"""<section><h2>{p['zh']} · {p['en']}</h2>
    <a href="{reg}">区文保名录第 {p['id']} 项</a>　{p['date']} 年 · {level}级 · {p['year']} 年公布 · {p['addr']}
    <p><a href="{p['url']}">{escape(p['source'])}</a><br>{escape(p['story'])}</p></section>"""
refs+='<p>西门子洋行条目中的 1044 号来自区名录，1004 号来自韩少斌文章。两者的对应关系尚未确认。美最时洋行在登记地址的使用情况保留文章作者的存疑意见。</p></html>'
Path('出处清单.html').write_text(refs,encoding='utf8')
html=read('index.html')
tracks={p.stem: 'data:audio/mpeg;base64,'+base64.b64encode(p.read_bytes()).decode() for p in Path('audio').glob('*.mp3')}
assert len(tracks)==20
for js in ['data.js','facts.js','guide.js','ui.js']:
    html=html.replace(f'<script src="{js}"></script>', '<script>'+read(js)+'</script>')
portable=Path('听见江岸-单文件版.html')
portable.write_text(html.replace('</body>','<script>window.tracks='+json.dumps(tracks)+'</script></body>'),encoding='utf8')
archive=Path('../SAIG-23-听见江岸.zip')
with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED) as z:
    for path in list(report['hashes'])+['一页说明.html','出处清单.html','本机实测.json','verify.py','narrate.py','package.py']+sorted(Path('截图').glob('*.png')):
        z.write(path)
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as pw:
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        assert sum(n.endswith('.png') for n in z.namelist())==5
        z.extractall(tmp)
    b=pw.chromium.launch()
    page=b.new_page()
    errs=[]
    page.on('pageerror',lambda e:errs.append(str(e)))
    page.goto((Path(tmp)/'一页说明.html').as_uri())
    pdf=page.pdf(format='A4',prefer_css_page_size=True)
    import re
    assert len(re.findall(rb'/Type\s*/Page\b',pdf))==1
    page.click('a[href="出处清单.html"]')
    assert page.locator('section').count()==10
    for target in [Path(tmp)/'index.html',portable]:
        page.goto(target.resolve().as_uri())
        assert page.locator('.item').count()==10
        page.fill('#q','美领馆何时迁入？')
        page.press('#q','Enter')
        assert '1915' in page.locator('#answer').inner_text()
        page.click('#listen')
        page.wait_for_function('audio.currentTime>0')
        page.click('#lang')
        page.click('#listen')
        page.wait_for_function('audio.currentTime>0')
        print('OK',target.name)
    assert not errs,errs
    b.close()
print('ZIP',archive.stat().st_size,'portable',portable.stat().st_size)
