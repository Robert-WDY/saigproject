from pathlib import Path
from shutil import copyfile
import qrcode
src=Path('../../../saig22-live/public')
dst=Path('www')
url='https://projects.wuduoyi.cn/saig22/'
qrcode.make(url,box_size=14,border=4).save(dst/'qr.png')
copyfile(src/'print.js',dst/'print.js')
s=(src/'index.html').read_text()
s=s.replace('href="/style.css"','href="style.css"').replace('src="/','src="')
s=s.replace('老街文创设计助手　 /　22','<span id="online">正在连接</span>　<button id="scan">手机扫码</button>')
s=s.replace('联网查找并绘制　→','查看或生成　→')
s=s[:s.index('<p>输入新地点')]+'''<p>同一地点和画风，7 天内优先打开已完成的作品。想换一组，点「重新生成」。新图通常需要几分钟。</p>
<p class="fine">只输入公开地点。地名和作品按地点共享，寄语只留在本机。</p>
<div id="history"></div>
<dialog><h2>手机打开设计助手</h2><img src="qr.png" width="230" height="230" alt="扫码打开设计助手首页"><button id="dismiss">关闭</button></dialog>
'''+s[s.index('</section>'):]
s=s.replace('<button id="retry" hidden>只重试失败的图片</button>','''<div class="tools"><button id="retry" hidden>重新生成</button><a id="older" hidden>查看上一版 ↗</a></div>''')
s=s.replace('查看本次搜索、取材与绘图记录','查看搜索、取材与绘图记录')
(dst/'index.html').write_text(s)
s=(src/'app.js').read_text()
s=s.replace("const pics=[]","let mode='restore'\nconst pics=[]")
s=s.replace("const ppi=Math.max(302,", "const ppi=Math.max(im.dataset.preview?302*im.naturalWidth/(im.naturalWidth>=im.naturalHeight?1536:1024):302,")
s=s.replace("im.src=card.image;", "im.src=card.preview||card.image;if(card.preview)im.dataset.preview='1';")
s=s.replace("eff=fitting(im,j).ppi","eff=im.dataset.preview?null:fitting(im,j).ppi").replace("+' · 原图在当前版面约 '+eff+' ppi'+(eff<300?'，放大印花请先看布样。':'。')","+(eff?' · 原图约 '+eff+' ppi':' · 下载时使用原图')")
s=s.replace("['search','drawing']", "['queued','search','drawing']")
s=s.replace("job.searched?'done':job.stage==='error'?'failed':'drawing'","job.searched?'done':job.stage==='error'?'failed':job.stage==='queued'?'queued':'drawing'")
s=s.replace("el('form button').textContent=job.stage==='done'?'重新检索并绘制　→':'联网查找并绘制　→'","el('form button').textContent=active()?'正在处理…':'查看或生成　→'")
s=s.replace("'联网查找并绘制　→'","'查看或生成　→'")
s=s.replace("({search:'正在查询", "({queued:'等待绘制 · 前面还有 '+(job.ahead||0)+' 单',search:'正在查询")
s=s.replace("done:'三幅新图已生成'","done:mode==='cached'?'已打开缓存 · 三张图可直接使用':mode==='restore'?'已打开保存的版本':'三幅新图已生成'")
s=s.replace(" el('#retry').hidden=job.stage!=='partial'", """ el('#retry').hidden=active()
 el('#retry').textContent=job.stage==='error'?'重试生成':'重新生成'
 el('#older').hidden=!job.previous
 if(job.previous){el('#older').href='#'+job.previous;el('#older').onclick=e=>{e.preventDefault();location.hash=job.previous;location.reload()}}
 if(!restoring&&job.input)remember(job)""")
s=s.replace("el('#retry').hidden=active()", "el('#retry').hidden=!!active()")
s=s.replace("fetch('/runs/","fetch('api/runs/").replace("fetch('/generate'","fetch('api/generate'")
s=s.replace('暂时无法读取本地任务','暂时无法读取云端任务')
s=s.replace("const payload=retry?{retry:job.id}:{place:el('input').value,style:el('select').selectedIndex}","const payload={place:el('input').value.trim(),style:el('select').selectedIndex,fresh:retry}")
s=s.replace(" if(!retry)clearPrevious()","")
s=s.replace("""  pending=false
  job=retry?{...job,stage:'drawing'}:{id:result.id,input:payload.place,stage:'search',start:new Date().toISOString(),cards:[]};last=''
  history.replaceState(null,'','#'+result.id);show();await poll(result.id)""","""  pending=false
  if(result.id!==job?.id)clearPrevious()
  mode=result.mode
  last=''
  restoring=true
  el('#progress').hidden=false
  el('#status').textContent=mode==='cached'?'缓存已命中，正在读取图片…':mode==='joined'?'已加入同一地点的进行中任务':'已提交，正在读取进度…'
  history.replaceState(null,'','#'+result.id);await poll(result.id)""")
