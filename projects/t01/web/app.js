'use strict'
const $=id=>document.getElementById(id)
const esc=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]))
const serial=id=>'J'+String(id).padStart(4,'0')
const compact=()=>matchMedia('(max-width: 960px)').matches
let cfg, events=[], selected=null, pane='queue', view='board', lastRecords='ledger', serverTime=''
let operator=localStorage.getItem('deskRole')||'值班员 A', token=sessionStorage.getItem('deskKey')||''
let syncCount=0, tokenState='', pendingSync=false, updating=false, connected=false
let connectedAt=0, timer, toastTimer, databaseTime, reportVersion=0, activeReport
const pictures=new Map()
const scrollArea=$('rows')
const chosen=()=>events.find(e=>e.id===selected)
const metrics=['all','pending','confirmed','resolved','false']
const metricNames=['全部提示','待人工复核','已确认','已处置','误报']
const filterKeys=['status','camera','source','channel','priority']
const filterValue=()=>Object.fromEntries(filterKeys.map(k=>[k,$(k+'Filter').value]))
const relay=window.BroadcastChannel?new BroadcastChannel('jiang-an-changes'):null
if(relay)relay.onmessage=()=>sync()
const isOpen=e=>['pending','confirmed'].includes(e.status)
const rank=e=>e.urgent&&isOpen(e)?(e.status==='pending'?2:1):0
const nextStep={pending:'待人工复核，先核对画面与来源。',confirmed:'已确认，待处置。完成后请登记结果。',resolved:'已处置，结果已登记，已移出待交接。',false:'已标记误报，原因已留存。'}
function filtered(){
  const f=filterValue()
  return events.filter(e=>(!f.status||e.status===f.status)&&(!f.camera||e.camera===f.camera)&&(!f.source||e.source===f.source)
    &&(!f.channel||e.channel===f.channel)&&(!f.priority||e.urgent===(f.priority==='important'))).sort((a,b)=>rank(b)-rank(a))
}
function opts(items,first){
  return (first?`<option value="">${first}</option>`:'')+Object.entries(items).map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join('')
}
function topicNames(){return Object.fromEntries(Object.entries(cfg.topics).map(([k,v])=>[k,'#'+k+' '+v[0]]))}
function badge(status){
  return `<span class="badge ${status}"><b class="dot"></b>${cfg.states[status]}</span>`
}
function tip(message){
  clearTimeout(toastTimer)
  $('toast').textContent=message
  $('toast').hidden=false
  toastTimer=setTimeout(()=>$('toast').hidden=true,3200)
}
function popup(title,body,cls=''){
  $('modalReminder').hidden=true
  $('modalTitle').textContent=title
  $('modalBody').innerHTML=body
  $('modal').className=cls
  $('close').hidden=cls==='locked'
  if(!$('modal').open) $('modal').showModal()
  $('modalBody').scrollTop=0
}
function closeModal(){ $('modal').close() }
async function api(url,body,blob=false){
  let response
  try{
    response=await fetch(url,{cache:'no-store',headers:{'X-Desk-Token':token,'Content-Type':'application/json'},
      method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)})
  } catch{
    throw Error('本机连接中断，请检查启动窗口')
  }
  if(!response.ok){
    const msg=await response.json().catch(()=>({}))
    throw Object.assign(Error(msg.error||'操作失败，请重试'),{code:response.status})
  }
  if(body)relay?.postMessage('changed')
  return blob?response.blob():response.json()
}
function online(ok){
  connected=ok
  $('offline').hidden=ok
  $('sync').classList.toggle('lost',!ok)
  $('syncText').textContent=!ok?'连接中断':cfg.phone?'局域网演练':'本机演练'
  $('add').disabled=!ok
  $('platforms').disabled=!ok
  for(const btn of $('actions').querySelectorAll('[data-op]'))btn.disabled=!ok||btn.hasAttribute('data-locked')
}
function updateClock(){
  if(!databaseTime)return
  const now=new Date(databaseTime+Date.now()-connectedAt).toISOString()
  $('clock').textContent=now.slice(11,19)
  $('clock').title=now.slice(0,10)+' 东八区'
}
function pinPrompt(){
  popup('连接江岸值守台',`<form id="pair"><p>输入电脑“手机联动”启动窗口中对应网址的八位连接码。仅在可信局域网演练。</p>
    <label>本次连接码<input id="pin" autocomplete="off" inputmode="numeric" pattern="[0-9]{8}" minlength="8" maxlength="8" required></label>
    <p role="alert" class="error" id="pairError"></p><button class="primary wide">连接看板</button></form>`,'locked')
  $('pair').onsubmit=async ev=>{
    ev.preventDefault()
    try{
      cfg=await api('/api/pair',{pin:$('pin').value})
      token=cfg.token;sessionStorage.setItem('deskKey',token)
      closeModal();await connect()
    }catch(e){$('pairError').textContent=e.message}
  }
}
async function connect(){
  try{
    cfg=await api('/api/session')
    token=cfg.token
    if(cfg.phone)sessionStorage.setItem('deskKey',token)
    if(!cfg.operators.includes(operator))operator=cfg.operators[0]
    $('actorName').textContent=operator
    $('pairDesk').hidden=cfg.phone
    if(cfg.links.length){
      $('pairDesk').title='手机扫码联动'
      $('pairDesk').setAttribute('aria-label','手机扫码联动')
      $('pairDesk').classList.add('available')
    }
    $('statusFilter').innerHTML=opts(cfg.states,'全部状态')
    $('cameraFilter').innerHTML=opts(cfg.cameras,'全部点位')
    $('sourceFilter').innerHTML=opts(topicNames(),'全部类型')
    $('channelFilter').innerHTML=opts(cfg.channels,'全部平台')
    $('actionFilter').innerHTML=opts(cfg.actions,'全部操作')
    $('personFilter').innerHTML=opts(Object.fromEntries([...cfg.operators,'演练器',...Object.values(cfg.channels).slice(1)].map(v=>[v,v])),'全部席位')
    tokenState=''
    await sync(true)
    clearInterval(timer)
    timer=setInterval(()=>sync(),1200)
  }catch(error){
    if(error.code===401)return pinPrompt()
    online(false)
    tip(error.message)
  }
}
async function sync(force=false){
  if(!cfg||(!force&&(pendingSync||updating)))return
  const sequence=++syncCount
  pendingSync=true
  try{
    const data=await api('/api/board')
    if(sequence!==syncCount)return
    const dayChanged=serverTime.slice(0,10)!==data.now.slice(0,10)
    const version=[data.events.length, data.events.reduce((s,e)=>s+e.revision,0),data.special.until].join('/')
    const refresh=force||version!==tokenState||!connected||dayChanged
    serverTime=data.now
    connectedAt=Date.now()
    databaseTime=Date.parse(data.now+'Z')
    updateClock()
    if(!$('date').value||dayChanged&&!$('date').dataset.changed)$('date').value=data.now.slice(0,10)
    cfg.special=data.special
    online(true)
    if(refresh){
      tokenState=version
      events=data.events
      reminders()
      render()
    }
  }catch(e){
    if(sequence!==syncCount)return
    online(false)
    if(e.code===403){
      clearInterval(timer);token='';sessionStorage.removeItem('deskKey')
      if(cfg.phone)pinPrompt()
      else tip('服务已重启，请刷新页面')
    }else if(force)tip(e.message)
  }finally{if(sequence===syncCount)pendingSync=false}
}
let chime, soundEnabled=false, lastPending=new Set()
function beep(){
  if(!soundEnabled||chime?.state!=='running')return
  for(const [i,hz] of [659,880].entries()){
    const tone=chime.createOscillator(), gain=chime.createGain(), start=chime.currentTime+i*.16
    tone.frequency.value=hz
    gain.gain.setValueAtTime(.001,start)
    gain.gain.exponentialRampToValueAtTime(.11,start+.02)
    gain.gain.exponentialRampToValueAtTime(.001,start+.24)
    tone.connect(gain).connect(chime.destination);tone.start(start);tone.stop(start+.25)
  }
}
function soundButton(){
  const b=$('chime')
  const label=()=>{b.textContent=soundEnabled?'提示音已开 · 关闭':'开启提示音并试听';b.setAttribute('aria-pressed',soundEnabled)}
  label()
  b.onclick=async()=>{
    if(soundEnabled)soundEnabled=false
    else try{
      chime??=new AudioContext()
      await chime.resume()
      soundEnabled=chime.state==='running'
      beep()
    }catch{b.textContent='此浏览器无法播放，保留视觉提醒';return}
    label()
  }
}
const soundControl='<button type="button" class="light" id="chime"></button><p class="subtle">本页开启后，新增或重新复核的重要提示响一次。刷新后需重新开启。</p>'
const priorityItems=()=>events.filter(e=>rank(e)).sort((a,b)=>rank(b)-rank(a))
function reminders(){
  const open=priorityItems(), pending=open.filter(e=>e.status==='pending')
  const keys=pending.map(e=>e.logs.filter(r=>r.action==='create'||r.action==='reopen').at(-1).seq)
  if(keys.some(k=>!lastPending.has(k)))beep()
  lastPending=new Set(keys)
  $('priority').hidden=!open.length
  $('modalReminder').hidden=!pending.length||!$('modal').open
  $('modalReminder').textContent=pending.length?'有 '+pending.length+' 条重要提示待复核，可关闭此窗口后查看。':''
  document.title=(open.length?'【重要 '+open.length+'】':'')+'江岸值守台 · 平安街区'
  $('attention').innerHTML=open.length?`${icon('bell')}<strong>重要 · ${pending.length} 待复核 / ${open.length-pending.length} 待处置</strong><span>${cfg.channels[open[0].channel]}　${cfg.cameras[open[0].camera]} · ${open[0].title}</span>查看 ${icon('next',15)}`:''
  if($('priorityList'))drawPriorityList()
  if($('channelList'))drawPlatforms()
}
function drawPriorityList(){
  $('priorityList').innerHTML=priorityItems().map(e=>`<button class="channelRow" data-important="${e.id}"><span><strong>${serial(e.id)} · ${e.title}</strong><small>${cfg.channels[e.channel]} · ${cfg.cameras[e.camera]} · ${e.created.slice(11)}</small></span>${e.status==='pending'?'待复核':'待处置'} ${icon('next')}</button>`).join('')||'重要提示已全部处理'
}
$('attention').onclick=()=>{
  const open=priorityItems()
  if(open.length===1)return select(open[0].id,'review',true)
  popup('重要提示', '<div id="priorityList"></div>')
  drawPriorityList()
  $('priorityList').onclick=ev=>{
    const b=ev.target.closest('[data-important]')
    if(b){closeModal();select(+b.dataset.important,'review',true)}
  }
}
function drawPlatforms(){
  $('channelList').innerHTML=Object.entries(cfg.channels).filter(([id])=>id!=='desk').map(([id,name])=>{
    const rows=events.filter(e=>e.channel===id)
    return `<div class="channelRow" data-kind="${id}"><b>${icon(id,22)}</b><span><strong>${name}</strong><small>${rows.length} 条 · ${rows.filter(isOpen).length} 未办结</small></span>
      <button class="plain" data-only="${id}">筛选</button>${cfg.phone?'':`<a rel="noopener" target="_blank" href="source.html?channel=${id}">打开 ${icon('arrow',15)}</a>`}</div>`
  }).join('')
}
$('platforms').onclick=()=>{
  popup('来源平台 · 联动演练',`<p class="subtle">${cfg.phone?'请在电脑端打开模拟平台。':'打开独立模拟页发送提示，可在原页查看回执。'}总台统一复核，按编号同步处理结果。</p><div id="channelList"></div>${soundControl}`)
  soundButton();drawPlatforms()
  $('channelList').onclick=ev=>{
    const b=ev.target.closest('[data-only]')
    if(!b)return
    clearFilters();$('channelFilter').value=b.dataset.only
    selected=null;scrollArea.scrollTop=0;closeModal();go('board','queue')
  }
}
const sprite={crowd:'nw',gather:'ne',fall:'sw',action:'se'}
function photo(e){
  const zone=sprite[e.asset]
  const url=zone?'scenes/street-scenes.png':e.asset==='upload'?'/api/picture/'+e.id:'scenes/'+e.asset+'.png'
  return `<span class="scene ${zone||'single'}" data-src="${url}" role="img" aria-label="${esc(e.title)} · ${e.asset==='upload'?'本机上传':'AI 合成演练图'}"></span>`
}
function paint(scope=document){
  scope.querySelectorAll('.scene:not(.ready)').forEach(async el=>{
    const url=el.dataset.src
    try{
      if(!pictures.has(url))pictures.set(url,api(url,null,true).then(async blob=>{
        const img=new Image()
        img.src=URL.createObjectURL(blob)
        await img.decode()
        return img.src
      }).catch(err=>{pictures.delete(url);throw err}))
      const src=await pictures.get(url)
      if(!el.isConnected)return
      const frame=document.createElement('img')
      frame.alt='';frame.src=src
      el.replaceChildren(frame)
      el.classList.add('ready')
    }catch{
      el.textContent='图片加载失败'
    }
  })
}
function preview(e){
  popup(serial(e.id)+'　'+cfg.cameras[e.camera],`<div class="largephoto">${photo(e)}<span class="imgsign">${imgSign(e)}</span></div>
    <div class="photofoot"><strong>${e.title}</strong><span>${e.created.replace('T',' ')}</span><button class="light" id="goMap">${icon('map')}查看点位</button></div>`,'photo-modal')
  paint($('modalBody'))
  $('goMap').onclick=()=>{closeModal();select(e.id,'map',true)}
}
const imgSign=e=>e.asset==='upload'?'本机配图 · 仅供复核':'AI 生成 · 模拟画面'
function render(){
  const rows=filtered()
  if(!rows.some(e=>e.id===selected)) selected=rows[0]?.id??null
  drawStats()
  drawQueue(rows)
  drawMap()
  drawDetail(rows)
  if(view==='ledger')renderLedger()
  if(view==='daily')renderReport()
  paint($('board'))
}
function drawStats(){
  const codes=['inbox',...metrics.slice(1)]
  const active=$('statusFilter').value||'all'
  $('stats').innerHTML=metrics.map((state,i)=>{
    const amount=i?events.filter(e=>e.status===state).length:events.length
    return `<button class="stat ${state}" data-state="${state}" aria-pressed="${active===state}"><span class="metricicon">${icon(codes[i],22)}</span>
      <span class="metriclabel">${metricNames[i]}</span><strong>${String(amount).padStart(2,'0')}</strong>${icon('next',15)}</button>`
  }).join('')
}
function drawQueue(rows){
  $('matchCount').textContent=rows.length
  const f=filterValue()
  const names=[cfg.states[f.status],cfg.cameras[f.camera],topicNames()[f.source],cfg.channels[f.channel],f.priority&&$('priorityFilter').selectedOptions[0].text].filter(Boolean)
  $('condition').hidden=!names.length
  $('condition').innerHTML=`<button class="plain" id="release">${names.join(' · ')}${icon('x',15)}</button>`
  $('release').onclick=()=>{clearFilters();render()}
  const scroll=scrollArea.scrollTop
  scrollArea.innerHTML=rows.map(e=>`<button class="item" data-eid="${e.id}" data-camera="${e.camera}" aria-pressed="${e.id===selected}">
    ${photo(e)}<span class="itembody"><span class="itemtop"><strong>${e.title}</strong><time title="${e.created.replace('T',' ')}">${e.created.slice(0,10)===serverTime.slice(0,10)?e.created.slice(11):e.created.slice(5,10)}</time></span>
    <span class="itemlow"><span>${cfg.cameras[e.camera]}</span><span class="status ${e.status}"><b class="dot"></b>${e.status==='pending'?'待复核':e.status==='confirmed'?'待处置':cfg.states[e.status]}</span></span>
    <span class="channelTag" data-kind="${e.channel}">${e.urgent?'<em>重要</em>':''}${icon(e.channel==='desk'?'layout':e.channel,13)}${cfg.channels[e.channel]}<small>${serial(e.id)}</small></span></span></button>`).join('')||
    `<div class="empty">${icon('inbox',32)}<strong>暂无符合条件的提示</strong><span>调整筛选或推入一条演练提示</span></div>`
  scrollArea.scrollTop=scroll
}
function drawMap(){
  const current=chosen(), cam=current?.camera
  $('pins').innerHTML=Object.entries(points).map(([k,[x,y]])=>{
    const entries=events.filter(e=>e.camera===k)
    const pending=entries.filter(e=>e.status==='pending')
    const state=pending.length?'pending':entries.some(e=>e.status==='confirmed')?'confirmed':entries.length?'resolved':'idle'
    const active=k===cam
    const line=cfg.cameras[k]
    return `<button style="left:${x}%;top:${y}%" data-cam="${k}" aria-label="${k} ${line}，${pending.length} 条待复核" class="mapPin ${state}" aria-pressed="${active}">
      <span class="marker">${icon('camera',18)}</span>
      <span class="pinName">${active?`<em>${k}</em>`:''}${line}</span></button>`
  }).join('')
  if(!current){
    $('site').innerHTML='<div class="subtle">选择任一点位查看演练提示</div>'
    return
  }
  const group=events.filter(e=>e.camera===cam)
  $('site').innerHTML=`<div class="spotIcon">${icon('pin',22)}</div><div><strong>${cfg.cameras[cam]}</strong><span>${cam}</span>
    <p>共 ${group.length} 条提示　·　${group.filter(e=>e.status==='pending').length} 条待复核</p></div>
    <button class="light" id="thisSite">查看该点位 ${icon('next',15)}</button>`
  $('thisSite').onclick=()=>{
    clearFilters()
    $('cameraFilter').value=cam
    if($('board').classList.contains('maxmap'))$('expandMap').click()
    go('board','queue')
    reveal()
  }
}
function reveal(){
  const row=scrollArea.querySelector('[aria-pressed="true"]')
  if(row){
    const item=row.getBoundingClientRect(), panel=scrollArea.getBoundingClientRect()
    if(item.top<panel.top||item.bottom>panel.bottom)scrollArea.scrollTop+=item.top-panel.top-6
  }
  const marker=$('pins').querySelector('[aria-pressed="true"]')
  if(marker&&$('mapScroll').classList.contains('zoomed')){
    const port=$('mapScroll')
    port.scrollLeft=marker.offsetLeft-port.clientWidth/2
    port.scrollTop=marker.offsetTop-port.clientHeight/2
  }
}
function history(e,all=false){
  return `<div class="history">${[...e.logs].reverse().map(line=>`<div class="step"><b></b><div>
    <div><strong>${cfg.actions[line.action]}</strong><span>${line.operator}</span>
    <time title="${line.at.replace('T',' ')}">${line.at.slice(all?5:11).replace('T',' ')}</time></div>
    <p>${esc(line.note)}</p>${all?`<small>流水 ${line.seq}　·　${cfg.states[line.status]}　·　${line.digest.slice(0,12)}</small>`:''}
  </div></div>`).join('')}</div>`
}
function drawDetail(rows){
  const e=chosen(), index=rows.indexOf(e)
  $('prev').disabled=index<1;$('next').disabled=index<0||index===rows.length-1
  $('eventNo').textContent=e?serial(e.id):''
  $('detail').innerHTML=!e?`<div class="empty">${icon('scan',32)}<strong>暂无选中提示</strong><span>从地图或列表选择一条记录</span></div>`:
    `<button class="picture" id="photo" aria-label="放大查看截图">${photo(e)}<span class="imgsign">${imgSign(e)}</span><span class="viewicon">${icon('expand',17)}</span></button>
    <div class="titleline"><h3>${e.title}</h3>${badge(e.status)}</div>
    <div class="metadata" data-place="${e.camera}"><button class="place" id="locateEvent">${icon('pin',16)}${cfg.cameras[e.camera]} · ${e.camera}</button>
    <span>${icon('pending',15)}${e.created.slice(5).replace('T',' ')}</span></div>
    <div class="explain"><span>${e.urgent?'<em>重要</em> ':''}${cfg.channels[e.channel]} · #${e.source} · ${e.origin}</span>
    ${e.logs[0].note.startsWith('等待人工核对画面')?'':`<p class="message">${esc(e.logs[0].note)}</p>`}
    <p>${cfg.topics[e.source][1]}</p><p class="stepHint">${nextStep[e.status]}</p></div>
    <div class="traceTitle"><h4>复核记录 <span>${e.logs.length}</span></h4>
    <button class="plain" id="whole">完整记录 ${icon('next',14)}</button></div>
    ${history(e)}`
  $('detail').scrollTop=0
  if(!e){$('actions').replaceChildren();return}
  $('photo').onclick=()=>preview(e)
  $('whole').onclick=()=>showRecord(e)
  $('locateEvent').onclick=()=>{go('board','map');reveal()}
  const closed=['resolved','false'].includes(e.status)
  const primary=e.status==='pending'?'confirm':'resolve'
  const isLocked=action=>closed||action!==primary&&action!=='reject'
  const opButton=(action,name,glyph)=>`<button class="${primary===action?'primary':'light'}" data-op="${action}" ${isLocked(action)?'data-locked disabled':''}
    title="${action==='resolve'&&primary!=='resolve'?'请先确认提示':cfg.actions[action]}">${icon(glyph,16)}${name}</button>`
  $('actions').innerHTML=closed?
    `<button class="light" data-op="reopen">${icon('reopen')}重新复核</button><button class="light" data-op="note">${icon('note')}补充记录</button>`:
    opButton('confirm','确认提示','check')+opButton('reject','误报','false')+opButton('resolve','已处置','resolved')
}
function clearFilters(){for(const k of filterKeys)$(k+'Filter').value=''}
function select(id,target='review',reset=false){
  if(reset||!filtered().some(e=>e.id===id))clearFilters()
  selected=id;go('board',target);reveal()
}
function go(next,part=pane){
  $('toast').hidden=true
  view=next;pane=part
  if(view!=='board')lastRecords=view
  for(const k of ['board','ledger','daily'])$(k).hidden=view!==k
  $('board').dataset.pane=pane
  const mobile=compact()
  $('recordNav').hidden=!(mobile&&view!=='board')
  document.querySelectorAll('[data-nav]').forEach(b=>b.setAttribute('aria-current',b.dataset.nav===view?'page':'false'))
  document.querySelectorAll('#mobile button').forEach(b=>b.setAttribute('aria-current',b.dataset.pane===(view==='board'?part:'records')?'page':'false'))
  if(view!=='board'||(mobile&&part!=='map')){
    if($('board').classList.contains('maxmap'))$('expandMap').click()
  }
  render()
}
function wireBoard(){
  drawDistrict()
  mapControls()
  $('stats').onclick=ev=>{
    const button=ev.target.closest('[data-state]');if(!button)return
    const state=button.dataset.state
    clearFilters()
    $('statusFilter').value=state==='all'?'':state
    scrollArea.scrollTop=0;selected=null;render()
  }
  $('filterToggle').onclick=()=>{
    $('filters').hidden=!$('filters').hidden
    $('filterToggle').setAttribute('aria-expanded',String(!$('filters').hidden))
  }
  $('filters').onchange=()=>{selected=null;scrollArea.scrollTop=0;render()}
  $('resetFilter').onclick=()=>{clearFilters();render()}
  scrollArea.onclick=ev=>{const b=ev.target.closest('[data-eid]');if(b)select(+b.dataset.eid)}
  $('pins').onclick=ev=>{
    const b=ev.target.closest('[data-cam]');if(!b)return
    const items=events.filter(e=>e.camera===b.dataset.cam)
    const e=items.find(e=>e.status==='pending')||items[0]
    if(e){
      if($('board').classList.contains('maxmap'))$('expandMap').click()
      select(e.id,'review')
    }else tip('该点位暂无提示，可从右上角模拟推入')
  }
  $('prev').onclick=()=>{const list=filtered();select(list[list.indexOf(chosen())-1].id)}
  $('next').onclick=()=>{const list=filtered();select(list[list.indexOf(chosen())+1].id)}
  $('close').onclick=closeModal
  $('modal').oncancel=e=>{if(updating||$('modal').classList.contains('locked'))e.preventDefault()}
  $('modal').addEventListener('close',()=>{$('modalBody').replaceChildren()})
  document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>go(b.dataset.nav))
  document.querySelectorAll('#mobile button').forEach(b=>b.onclick=()=>{
    const target=b.dataset.pane
    go(target==='records'?lastRecords:'board',target==='records'?pane:target);reveal()
  })
  matchMedia('(max-width: 960px)').addEventListener('change',()=>{if(cfg)go(view)})
  $('retry').onclick=()=>connect()
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&cfg)sync(true)})
  setInterval(updateClock,1000)
}
wireBoard()
connect()

