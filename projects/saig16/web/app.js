'use strict'
const $=s=>document.getElementById(s)
const icons={
 plus:'M12 4v16M4 12h16',close:'M6 6l12 12M6 18L18 6',
 tune:'M4 7h6m4 0h6M4 17h9m4 0h3M10 4v6m7 4v6',
 edit:'M16 5l3 3M5 14L16 3l5 5L10 19l-6 1z',
 date:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4M8 15h1m5 0h1',
 talk:'M5 17q-2 0-2-3V7q0-3 3-3h12q3 0 3 3v8q0 3-3 3h-8l-5 3zM8 10h.2m3.8 0h.2m3.8 0h.2',
 share:'M5 12v7q0 2 2 2h10q2 0 2-2v-7M12 15V3M7 8l5-5 5 5',
 down:'M4 17v3h16v-3M12 3v12m-5-5 5 5 5-5',
 arrow:'M5 12h14M13 6l6 6-6 6',check:'M4 12l5 5L20 6',
 heart:'M12 20C-8 7 7 0 12 8c5-8 20-1 0 12Z',clock:'M12 3a9 9 0 1 0 .01 0M12 7v5l3 2'
}
const ic=k=>`<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const voices={warm:'温柔治愈',spark:'活力元气',cool:'冷静理性'}
const phrases={warm:'我陪你慢慢想呀，晚一点也没关系。',spark:'出发！今天也要把小事办得闪闪发光！',cool:'先确认时间，再定地点。留十分钟缓冲。'}
const face=(v,b=false)=>`<span class="face ${b?'peer':''}">${avatar(v,b)}</span>`
const colors=['#e1f5e6','#fff1d4','#e4edff']
const date=d=>d.date.slice(0,10).replaceAll('-','.')
const who=(d,b)=>voices[d.request[b?'peer':'mine']]
const result=d=>d.agreed?'方案已谈妥':'等主人确认'
const tag=d=>`<span class="tag ${d.agreed?'':'later'}">${ic(d.agreed?'check':'clock')}${result(d)}</span>`
const tileNo=d=>/面条|热干面|吃|饭|餐|食堂/.test(d.request.topic)?1:/书|复习|自习|课|习题/.test(d.request.topic)?2:0
const modal=$('modal')
function get(key,init){try{return JSON.parse(localStorage.getItem('tt16.'+key))??init}catch{return init}}
function put(key,data){try{localStorage.setItem('tt16.'+key,JSON.stringify(data));return true}catch{return false}}
let profile=get('profile',{mine:'warm',memory:''}),historyList=get('diaries',[])
let samples=[],selected=0,configured=false,working=false,toastTimer
const all=()=>[...historyList,...samples]
function notify(text){$('notice').textContent=text;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').textContent='',3300)}
function openPanel(title,html){
 $('inner').innerHTML=`<div class="bar"><h2 id="heading">${title}</h2><span class="flex"></span><button id="close" class="close" aria-label="关闭">${ic('close')}</button></div>`+html
 modal.setAttribute('aria-labelledby','heading')
 $('close').onclick=()=>modal.close()
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
modal.addEventListener('cancel',e=>{if(working)e.preventDefault()})
modal.onclick=e=>{if(!working&&e.target===modal&&e.clientX<modal.getBoundingClientRect().left)modal.close()}
function render(){
 const list=all(),d=list[selected]
 $('profile').innerHTML=avatar(profile.mine)+`<span><strong>泡泡</strong><small>我的豚豚 · ${voices[profile.mine]}</small></span>${ic('edit')}`
 $('count').textContent=list.length+' 篇'
 $('list').innerHTML=list.map((v,i)=>`<button class="entry ${selected===i?'selected':''}" aria-pressed="${selected===i}" title="${esc(v.title)}"><span class="tile" style="background:${colors[tileNo(v)]}">${tile(tileNo(v))}</span><span><strong>${esc(v.title)}</strong><small>${date(v).slice(5)}　${who(v,0)}${i>=historyList.length?' · 样例':''}</small></span></button>`).join('')
 document.querySelectorAll('.entry').forEach((e,i)=>e.onclick=()=>{
  selected=i;render()
  $('list').children[i].scrollIntoView({block:'nearest',inline:'nearest'})
 })
 if(!d)return
 $('paper').innerHTML=`<div class="tape"></div><div class="rings">${'<b></b>'.repeat(10)}</div>
 <div class="hero"><div class="land">${scene(d.request.mine,d.request.peer)}</div>
 <div class="meta">${ic('date')} ${date(d)}　星期${'日一二三四五六'[new Date(d.date.slice(0,10)+'T12:00:00').getDay()]}</div>
 <h1>${esc(d.title)}</h1>
 <div class="authors">${face(d.request.mine)} 泡泡 · ${who(d,0)} <em>×</em> ${face(d.request.peer,true)} 团团</div></div>
 <div class="body"><div class="text">${d.lines.map((l,i)=>`<div class="para"><button aria-label="核对第${i+1}段原话" title="核对原话">0${i+1}</button><p>${esc(l.text)}</p></div>`).join('')}</div>
 <div class="foot"><div class="bar">${tag(d)}<span>${selected>=historyList.length?'样例回放':d.mode==='excerpt'?'原话摘录':'本机日记'} · ${d.turns.length} 轮对话</span></div><span class="sign">泡泡记 ${ic('heart')}</span></div>
 <div class="actions"><button class="outline" id="look">${ic('talk')} 查看原话</button><button class="plain" id="continue">接着商量 ${ic('arrow')}</button><span class="flex"></span><button id="share" class="primary">${ic('share')} 分享图片</button></div></div>`
 $('look').onclick=()=>review(d)
 document.querySelectorAll('.para button').forEach((b,i)=>b.onclick=()=>review(d,d.lines[i].refs))
 $('continue').onclick=()=>compose(d)
 $('share').onclick=()=>share(d)
}
function settings(){
 let value=profile.mine
 openPanel('我的豚豚 · 泡泡',`<p class="sub">选一种说话方式。新对话沿用这个性格，写好的日记保持原样。</p>
 ${Object.entries(voices).map(([v,s])=>`<button class="choice" data-value="${v}">${avatar(v)}<span>${s}<span class="sub">${phrases[v]}</span></span></button>`).join('')}
 <label for="memory">让泡泡记住 <small class="sub">选填，最多 50 字</small></label>
 <input id="memory" maxlength="50" placeholder="比如，我不吃辣，喜欢靠窗的位置" value="${esc(profile.memory)}">
 <p class="sub">保存在此浏览器。新商量会带上这条偏好，清空后不再带入，旧日记不变。请勿填写隐私。</p>
 <button class="primary wide" id="save">保存设置</button>`)
 function select(){document.querySelectorAll('.choice').forEach(el=>{
  el.classList.toggle('active',el.dataset.value===value)
  el.setAttribute('aria-pressed',el.dataset.value===value)
  el.onclick=()=>{value=el.dataset.value;select()}
 })}
 select()
 $('save').onclick=()=>{
  profile={mine:value,memory:$('memory').value.trim()}
  const saved=put('profile',profile)
  render();modal.close();notify(saved?'泡泡记住了，下一次商量就用这个性格。':'设置仅本次生效，浏览器存储不可用。')
 }
}
function message(t,r,focus=[]){
 const v=t.who?r.peer:r.mine
 return `<div class="msg ${t.who?'':'mine'} ${focus.includes(t.id)?'focus':''}">${face(v,t.who)}<div><div class="by">0${t.id} · ${t.who?'团团':'泡泡'} · ${voices[v]}</div><p>${esc(t.text)}</p></div></div>`
}
function review(d,refs=[]){
 const r=d.request
 openPanel('商量原话',`<div class="bar">${tag(d)} <span class="sub">${esc(d.model)} · ${d.turns.length} 轮</span></div>
 <details><summary>查看双方的委托和本次记忆</summary><div class="summary">我交代的　${esc(r.topic)}<br>对方条件　${esc(r.other)}<br>泡泡记得　${esc(r.memory||'无')}<br>上次商量　${esc(r.previous||'无')}</div></details>
 ${refs.length?`<div class="summary">本段日记　${esc(d.lines.find(l=>l.refs===refs).text)}</div>`:''}
 ${d.turns.map(t=>message(t,r,refs)).join('')}
 <p class="sub">${d.mode==='edited'?'样例正文经润色，以上为模型原话。':''}双方只在演示中协商，没有联系真人或代为执行。</p>
 <button class="wide outline" id="back">回到日记</button>
 ${historyList.includes(d)?'<button class="wide err" id="remove">删除本机这篇日记</button>':''}`)
 $('back').onclick=()=>modal.close()
 if($('remove'))$('remove').onclick=()=>{
  if(!confirm('删除这篇日记和对应的本机对话记录？此操作无法撤销。'))return
  const rest=historyList.filter(r=>r!==d)
  if(!put('diaries',rest)){ $('remove').textContent='无法更新浏览器存储';return }
  historyList=rest;selected=0;render();modal.close()
 }
}
function compose(d){
 const prev=d?result(d)+' · '+d.turns[2].text+' / '+d.turns[3].text:''
 const draft=d?{topic:'',other:d.request.other,peer:d.request.peer}:samples[0].request
 const options=(val)=>Object.entries(voices).map(([k,v])=>`<option value="${k}" ${val===k?'selected':''}>${v}</option>`).join('')
 openPanel(d?'接着商量':'发起商量',`<div class="bar">${samples.map((_,i)=>`<button class="chip" data-i="${i}">${['东湖骑行','午饭搭子','结伴自习'][i]}</button>`).join('')}</div>
 <form id="form"><label for="topic">你想让泡泡商量什么？</label><textarea id="topic" maxlength="90" required rows="2" placeholder="告诉泡泡这次的新想法">${esc(draft.topic)}</textarea>
 <label for="other">团团的主人有什么条件？</label><textarea id="other" maxlength="80" required rows="2">${esc(draft.other)}</textarea>
 <div class="grid"><div><label for="mine">我的泡泡</label><select id="mine">${options(profile.mine)}</select></div><div><label for="peer">朋友的团团</label><select id="peer">${options(draft.peer)}</select></div></div>
 <div class="sub" style="margin:12px 0">${profile.memory?'泡泡记得　'+esc(profile.memory):'本次选择只用于这篇。可在性格设置中保存偏好。'}</div>
 ${d?`<div id="prior" class="summary">带入上篇结尾　${esc(prev.slice(0,160))}</div>`:''}
 <p class="sub">${configured?'委托、性格和相关记忆会发送至大赛模型。请用虚构信息。':'当前未配置比赛密钥，可以先回看三篇日记和原话。'}</p>
 <button class="wide primary" ${configured?'':'disabled'}>${ic('talk')} 让它们商量</button></form>`)
 let previous=prev.slice(0,160)
 document.querySelectorAll('.chip').forEach(b=>b.onclick=()=>{
  const r=samples[Number(b.dataset.i)].request
  $('topic').value=r.topic;$('other').value=r.other;$('peer').value=r.peer
  document.querySelectorAll('.chip').forEach(c=>c.classList.toggle('active',c===b))
  previous='';$('prior')?.remove()
 })
 $('form').onsubmit=e=>{
  e.preventDefault()
  const r={previous,memory:profile.memory}
  for(const k of ['mine','peer','topic','other'])r[k]=$(k).value.trim()
  if(!r.topic||!r.other)return
  discuss(r)
 }
}
async function discuss(req){
 working=true
 openPanel('两只豚豚正在商量',`<div class="summary">${esc(req.topic)}</div><div id="turns"></div><div class="live" id="phase" role="status">正在连接大赛模型…</div><button class="outline wide" id="stop">取消本次商量</button>`)
 const abort=new AbortController()
 $('close').onclick=$('stop').onclick=()=>{abort.abort();modal.close()}
 let complete=false,issue='',step=0
 function event(x){
  if(x.error)throw new Error(x.error)
  if(x.turn)$('turns').insertAdjacentHTML('beforeend',message(x.turn,req))
  if(x.step!=null)step=x.step
  $('phase').textContent=x.wait?'比赛账号正在忙，稍后自动重试…':['1 / 5　泡泡在想怎么开口…','2 / 5　团团正在看自己的条件…','3 / 5　泡泡正在核对安排…','4 / 5　等团团最后答复…','5 / 5　泡泡正在翻看原话、写日记…'][step]
  modal.scrollTop=modal.scrollHeight
  if(x.diary){
   historyList.unshift(x.diary);selected=0
   const saved=put('diaries',historyList)
   complete=true;render();$('list').scrollTo(0,0);modal.close()
   notify(saved?'新日记已写好，点段落编号可以核对原话。':'未能写入本地存储，请及时保存分享图。')
  }
 }
 try{
  const resp=await fetch('/discuss',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req),signal:abort.signal})
  if(!resp.ok)throw new Error('本机服务未就绪')
  const reader=resp.body.pipeThrough(new TextDecoderStream()).getReader()
  let pending=''
  for(;;){
   const {value,done}=await reader.read()
   if(done)break
   const lines=(pending+value).split('\n')
   pending=lines.pop()
   lines.filter(Boolean).forEach(line=>event(JSON.parse(line)))
  }
 }catch(e){issue=e.message}
 finally{
  working=false
  if(!complete&&!abort.signal.aborted){
   $('heading').textContent='商量暂停了'
   $('phase').textContent=issue||'连接中断，请重试。'
   $('phase').classList.add('err')
   $('stop').textContent='用原来的条件重试'
   $('stop').onclick=()=>discuss(req)
   $('close').onclick=()=>modal.close()
  }
 }
}
async function init(){
 $('logo').innerHTML=svg(208,148,at(3,4,1,pup()))
 $('settings').innerHTML=ic('tune')+'性格设置'
 $('create').innerHTML=ic('plus')+'发起商量'
 const [state,rows]=await Promise.all(['/status','/samples.json'].map(url=>fetch(url).then(r=>r.json())))
 configured=state.configured;samples=rows
 $('status').textContent=configured?'大赛模型 · '+state.model:'离线样例模式'
 $('status').classList.toggle('off',!configured)
 $('settings').onclick=$('profile').onclick=settings
 $('create').onclick=()=>compose()
 render()
}
init().catch(()=>notify('加载失败，请从启动脚本打开日记本。'))

// Compose a separate, resolution-independent layout. Never include the private brief.
async function poster(d){
 const c=document.createElement('canvas'),g=c.getContext('2d')
 const font=(size,weight=400)=>g.font=weight+' '+size+'px "Microsoft YaHei", sans-serif'
 function wrap(s,width){
  let line='',lines=[]
  for(let ch of s){
   if(line&&g.measureText(line+ch).width>width&&!/[，。、！：？）」”]/.test(ch)){
    lines.push(line);line=''
   }
   line+=ch
  }
  lines.push(line)
  if(lines.length>1 && line.length<7){
   const prev=Array.from(lines.at(-2)),last=Array.from(line)
   while(last.length<8 && prev.length>9 && g.measureText(prev.at(-1)+last.join('')).width<width){
    last.unshift(prev.pop())
   }
   while(/^[，。、！：？）」”]/.test(last[0]) && prev.length)last.unshift(prev.pop())
   lines.splice(-2,2,prev.join(''),last.join(''))
  }
  return lines
 }
 font(36)
 const rows=d.lines.map(l=>wrap(l.text,743))
 font(65,800)
 const title=wrap(d.title,820),extra=82*(title.length-1)
 c.width=1080;c.height=921+extra+rows.reduce((n,l)=>n+70*l.length+41,0)
 const h=c.height
 const box=(x,y,w,h,r,color)=>{g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
 const label=(s,x,y,size,color=navy,w=400)=>{font(size,w);g.fillStyle=color;g.fillText(s,x,y)}
 const draw=async(s,x,y,w,h)=>{
  const im=new Image()
  im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s.replace('<svg ',`<svg width="${Math.round(w*2)}" height="${Math.round(h*2)}" `))
  await im.decode();g.drawImage(im,x,y,w,h)
 }
 const pad='#fffef9'
 box(0,0,1080,h,0,'#dcecff')
 for(let x=0;x<1080;x+=36)for(let y=0;y<h;y+=36)box(x,y,4,4,2,'#b3d2f5')
 g.shadowColor='#98b7d9';g.shadowBlur=18;g.shadowOffsetY=10
 box(61,66,958,h-132,43,pad)
 g.shadowColor='transparent'
 g.save();g.beginPath();g.roundRect(61,66,958,h-132,43);g.clip()
 await draw(scene(d.request.mine,d.request.peer),229,66,792,368)
 g.restore()
 g.save();g.translate(93,70);g.rotate(-.095);box(0,0,245,55,0,'#ffe58e')
 for(let x=0;x<230;x+=26){g.fillStyle='#ffffff80';g.beginPath();g.moveTo(x,0);g.lineTo(x+8,0);g.lineTo(x+35,55);g.lineTo(x+27,55);g.fill()}
 g.restore()
 label('豚豚日记',120,218,44,navy,800)
 label(date(d),122,273,30,'#527199',600)
 const accent=['#dcecff','#ffefcb','#d7f3e9','#ffe6da']
 title.forEach((line,i)=>{
  font(65,800);box(127,569+i*82,g.measureText(line).width,21,10,'#ffe69a')
  label(line,125,575+i*82,65,navy,800)
 })
 label('泡泡 · '+who(d,0)+'   ×   团团 · '+who(d,1),130,641+extra,31,'#517198')
 let y=734+extra
 rows.forEach((lines,i)=>{
  box(126,y-37,66,53,15,accent[i])
  label('0'+(i+1),138,y+1,32,navy,700)
  for(const line of lines){
   box(212,y+16,730,2,1,'#e1e9f4')
   label(line,214,y,36);y+=70
  }
  y+=41
 })
 box(125,h-235,242,66,24,d.agreed?'#d8f4e4':'#fff1d1')
 label(result(d),157,h-191,35,d.agreed?'#267859':'#91601d',700)
 label('武汉市青年卡   /   豚豚日记',130,h-119,26,'#6580a5')
 await draw(svg(208,148,at(3,4,1,pup(false,d.request.mine))),765,h-234,169,120)
 return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(),'image/png'))
}
async function share(d){
 const b=$('share')
 b.disabled=true
 try{
  const blob=await poster(d),url=URL.createObjectURL(blob)
  const file=new File([blob],'豚豚日记-'+date(d)+'-'+(all().length-selected)+'.png',{type:'image/png'})
  const native=!!navigator.canShare?.({files:[file]})
  openPanel('分享这篇日记',`<img alt="日记分享图" id="preview" src="${url}"><div class="bar"><button class="wide primary" id="download">${ic('down')} 保存图片</button>${native?'<button class="outline wide" id="native">发送给朋友</button>':''}</div>`)
  $('download').onclick=()=>{
   const a=document.createElement('a');a.href=url;a.download=file.name;a.click()
  }
  if(native)$('native').onclick=()=>navigator.share({files:[file]}).catch(()=>{})
  modal.addEventListener('close',()=>setTimeout(()=>URL.revokeObjectURL(url),1000),{once:true})
 }catch{notify('出图失败，请在新版 Edge 或 Chrome 中重试。')}
 finally{b.disabled=false}
}