s=s.replace("el('#retry').onclick=()=>submit(true)","""el('#retry').onclick=()=>{if(!messages.some(Boolean)||confirm('新版本会清空本页寄语，继续吗？'))submit(true)}""")
s=s.replace("  const files=[]","""  notice('正在读取印刷原图…')
  await Promise.all(targets.map(async i=>{
   if(!pics[i].dataset.preview)return
   const im=new Image;im.src=job.cards[i].image;await im.decode()
   im.dataset.key=job.cards[i].sha256;pics[i]=im
  }))
  const files=[]""")
s=s.replace("const signature=JSON.stringify(next)", "const signature=JSON.stringify(next)")
s=s.replace(" if(!el('input').value&&job.input)el('input').value=job.input"," if(job.input)el('input').value=job.input")
s=s.replace(" el('#progress').hidden=false\n const n=", " el('#progress').hidden=false\n const n=")
s+="""
function remember(value){
 let historyItems=[]
 try{historyItems=JSON.parse(localStorage.getItem('saig22-recent')||'[]')}catch{}
 if(!Array.isArray(historyItems))historyItems=[]
 if(value){
  historyItems=[{id:value.id,title:value.input,stage:value.stage,start:value.start},...historyItems.filter(t=>t.id!==value.id)].slice(0,6)
  try{localStorage.setItem('saig22-recent',JSON.stringify(historyItems))}catch{}
 }
 const parent=el('#history');parent.replaceChildren()
 if(historyItems.length)parent.append(node('span','最近打开'))
 for(const t of historyItems){
  if(!t||!/^[a-f0-9]{32}$/.test(t.id))continue
  const a=node('a',t.title+' · '+t.id.slice(0,4))
  a.href='#'+t.id;a.onclick=e=>{e.preventDefault();if(exporting)return;location.hash=t.id;location.reload()};parent.append(a)
 }
}
remember()
el('#scan').onclick=()=>el('dialog').showModal()
el('#dismiss').onclick=()=>el('dialog').close()
async function ping(){
 try{const data=await (await fetch('api/status')).json()
 el('#online').textContent=data.online?'● 绘图在线':'仅缓存可用'
 }catch{el('#online').textContent='连接中断'}
}
ping();setInterval(ping,30000)
"""
(dst/'app.js').write_text(s)
(dst/'style.css').write_text((src/'style.css').read_text()+"""
#scan,#dismiss{font-size:14px;padding:7px 12px}#online{color:#196350}
dialog{padding:24px;border:0;border-radius:12px;text-align:center;color:inherit}dialog img{display:block;margin:12px auto}dialog::backdrop{background:#10251faa}
#retry{background:#fffaf3;color:#9d341a;border:1px solid #b55132;margin:10px 18px 0 0}
#older{font-weight:bold}#history{display:flex;align-items:center;flex-wrap:wrap;gap:8px;color:#677570;font-size:13px}
#history a{padding:3px 10px;border:1px solid #ddd4bf;border-radius:14px;overflow-wrap:anywhere}
.fine{font-size:13px}#feedback{overflow-wrap:anywhere}
@media(max-width:780px){input,textarea,select{font-size:16px}#hero{padding-top:26px}.row h2{overflow-wrap:anywhere}#art{min-width:0}header{gap:4px}#progress{padding:14px}#status{overflow-wrap:anywhere}.meterTitle{font-size:12px}form button{min-height:48px}.card a{display:inline-block}.actions button{padding:10px 13px}}
""")

