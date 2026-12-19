from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as pdf, subprocess
p=Path('交付包')
pr,xhs,src,demo=sorted(d for d in p.iterdir() if d.is_dir())
tmp=Path('.build')
unit=72/25.4
def pagehtml(art,w,h):
 return f'''<!DOCTYPE html><meta charset="utf-8"><style>@page{{margin:0;size:{w}mm {h}mm}}body,html{{margin:0;line-height:0}}svg{{width:{w-0.3}mm;height:{h-0.3}mm;display:block}}</style>{art}'''
with sync_playwright() as pl:
 b=pl.chromium.launch()
 page=b.new_page(viewport={'width':1080,'height':1440})
 for f in sorted(src.glob('0*.svg')):
  page.goto(f.resolve().as_uri())
  page.evaluate('document.fonts.ready')
  page.screenshot(path=xhs/(f.stem+'.png'))
 page.goto("about:blank")
 for i,f in enumerate(sorted(src.glob('A*.svg'))):
  w,h=(420,594) if i<2 else (297,420)
  for bleed in [0,3]:
   s=(f if bleed==0 else tmp/(f.stem+'-bleed.svg')).read_text(encoding='utf8')
   W,H=w+bleed*2,h+bleed*2
   page.set_content(pagehtml(s,W,H))
   page.evaluate('document.fonts.ready')
   raw=pdf.open(stream=page.pdf(prefer_css_page_size=True,print_background=True),filetype='pdf')
   assert len(raw)==1,len(raw)
   doc=pdf.open()
   pp=doc.new_page(width=W*unit,height=H*unit)
   pp.show_pdf_page(pp.rect,raw,0,clip=pdf.Rect(0,0,(W-.3)*unit,(H-.3)*unit),keep_proportion=False)
   if bleed:
    pp.set_trimbox(pdf.Rect(3*unit,3*unit,(W-3)*unit,(H-3)*unit))
    pp.set_bleedbox(pp.rect)
   doc.set_metadata({'title':'陶仙居 · '+f.stem,'subject':'AI 生成示意图 | '+str(w)+' × '+str(h)+' mm'})
   fo=pr/'印厂出血版'/(f.stem+'-出血3mm.pdf') if bleed else pr/(f.stem+'.pdf')
   doc.save(fo,garbage=4,deflate=True)
   doc.close()
   d=pdf.open(fo)
   print(fo, len(d), d[0].trimbox, d[0].get_text()[:95].replace('\n',' '),[k[3] for k in d[0].get_fonts()])
   subprocess.run(['pdftoppm','-singlefile','-scale-to','820','-png',str(fo),str(tmp/f'p{i}_{bleed}')],check=True)
   if not bleed:
    d[0].get_pixmap(matrix=pdf.Matrix(1,1) if i<2 else pdf.Matrix(300/72,300/72)).save(pr/(f.stem+'.png') if i>=2 else tmp/f'v{i}.png')
 b.close()