function showRecord(e){
  popup(serial(e.id)+' · '+e.title,`<div class="recordTop">${badge(e.status)}<span>${cfg.cameras[e.camera]} · ${e.camera}</span><span>#${e.source}</span></div>
   ${history(e,true)}<p class="subtle digest">原始记录摘要　${e.fingerprint.slice(0,20)}…</p>
   <div class="formfoot"><button class="light" id="addNote">${icon('note')}补充记录</button>
   <button class="primary" id="returnTo">${icon('scan')}查看提示</button></div>`)
  $('addNote').onclick=()=>review(e,'note')
  $('returnTo').onclick=()=>{closeModal();select(e.id,'review',true)}
}
const reasons={
  confirm:['已人工复看画面','已核对时间和点位，等待现场反馈'],
  reject:['正常通行，未发现异常','已登记的活动或表演','道具或相似物品干扰','画面遮挡，提示有误'],
  resolve:['已人工复看并归档','已收到现场反馈，通道畅通','已由值班长核对并登记'],
  reopen:['需补充现场情况','上一步操作有误，重新复核'],
  note:['已向接班席位说明情况','等待补充画面']
}
function review(e,action){
  const verb=cfg.actions[action]
  popup(verb,`<form id="reviewForm">
   <div class="reviewItem">${photo(e)}<div><strong>${e.title} · ${serial(e.id)}</strong><p>${cfg.cameras[e.camera]}　${e.created.slice(11)}</p></div></div>
   <p class="subtle">${operator} · ${cfg.channels[e.channel]}　${action==='confirm'?'确认表示已核实，仍待处置并保留在交接清单。':action==='resolve'?'请在完成处理后填写结果，保存后移出待交接。':action==='reopen'?'将恢复为待人工复核，原记录保留。':'只登记人工操作，不触发外部动作。'}${e.channel!=='desk'?'记录同步到来源平台。':''}</p>
   <label>${action==='reject'?'误报原因':action==='resolve'?'处置结果':'操作记录'}
    <textarea id="memo" maxlength="160" rows="3" required placeholder="选择下方常用说明或填写演练记录，请勿填写个人信息。"></textarea>
   </label>
   <div class="phrases">${reasons[action].map(t=>`<button type="button">${t}</button>`).join('')}</div>
   <div role="alert" id="formError" class="error"></div>
   <div class="formfoot"><button type="button" class="light cancel">取消</button><button class="primary" id="apply">${icon('check')}${verb}并留痕</button></div>
   </form>`)
  paint($('modalBody'))
  document.querySelectorAll('.phrases button').forEach(b=>b.onclick=()=>{$('memo').value=b.textContent;$('memo').focus()})
  submitForm('reviewForm','apply',async()=>{
    const refreshed=await api('/api/review',{id:e.id,revision:e.revision,operator,action,note:$('memo').value})
    if($('statusFilter').value&&$('statusFilter').value!==refreshed.status)$('statusFilter').value=''
    selected=e.id
    if(view==='board'&&filtered().every(x=>x.id!==e.id))clearFilters()
    return serial(e.id)+'　已保存 · '+cfg.states[refreshed.status]
  })
}
function submitForm(formId,key,save){
  const form=$(formId), button=$(key)
  form.querySelector('.cancel').onclick=closeModal
  form.onsubmit=async ev=>{
    ev.preventDefault()
    if(updating)return
    updating=true;button.disabled=true
    const old=button.innerHTML, errorBox=$('formError')
    button.textContent='正在保存…'
    $('close').disabled=true
    try{
      const message=await save()
      closeModal()
      await sync(true)
      reveal();tip(message)
    }catch(error){
      if(error.code===409){
        closeModal()
        await sync(true)
        tip(error.message)
      }else{
        errorBox.textContent=error.message
      }
    }finally{
      updating=false;button.disabled=false;button.innerHTML=old;$('close').disabled=false
    }
  }
}
function settings(){
  const enabled=cfg.special.until
  popup('值班与演练设置',`<form id="setForm">
    <label>当前席位<select id="role">${opts(Object.fromEntries(cfg.operators.map(t=>[t,t])))}</select></label>
    <p class="subtle">席位用于区分演练记录，保存在此浏览器中，不是实名登录。</p>
    <label>#08 大件包裹提示<select id="duration">
      ${enabled?`<option value="-1">保持当前设置，至 ${enabled.slice(11)}</option>`:''}
      <option value="0">关闭（默认）</option><option value="1">开启 1 分钟</option>
      <option value="5">开启 5 分钟</option><option value="15">开启 15 分钟</option><option value="30">开启 30 分钟</option>
    </select></label>
    <p class="subtle">限时设置作用于同一服务的所有席位，到时或重启后关闭。只演练包裹通行提示，不按服装风格给人分类。</p>
    ${soundControl}
    <div class="explain"><span>演练范围</span><p>点位和时间由本机模拟。示例画面均为 AI 合成，操作仅写入本地台账。页面间通知并定时同步，不连接外部服务。</p></div>
    <div role="alert" id="formError" class="error"></div>
    <div class="formfoot"><button type="button" class="light cancel">取消</button><button id="saveSettings" class="primary">保存设置</button></div>
  </form>`)
  soundButton()
  $('role').value=operator
  const initial=$('duration').value
  submitForm('setForm','saveSettings',async()=>{
    const who=$('role').value, duration=$('duration').value
    if(duration!==initial&&duration!=='-1')cfg.special=await api('/api/special',{minutes:+duration,operator:who})
    operator=who;localStorage.setItem('deskRole',operator)
    $('actorName').textContent=operator
    return '演练设置已保存'
  })
}