# Render the examples independently of the live generation path.
s=(dst/'index.html').read_text()
s=s.replace('<strong>沿街散步</strong>','<button id="home"><strong>沿街散步</strong></button>').replace('<button id="scan">','<button id="openLibrary">我的历史 <span id="count"></span></button><button id="scan">')
s=s.replace('<div id="history"></div>','').replace('<section id="progress"',Path('library.html').read_text()+'<section id="progress"')
s=s.replace('<a id="older"','<button id="star">☆ 收藏这组</button><a id="older"')
s=s.replace('<script src="app.js">','<script src="samples.js"></script><script src="app.js">')
(dst/'index.html').write_text(s)
s=(dst/'app.js').read_text()
s=s[:s.index('function remember(value)')]+Path('library.js').read_text()+s[s.index("el('#scan').onclick"):]
start=s.index('if(/^#[a-f0-9]{32}')
end=s.index('\n',start)
s=s[:start]+s[end:]+'\n'+s[start:end]+'\n'
s=s.replace("const r=await fetch('api/runs/'+token+'/data.json')", """const example=sampleByID(token)
  const r=example?{ok:true,json:async()=>example}:await fetch('api/runs/'+token+'/data.json')""")
s=s.replace("if(r.status===404){location.hash='';location.reload();return}","""if(r.status===404){changeItem(token,t=>t.stage='expired');go('history');return}""")
s=s.replace(" el('#progress').hidden=false"," el('#showcase').hidden=true;el('#progress').hidden=false")
s=s.replace(" generation++;clearTimeout(pollTimer)", " el('#showcase').hidden=false;generation++;clearTimeout(pollTimer)")
s=s.replace("done:mode==='cached'?", "done:job.example?'街景案例 · 已打开三幅作品':mode==='cached'?")
s=s.replace(" el('#detail').textContent+='　提交时间 '"," if(job.example)el('#detail').textContent='浏览案例不消耗生图额度。点「重新生成」会重新搜索该地点并绘制三张新图。'\n el('#detail').textContent+='　提交时间 '")
s=s.replace("el('#retry').hidden=!!active()", "el('#star').hidden=!!active()||job.stage!=='done';el('#retry').hidden=!!active()")
s=s.replace("if(!restoring&&job.input)remember(job)","if(!restoring&&job.input)remember(job)")
s=s.replace("el('#showcase').hidden=true;el('#progress').hidden=false\n  el('#status')", "el('#star').hidden=true;el('#showcase').hidden=true;el('#progress').hidden=false\n  el('#status')")
s=s.replace('新图 SHA-256','插画 SHA-256')
(dst/'app.js').write_text(s)
with (dst/'style.css').open('a') as f:f.write(Path('library.css').read_text())


# A single redraw forks the currently open version, including a gallery example.
s=(dst/'index.html').read_text().replace('想换一组，点「重新生成」。','可单独重绘一张，或整组重新生成。')
s=s.replace('图片来源为本次 AI 生成','插画由 AI 生成')
(dst/'index.html').write_text(s)
s=(dst/'app.js').read_text()
def edit(before,after):
    global s
    if s.count(before)!=1:raise RuntimeError('Unexpected template: '+before)
    s=s.replace(before,after)
edit("x=>x.disabled=exporting)", "x=>x.disabled=exporting||!!active()&&(x.matches('.redraw,#retry')||pending))")
edit("async function submit(retry){", "async function submit(retry,redraw=null){")
edit(" pending=true;refresh()", """ if(retry&&job)payload.parent=job.id
 if(redraw!==null){
  if(!job||!confirm('只重绘第 '+(redraw+1)+' 张「'+job.cards[redraw].title+'」？\\n沿用取材和画风，保留另外两张。新版会单独存入历史。'))return
  payload.redraw=redraw
 }
 pending=true;refresh()""")
edit("if(result.id!==job?.id)clearPrevious()", """if(result.id!==job?.id){
   const saved=messages.slice()
   clearPrevious()
   if(redraw!==null){
    saved.forEach((v,i)=>messages[i]=v)
    el('#progress').hidden=false
    el('#progress').scrollIntoView({block:'start'})
   }
  }""")
edit("const n=job.cards.filter", "const single=Number.isInteger(job.redraw),which='第 '+(job.redraw+1)+' 张'\n const n=job.cards.filter")
edit("const value=steps.filter(s=>s==='done').length*25", """const value=single?(job.stage==='done'?100:job.stage==='drawing'?50:0):steps.filter(s=>s==='done').length*25""")
edit(" el('#status').textContent=({queued:", """ if(single){
  const target=job.cards[job.redraw]
  el('#steps').replaceChildren(...steps.map((s,i)=>node('span',i===0?'沿用取材':'插画 '+i+' · '+(i!==job.redraw+1?'保留':({queued:'等待',drawing:'重绘中',done:'已重绘',failed:'失败'})[target.status]),s)))
 }
 el('#status').textContent=({queued:""")
