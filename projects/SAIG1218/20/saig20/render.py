from pathlib import Path
import pymupdf as pdf,subprocess
from playwright.sync_api import sync_playwright
from PIL import Image
root=Path(__file__).resolve().parent
src=root/'可编辑'; mm=72/25.4
with sync_playwright() as pl:
 b=pl.chromium.launch()
 page=b.new_page(offline=True,viewport={'width':1080,'height':1440})
 for f in sorted(src.glob('0*.svg')):
  page.goto(f.as_uri());page.evaluate('document.fonts.ready')
  assert page.locator('svg').count()==1
  name=f.stem[:2]+('-正文' if '正文' in f.name else '-封面')
  page.screenshot(path=root/'图文'/(name+'.png'))
 page.goto('about:blank')
 for f in sorted(src.glob('A*.svg')):
  w,h=(420,594) if f.stem.startswith('A2') else (297,420)
  bleed=3 if '-bleed' in f.stem else 0
  W,H=w+bleed*2,h+bleed*2
  page.set_content(f'<meta charset="utf-8"><style>@page{{margin:0;size:{W+2}mm {H+2}mm}}body{{margin:0}}svg{{display:block}}</style>'+f.read_text('utf8'))
  page.evaluate('document.fonts.ready')
  raw=pdf.open(stream=page.pdf(prefer_css_page_size=True,print_background=True),filetype='pdf')
  assert len(raw)==1
  doc=pdf.open()
  p=doc.new_page(width=W*mm,height=H*mm)
  p.show_pdf_page(p.rect,raw,0,clip=p.rect,keep_proportion=False)
  p.set_bleedbox(p.rect);p.set_trimbox(p.rect if not bleed else pdf.Rect(bleed*mm,bleed*mm,(W-bleed)*mm,(H-bleed)*mm))
  dest=root/'印刷'/(f.stem+'.pdf')
  doc.save(dest,garbage=4,deflate=True);doc.close()
  print(f.stem)
  if not bleed:
   subprocess.run(['pdftoppm','-scale-to','960','-singlefile','-png',str(dest),str(root/'预览'/f.stem)],check=True)
   if w==297:
    with pdf.open(dest) as d:d[0].get_pixmap(dpi=300).save(root/'印刷'/(f.stem+'.png'))
 b.close()