function rasterSize(buffer){
  const v=new DataView(buffer), len=v.byteLength
  if(len<32)return null
  if(v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a){
    for(let offset=8;offset+12<=len;offset+=v.getUint32(offset)+12){
      if(v.getUint32(offset+4)===0x6163544c)return null
    }
    return [v.getUint32(16),v.getUint32(20)]
  }
  if(v.getUint16(0)!==0xffd8)return null
  let i=2
  while(i+9<len&&v.getUint8(i)===255){
    while(i<len&&v.getUint8(i)===255)i++
    if(i+8>=len)return null
    const marker=v.getUint8(i++), n=v.getUint16(i)
    if([0xc0,0xc1,0xc2].includes(marker))return [v.getUint16(i+5),v.getUint16(i+3)]
    if(n<2||marker===0xda)break
    i+=n
  }
  return null
}
async function localPhoto(file){
  if(!file||file.size>12*1024*1024)throw Error('请选 12 MB 以内的静态 JPEG 或 PNG')
  const size=rasterSize(await file.arrayBuffer())
  if(!size||!size[0]||!size[1]||size[0]*size[1]>24000000||Math.max(...size)>15000)throw Error('仅接受 2400 万像素以内的静态 JPEG 或 PNG')
  const img=await createImageBitmap(file).catch(()=>{throw Error('无法读取图片，请换一张静态图')})
  const k=Math.min(1,1080/Math.max(img.width,img.height))
  const c=document.createElement('canvas')
  c.width=Math.max(1,Math.round(k*img.width));c.height=Math.max(1,Math.round(k*img.height))
  const ctx=c.getContext('2d',{alpha:false})
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height)
  img.close()
  return c.toDataURL('image/png')
}
function newEvent(){
  const cameraNames=Object.fromEntries(Object.entries(cfg.cameras).map(([k,v])=>[k,k+' · '+v]))
  popup('模拟推入提示',`<form id="createForm">
    <div class="twocol"><label>提示类型<select id="newSource">${opts(topicNames())}</select></label>
    <label>演练点位<select id="newPlace">${opts(cameraNames)}</select></label></div>
    <div class="twocol"><label>模拟来源<select id="newChannel">${opts(cfg.channels)}</select></label>
    <label>优先级<select id="newLevel"><option value="normal">普通</option><option value="urgent">重要 · 持续提醒</option></select></label></div>
    <div class="subtle" id="specialHelp">${cfg.special.until?'#08 已限时开启至 '+cfg.special.until.slice(11):'#08 默认关闭，可在“值班与演练设置”中限时开启。'}</div>
    <div class="fileline"><label class="light filepick">${icon('photo',17)}选本机图片<input id="file" type="file" accept="image/jpeg,image/png"></label>
    <button class="plain" type="button" id="clearFile" hidden>恢复合成图</button><span>可选 · JPEG / PNG</span></div>
    <div id="uploadPreview"></div>
    <label id="permission" class="check" hidden><input type="checkbox" id="permit"><span>已核对来源，仅使用授权公开图、AI 合成图或经同意拍摄的照片，无真实监控和敏感信息。同意在本机保存演练副本。</span></label>
    <p class="subtle">推入后进入待人工复核。选图只替换配图，看板不分析图片或自动生成判定。</p>
    <div role="alert" id="formError" class="error"></div>
    <div class="formfoot"><button class="light cancel" type="button">取消</button><button id="push" class="primary">${icon('plus')}推入提示</button></div>
  </form>`)
  $('newSource').querySelector('[value="08"]').disabled=!cfg.special.until
  $('newPlace').value=chosen()?.camera||'P01'
  let custom='', seq=0
  const file=$('file'), box=$('uploadPreview')
  function previewLocal(){
    const e={asset:cfg.topics[$('newSource').value][2],title:'模拟配图'}
    box.innerHTML=(custom?`<img src="${custom}" alt="本机演练配图">`:photo(e))+`<span class="imgsign">${custom?'本机配图':'AI 生成 · 模拟画面'}</span>`
    $('permission').hidden=$('clearFile').hidden=!custom
    $('permit').required=!!custom
    paint(box)
  }
  previewLocal()
  $('newSource').onchange=previewLocal
  $('clearFile').onclick=()=>{
    seq++;custom='';file.value='';$('permit').checked=false;$('push').disabled=false
    $('formError').textContent='';previewLocal()
  }
  file.onchange=async()=>{
    if(!file.files.length)return
    const next=++seq
    $('push').disabled=true;$('formError').textContent='';$('permit').checked=false
    try{
      const result=await localPhoto(file.files[0])
      if(seq!==next||!box.isConnected)return
      custom=result;previewLocal()
    }catch(error){
      if(seq!==next||!box.isConnected)return
      custom='';file.value='';$('formError').textContent=error.message;previewLocal()
    }finally{if(seq===next&&box.isConnected)$('push').disabled=false}
  }
  submitForm('createForm','push',async()=>{
    const data={source:$('newSource').value,camera:$('newPlace').value,operator,channel:$('newChannel').value,urgent:$('newLevel').value==='urgent'}
    if(custom){data.image=custom.split(',')[1];data.approved=$('permit').checked}
    const e=await api('/api/events',data)
    clearFilters()
    selected=e.id
    if($('board').classList.contains('maxmap'))$('expandMap').click()
    if(view!=='board'||compact()){
      events=[e,...events.filter(x=>x.id!==e.id)]
      go('board','review')
    }
    scrollArea.scrollTop=0
    return serial(e.id)+' 已进入待人工复核'
  })
}
$('actions').onclick=ev=>{
  const btn=ev.target.closest('[data-op]')
  if(btn&&!btn.disabled&&chosen())review(chosen(),btn.dataset.op)
}
$('add').onclick=newEvent
$('settings').onclick=()=>{if(cfg)settings()}