edit("浏览案例不消耗生图额度。点「重新生成」会重新搜索该地点并绘制三张新图。","浏览案例不消耗生图额度。可单独重绘一张，或整组重新取材绘制。")
edit(" el('#detail').textContent+='　提交时间 '",""" if(single){
  el('#status').textContent=({queued:which+'等待重绘 · 前面还有 '+(job.ahead||0)+' 单',drawing:'正在重绘'+which+'「'+job.cards[job.redraw].title+'」',done:which+'已重绘，另两张保持原样'})[job.stage]||which+'重绘未完成'
  el('#detail').textContent=job.error||'沿用上一版的取材与画风，原版可从「查看上一版」打开。'
 }
 el('#detail').textContent+='　提交时间 '""")
edit("job.stage==='error'?'重试生成':'重新生成'","'整组重新生成'")
edit("剩余图片可单独重试","其余图片未完成")
edit("location.hash=job.previous;location.reload()", "go(job.previous)")
edit("  if(card.status==='done'){\n   const row=", """  const canRedraw=!active()&&job.cards.every((t,k)=>k===i||t.status==='done')
  const redraw=node('button',card.status==='done'?'单独重绘':'重试这张','redraw')
  redraw.title='仅重绘第 '+(i+1)+' 张「'+card.title+'」，另存新版'
  redraw.onclick=()=>submit(true,i)
  if(single&&i===job.redraw){
   panel.classList.add('changed')
   body.querySelector('small').textContent+='　·　'+(card.status==='done'?'本版重绘':active()?'单独重绘':'重绘未完成')
  }
  if(card.status==='done'){
   const row=""")
edit("row.append(edit,get);body.append(row)\n  }","""row.append(edit);if(canRedraw)row.append(redraw);row.append(get);body.append(row)
  }else if(canRedraw){
   const row=node('div','','actions');row.append(redraw);body.append(row)
  }""")
edit("card.status==='failed'?card.error:", "job.stage==='error'?'本次绘制未完成':card.status==='failed'?card.error:")
(dst/'app.js').write_text(s)
with (dst/'style.css').open('a') as f:f.write("""
.card .actions{gap:6px}
.card .actions button{padding:9px 8px}
.card .actions .redraw{color:#913819;background:#fff6e6;border:1px solid #c89772}
.card .actions .redraw:hover{background:#8f371c;color:white}
.card.changed{outline:2px solid #b85c38;outline-offset:2px}
.variation,.changed .body small{color:#963f23}
.variation{font-size:13px}
#progress{scroll-margin-top:14px}
@media(max-width:410px){.card .actions button{font-size:12px;padding:10px 6px}}
""")


# Private per-card mailing fields and optional visual preferences.
s=(dst/'index.html').read_text()
edit(s[s.index('<label for="words">'):s.index('<p id="measure">')],Path('mail.html').read_text())
edit('</main>',Path('revise.html').read_text()+'</main>')
edit('寄语仅在浏览器内处理。','寄语和收件信息只在当前页面处理。')
edit('src="app.js"','src="app.js?v=mail1"')
edit('href="style.css"','href="style.css?v=mail1"')
(dst/'index.html').write_text(s)
s=(dst/'app.js').read_text()
edit('for(const y of [49,60,77])line(81,y,141,y)',"""for(const y of [47.5,55,62.5,78])line(81,y,141,y)
  drawMail(i,label)""")
edit("label('收件人',81,67","label('收件人',81,68")
edit(" el('#words').disabled=exporting",""" el('#mail').querySelectorAll('input,textarea,button').forEach(e=>e.disabled=exporting||pending)""")
edit(" product=j;reverse=b"," product=j;reverse=b;syncMail(j)")
edit("el('#measure').textContent+=' · 原图在当前版面约 '","el('#measure').textContent+=eff===null?' · 下载时使用高清原图。':' · 原图在当前版面约 '")
edit("el('#words').value=''","el('#words').value='';mailing.splice(0,3,emptyMail(),emptyMail(),emptyMail());syncMail(0);previousHint=''")
edit("async function submit(retry,redraw=null){","async function submit(retry,redraw=null,hint=''){")
edit(next(x for x in s.splitlines() if "if(!job||!confirm(" in x),"""  if(!job)return
  if(hint)payload.feedback=hint""")
edit("redraw.onclick=()=>submit(true,i)","redraw.onclick=()=>askRevision(i)")
edit("const saved=messages.slice()", "const saved=messages.slice(),addresses=mailing.slice()")
edit("saved.forEach((v,i)=>messages[i]=v)","""saved.forEach((v,i)=>messages[i]=v)
    mailing.splice(0,3,...addresses)
    previousHint=hint""")
