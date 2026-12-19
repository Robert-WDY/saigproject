from pathlib import Path
import base64,shutil,json,zipfile,sys,io,tarfile,subprocess
import pymupdf as fitz
from playwright.sync_api import sync_playwright
out=Path('result')
old=Path('v2/交付包')
printdir=old/'01_门店印刷'
def write(name,txt): (out/name).write_text(txt,encoding='utf8')
def menu():
 data=base64.b64encode((out/'menu-art.png').read_bytes()).decode()
 svg=f'''<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="297mm" height="420mm" viewBox="0 0 1054 1492" preserveAspectRatio="none">
<title>陶仙居 · 武汉过早 | AI 生成示意图</title>
<rect width="1054" height="1492" fill="#ffefce"/>
<svg width="1054" height="1055" viewBox="0 0 1054 1055" overflow="hidden"><image width="1054" height="1492" xlink:href="data:image/png;base64,{data}"/></svg>
<path d="M30 1053H1024 M30 1408H1024 M527 1088V1372" stroke="#b42615" stroke-width="4"/>
<g font-family="Noto Serif SC,SimSun,serif" text-anchor="middle" font-weight="900">
<g fill="#aa2116" font-size="47" letter-spacing="6"><text x="276" y="1145">炸酱面</text><text x="776" y="1145">烧梅</text></g>
<path d="M66 1128h94m224 0h94m105 0h94m190 0h118" stroke="#b42615" stroke-width="3"/>
<g fill="#102e4e" font-size="64"><text x="276" y="1246">牛肉炸酱面</text><text x="276" y="1345">猪肉炸酱面</text><text x="776" y="1246">财鱼烧梅</text><text x="776" y="1345">香菇烧梅</text></g>
</g><g fill="#a52214" font-family="Noto Sans SC,Microsoft YaHei,sans-serif" font-size="30" font-weight="700"><text x="38" y="1462">供应及价格以店内当日价目表为准</text><text x="1016" y="1462" text-anchor="end">AI 生成示意图</text></g></svg>'''
 write('food.svg',svg)
 with sync_playwright() as pw:
  b=pw.chromium.launch()
  p=b.new_page(viewport={'width':1054,'height':1492})
  p.set_content('<style>@page{size:297mm 420mm;margin:0}body{margin:0}svg{display:block;width:100vw;height:100vh}@media print{svg{width:297mm;height:419.8mm}}</style>'+svg)
  p.evaluate('document.fonts.ready')
  p.screenshot(path=out/'food.png')
  p.pdf(path=out/'food.pdf',prefer_css_page_size=True,print_background=True)
  b.close()
 pdf=fitz.open()
 for i,f in enumerate([*sorted(printdir.glob('A2*.pdf')),out/'food.pdf']):
  with fitz.open(f) as d:
   assert len(d)==1
   rect=d[0].rect
   print(f,rect.width*25.4/72,rect.height*25.4/72)
   assert abs(rect.width*25.4/72-[420,420,297][i])<1
   d[0].get_pixmap(matrix=fitz.Matrix(470/rect.width,470/rect.width)).save(out/f'plate{i}.jpg',jpg_quality=89)
   pdf.insert_pdf(d)
 pdf.save(out/'print20.pdf',garbage=4,deflate=True)
def site():
 s=Path('direct/index.html').read_text('utf8')
 s=s.replace('<nav>','<nav><a href="#result">成品</a>').replace('href="saig20.zip"','href="final20.zip"').replace('交付包内是原版印刷文件、源文件和离线演示。','<a href="saig20.zip" download>原版离线演示包</a>　')
 s=s.replace("pop()]||'poster'","pop()]||'result'").replace("...kinds,'history'","...kinds,'result','history'")
 s=s.replace('</head>','''<style>
 #result{max-width:1080px;margin:auto}#result h1{font-size:clamp(27px,3vw,42px);margin:4px 0 8px}
 .lead20,.cards20 figcaption{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
 .cards20{display:grid;grid-template-columns:repeat(3,1fr);gap:2vw;margin:16px 0 24px}
 .cards20 img{aspect-ratio:297/420;box-shadow:0 4px 14px #41240a22}.cards20 figcaption{padding:10px 0;font-size:15px}.cards20 a{padding:4px 10px;font-size:13px}
 .six20{display:grid;grid-template-columns:repeat(6,1fr);gap:12px;margin:14px 0 22px}.six20 img{aspect-ratio:3/4}
 #result h2{font-size:22px}#result .row a{font-size:14px;padding:8px 12px}#result .copy{max-width:none}
 @media(max-width:1120px){nav a{padding:6px 8px}}@media(max-width:740px){nav a{font-size:clamp(11px,3.1vw,14px);padding:7px 3px}.cards20{grid-template-columns:repeat(2,1fr);gap:10px}.cards20 figure:last-child{grid-column:1/-1;width:min(100%,380px);margin:auto}.cards20 figcaption{font-size:12px;gap:4px}.cards20 a{font-size:12px;padding:3px 6px}.six20{grid-template-columns:repeat(3,1fr);gap:8px}#result h2{font-size:18px}}
 </style></head>''')
 cards=''.join(f'''<figure><img src="plate{i}.jpg" alt="{label}" onclick="zoom(this.src,'{full}')"><figcaption><b>{label}</b><a href="{link}" target="_blank">PDF ↗</a></figcaption></figure>''' for i,(label,full,link) in enumerate([('门口 · A2','view0.jpg','print1.pdf'),('取餐 · A2','view1.jpg','print2.pdf'),('过早菜单 · A3','food.png','food.pdf')]))
 six=''.join(f'<img src="thumb{i}.webp" alt="小红书图 {i-3}" loading="lazy" onclick="zoom(this.src,\'view{i}.jpg\')">' for i in range(4,10))
 content=f'''<section id="result" hidden><div class="lead20"><div><div class="over">第 20 题　/　武汉过早</div><h1>陶仙居 · 鱼籽炸酱面</h1></div><div class="row"><a class="red" href="print20.pdf" target="_blank">查看三页印刷稿 ↗</a><a href="final20.zip" download>下载完整作品</a></div></div>
 <div class="cards20">{cards}</div>
 <div class="lead20"><h2>小红书 · 一碗面，六张图</h2><div class="row"><a href="#social">复制发布文案</a><a href="talk.html" target="_blank">五分钟讲解 ↗</a></div></div>
 <div class="six20">{six}</div><small>点击图片放大。配图为 AI 生成示意图，菜品及价格以店内当日供应为准。压缩包内含印刷稿、可编辑源文件、六张原图、文案和演示材料。</small></section>'''
 s=s.replace('<main>','<main>'+content)
 for f in ['index.html','studio.html','menu.html']:write(f,s)
 write('talk.html',Path('direct/talk.html').read_text('utf8').replace('返回“生成海报”','返回“成品”').replace('先点生成海报，选「复古招贴」。投屏前先用店主码登录。点击生成海报图片。','先看成品页，无需登录。两张海报分别给路过和正在取餐的客人看。可选演示时，提前用店主码登录，选择生成海报及复古招贴。').replace('切到门店样稿','展示门店印刷稿').replace('选「青花早餐」，','先看成品页的红色版画菜单。店里每天价格会变，因此保留五个菜名，具体价格以当日价目表为准。需要带价时，切到生成菜单，选「青花早餐」，'))
if __name__=='__main__':
 menu();site()
