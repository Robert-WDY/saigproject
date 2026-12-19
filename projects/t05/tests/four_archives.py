from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile,zipfile,re,sys,json,subprocess
from urllib.parse import urlparse,unquote
import pymupdf as pdf
from openpyxl import load_workbook
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
 b=pw.chromium.launch()
 for f in [*sorted((ROOT/'T05-分题交付').glob('T05-*.zip')),ROOT/'T05-全流程联验增强版.zip']:
  with tempfile.TemporaryDirectory(dir=ROOT/'tmp/ab') as temp:
   d=Path(temp)
   with zipfile.ZipFile(f) as z:
    assert z.testzip() is None
    z.extractall(d)
   found=re.match('T05-([0-9]+)',f.name)
   key=found[1] if found else '27'
   files=list(d.rglob('一页说明.pdf'));assert len(files)==(1 if found else 4)
   assert len(list(d.rglob('关键截图/*.png')))==5*len(files)
   for x in files:
    with pdf.open(x) as doc:
     assert len(doc)==1 and doc[0].get_links() and len(doc[0].get_text())>350
   for x in d.rglob('*.xlsx'):
    wb=load_workbook(x,read_only=True);wb.close()
   for x in [*d.rglob('*.png'),*d.rglob('*.jpg')]:
    with Image.open(x) as img:img.verify()
   p=b.new_page();p.context.set_offline(True)
   failures=[];req=[]
   p.on('pageerror',lambda e:failures.append(str(e)))
   p.on('request',lambda r:req.append(r.url[:95]) if r.url.startswith("http") else None)
   p.set_default_timeout(6500)
   p.goto((d/'打开索引.html').as_uri())
   for x in p.locator('a').evaluate_all('els=>els.map(a=>a.getAttribute("href"))'):
    u=urlparse(x)
    if u.scheme!='https':assert (d/unquote(u.path)).exists(),x
   p.locator('a.go').first.click()
   p.wait_for_selector('nav .on[data-step="'+key+'"]')
   p.goto((d/'双场地离线工作台.html').as_uri());p.reload()
   default=key if found else '26'
   p.wait_for_selector('nav .on[data-step="'+default+'"]')
   if not found:p.click('nav [data-step="27"]')
   if key=='27':
    p.locator('#allBooks').set_input_files(d/'27-报价核算/三表验收/Excel/8-混合六处.xlsx')
    p.wait_for_function('()=>issues().length===6')
    p.click('[data-do=fixAll]')
    assert p.evaluate('issues().map(v=>v.id)')==['P04','P07']
   if key=='29':
    p.locator('[data-do=chooseArt][data-i="9"]').click()
    p.locator('#artPick').set_input_files(d/'29-印前出稿/印刷/低清与高清/M10_lowres_trap.png')
    p.wait_for_function('()=>!checkArt(catalog()[9]).ok')
    p.click('[data-do=clearArt]')
    with p.expect_download(timeout=15000) as ev:p.click('[data-do=artZip]')
    ev.value.save_as(d/'check.zip')
    with zipfile.ZipFile(d/'check.zip') as z:assert len([n for n in z.namelist() if n.endswith('.pdf')])==10
    press=d/'29-印前出稿/印刷/本机Python'
    subprocess.run([sys.executable,'-S','print_local.py'],cwd=press,check=True,stdout=subprocess.PIPE)
    assert len(list((press/'Python印刷结果').glob('*.pdf')))==10
   if key=='26':
    p.locator('[data-site=B]').click()
    assert p.evaluate('dims()')==[3.4,2.4]
    with p.expect_download() as ev:p.click('[data-do=bundle]')
    ev.value.save_as(d/'check.zip')
    with zipfile.ZipFile(d/'check.zip') as z:assert 'AI 生成效果示意 · 非实景照片'.encode() in z.read('AI效果示意.jpg')
   if key=='28':
    p.click('[data-do=simAB]');p.wait_for_function('()=>progressAB().counts[0]===2')
    assert p.evaluate('progressAB().counts')==[2,2,2]
   assert not failures and not req,(failures,req)
   p.close()
   print('PASS',f.name,flush=True)
 b.close()