edit("if(!messages.some(Boolean)||confirm('新版本会清空本页寄语，继续吗？'))","if(!hasNotes()||confirm('整组重新生成会清空本页寄语和收件信息，继续吗？'))")
edit("if(messages.some(Boolean)&&!confirm('本页寄语不会写入历史。确认离开吗？'))","if(hasNotes()&&!confirm('本页寄语和收件信息不会写入历史。确认离开吗？'))")
edit("if(!active()&&!exporting&&job)clearPrevious()", """if(!active()&&!exporting&&job){
  if(hasNotes()&&!confirm('更换地点或画风会清空本页寄语和收件信息，继续吗？')){
   el('input').value=job.input
   el('select').selectedIndex=Math.max(0,['Layered','Elegant','Luminous'].findIndex(t=>job.style.startsWith(t)))
   return
  }
  clearPrevious()
 }""")
edit(" if((all||j===0)&&targets.some", " if((all||j===0)&&!checkMail(targets))return\n if((all||j===0)&&targets.some")
edit(" const open=()=>{selected=i;el('#edit').hidden=false;preview();"," const open=(back=false)=>{selected=i;el('#edit').hidden=false;preview(0,back===true);")
edit("edit.onclick=open;","edit.onclick=()=>open(true);")
edit("'写寄语与套用'","'写寄语与地址'")
edit("el('#detail').textContent=job.error||'沿用上一版的取材与画风，原版可从「查看上一版」打开。'", """el('#detail').textContent=job.error||(job.guided?'按修改意见重绘，沿用上一版取材。':'沿用上一版的取材与画风。')+'原版可从「查看上一版」打开。'""")
edit("async function poll(token,run=generation){",Path('mail.js').read_text()+"\nasync function poll(token,run=generation){")
edit("if(exporting)return\n const all=", "if(exporting||pending)return\n const all=")
edit(" }catch(e){pending=false;notice(e.message);refresh()}", """ }catch(e){
  pending=false;notice(e.message);refresh()
  if(redraw!==null&&hint&&job){
   el('#reviseTitle').textContent='第 '+(redraw+1)+' 张 · '+job.cards[redraw].title
   el('#revise').querySelector('p').textContent=e.message
   el('#revise').showModal()
  }
 }""")
edit(" reviseIndex=i"," reviseIndex=i\n el('#revise').querySelector('p').textContent='只换这一张，另两张保留。结果另存为新版。'")
(dst/'app.js').write_text(s)
with (dst/'style.css').open('a') as f:f.write(Path('mail.css').read_text())


# Final product renderer and compact printing pipeline.
raw=(src/'print.js').read_text()
(dst/'print.js').write_text(Path('press.js').read_text()+raw[raw.index('async function zip('):raw.index('async function getPDF(')])
s=(dst/'index.html').read_text()
edit('<p id="measure">',Path('product-controls.html').read_text()+Path('studio.html').read_text()+'<p id="measure">')
edit('下载双面明信片 PDF</button>', '下载双面明信片 PDF</button><button id="knife" hidden>下载刀线 SVG</button><button id="transparent" hidden>下载透明图</button>')
edit('画面为艺术想象，保留 AI 标识。','插画、帆布袋及场景底图由 AI 生成。')
edit('src="print.js"','src="print.js?v=press2"')
edit('<section id="mail">','''<div id="lettering" class="setting" role="group" aria-label="明信片字体"><strong>字体</strong><button value="LongCang">手写</button><button value="MaShanZheng">毛笔</button><span id="typeStatus" role="status"></span></div><section id="mail">''')
edit('</footer>','<a href="fonts.html" target="_blank" rel="noopener">字体授权</a></footer>')
(dst/'index.html').write_text(s.replace('v=mail1','v=hand1'))
s=(dst/'app.js').read_text()
s=s[:s.index('const items=')]+s[s.index('let mode='):]
s=s[:s.index('function fitting(')]+Path('reverse.js').read_text()+'\n'+Path('products.js').read_text()+'\n'+Path('studio.js').read_text()+'\n'+s[s.index('function wrap('):]
edit(" el('#art').replaceChildren(draw(selected,j,false,b))"," syncControls(selected,j);updateArt(selected,j,b)")
edit("el('#selected').textContent=job.cards[selected].title+' · '+job.place","el('#selected').textContent=job.cards[selected].title")
edit("const [name,,w,h,d,mat]=items[j]","const [name,,w,h,d,mat]=spec(selected,j)")