function ledgerRows(){
  const search=$('look').value.trim().toLowerCase()
  const person=$('personFilter').value, action=$('actionFilter').value
  return events.flatMap(e=>e.logs.map(log=>({e,log})))
   .filter(({e,log})=>(!action||log.action===action)&&(!person||log.operator===person)&&
    (!search||[serial(e.id),e.title,e.camera,cfg.cameras[e.camera],log.note,cfg.actions[log.action],
     log.operator,log.at,'#'+e.source,cfg.channels[e.channel],e.urgent?'重要':'普通'].join(' ').toLowerCase().includes(search)))
   .sort((a,b)=>b.log.seq-a.log.seq)
}
let verified=''
function renderLedger(){
  const rows=ledgerRows()
  const total=events.reduce((sum,e)=>sum+e.revision,0)
  $('ledgerInfo').textContent=`${events.length} 条提示，${total} 条操作记录。点击任意一行查看完整过程。`
  $('ledgerCount').textContent='显示 '+rows.length+' 条记录'
  $('integrity').hidden=verified!==tokenState
  $('ledgerRows').innerHTML=`<div class="ledgerHead"><span>流水 / 时间</span><span>提示编号</span><span>提示与点位</span><span>操作席位</span><span>本次操作</span><span>操作记录</span><span>记录摘要</span></div>`+
    (rows.map(({e,log:r})=>`<button class="auditLine" data-record="${e.id}">
       <span class="stamp"><b>${String(r.seq).padStart(3,'0')}</b>${r.at.slice(5).replace('T',' ')}</span>
       <strong class="code">${serial(e.id)}</strong>
       <span class="auditTopic"><strong>${e.urgent?'重要 · ':''}${e.title}</strong><small>${cfg.channels[e.channel]} · ${cfg.cameras[e.camera]} · ${e.camera}</small></span>
       <span class="by">${r.operator}</span>
       <span class="badge ${r.status}">${cfg.actions[r.action]}</span>
       <span class="auditMemo">${esc(r.note)}</span>
       <code title="${r.digest}">${r.digest.slice(0,10)}</code>${icon('next',16)}
     </button>`).join('')||'<div class="empty">当前没有符合条件的记录，请调整筛选。</div>')
}
function download(blob,filename){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(blob)
  link.download=filename;document.body.append(link);link.click();link.remove()
  setTimeout(()=>URL.revokeObjectURL(link.href),15000)
}
$('csv').onclick=async()=>{
  try{download(await api('/api/ledger.csv',null,true),'江岸值守台-操作台账-'+serverTime.slice(0,10)+'.csv')}
  catch(e){tip(e.message)}
}
$('verify').onclick=async()=>{
  try{
    const v=await api('/api/verify')
    verified=tokenState
    $('integrity').textContent=`校验通过　${v.events} 条提示 · ${v.records} 条操作记录　|　摘要链末端 ${v.head.slice(0,16)||'空'}　|　${v.at.slice(11)}`
    $('integrity').hidden=false
  }catch(e){verified='';$('integrity').hidden=true;tip(e.message)}
}
$('ledgerRows').onclick=ev=>{
  const button=ev.target.closest('[data-record]')
  if(button)showRecord(events.find(e=>e.id===+button.dataset.record))
}
$('clearLedger').onclick=()=>{$('look').value=$('actionFilter').value=$('personFilter').value='';renderLedger()}
$('look').oninput=renderLedger
$('actionFilter').onchange=$('personFilter').onchange=renderLedger
function pct(count,total){return total?+(100*count/total).toFixed(1)+'%':'—'}
function reportBars(obj,labels){
  const high=Math.max(1,...Object.values(obj))
  return Object.keys(obj).sort((a,b)=>obj[b]-obj[a]).map(k=>`<div class="bar">
   <span>${labels[k]}</span><div><b style="width:${100*obj[k]/high}%"></b></div><strong>${obj[k]}</strong>
  </div>`).join('')
}
function reportContent(r){
  const amount=['total','pending','confirmed','resolved','false']
  const notes=['按本期接入去重','待人工核对','待登记处置','人工登记完成',r.falsePercent===null?'暂无已复核提示':`占已复核 ${r.falsePercent}%`]
  const lineColors=['pending','confirmed','resolved','false']
  let cursor=0
  const sectors=lineColors.map(s=>{
    const start=cursor
    cursor+=r.total?r.counts[s]/r.total*100:0
    return `var(--${s}) ${start}% ${cursor}%`
  }).join(',')
  const ring=r.total?`conic-gradient(${sectors})`:'#e2ebe8'
  const high=Math.max(1,...r.hours)
  const more=r.open.map(item=>`<button class="carry" data-jump="${item.id}">
    <span>${serial(item.id)}</span><strong>${item.urgent?'重要 · ':''}${item.title}</strong><span>${cfg.cameras[item.camera]}</span>
    <span>${item.created.slice(5).replace('T',' ')}</span>${badge(item.status)}${item.carried?'<small>前期</small>':'<small>本期</small>'}${icon('next',16)}
    </button>`).join('')
  return `<div class="card reportstats">${amount.map((v,i)=>`<div class="measure ${v}" data-measure="${v}">
       <span>${i===0?'本期接入':metricNames[i]}</span><strong>${i===0?r.total:r.counts[v]}</strong><small>${notes[i]}</small></div>`).join('')}</div>
    <div class="card channelSummary">平台接入　${Object.entries(r.byChannel).map(([id,count])=>`<span>${cfg.channels[id]} <b>${count}</b></span>`).join('')}<span>其中重要 <b>${r.urgent}</b></span></div>
    <div class="charts">
      <section class="card chart"><h3>复核进度</h3>
        <div class="ringrow">
          <div class="donut" style="background:${ring}"><div><strong>${pct(r.reviews,r.total)}</strong><span>已复核</span></div></div>
          <div class="ringkey">${lineColors.map(s=>`<div class="${s}"><b class="dot"></b>${cfg.states[s]}<strong>${r.counts[s]}</strong></div>`).join('')}</div>
        </div>
        <p>本时段共复核 ${r.reviews} 条新提示，登记人工操作 ${r.operations} 次，含对往期提示的操作。</p>
      </section>
      <section class="card chart"><h3>点位分布<span>按提示数排序</span></h3>
        <div class="bars">${reportBars(r.byCamera,cfg.cameras)}</div>
      </section>
      <section class="card chart"><h3>提示来源<span>#01 – #09</span></h3>
        <div class="bars typebars">${reportBars(r.bySource,topicNames())}</div>
      </section>
    </div>
    <section class="card timechart"><h3>分时接入<span>每小时接入的提示数</span></h3><div class="hours">${r.hours.map((n,i)=>`<div title="${i} 时 · ${n} 条" aria-label="${i} 时 ${n} 条"><b style="height:${50*n/high}px">${n?`<em>${n}</em>`:''}</b><small>${String(i).padStart(2,'0')}</small></div>`).join('')}</div></section>
    <section class="card carryover"><h3>待交接 <b>${r.open.length}</b><span>含前期 ${r.carried} 条，按本期截止状态统计</span></h3>
    ${more||`<p>${r.markdown.includes('该时段尚未开始')?'该时段尚未开始。':'没有待交接事项。'}</p>`}</section>
    <p class="reportNote">按东八区接入时间统计，同一提示在本期末或生成时只计一次。误报占比为误报条数除以已复核条数。仅作演练，所有结果须人工复核。</p>`
}
async function renderReport(){
  const run=++reportVersion
  const day=$('date').value, shift=$('shift').value
  activeReport=null
  $('report').textContent='正在按最新记录生成日报…'
  $('generated').textContent='正在同步…'
  for(const k of ['print','markdown','copy'])$(k).disabled=true
  try{
    if(!day)throw Error('请选择日报日期')
    const r=await api('/api/report?date='+encodeURIComponent(day)+'&shift='+shift)
    if(run!==reportVersion)return
    activeReport=r
    $('generated').textContent=`${r.date}　${r.label}　·　生成于 ${r.generated.replace('T',' ')}`
    $('report').innerHTML=reportContent(r)
    for(const k of ['print','markdown','copy'])$(k).disabled=false
  }catch(error){
    if(run===reportVersion){
      $('generated').textContent='日报暂不可用';$('report').textContent=error.message
    }
  }
}
$('date').onchange=()=>{$('date').dataset.changed='yes';renderReport()}
$('shift').onchange=renderReport
$('report').onclick=ev=>{
  const line=ev.target.closest('[data-jump]')
  if(line)select(+line.dataset.jump,'review',true)
}
$('markdown').onclick=()=>{
  if(activeReport)download(new Blob([activeReport.markdown],{type:'text/markdown;charset=utf-8'}),
     '值班日报-'+activeReport.date+'-'+activeReport.label.slice(0,2)+'.md')
}
$('copy').onclick=async()=>{
  if(!activeReport)return
  try{await navigator.clipboard.writeText(activeReport.markdown);tip('日报已复制')}
  catch{
    popup('长按或全选复制日报','<textarea id="manualCopy" readonly rows="13" aria-label="日报内容"></textarea>')
    $('manualCopy').value=activeReport.markdown;$('manualCopy').select()
  }
}
$('print').onclick=()=>{if(activeReport)window.print()}

