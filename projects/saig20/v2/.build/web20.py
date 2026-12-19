from pathlib import Path
from playwright.sync_api import sync_playwright
from html import escape
import re, json, qrcode, shutil, tarfile,hashlib,zipfile
p=Path('交付包')
tmp=Path('.build')
web=tmp/'public'
web.mkdir(exist_ok=True)
src=p/'03_可编辑源文件'
home=(p/'index.html').read_text(encoding='utf8')
base='https://projects.wuduoyi.cn/saig20/'
qrcode.make(base,box_size=11,border=4).save(web/'qr.png')
shutil.copy(web/'qr.png','第20题扫码.png')
with sync_playwright() as pl:
 browser=pl.chromium.launch()
 page=browser.new_page(viewport={'width':900,'height':1273})
 files=sorted(src.glob('A*.svg'))+sorted((p/'02_小红书').glob('*.png'))
 for i,f in enumerate(files):
  w,h=(900,1273) if i<4 else (810,1080)
  preview=web/f'view{i}.jpg'
  if not preview.exists():
   html=tmp/'web-thumb.html'
   html.write_text(f'<!doctype html><style>body{{margin:0}}img{{width:{w}px;height:{h}px;display:block}}</style><img src="{f.resolve().as_uri()}">')
   page.set_viewport_size({'width':w,'height':h})
   page.goto(html.resolve().as_uri())
   page.evaluate('document.images[0].decode()')
   page.screenshot(path=preview,type='jpeg',quality=88)
  home=home.replace('src="'+f.relative_to(p).as_posix()+'"',f'src="view{i}.jpg" width="{w}" height="{h}"'+(' loading="lazy"' if i>1 else ''))
 browser.close()
menu=next(src.glob('A3-03*.svg')).read_text(encoding='utf8')
assert menu in home
home=home.replace(menu,'<div class="wait">正在载入可编辑菜单…</div>')
home=home.replace('let dishes=',"""async function initEditor(){
const res=await fetch("menu.svg")
if(!res.ok)throw Error(res.status)
q('figure.editor').innerHTML=await res.text()
let dishes=""")
home=home.replace('q(\'#print\').onclick=()=>window.print()',"""q('#print').onclick=()=>window.print()
q('#save').disabled=q('#print').disabled=q('#reset').disabled=false
}
let loading=false
async function loadEditor(){
 if(loading)return
 loading=true
 q('#save').disabled=q('#print').disabled=q('#reset').disabled=true
 try{await initEditor()}catch(e){loading=false;q('figure.editor').innerHTML='<p>网络较慢，菜单加载失败。</p><button onclick="loadEditor()">重新加载</button>'}
}
all('nav button')[1].addEventListener('click',loadEditor)
all('nav button')[2].addEventListener('click',loadEditor)
""")
home=home.replace('点图放大，按 Esc 退出。','点图放大，再点关闭。').replace('输入后右侧同步更新。','修改仅在本页生效，导出后可留存。').replace('打开菜单','打开菜单')
home=home.replace('一页说明 ↗</a></header>','一页说明 ↗</a><a class="action" href="saig20.zip" download>交付包 ↓</a></div></header>').replace('<a href="一页说明.pdf"','<div class="tools"><a href="一页说明.pdf"')
home=home.replace('</style>',"""header .tools{display:flex;gap:8px;align-items:center}button:disabled{opacity:.45;cursor:wait}.wait{padding:40px 0;text-align:center}
@media(max-width:1150px){header button,header a{font-size:14px;padding:9px 10px}nav{gap:0}strong{font-size:22px}}
@media(max-width:960px){header{display:flex;flex-wrap:wrap;gap:8px;padding:10px 4%}header .tools{margin-left:auto}nav{order:3;width:100%;justify-content:space-between;margin:0}nav button{font-size:14px;padding:8px 5px}header a{font-size:13px;padding:8px}section.active{padding:18px 0}section h1{margin:8px 0 15px}#posters h1 br,#menu h1 br,#social h1 br{display:none}#posters h1,#menu h1,#social h1{font-size:clamp(22px,6.5vw,40px)}#posters aside,#menu aside,#social aside{grid-row:1}figcaption{margin-top:5px}section.active{gap:16px}#social aside{grid-template-columns:repeat(3,1fr)}#social aside img{height:auto}#social .six{gap:6px}article{overflow-wrap:anywhere}}
@media(max-width:500px){nav button{font-size:clamp(11px,3.2vw,14px);padding:8px 3px}strong{font-size:21px}body{font-size:15px}p{margin:8px 0 16px}small{font-size:13px}}
@media print{header{display:none!important}}
</style>""")
home=home.replace('href="02_小红书/01-封面.png"','href="cover.png"').replace('href="一页说明.pdf"','href="guide.pdf"')
downloads={'guide.pdf':'一页说明.pdf','cover.png':'02_小红书/01-封面.png','menu.svg':'03_可编辑源文件/A3-03-过早菜单.svg'}
for i,f in enumerate(sorted((p/'01_门店印刷').glob('*.pdf'))):
 key='print'+str(i+1)+'.pdf'
 downloads[key]=f.relative_to(p).as_posix()
 home=home.replace('href="'+downloads[key]+'"','href="'+key+'"')
assert 'data:image' not in home and 'file:///' not in home
(web/'index.html').write_text(home,encoding='utf8')
shutil.copy(tmp/'talk.html',web/'talk.html')
release=tmp/'deploy20'
release.mkdir(exist_ok=True)
(release/'meta.json').write_text(json.dumps(dict(slug='saig20',title='陶仙居 · 鱼籽炸酱面海报与图文',description='第 20 题｜两张 A2 海报、可改价的 A3 菜单和小红书六图，附印刷文件与发布文案。'),ensure_ascii=False),encoding='utf8')
(release/'downloads.json').write_text(json.dumps(downloads,ensure_ascii=False),encoding='utf8')
shutil.copy('../../deploy/public-projects/activate.py',release/'activate.py')
shutil.copy(tmp/'stage20.py',release/'stage20.py')
with tarfile.open(tmp/'web20.tgz','w:gz') as t:
 for f in sorted(web.iterdir()):
  assert f.suffix in {'.html','.jpg','.png'} and f.is_file() and not f.is_symlink()
  t.add(f,'www/'+f.name)
 for f in release.iterdir():
  t.add(f,f.name)
print('index',len(home),'total upload',(tmp/'web20.tgz').stat().st_size)



