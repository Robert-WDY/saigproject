'use strict'
const $ = id=>document.getElementById(id)
const icons={
  chart:'M4 3v17h17M8 15V9m5 6V5m5 10v-4',
  alert:'M10 4q2-3 4 0l8 14q1 3-2 3H4q-3 0-2-3ZM12 9v5m0 3v.1',
  vacancy:'M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM3 21v-2q0-5 7-5 3 0 4 1m5-2v7m-3.5-3.5h7',
  team:'M12 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM1 20q0-5 7-5t7 5M16 4a4 4 0 0 1 0 8m1 3q5 0 5 5',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',
  person:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 6 0 0 1 16 0v2',
  book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4m-3 0h6',
  audio:'M3 9h4l6-5v16l-6-5H3ZM17 9q3 3 0 6m3-9q5 6 0 12',
  magic:'m3 20 12-12 2 2L5 22Zm2-12V2M2 5h6m11 10v6m-3-3h6M20 2v4m-2-2h4',
  save:'M12 3v12m-5-5 5 5 5-5M3 16v4h18v-4',
  tick:'m4 12 5 5L20 6',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  play:'M6 3v18l14-9Z',
  bot:'M5 7h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V9q0-2 2-2ZM12 3v4m-1-4h2M8 12v3m8-3v3'
}
const icon = k=>`<svg aria-hidden="true" class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`
const button = (a,label,kind='',symbol='')=>`<button data-a="${a}" class="${kind}">${symbol?icon(symbol):''}${label}</button>`
const tabs=['一周排班','我的班次','在线培训','计时结算','员工管理','排班看板']
const commands=['查看排班','我的班次','学习培训','开始上岗','暂停工作','继续工作','结束上岗','查看结算','打开大字','关闭大字','朗读页面','自动排班']
const key='one-seat.34.v2'
let storageOK=true
function load(){
  try{return JSON.parse(localStorage.getItem(key))}
  catch{storageOK=false;return null}
}
let s=load()||{weeks:{},trained:{},ledger:[],active:null,large:false}
let week=s.active?.week||monday(), u=s.active?.id??(s.person<s.staff?.length?s.person:0), page=boardHashes.includes(location.hash)?5:s.active?3:compact()?1:0, filter=false
const name=()=>names[u]
const logs=()=>s.ledger.filter(r=>r.week===week)
const fixed=()=>logs().filter(r=>!r.demo)
let names=[]
const current=getWeek
const own=()=>current().roster.filter(r=>r.id===u)
const date=d=>{const x=new Date(at(week,d));return (x.getMonth()+1)+'/'+x.getDate()}
const today=d=>at(week,d)<=Date.now()&&Date.now()<at(week,d+1)
const label=r=>`${days[r.d]} ${date(r.d)}　${times[r.t]}　${r.bot} 号机`
const stamp=ms=>new Date(ms).toLocaleString('zh-CN',{hour12:false})
const weekTitle=()=>week===monday()?'本周':week===at(monday(),7)?'下周':week===at(monday(),-7)?'上周':'历史'
function save(){
  // Drop obsolete requests once a roster changes. They must never revive on a later edit.
  const w=s.weeks[week]
  if(w?.requests)w.requests=pending()
  s.person=u
  try{localStorage.setItem(key,JSON.stringify(s))}
  catch{storageOK=false}
}
function msg(text){
  $('msg').textContent=text+(storageOK?'':' 存储不可用，刷新后可能丢失更改。')
}
function summary(){
  const roster=current().roster, filled=roster.filter(x=>x.id>=0)
  const gap=56-filled.length
  const count=new Set(filled.map(r=>r.id)).size
  const mine=own().length
  return `<div class="hero"><div>
  <div class="row intro"><h1>${weekTitle()}排班</h1><span>${new Date(week).getFullYear()} 年　${date(0)} – ${date(6)}</span></div>
  <div class="metrics">
  <div>已排岗位<strong>${filled.length} <small>/ 56</small></strong></div>
  <div>参与员工<strong>${count} <small>人</small></strong></div>
  <div>待补岗位<strong class="${gap?'warn':''}">${gap} <small>个</small></strong></div>
  <div>我的班次<strong>${mine} <small>班</small></strong></div>
  </div></div><img src="cafe.svg" width="460" height="190" alt=""></div>`
}
function overview(){
  const roster=current().roster
  function cell(r){
    if(filter&&r.id!==u)return '<span class="muted">—</span>'
    return slotButton(r)
  }
  const head=days.map((d,i)=>`<th scope="col" class="${today(i)?'today':''}">${d} <span>${date(i)}</span>${today(i)?' <b>今</b>':''}</th>`).join('')
  const rows=times.map((t,i)=>`<tbody>${[1,2].map(bot=>`<tr>${bot===1?`<th scope="rowgroup" rowspan="2" class="time">${t}</th>`:''}
    <th scope="row" class="bot">${icon('bot')} ${bot} 号</th>${days.map((d,j)=>`<td class="${today(j)?'today':''}">${cell(roster[8*j+2*i+bot-1])}</td>`).join('')}</tr>`).join('')}</tbody>`).join('')
  const mobile=days.map((d,j)=>{
    const slots=roster.filter(r=>r.d===j&&(!filter||r.id===u))
    return slots.length?`<section><h3>${d} · ${date(j)} ${today(j)?'今天':''}</h3>${slots.map(r=>`<div class="line"><span>${times[r.t]}</span><span>${r.bot} 号</span><span>${cell(r)}</span></div>`).join('')}</section>`:''
  }).join('')
  return coverInbox()+summary()+`<section class="board">
    <div class="row between toolbar"><div class="row">
    <h2>值班表</h2><div class="segment">${['全员','只看我的'].map((x,i)=>`<button aria-pressed="${filter===!!i}" data-a="${i?'mine':'all'}">${x}</button>`).join('')}</div>
    </div><div class="row">${button('team','员工管理','','person')}${button('manual','手动排班')}${button('export','导出班表','','save')}${button('plan','自动排班','primary','magic')}</div></div>
    <a class="skip" href="#weekControls">跳过值班表</a>
    <table class="roster" aria-label="一周双机值班表"><thead><tr><th scope="col">时段</th><th scope="col">机器人</th>${head}</tr></thead>${rows}</table>
    <div class="mobile">${mobile||'所选周暂无您的班次'}</div>
    <div class="row between boardFoot" id="weekControls" tabindex="-1"><span>点姓名或待补可调班。每人每天最多一班，手动固定和实计岗位优先保留。</span><div class="row">
    ${week!==monday()?button('this','回到本周'):''}${week>=monday()?button('prev','上一周'):''}${week<=monday()?button('next','下一周'):''}</div></div>
    </section>`
}
const heading=title=>`<div class="row intro title"><h1>${title}</h1><span>${name()}　·　${weekTitle()} ${date(0)} – ${date(6)}</span></div>`
function mine(){
  const grid=current().grid[u]
  const locks=locked().filter(r=>r.id===u)
  const editor=`
  <div class="row between"><h2>可工作时段</h2><button data-edit="${u}">修改起止时间</button></div><p>逐日勾选可以完整值班的时段，留空表示当天休息。${locks.length?'实计及手动固定的时段已锁定。':''}</p>
  <table class="matrix" aria-label="个人可工作时段"><thead><tr><th scope="col">日期</th>${times.map(t=>`<th scope="col">${t.replace('–','<wbr>–<wbr>')}</th>`).join('')}</tr></thead>
  <tbody>${grid.map((row,d)=>`<tr><th scope="row">${days[d]}</th>${row.map((v,t)=>`<td><label>
  <input name="available" type="checkbox" aria-label="${days[d]} ${times[t]}" ${v?'checked':''} ${locks.some(r=>r.t===t&&r.d===d)?'disabled':''}></label></td>`).join('')}</tr>`).join('')}</tbody></table>
  <div id="quickImpact" role="status"></div><div class="row between bottom">${button('clear','取消可选班次')}${button('save','保存并重新排班','primary','magic')}</div>
  `
  return `<div class="personal">${shiftHome()}<details class="prefs panel" ${compact()?'':'open'}>
    <summary>调整可用时间</summary>${editor}</details></div>`
}
function learn(){
  const steps=[['核对班次','确认日期、时段和机器人编号，与现场同事确认画面和网络状态。'],['保持联系','如画面中断或有人靠近操作区域，立即停止操作，并联系现场同事。'],['完成交班','与现场同事确认设备已停稳，记录异常，结束计时并核对本班金额。']]
  return heading('在线培训')+`<div class="pair"><section class="panel">
  <h2>远程值班的三次确认</h2>${steps.map(([title,body],i)=>`<div class="step"><b>${i+1}</b><div><h3>${title}</h3><p>${body}</p></div></div>`).join('')}
  </section><section class="panel"><h2>培训打卡</h2>
  ${s.trained[u]?`<div class="passed">${icon('tick')}<h3>${name()}，培训已通过</h3><p>打卡时间　${stamp(s.trained[u])}</p></div>${button('clock','前往计时','primary','clock')}`:`<fieldset><legend>操作时画面突然中断，应该怎么做？</legend>
  <label class="choice"><input type="radio" name="answer" value="go">继续原动作，等待画面恢复</label>
  <label class="choice"><input type="radio" name="answer" value="stop">停止操作并联系现场同事</label></fieldset>
  ${button('pass','提交答案并打卡','primary','tick')}`}
  </section></div>`
}
async function archiveWeek(includeCurrent){
  const batch=includeCurrent?logs().map(r=>({
    id:r.id, opened:r.opened, week:r.week, d:r.d, t:r.t, bot:r.bot,
    practice:Number(r.demo), ms:r.ms, fee:r.fee
  })):[]
  try{
    const response=await fetch('/api/settlements',{
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify(batch)
    })
    if(!response.ok)throw new Error()
    const {added,rows}=await response.json()
    const list=rows.filter(r=>r.week===week)
    const sum=practice=>money(list.filter(r=>r.practice===practice)
      .reduce((v,r)=>v+r.amount_cents,0))
    showEditor(`<div class="row between"><h2 id="editTitle">结算归档后台</h2><button data-cancel>关闭</button></div>
    <p>本机数据库 · ${date(0)} – ${date(6)}　共 ${list.length} 笔</p>
    <div class="passed" role="status"><h3>${includeCurrent?'核对 '+batch.length+' 笔，新增 '+added+' 笔':'已读取本周归档'}</h3>
    <p>实计 ${sum(0)}　·　演练 ${sum(1)}</p></div>
    ${list.map(r=>`<div class="line"><b>员工 ${pad(r.employee+1)} · ${r.practice?'演练':'实计'}</b>
    <span>${days[r.day]} ${times[r.shift]}　${r.robot} 号机</span></div>
    <div class="line"><span>有效工时　${duration(r.duration_ms)}<br>${r.duration_ms} 毫秒</span>
    <strong>复核金额　${money(r.amount_cents)}</strong></div>`).join('')}
    <p class="hint">以员工编号和上岗时间去重。只复核金额，工时来自浏览器。</p>`)
  }catch{msg('无法归档，请检查本机服务及结算记录是否一致。')}
}
function clock(){
  const a=s.active, list=logs().filter(r=>r.id===u), me=a?.id===u
  function picker(){
    if(a&&!me)return `<p>${names[a.id]} 有未结束的计时。</p>${button('back','返回该员工','primary')}`
    if(a)return `<p>${label(a)}</p><div class="row">${a.start===null?button('resume','继续工作','primary','play'):button('pause','暂停工作')}
    ${a.demo&&a.start!==null?button('advance','演练加 15 分钟'):''}${button('finish','结束上岗','end')}</div>`
    if(!s.trained[u])return `<p>完成在线培训打卡后即可计时。</p>${button('learn','去培训','primary','book')}`
    if(!own().length)return '<p>本页所选周暂无排班，暂不可上岗。</p>'+button('prefs','设置时段')
    const next=nextShift(),inShift=next&&shiftStart(next)<=Date.now()
    return `<label>选择已排班次<select id="slot">${own().map((r,i)=>`<option value="${i}" ${r===next?'selected':''}>${label(r)}</option>`).join('')}</select></label>
    <fieldset><legend class="sr">计时方式</legend>
    <label class="inline"><input type="radio" name="mode" value="demo" ${inShift?'':'checked'}> 演练 · 随时体验</label>
    <label class="inline"><input type="radio" name="mode" value="live" ${inShift?'checked':''}> 实计 · 仅限班内</label></fieldset>
    ${button('start','开始上岗','primary','play')}`
  }
  const total=demo=>money(list.filter(r=>r.demo===demo).reduce((n,r)=>n+r.fee,0))
  return heading('计时结算')+`<div class="pair clockLayout ${me?'running':''}">
    <section class="panel"><h2>${me?'当班操作':'上岗登记'}</h2>${picker()}<p class="hint">每小时 36 元，暂停不计费。每次上岗最长 3 小时，到时自动结算。演练单独记录。</p></section>
    <section class="panel dark"><h2>${icon('clock')} ${me?(a.demo?'演练':'实计')+(a.start===null?' · 已暂停':' · 工作中'):'未开始计时'}</h2>
    <div role="timer" aria-label="有效工时" id="timer">00:00:00</div><div id="fee">预计金额　¥0.00</div></section></div>
    <section class="panel ledger"><div class="row between"><h2>${weekTitle()}结算明细</h2>${list.length?button('bill','导出个人明细','','save'):''}</div>
    ${location.hostname==='127.0.0.1'?'<div class="row">'+button('submitWeek','归档本周全员结算','primary','save')+button('historyWeek','查看归档后台')+'</div>':''}
    <div class="row totals"><span>实计合计　<strong>${total(false)}</strong></span><span>演练合计　<strong>${total(true)}</strong></span></div>
    ${list.map(r=>`<div class="line"><span>${r.demo?'演练':'实计'}　${label(r)}</span><span>${duration(r.ms)}　<b>${money(r.fee)}</b></span></div>`).join('')||'<p>暂无结算记录。结束上岗后，在这里核对有效工时和金额。</p>'}</section>`
}
function updateZoom(){
  document.documentElement.classList.toggle('large',s.large)
  $('zoom').setAttribute('aria-pressed',s.large)
  workspace()
}
function draw(text='',target){
  if(window.speechSynthesis?.speaking) speechSynthesis.cancel()
  $('user').value=u
  updateZoom()
  document.querySelectorAll('nav button').forEach((b,i)=>{
    if(+b.dataset.page===page)b.setAttribute('aria-current','page')
    else b.removeAttribute('aria-current')
  })
  setViewHash()
  $('main').innerHTML=[overview,mine,learn,clock,team,dashboard][page]()
  msg(text)
  if(compact()&&(!target||target==='init'||target==='save'))window.scrollTo(0,0)
  const focus=target&&document.querySelector('[data-a="'+target+'"]')
  if(focus) focus.focus({preventScroll:true})
  else if(target!=='init') $('main').focus()
  tick()
}
function finish(auto=false){
  const a=s.active
  if(!a)return
  const item=settle(a)
  s.ledger.unshift(item)
  s.active=null
  save()
  draw(names[a.id]+(auto?' 已到时自动结算':' 已结算')+'　'+duration(item.ms)+'　'+money(item.fee))
}
function tick(){
  const a=s.active
  if(!a)return
  const ms=elapsed(a)
  if(Date.now()>=a.end||ms>=span)return finish(true)
  if(a.id===u&&$('timer')){
    $('timer').textContent=duration(ms)
    $('fee').textContent='预计金额　'+money(cents(ms))
  }
}
function exportFile(bill){
  const rows=bill?[['员工','日期','时段','机器人','方式','开始','结束','有效毫秒','时薪(元)','金额(元)'],
    ...logs().filter(r=>r.id===u).map(r=>[name(),date(r.d),times[r.t],r.bot,r.demo?'演练':'实计',stamp(r.opened),stamp(r.closed),r.ms,36,(r.fee/100).toFixed(2)])]:
    [['日期','星期','时段','机器人','员工'],...current().roster.map(r=>[date(r.d),days[r.d],times[r.t],r.bot,names[r.id]||'待补'])]
  const csv=rows.map(row=>row.map(x=>'"'+x+'"').join(',')).join('\r\n')
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}))
  link.download=(bill?name()+'结算':'一席排班')+'-'+new Date(week).getFullYear()+'-'+date(0).replace('/','-')+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}