$('pairDesk').onclick=()=>{
  if(!cfg.links.length){
    popup('手机布局预览',`<p>本机运行时，可打开窄屏窗口体验四个手机页签，复核结果会同步到这里。</p>
      <div class="explain"><span>使用真实手机</span><p>在受信任的同一局域网，用“手机联动.cmd”启动程序。电脑端点本图标扫码，输入启动窗口显示的连接码即可。</p></div>
      <div class="formfoot"><button class="primary" id="previewPhone">打开窄屏窗口</button></div>`)
    $('previewPhone').onclick=()=>{
      const w=window.open('/t01-10/','jiangAnPreview','popup,width=390,height=844,resizable=yes,scrollbars=yes')
      if(w){closeModal();w.focus()}else $('modalTitle').textContent='浏览器阻止了新窗口，请缩窄当前窗口'
    }
    return
  }
  popup('手机扫码联动',`<div id="qr"><p>用同一可信局域网的手机浏览器扫码，输入电脑启动窗口中对应地址的八位连接码。</p>
    <select aria-label="选择本机私网地址" id="network" ${cfg.links.length<2?'hidden':''}>${cfg.links.map(u=>`<option>${esc(u)}</option>`).join('')}</select>
    <canvas aria-label="手机局域网入口"></canvas><strong id="qrUrl"></strong>
    <p class="subtle">连接后共享本机记录和复核权限。二维码只包含网址。仅用于演练图片，结束时请关掉手机联动服务。</p></div>`)
  const draw=()=>{
    const url=$('network').value
    $('qrUrl').textContent=url
    const qr=new window.QRCodeTool(0,0)
    qr.addData(url);qr.make()
    const size=qr.getModuleCount(), unit=6, c=$('qr').querySelector('canvas')
    c.width=c.height=(size+8)*unit
    const ctx=c.getContext('2d')
    ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height)
    ctx.fillStyle='#103633'
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*unit,(y+4)*unit,unit,unit)
  }
  $('network').onchange=draw;draw()
}




