from pathlib import Path
import html
r=Path(__file__).resolve().parent
posts=[
('武汉过早，碗里藏着小金粒','早上想吃点什么？来陶仙居，点一碗鱼籽炸酱面。先别急着拌，看看面上那一小堆亮晶晶的鱼籽。筷子一翻，金粒就跟着面条跑了。','武汉过早'),
('一勺鱼籽，藏了几种颜色？','把陶仙居鱼籽炸酱面画成一张色卡，会有橙亮的鱼籽、深褐色的炸酱，还有面条的暖黄。滑到下一张，看看你先注意到哪一种。','食物色卡'),
('拌面这件小事，筷子往哪走？','吃陶仙居鱼籽炸酱面，不妨试试从碗边把筷子伸到底。挑起一小束面，往中间翻回来。换一边再来一次，碗底的面也能沾到酱。','拌面小技巧'),
('这一筷子，能带起几颗鱼籽','陶仙居的鱼籽炸酱面，拌完还有个小游戏。挑几根面条停一停，找找跟着面条跑的鱼籽。你喜欢把酱拌开，还是特意留一勺到最后？','一人食'),
('先尝酱，还是直接拌？','和朋友来陶仙居吃鱼籽炸酱面，可以玩个小投票。先蘸一点酱尝尝，再把面拌匀吃一口。同一碗面，两种吃法，你会把票投给哪一边？','吃面搭子'),
('武汉过早，今天点什么','在武汉，吃早饭也叫「过早」。来陶仙居，想试试鱼籽和炸酱遇上面条是什么滋味？跟店员说一句「来碗鱼籽炸酱面」。配料和当天的价格也可以顺口问清楚。','武汉早餐')]
head="""<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>陶仙居 · 过早画报</title><style>
*{box-sizing:border-box}body{font:17px/1.65 'Microsoft YaHei',sans-serif;color:#152e51;background:#fff8e9;margin:0}header{border-bottom:2px solid #152e51;display:flex;align-items:center;justify-content:space-between;padding:16px 5%;flex-wrap:wrap;gap:12px}b,h1,h2{font-family:'Noto Serif SC',SimSun,serif}b{font-size:27px;color:#bb2116}button,.cta{cursor:pointer;border:0;background:transparent;font:inherit;padding:8px 15px;border-radius:4px;color:inherit}button:hover,.active,.cta{background:#152e51;color:#fff8e9}main{width:90%;max-width:1280px;margin:auto}h1{font-size:37px;margin:30px 0 16px}h2{font-size:23px;margin:16px 0 8px}article{display:grid;grid-template-columns:repeat(3,1fr);gap:28px}figure{margin:0}img{display:block;width:100%;box-shadow:0 5px 14px #152e5120}a{color:#aa2217;text-underline-offset:5px}footer{padding:25px 0;margin-top:24px;border-top:1px solid #152e51}.text{padding:24px;background:#f9e9ca;align-self:start}pre{white-space:pre-wrap;font:inherit;margin:0 0 24px}.cta{display:inline-block;text-decoration:none;margin:5px 0}section{display:none}section.show{display:block}nav{display:flex;flex-wrap:wrap}aside{display:flex;align-items:center;gap:24px}aside>*{width:47%}
@media(max-width:850px){article,aside{display:grid;grid-template-columns:1fr}aside>*{width:100%}button{padding:6px 9px}h1{font-size:28px}}
</style><header><b>陶仙居　/　过早画报</b><nav>"""
nav=['门店印刷','金粒','配色','翻拌','挑面','投票','点单','说明']
head+=''.join(f'<button onclick="go({i})">{n}</button>' for i,n in enumerate(nav))+'</nav></header><main>'
head+='<section><h1>一碗鱼籽炸酱面，三张门店印品</h1><article>'
for f in sorted((r/'预览').glob('*.png')):
 s=f.stem
 head+=f'<figure><a href="印刷/{s}.pdf"><img src="预览/{f.name}"></a><h2>{s}</h2><a href="印刷/{s}.pdf">成品 PDF</a>　<a href="印刷/{s}-bleed.pdf">3 mm 出血</a>　<a href="可编辑/{s}.svg">源文件</a></figure>'
head+='</article></section>'
for i,(title,msg,tag) in enumerate(posts,1):
 code=f'{i:02}'
 copy=title+'\n\n'+msg+'\n\n#陶仙居 #鱼籽炸酱面 #'+tag+'\n图片为 AI 生成示意图，出品以门店为准。'
 (r/'图文'/(code+'-文案.txt')).write_text(copy,'utf8')
 head+=f'<section><h1>{code}　{title}</h1><article>'
 for name in ['封面','正文']:
  link='图文/'+code+'-'+name+'.png'
  head+=f'<figure><img src="{link}"><h2>{name}　<a href="{link}" download>下载 PNG</a></h2></figure>'
 head+=f'<div class="text"><pre>{html.escape(copy)}</pre><button class="cta" onclick="copyPost(this)">复制文案</button>　<a href="图文/{code}-文案.txt" download>下载 TXT</a></div></article></section>'