function act(action){
  if(['submitWeek','historyWeek'].includes(action))return archiveWeek(action==='submitWeek')
  const a=s.active, now=Date.now()
  let note='',focus
  if(action==='export'||action==='bill')return exportFile(action==='bill')
  if(action==='addStaff')return editStaff(names.length)
  if(action==='team'){page=4;return draw()}
  if(action==='manual')return manual()
  if(action==='overview'){page=0;filter=false;return draw()}
  if(action==='clear'){
    document.querySelectorAll('[name=available]:enabled').forEach(el=>el.checked=false)
    previewQuick()
    return msg('已取消可编辑的时段，保存后生效。')
  }
  if(['prev','next','this'].includes(action)){
    if(a)return msg('请先结束当前计时再切换周。')
    week=action==='this'?monday():at(week,action==='prev'?-7:7)
    note='已切换到'+weekTitle()
  }else if(['all','mine'].includes(action)){
    filter=action==='mine'
    focus=action
  }else if(['plan','save'].includes(action)){
    if(a)return msg('请先结束当前计时再调整排班。')
    const w=current()
    try{
      if(action==='save')quickUpdate()
      else w.roster=plan(w.grid,locked(),w.roster)
    }catch(e){return msg(e.message)}
    note=`排班已更新，${name()}有 ${own().length} 班，全周待补 ${w.roster.filter(r=>r.id<0).length} 个岗位。`
    focus=compact()?undefined:action
  }else if(action==='back'){u=a.id;page=3}
  else if(action==='prefs')page=1
  else if(action==='learn')page=2
  else if(action==='clock')page=3
  else if(action==='pass'){
    const answer=document.querySelector('[name=answer]:checked')
    if(answer?.value!=='stop')return msg(answer?'请再看第二项，遇到画面中断时要先停止操作。':'请先选择一个答案。')
    s.trained[u]=now
    note='培训打卡成功，可以前往计时。'
  }else if(action==='start'){
    if(a||!s.trained[u]||!$('slot'))return msg('请先完成培训，在计时结算页选择已排班次。')
    const r=own()[+$('slot').value],demo=document.querySelector('[name=mode]:checked').value==='demo'
    const begin=at(week,r.d,8+3*r.t),end=begin+span
    if(!demo&&(now<begin||now>=end))return msg('当前不在所选班次内。可选择演练，或在排定时段实计。')
    s.active={...r,week,demo,opened:now,start:now,ms:0,end:demo?now+span:end}
    note=demo?'演练计时已开始':'班内计时已开始'
    focus='pause'
  }else{
    if(!a||a.id!==u)return msg('当前员工未上岗。')
    if(now>=a.end)return finish(true)
    if(action==='pause'&&a.start!==null){
      a.ms=elapsed(a,now);a.start=null;note='已暂停，不计时。';focus='resume'
    }else if(action==='resume'&&a.start===null){
      a.start=now;note='已继续计时。';focus='pause'
    }else if(action==='advance'&&a.demo&&a.start!==null){
      a.ms+=900000;note='演练增加 15 分钟。';focus='advance'
    }else if(action==='finish')return finish()
    else return msg('当前状态无法执行该操作。')
  }
  save()
  draw(note,focus)
}
function read(){
  if(!('speechSynthesis' in window))return msg('朗读组件不可用，请使用系统读屏功能。')
  if(speechSynthesis.speaking)return speechSynthesis.cancel()
  const text=page===0 ? $('main').querySelector('.hero').innerText+'。我的班次。'+(own().map(label).join('。')||'暂无排班'):$('main').innerText
  const focus=page===1?[$('main').querySelector('.receipt')?.innerText,$('main').querySelector('.ticket').innerText].filter(Boolean).join('。'):text
  const utterance=new SpeechSynthesisUtterance(name()+'。'+focus.replace(/\n/g,'，'))
  utterance.lang='zh-CN'
  const done=()=>$('read').innerHTML=icon('audio')+'朗读'
  utterance.onend=done
  utterance.onerror=e=>{
    done()
    if(!['canceled','interrupted'].includes(e.error))msg('无法朗读，请检查中文语音组件或使用系统读屏。')
  }
  $('read').innerHTML=icon('audio')+'停止'
  speechSynthesis.speak(utterance)
}
function voice(i){
  if(modal().open)return
  if(!Number.isInteger(i)||i<0||i>=commands.length)return msg(i===-2?'请检查麦克风权限和 Windows 简体中文语音组件。':'未听清，请再试一次。')
  if([0,1,2,7].includes(i)){
    page=i===7?3:i
    draw('已打开'+tabs[page])
  }else if(i===8||i===9){
    s.large=i===8
    if(s.large&&page===0){page=s.active?3:1;draw()}
    else{
      updateZoom()
      if(page===1)$('main').querySelector('.prefs').open=!compact()
    }
    save()
  }else if(i===10)read()
  else if(confirm('确定要'+commands[i]+'吗？'))act(i===11?'plan':['start','pause','resume','finish'][i-3])
}
function browserVoice(){
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
  if(!Speech)return msg('浏览器不支持语音识别，可用 start.cmd 打开 Windows 本机版。')
  if(!confirm('浏览器语音识别可能发送音频到服务商。是否继续本次识别？'))return
  const sr=new Speech()
  sr.lang='zh-CN'
  sr.maxAlternatives=3
  sr.onresult=e=>voice(Array.from(e.results[0],r=>commands.indexOf(r.transcript.replace(/[，。！？\s]/g,''))).find(i=>i>=0)??-1)
  sr.onerror=()=>msg('识别失败，请检查网络和麦克风权限，或用 start.cmd 启动本机版。')
  sr.onend=()=>$('mic').disabled=false
  try{sr.start();$('mic').disabled=true;msg('请说出一条指令，例如“打开大字”。')}
  catch{msg('无法启动语音识别，请检查浏览器权限。')}
}
async function listen(){
  if($('mic').disabled)return
  window.speechSynthesis?.cancel()
  if(location.hostname!=='127.0.0.1'||location.protocol!=='http:')return browserVoice()
  $('mic').disabled=true
  msg('正在启动本机识别，请等待“请说话”的提示。')
  try{
    const res=await fetch('/listen',{method:'POST',headers:{'X-Speech':'once'}})
    if(!res.ok)throw new Error()
    const reader=res.body.getReader(),decoder=new TextDecoder()
    let reply=''
    while(true){
      const {value,done}=await reader.read()
      if(done)break
      reply+=decoder.decode(value)
      if(reply.startsWith('READY\n')){
        msg('请说话，例如“我的班次”。')
        reply=reply.slice(6)
      }
    }
    voice(/^-?\d+$/.test(reply)?Number(reply):-2)
  }catch{msg('本机语音暂不可用，请用 start.cmd 启动服务。')}
  finally{$('mic').disabled=false}
}
document.querySelector('nav').innerHTML=[0,5,4,1,2,3].map(i=>`<button data-page="${i}">${icon(['calendar','person','book','clock','team','chart'][i])}${tabs[i]}</button>`).join('')
$('commands').textContent=commands.join('　·　')
$('help').onclick=()=>$('guide').showModal()
$('mic').innerHTML=icon('mic')+'语音操作'
$('mic').onclick=listen
$('read').innerHTML=icon('audio')+'朗读'
$('read').onclick=read
$('zoom').onclick=()=>voice(s.large?9:8)
initStaff()
$('user').onchange=e=>{u=+e.target.value;save();draw('已切换至'+name(),'init')}
document.addEventListener('keydown',e=>{
  if(e.altKey&&e.code==='KeyM'&&!e.repeat&&!$('guide').open&&!modal().open){e.preventDefault();listen()}
})
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.request!==undefined)return requestCover(+b.dataset.request)
  if(b.dataset.cover!==undefined)return approveCover(+b.dataset.cover)
  if(b.dataset.ics!==undefined)return calendarFile(+b.dataset.ics)
  if(b.hasAttribute('data-cancel'))return modal().close()
  if(modal().open&&(b.dataset.edit!==undefined||b.dataset.slot!==undefined||b.dataset.a==='manual'))modal().close()
  if(b.dataset.edit!==undefined)return editStaff(+b.dataset.edit)
  if(b.dataset.slot!==undefined)return manual(+b.dataset.slot)
  if(b.dataset.page!==undefined){page=+b.dataset.page;draw()}
  if(b.dataset.a)act(b.dataset.a)
})
window.addEventListener('storage',e=>{
  if(e.key===key&&e.newValue){
    if(modal().open)modal().close()
    s=load()||s
    initStaff()
    if(u>=names.length)u=0
    if(s.active)week=s.active.week
    draw('其他窗口的数据已更新。')
  }
})
matchMedia('(max-width:780px)').addEventListener('change',()=>{
  workspace()
  const prefs=document.querySelector('.prefs')
  if(prefs)prefs.open=!compact()
})
draw('','init')
save()
setInterval(tick,500)