s=s.replace("null:fitting(im,j).ppi","null:placement(im,selected,j).ppi").replace("ppi=fitting(im,j).ppi","ppi=placement(im,i,j).ppi")
edit("media.setAttribute('aria-label','打开'+card.title)", "media.setAttribute('aria-label','查看效果图 · '+card.title)")
edit("   edit.onclick=()=>open(true);","""   const see=node('button','看效果图 ↗','see')
   see.onclick=()=>open(false);body.prepend(see)
   edit.onclick=()=>open(true);""")
edit(" el('#pdf').disabled=exporting",""" document.querySelectorAll('#pdf,#knife,#studio button,#studio input,#transparent,#dieOptions button,#framing input,#centerCrop,#types button').forEach(e=>e.disabled=exporting||pending)""")
edit("el('#pdf').textContent='下载'+(j===0?'双面':'')+name+' PDF'","el('#pdf').textContent=['下载双面明信片 PDF','下载印花 PDF','下载印刷 PDF'][j]")
edit("const saved=messages.slice(),addresses=mailing.slice()", "const saved=messages.slice(),addresses=mailing.slice(),oldDies=choices.slice(),oldCrop=crops.slice()")
edit("previousHint=hint","previousHint=hint;choices.splice(0,3,...oldDies);crops.splice(0,3,...oldCrop)")
edit("job=null;last='';pics.length=0;", "choices.splice(0,3,...defaultDies);crops.splice(0,3,...defaultDies.map(centeredCrop));job=null;last='';pics.length=0;")
edit("function sheet(){",Path('product-controls.js').read_text()+'\nfunction sheet(){')
edit("items.forEach(([name,code,w,h,b,mat],j)=>{", "items.forEach((_,j)=>{\n  const [name,code,w,h,b,mat]=spec(i,j)")
edit("'画内标识'","'生成方式'")
edit("'Codex 内置图像生成工具 · 仅使用公开文字概述 · 本机字体排字'","'Codex 图像生成 · 公开文字取材 · 本机排字'+(j===1?' · 预览另用 AI 生成空白帆布袋，未印入稿件':'')")
edit("choices.splice(0,3,...defaultDies);", "titleInks.fill('#fff6da');choices.splice(0,3,...defaultDies);")
edit("oldCrop=crops.slice()", "oldCrop=crops.slice(),oldInks=titleInks.slice()")
edit("crops.splice(0,3,...oldCrop)", "crops.splice(0,3,...oldCrop);titleInks.splice(0,3,...oldInks)")
edit("el('#mail').hidden=j!==0","el('#mail').hidden=j!==0||!reverse")

s=s[:s.index('  await Promise.all(targets.map(async i=>{')]+"  await Promise.all(targets.map(originalImage))\n"+s[s.index('  const files=[]'):]
edit("type===0?await getPDF(i,messages[i]):await makePDF(job.place,i,type)","await printPDF(i,type)")
edit("   files.push(['素材来源.csv',sheet()]", """   for(const i of targets)files.push(['刀线/'+knifeName(i),knife(i)])
   files.push(['印刷说明.txt',new Blob(['按实际尺寸 100% 印刷。PDF 页面含出血，按 TrimBox 裁切。帆布袋仅印图案。冰箱贴对应 SVG 与 PDF 同尺寸，原点对齐，洋红线仅供切割。原图分辨率见素材来源表，请先打样。插画由 AI 生成。'])])
   files.push(['素材来源.csv',sheet()]""")
edit("['取材记录.json',new Blob([JSON.stringify(job,null,2)])]","['取材记录.json',new Blob([JSON.stringify({...job,titleInks,magnet:targets.map(i=>({shape:dies[choices[i]][0],crop:crops[i]}))},null,2)])]")
(dst/'app.js').write_text(s)
with (dst/'style.css').open('a') as f:f.write(Path('products.css').read_text())


