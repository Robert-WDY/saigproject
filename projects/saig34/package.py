import base64
import tempfile
import zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright

base=Path(__file__).resolve().parent
def read(name):
    return (base/name).read_text(encoding='utf-8')

html=read('index.html').replace('<link rel="stylesheet" href="style.css">','<style>'+read('style.css')+'</style>')
for script in ['engine.js','manage.js','views.js','app.js']:
    html=html.replace(f'<script defer src="{script}"></script>','')
    html=html.replace('</body>','<script>\n'+read(script)+'\n</script>\n</body>')
art=base64.b64encode((base/'cafe.svg').read_bytes()).decode('ascii')
html=html.replace('src="cafe.svg"','src="data:image/svg+xml;base64,'+art+'"')
single=base/'一席咖啡.html'
single.write_text(html,encoding='utf-8')
target=base.parent/'SAIG-34-一席咖啡-远程排班.zip'
files=['手机扫码.png','一席咖啡.html','一页说明.md','五分钟现场演示.md','验证说明.md','start.cmd','archive.py','test_archive.py','speech.ps1','server.py',
       'index.html','style.css','engine.js','manage.js','views.js','app.js','cafe.svg','verify.py','verify_views.py','verify_mobile.py','check.cjs','package.py']
files+=['screens/'+p.name for p in sorted((base/'screens').glob('*.png'))]
files+=['evidence/'+p.name for p in sorted((base/'evidence').glob('*')) if p.is_file()]
files=[n for n in files if (base/n).is_file()]
with zipfile.ZipFile(target,'w',compression=zipfile.ZIP_DEFLATED) as z:
    for name in files:
        z.write(base/name,'一席咖啡/'+name)
with tempfile.TemporaryDirectory() as tmp:
    with zipfile.ZipFile(target) as z:
        assert not z.testzip()
        z.extractall(tmp)
    demo=Path(tmp)/'一席咖啡'
    solo=Path(tmp)/single.name
    (demo/single.name).rename(solo)
    with sync_playwright() as pw:
        b=pw.chromium.launch()
        errors=[]
        for version in [solo,demo/'index.html']:
            p=b.new_page(locale='zh-CN')
            p.set_default_timeout(4500)
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.goto(version.as_uri())
            assert p.locator('.roster td').count()==56
            assert p.evaluate('document.images[0].naturalWidth>0')
            p.click('[data-page="2"]')
            p.click('[value=stop]')
            for action in ['pass','clock','start','advance','finish']:
                p.click('[data-a="'+action+'"]')
            assert p.evaluate('s.ledger[0].ms>=900000 && s.ledger[0].fee>=900')
            p.reload()
            assert p.evaluate('s.ledger.length===1')
            p.click('#zoom')
            assert p.locator('html.large').count()
            p.click('#role')
            p.click('[data-a=team]')
            p.click('[data-a=addStaff]')
            p.fill('#nickname','榛果')
            p.click('[data-add="0"]')
            p.click('#staffForm [type=submit]')
            p.click('[data-a=overview]')
            p.click('[data-a=manual]')
            p.select_option('#candidate','20')
            p.click('#manualForm [type=submit]')
            p.reload()
            assert p.evaluate('names[20]==="榛果"&&current().roster[0].id===20&&current().pins.length===1')
            print('PASS',version.name)
        b.close()
        assert not errors,errors
print(target, target.stat().st_size, len(files),'files')