guide="""<!doctype html><html lang="zh"><meta charset="utf-8"><title>陶仙居 · 使用说明</title><style>@page{size:A4;margin:18mm}body{font:15px/1.8 'Microsoft YaHei';color:#152e51;margin:0}h1{font:900 34px 'Noto Serif SC';border-top:6px solid #bb2116;padding-top:16px;margin:0}p{margin:5px 0}h2{font-size:20px;color:#bb2116;margin:19px 0 5px}div{display:flex;gap:16px;margin:16px 0}img{width:28%;height:auto}</style>
<h1>陶仙居　/　鱼籽炸酱面过早画报</h1><p>SAIG 20　·　T03 小店与本地生活　·　全套图片均为 AI 生成示意图</p><div>"""+''.join(f'<img src="预览/{f.name}">' for f in sorted((r/'预览').glob('*.png')))+"""</div>
<h2>解压后双击 index.html</h2><p>门店印刷页选择成品 PDF，按实际大小打印。A2 海报为 420 × 594 mm，A3 单品菜单为 297 × 420 mm。印厂选 -bleed.pdf，四边均有 3 mm 出血，按 TrimBox 裁切。菜单图片另有 300 dpi PNG。文件采用 RGB，批量制作前请打样校色。</p>
<p>可编辑目录有自含图片的 SVG。用矢量编辑器改字，优先安装 Noto Serif SC 和 Noto Sans SC。菜单仅列题面确认的鱼籽炸酱面，搭配店内当日价目表使用。上墙前请店家核对外观、配料及供应。</p>
<h2>六组图文，可分别发布</h2><p>点选金粒、配色、翻拌、挑面、投票或点单，依次保存封面和正文，复制文案。图文目录另有对应 TXT。选原比例 3∶4 上传，保留底部标识，并按平台流程声明 AI 生成。仅提供本地文件，无自动发布。</p>
<h2>五分钟现场演示</h2><p>0–1 分钟看海报两种构图。1–2 分钟打开出血稿核对裁切尺寸。2–3 分钟查看菜单和可编辑源文件。3–4 分钟切换图文、下载两张图并复制文案。4–5 分钟核对 AI 标识、素材说明和实测记录。</p><p>矢量插画为本单创作，菜品图来自本单 AI 生成素材。鱼形图记仅作本次设计使用。未实地拍摄，尚待门店确认和现场验收。</p>"""
(r/'说明.html').write_text(guide,'utf8')
head+='''<section><h1>打样与发布</h1><aside><img src="预览/A3-单品菜单.png"><div><h2>印前核对</h2><p>选择实际大小，批量制作前先打样。单品菜单与当天价目表搭配使用。</p><h2>发布前核对</h2><p>按封面、正文顺序上传，保留底部 AI 标识。菜品图仅供示意，先与门店确认。</p><a class="cta" href="一页说明.pdf">一页说明 PDF</a>　<a href="素材.txt">素材说明</a>　<a href="印刷/A3-单品菜单.png">菜单 PNG</a></div></aside></section>
<footer>陶仙居　/　所有图片均为 AI 生成示意图　·　菜品以门店为准</footer></main>
<script>function go(n){document.querySelectorAll("section").forEach((e,i)=>e.classList.toggle("show",i===n));document.querySelectorAll("nav button").forEach((e,i)=>e.classList.toggle("active",i===n))}
async function copyPost(btn){let pre=btn.previousElementSibling;try{await navigator.clipboard.writeText(pre.textContent);btn.textContent='已复制'}catch(e){let r=document.createRange();r.selectNodeContents(pre);let s=getSelection();s.removeAllRanges();s.addRange(r);btn.textContent='已选中，请手动复制'}setTimeout(()=>btn.textContent='复制文案',2400)}go(0)</script></html>'''
(r/'index.html').write_text(head,'utf8')
from base64 import b64encode
import json
payload={f.relative_to(r).as_posix(): b64encode(f.read_bytes()).decode() for f in (r/'图文').iterdir()}
script="""<script>const bundle="""+json.dumps(payload,ensure_ascii=False)+""";
document.querySelectorAll('a[download]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();const path=a.getAttribute('href'),raw=atob(bundle[path]),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),blob=new Blob([bytes],{type:path.endsWith('png')?'image/png':'text/plain;charset=utf-8'}),link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=path.split('/').pop();link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)}))</script>"""
(r/'index.html').write_text(head.replace('</html>',script+'</html>'),'utf8')