# Per-postcard lettering, shared by the cover, message side and PDF.
s=(dst/'app.js').read_text()
edit("function drawReverse(",Path('type.js').read_text()+'\nfunction drawReverse(')
edit("reverse=b;syncMail(j)", "reverse=b;syncMail(j);syncType(selected,j)")
edit("if(!job.cards.length)return", "if(!job.cards.length)return\n prepareFaces([0,1,2]).catch(()=>{})")
edit("#studio button,#studio input", "#studio button,#studio input,#lettering button")
edit("titleInks.fill('#fff6da');", "typeChoices.fill('LongCang');titleInks.fill('#fff6da');")
edit("oldInks=titleInks.slice()", "oldInks=titleInks.slice(),oldTypes=typeChoices.slice()")
edit("titleInks.splice(0,3,...oldInks)", "titleInks.splice(0,3,...oldInks);typeChoices.splice(0,3,...oldTypes)")
edit("await Promise.all(targets.map(originalImage))","await Promise.all([...targets.map(originalImage),all||j===0?prepareFaces(targets):null])")
edit("  await originalImage(i)", "  await Promise.all([originalImage(i),j===0?useFace(typeface(i)):null])")
edit("...job,titleInks,magnet","...job,titleInks,typeChoices,magnet")
edit("公开文字取材 · 本机排字'+(j===1?", "公开文字取材 · 本机排字'+(j===0?' · '+typeface(i)+' (SIL OFL 1.1)':'')+(j===1?")
(dst/'app.js').write_text(s)


s=(dst/'index.html').read_text()
edit('<section id="edit"',Path('custom.html').read_text()+'<section id="edit"')
edit('<section id="studio">',Path('bag.html').read_text()+'<section id="studio">')
edit('rows="2" maxlength="48"','rows="2" maxlength="48"')
edit('省市区、街道、门牌号，最多 48 字','地址分两行，每行最多 24 字')
(dst/'index.html').write_text(s.replace('v=hand1','v=custom1').replace('v=press2','v=custom1'))
s=(dst/'app.js').read_text()
edit("function drawReverse(",Path('custom.js').read_text()+'\nfunction drawReverse(')
edit("if(!job.cards.length)return","gallery();if(!job.cards.length)return")
edit("typeChoices.fill('LongCang')","bagState.fill(null);typeChoices.fill('LongCang')")
edit("oldTypes=typeChoices.slice()","oldTypes=typeChoices.slice(),oldBags=bagState.slice()")
edit("typeChoices.splice(0,3,...oldTypes)","typeChoices.splice(0,3,...oldTypes);bagState.splice(0,3,...oldBags)")
edit("syncControls(selected,j);","renderBag(selected,j);syncControls(selected,j);")
edit(" el('#pack').disabled=", """ el('#bagEditor').inert=exporting||pending
 el('#production').disabled=exporting||pending
 el('#pack').disabled=""")
edit("function draw(i,j,print=false,back=false){","function draw(i,j,print=false,back=false){\n if(j===1)return bagCanvas(i,print)")
edit("g.drawImage(photo,286,694,528,352,286,694,528,352)\n g.globalCompositeOperation='multiply'\n g.drawImage(draw(i,1),286,694,528,352)", """const pattern=bagCanvas(i)
 const layer=pattern.getContext('2d')
 layer.globalCompositeOperation='source-atop'
 layer.globalAlpha=.16
 layer.drawImage(photo,286,694,528,352,0,0,pattern.width,pattern.height)
 g.drawImage(pattern,286,694,528,352)""")
edit("await Promise.all([originalImage(i),j===0?useFace(typeface(i)):null])","await loadDesign(dependencies(i,j))")
edit("await Promise.all([...targets.map(originalImage),all||j===0?prepareFaces(targets):null])","await loadDesign(all?targets:dependencies(index,j))")
edit("for(const i of targets)files.push(['刀线/'+knifeName(i),knife(i)])","for(const i of targets)files.push(...await cutFiles(i,2),...await cutFiles(i,1))")
edit("帆布袋仅印图案。","帆布袋请使用透明印花图，组合图层及对应原图见排版目录。")
edit("if(!/[\\p{L}\\p{N}]/u.test(m.address)||m.address.length>48)", "if(addressLines(m.address).length>2)return ['address','地址最多两行，每行 24 字。']\n if(!/[\\p{L}\\p{N}]/u.test(m.address)||m.address.length>48)")
s=s[:s.index("function drawMail(")]+r"""function addressLines(value){
 return value.trim().split(/\r?\n/).flatMap(v=>Array.from(v.trim()).join('').match(/.{1,24}/gu)||[''])
}
function drawMail(i,label,override){
 const m=override||mailing[i]
 if(/^[0-9]{6}$/.test(m.postcode))Array.from(m.postcode).forEach((s,k)=>label(s,83.6+k*6.35,16.25,4.5,4.2,'#283e45','center',1))
 addressLines(m.address).slice(0,2).forEach((v,n)=>label(v,81,48+n*12,3.85,60,'#283e45','left',2))
 label(m.recipient.trim(),81,83,4.5,60,'#283e45','left',2)
}
"""+s[s.index('mailFields.forEach(k=>{'):]
edit("[47,56,65,85]","[50,62,85]")
edit("if(job&&!el('#edit').hidden&&product===0&&typeface(selected)===name){","if(job&&!el('#edit').hidden&&product===1)updateArt(selected,1,false)\n  if(job&&!el('#edit').hidden&&product===0&&typeface(selected)===name){")
(dst/'app.js').write_text(s)
with (dst/'style.css').open('a') as f:f.write(Path('custom.css').read_text())


