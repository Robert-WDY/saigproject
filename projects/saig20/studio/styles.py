from pathlib import Path
import tarfile,io,subprocess,sys,shutil
base=Path('v2/.build/fast')
out=Path('v2/.build/styles');out.mkdir(exist_ok=True)
h=(base/'studio.html').read_text('utf8')
h=h.replace('这次想拍什么？','这次想画什么？').replace('输入需求自动匹配店内素材。也可以点选下方图片，不用重复上传。','实拍特征和历史图仅供参考。选一种画风，生成全新画面。').replace('<label for="brief">','''<label for="art">AI 画风</label><select id="art"><option>自然食摄</option><option>手绘水彩</option><option>复古版画</option><option>国风水墨</option><option>扁平插画</option><option>黏土微缩</option></select><label for="brief">''').replace('用现有图排版','自由菜单 ↗').replace('按要求 AI 重绘','生成新画面').replace('排版即时更新。更换场景、画风或光线请用 AI 重绘。','需输入店主码。参考图不作为新成品导出。').replace('现有素材 · AI 生成示意图','仅供参考 · AI 示意图').replace('排版不消耗生图次数','新图可以送入自由菜单').replace('<canvas width','<div id="refnotice" style="padding:10px;text-align:center;background:#ffe3a3">参考预览 · 等待生成</div><canvas width').replace('<button class="blue" id="save">','<button id="transfer" disabled>新图做菜单</button><button class="blue" id="save">')
h=h.replace("let draft=null","let draft=null, fresh=false;const own=new Set()")
h=h.replace("function pick(r,mode='已匹配',src=''){","""function gate(ready){
 fresh=ready
 $('refnotice').hidden=ready
 $('save').disabled=$('raw').disabled=$('transfer').disabled=!ready
 $('origin').textContent=ready?'新作品 · AI 生成示意图':'仅供参考 · AI 示意图'
}
function pick(r,mode='已匹配',src=''){
 gate(false)""").replace("draw();$('save').disabled=$('raw').disabled=false","draw();gate(false)")
h=h.replace("if(previous){note('将识别","if(previous){gate(false);note('将识别")
a=h.index("$('compose').onclick");b=h.index('function download(raw)',a)
h=h[:a]+"""$('compose').onclick=()=>location.href='menu.html'
$('art').onchange=()=>{gate(false);note('已选'+$('art').value+'，点击生成新画面。')}
$('transfer').onclick=()=>{
 if(!fresh||!asset)return
 const c=document.createElement('canvas');c.width=asset.naturalWidth;c.height=asset.naturalHeight;c.getContext('2d').drawImage(asset,0,0)
 const data=c.toDataURL('image/jpeg',.94)
 const popup=window.open('menu.html','_blank')
 function send(e){if(e.source===popup&&e.origin===location.origin&&e.data==='menu-ready'){popup.postMessage(data,location.origin);window.removeEventListener('message',send)}}
 window.addEventListener('message',send);setTimeout(()=>window.removeEventListener('message',send),15000)
}
"""+h[b:]
h=h.replace("function download(raw){","function download(raw){if(!fresh)return;").replace("note('已载入作品，沿用「'+j.mode+'」。请核对细节后下载。')","""if(epoch!==ownerVersion||previous!==j.id||!asset)return
 gate(own.has(j.id))
 note(fresh?'已完成新画面，请核对细节后下载。':'已选历史图作参考，请选画风并生成新画面。')""")
h=h.replace("ref:picked.id,parent:previous","ref:picked.id,parent:previous,style:$('art').selectedIndex").replace("lastJob=j.id;draft=","own.add(j.id);gate(false);lastJob=j.id;draft=")
h=h.replace("b.textContent=status[j.status]","b.textContent=(j.style==null?'':$('art').options[j.style].text+' · ')+status[j.status]").replace("note('已匹配示例。新场景和光影需点 AI 重绘。')","note('仅作参考，点击生成新画面。')")
(out/'studio.html').write_text(h.replace('可以离开页面，稍后从作品库取图。','请保持本页打开，完成后即可导出。'),encoding='utf8')
home=(base/'index.html').read_text('utf8')
home=home.replace('<button>改菜名与价格</button>','<button>自由菜单</button>').replace('function show(n){',"function show(n){if(n===2){location.href='menu.html';return}").replace('右边的填价版可直接手写，也能先在电脑上改好再打印。','右边是手填样板。菜品有变化时，点「自由菜单」粘贴当天菜价，选四种版式之一。').replace('<a class="action" href="print4.pdf"','<a class="action" href="menu.html">制作自由菜单</a><a href="print4.pdf"').replace('可编辑菜品与价格','手填价样板')
(out/'index.html').write_text(home,encoding='utf8')
shutil.copy('studio/menu.html',out/'menu.html')
talk=Path('v2/.build/public/talk.html').read_text('utf8').replace('改菜名与价格','自由菜单').replace('对比两版菜单。首行填演示价 18，再改成 20。清空第二行菜名，保存 SVG，再还原。','点自由菜单，粘贴当天菜品并切到青花双栏，试改价格。导出后返回首页。').replace('把菜名清掉，这一行就能隐藏。','删掉这一行，菜单会自动重新排版。').replace('展示自动选取的门头资料和排版。','展示自动匹配的参考，再选水彩画风。历史图只用于参考，生成的新图可以送入菜单。')
(out/'talk.html').write_text(talk,encoding='utf8')
if 'ship' in sys.argv:
 buf=io.BytesIO()
 with tarfile.open(fileobj=buf,mode='w:gz') as t:
  for f in out.glob('*.html'):t.add(f,f.name)
 cmd="""set -eu
cd /srv/public-projects
test "$(readlink www/saig20)" = /srv/example/releases/saig20-style-3YcD28d8/www
d=$(mktemp -d /srv/example/releases/saig20-style-XXXXXXXX)
chmod 755 "$d"
cp -aL www/saig20 "$d/www"
tar xzf - -C "$d/www"
chmod 644 "$d/www/"*.html
ln -s "$d/www" "$d/link"
mv -Tf "$d/link" www/saig20
echo "$d"
"""
 for i in range(4):
  r=subprocess.run(['ssh','-o','ConnectTimeout=7','isif-admin',cmd],input=buf.getvalue())
  if r.returncode!=255:break