function previewQuick(){
  const boxes=document.getElementsByName('available')
  const impacted=own().filter(r=>!boxes[4*r.d+r.t].checked)
  $('quickImpact').textContent=impacted.length?'有 '+impacted.length+' 班超出新时段，保存后将重新分配。'+impacted.map(label).join('、'):''
}
document.addEventListener('change',e=>{
  if(e.target.name==='available')previewQuick()
})

// Compact workspace and display preferences
function compact(){return s.large||matchMedia('(max-width:780px)').matches}
function workspace(){
  const root=document.documentElement,staff=[1,2,3].includes(page)
  root.dataset.side=staff?'staff':'shop'
  root.classList.toggle('simplified',compact())
  $('user').querySelectorAll('option').forEach((el,i)=>el.textContent=compact()?names[i]:pad(i+1)+'　'+names[i])
  root.dataset.theme=['tea','contrast'].includes(s.theme)?s.theme:'garden'
  $('role').textContent=staff?'店长视图':'员工视图'
  $('role').onclick=()=>{page=staff?0:1;filter=false;draw()}
  $('zoom').textContent=s.large?'标准版':'大字版'
  $('zoom').setAttribute('aria-label',s.large?'退出简洁大字版':'打开简洁大字版')
  $('theme').onclick=()=>{
    showEditor(`<div class="row between"><h2 id="editTitle">显示风格</h2><button data-cancel>关闭</button></div>
    <div class="themes">${[['garden','松林绿','清爽明亮'],['tea','暖茶色','柔和米色'],['contrast','高对比','深蓝白底 · 加粗边界']].map(([v,n,t])=>
      `<button data-style="${v}" aria-pressed="${root.dataset.theme===v}"><i aria-hidden="true"></i><span>${n}<small>${t}</small></span>${root.dataset.theme===v?icon('tick'):''}</button>`).join('')}</div>
    <p>配色与字号分别保存。切换配色不会清空正在填写的内容。</p>`)
    modal().querySelectorAll('[data-style]').forEach(b=>b.onclick=()=>{
      root.dataset.theme=s.theme=b.dataset.style;save();modal().close()
    })
  }
}
function shiftStart(r){return at(week,r.d,8+r.t*3)}
function nextShift(){
  const mine=own()
  return mine.find(r=>shiftStart(r)+span>Date.now())
}
function pending(){
  const w=current()
  return (w.requests||[]).filter(({k,id})=>w.roster[k]?.id===id&&shiftStart(w.roster[k])>Date.now()&&!locked().some(r=>indexOfSlot(r)===k))
}
function eligibleCover(k){
  const w=current(),r=w.roster[k]
  const load=names.map(()=>0)
  for(const x of w.roster)if(x.id>=0)load[x.id]++
  return names.map((n,id)=>({n,id,count:load[id]})).filter(({id})=>
    toGrid(w.windows[id])[r.d][r.t]&&!w.roster.some(x=>x.id===id&&x.d===r.d)
  ).sort((a,b)=>a.count-b.count||a.id-b.id)
}
function shiftTools(r){
  const k=indexOfSlot(r)
  if(shiftStart(r)<=Date.now())return ''
  const pinned=locked().some(x=>indexOfSlot(x)===k)
  return `<div class="shiftTools"><button data-ics="${k}">${icon('calendar')}加入日历</button>
    ${pinned?'<span>固定班次，请联系店长</span>':`<button data-request="${k}">${pending().some(x=>x.k===k)?'撤回申请':'找人替班'}</button>`}</div>`
}
function followingShift(){
  const next=at(week,7)
  const roster=s.weeks[next]?.roster||plan(s.staff.map(p=>toGrid(p.usual)))
  return roster.find(x=>x.id===u)
}
function shiftHome(){
  const w=current(),r=nextShift(),active=s.active?.id===u?s.active:null
  const item=active||r, live=r&&shiftStart(r)<=Date.now()
  const trained=s.trained[u],go=trained||active?'clock':'learn'
  const upcoming=!item&&week===monday()?followingShift():null
  const notice=w.covered?.filter(x=>x.from===u||x.to===u).at(-1)
  const noticeRow=notice&&w.roster[notice.k]?.id===notice.to?w.roster[notice.k]:null
  return `<section class="shiftHome">
    <div class="row between homeHead"><h1>我的班次</h1><strong>${weekTitle()}　${date(0)} – ${date(6)}</strong></div>
    ${noticeRow?`<div class="receipt" role="status">${icon('tick')} ${label(noticeRow)} 已由${notice.to===u?'你':names[notice.to]}接班</div>`:''}
    <div class="ticket">
    <div class="ticketHead">${icon('bot')} ${active?(active.demo?'演练':'实计')+(active.start===null?'已暂停':'进行中'):live?'当前班次':r?'下一班':weekTitle()+'安排'}${item?`<b>${item.bot} 号机</b>`:''}</div>
    ${item?`<h2>${today(item.d)?'今天 · ':''}${days[item.d]}　${date(item.d)}</h2><div class="shiftTime">${times[item.t]}</div>
      ${button(go,active?'返回计时':trained?'前往计时':'开始上岗培训','primary',go==='clock'?'clock':'book')}
      ${active?'':shiftTools(item)}`:
      `<h2>${own().length?weekTitle()+'班次已结束':'这周暂无班次'}</h2>
      ${upcoming?`<div>下一班 · 下${days[upcoming.d]}　${date(upcoming.d+7)} · ${upcoming.bot} 号机</div><div class="shiftTime">${times[upcoming.t]}</div>`:''}
      ${week<=monday()?button('next',week<monday()?'查看本周':'查看下周','primary','calendar'):button('this','回到本周','primary','calendar')}`}
    </div>
    <details class="weekly"><summary>${weekTitle()}全部班次 · ${own().length} 班</summary>
    ${own().map(x=>`<div class="appointment">${icon('calendar')}<div><strong>${days[x.d]}　${date(x.d)}</strong><br>${times[x.t]} · ${x.bot} 号机</div>${x===r?'':shiftTools(x)}</div>`).join('')||'<p>暂无排班。</p>'}
    <div class="row">${week!==monday()?button('this','回到本周'):''}${week===monday()?button('next','查看下周'):''}</div></details>
    ${week!==monday()&&item?button('this','回到本周'):''}
    </section>`
}
function coverInbox(){
  const rows=pending()
  if(!rows.length)return ''
  return `<section class="board requests"><h2>替班申请 · ${rows.length}</h2>${rows.map(({id,k})=>`<div class="line">
  <span><b>${names[id]}</b>　${label(current().roster[k])}</span><button class="primary" data-cover="${k}">查看人选 · ${eligibleCover(k).length}</button></div>`).join('')}</section>`
}
function requestCover(k){
  const w=current(),r=w.roster[k],rows=pending(),cancel=rows.some(x=>x.k===k)
  if(r.id!==u||shiftStart(r)<=Date.now()||locked().some(x=>indexOfSlot(x)===k))return draw('该班次已开始或已固定，请联系店长。')
  showEditor(`<div class="row between"><h2 id="editTitle">${cancel?'撤回申请':'找人替班'}</h2><button data-cancel>取消</button></div>
    <p>${label(r)}</p><p>确认替班前仍由你值班。本机申请仅在当前浏览器可见。异地沟通请复制班次后发给店长。</p>
    ${cancel?'':`<button id="copyShift">复制替班信息</button><div id="copyResult" role="status"></div>`}
    <button class="primary" id="sendCover">${cancel?'确认撤回':'提交本机申请'}</button>`)
  if(!cancel)$('copyShift').onclick=async()=>{
    const text=`请帮忙协调替班。员工 ${pad(u+1)}，${label(r)}。请确认接班人后回复。`
    const status=$('copyResult')
    try{await navigator.clipboard.writeText(text);status.textContent='已复制，请粘贴发给店长。'}
    catch{status.textContent='请选中并复制下方文字。';const box=document.createElement('textarea');box.value=text;box.readOnly=true;box.setAttribute('aria-label','替班信息');status.append(box);box.select()}
  }
  $('sendCover').onclick=()=>{
    modal().close()
    if(shiftStart(r)<=Date.now())return draw('班次已经开始，请联系店长。')
    w.requests=cancel?rows.filter(x=>x.k!==k):[...rows,{k,id:u}]
    save();draw(cancel?'申请已撤回。':'等待店长确认，原班次仍保留。')
  }
}
function approveCover(k){
  const w=current(),r=w.roster[k],people=eligibleCover(k)
  showEditor(`<div class="row between"><h2 id="editTitle">确认替班</h2><button data-cancel>关闭</button></div>
   <p>${names[r.id]}　${label(r)}</p>
   ${people.length?`<label>可接整班且当天无班，按周班数排序<select id="relief">${people.map(p=>`<option value="${p.id}">${p.n} · ${p.count} 班</option>`).join('')}</select></label>
   <div id="trainingStatus" role="status"></div>
   <p>仅变更并固定这个岗位，其他班次不动。原员工该时段将设为不可用。</p>
   <label class="choice"><input type="checkbox" id="agreed">已与接班同事确认</label>
   <button class="primary" id="assign" disabled>确认替班</button>`:'<p>没有合适的人选，原班保留。请与同事核对可用时间后再试。</p>'}
   <div id="issue" tabindex="-1" role="alert"></div>`)
  if(!people.length)return
  $('relief').onchange=()=>{
    $('agreed').checked=false;$('assign').disabled=true
    $('trainingStatus').textContent=names[+$('relief').value]+(s.trained[$('relief').value]?'已通过培训':'需在上岗前完成培训')
  }
  $('relief').onchange()
  $('agreed').onchange=()=>{$('assign').disabled=!$('agreed').checked}
  $('assign').onclick=()=>{
    const id=+$('relief').value
    if(s.active)return failEditor('请先结束当前计时。')
    if(!$('agreed').checked||!pending().some(x=>x.k===k)||!eligibleCover(k).some(x=>x.id===id))return failEditor('安排已变化，请重新确认。')
    const windows=w.windows.slice(),day=cloneWindows(windows[r.id])
    day[r.d]=toggleRange(day[r.d],r.t,false);windows[r.id]=day
    const roster=w.roster.slice();roster[k]={...r,id}
    const pins=[...w.pins,roster[k]]
    if(inspectWeek({windows,roster,pins},fixed()).issues.length)return failEditor('存在冲突，请先检查排班看板。')
    Object.assign(w,{roster,pins,windows,grid:windows.map(toGrid),requests:pending().filter(x=>x.k!==k)})
    ;(w.covered??=[]).push({k,from:r.id,to:id})
    modal().close();save();draw(`${names[id]} 已接替 ${names[r.id]}，其余岗位未变。`)
  }
}
function calendarFile(k){
  const r=current().roster[k]
  if(r.id!==u||shiftStart(r)<=Date.now())return msg('班次已变动或已开始，请刷新班表。')
  const start=shiftStart(r)
  const utc=t=>new Date(t).toISOString().replace(/[-:]/g,'').replace('.000','')
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Yixi Coffee//Roster//ZH','BEGIN:VEVENT',
    'UID:'+start+'-'+u+'-'+r.bot+'@yixi34','DTSTAMP:'+utc(Date.now()),'DTSTART:'+utc(start),'DTEND:'+utc(start+span),
    'SUMMARY:一席咖啡 · '+r.bot+' 号机值班','BEGIN:VALARM','TRIGGER:-PT15M','ACTION:DISPLAY','DESCRIPTION:准备上岗','END:VALARM','END:VEVENT','END:VCALENDAR','']
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}))
  a.download='一席咖啡-'+utc(start).slice(0,8)+'.ics';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  msg('请在日历中打开文件并确认提前 15 分钟提醒。调班后请手动更新日历。')
}