s=(dst/'index.html').read_text()
edit('<button id="openLibrary">','<button id="openFree">自由定制</button> <button id="openLibrary">')
edit('</main>',Path('free.html').read_text()+'</main>')
(dst/'index.html').write_text(s.replace('v=custom1','v=one1').replace('>自由定制</button>','>文创定制</button>'))
s=(dst/'app.js').read_text()
edit('function knife(i){','function knife(i,shapeIndex=choices[i]){')
edit('const [name,w,h,d]=dies[choices[i]],b=', 'const [name,w,h,d]=dies[shapeIndex],b=')
edit('function cloth(i,photo){','function cloth(i,photo,customArt){')
edit('const pattern=bagCanvas(i)','const pattern=customArt||bagCanvas(i)')
edit('async function sceneCanvas(i,j,back){','async function sceneCanvas(i,j,back,customArt,shapeIndex=choices[i]){')
edit('const art=j===1?cloth(i,photo):draw(i,j,false,back)','const art=j===1?cloth(i,photo,customArt):customArt||draw(i,j,false,back)')
edit('const shape=new Path2D(dies[choices[i]][3])','const shape=new Path2D(dies[shapeIndex][3])')
s=s.replace('g.scale(w/spec(i,2)[2],h/spec(i,2)[3])','g.scale(w/dies[shapeIndex][1],h/dies[shapeIndex][2])')
(dst/'app.js').write_text(s+'\n'+Path('free.js').read_text())
s=(dst/'print.js').read_text()
edit('async function printPDF(i,j){','async function printPDF(i,j,custom){')
edit('const [,,w,h,b]=spec(i,j),W=', 'const [,,w,h,b]=custom?[0,0,custom.w,custom.h,custom.b]:spec(i,j),W=')
edit('const img=draw(i,j,true,side===1),x=', 'const img=(side?custom?.back:custom?.canvas)||draw(i,j,true,side===1),x=')
(dst/'print.js').write_text(s)
with (dst/'style.css').open('a') as f:f.write(Path('free.css').read_text())


# Route every product to the same studio. The batch renderer still binds its hidden controls.
s=(dst/'index.html').read_text()
a=s.index('<section id="custom">')
b=s.index('<details><summary>查看搜索',a)
s=s[:a]+'<div hidden inert id="batchControls">'+s[s.index('<section id="edit"',a):b]+'</div>'+s[b:]
(dst/'index.html').write_text(s)
s=(dst/'app.js').read_text()
s=s[:s.index('function gallery(){')]+s[s.index('function renderBag(i,j)'):]
s=s.replace("gallery();if(!job.cards.length)return","if(!job.cards.length)return")
s=s.replace(" el('#reuseDesign').hidden=reverse","")
a=s.index("  const open=(back=false)=>")
s=s[:a]+"  const open=()=>window.openDesign(i)\n"+s[s.index("   if(card.status",a) if "   if(card.status" in s[a:a+250] else s.index("  if(card.status",a):]
s=s.replace("'查看效果图 · '+card.title","'文创定制 · '+card.title")
a=s.index("   const row=node('div','','actions'),edit=node('button','写寄语与地址')")
b=s.index("  }else if(canRedraw){",a)
s=s[:a]+"""   const row=node('div','','actions'),edit=node('button','文创定制')
   edit.onclick=open;row.append(edit);if(canRedraw)row.append(redraw);body.append(row)
"""+s[b:]
(dst/'app.js').write_text(s)
with (dst/'style.css').open('a') as f:f.write(Path('one.css').read_text())


s=(dst/'index.html').read_text().replace("下载全部印刷稿 ZIP","原版整组 ZIP").replace("one1","die1")
(dst/'index.html').write_text(s)


