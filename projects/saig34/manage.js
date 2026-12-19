'use strict'
const emptyWeek=()=>days.map(()=>[])
const validNick=value=>/^[\p{L}\p{N}·]{1,10}$/u.test(value)&&value!=='待补'
const cloneWindows=windows=>windows.map(row=>row.map(pair=>pair.slice()))
function initStaff(){
  s.staff??=defaults().map((g,i)=>({nickname:seedNames[i],usual:toWindows(g)}))
  names=s.staff.map((p,i)=>validNick(p.nickname)?p.nickname:'同事'+pad(i+1))
  $('user').innerHTML=names.map((n,i)=>`<option value="${i}">${pad(i+1)}　${n}</option>`).join('')
  $('count').textContent=names.length
}
function getWeek(){
  const w=s.weeks[week]??={grid:s.staff.map(p=>toGrid(p.usual)),windows:s.staff.map(p=>cloneWindows(p.usual))}
  w.windows??=w.grid.map(toWindows)
  w.pins??=[]
  w.roster??=plan(w.grid)
  return w
}
function locked(){
  return [...fixed(),...current().pins]
}
function updateGrid(windows,id){
  const w=current()
  const grid=w.grid.slice()
  grid[id]=toGrid(windows)
  const next=plan(grid,locked(),w.roster)
  w.grid=grid
  w.windows[id]=windows
  w.roster=next
}
function quickUpdate(){
  const w=current()
  const checks=document.querySelectorAll('[name=available]')
  const windows=cloneWindows(w.windows[u])
  checks.forEach((el,k)=>{
    const d=Math.floor(k/4),t=k%4
    if(w.grid[u][d][t]!==el.checked)windows[d]=toggleRange(windows[d],t,el.checked)
  })
  updateGrid(windows,u)
}
const rangeLabel=([a,b])=>[a,b].map(n=>hhmm(n).replace(':00','')).join('–')
function team(){
  const w=current()
  const weekly=names.map(()=>0)
  for(const r of w.roster)if(r.id>=0)weekly[r.id]++
  return `<div class="row between title"><div class="row intro"><h1>员工管理</h1><span>${names.length} 位虚构员工　·　${weekTitle()} ${date(0)} – ${date(6)}</span></div>
    <div class="row">${button('overview','返回班表')}${button('addStaff','新增员工','primary','person')}</div></div>
    <section class="board"><div class="toolbar row between"><h2>每人可工作时段</h2><span>时间为 24 小时制，横线表示休息。仅匹配可完整覆盖的班次。</span></div>
    <div class="staffList"><div class="staffRow staffHead" aria-hidden="true"><span>员工</span>${days.map(d=>`<span>${d}</span>`).join('')}<span>已排</span><span>操作</span></div>
    ${names.map((n,id)=>`<section class="staffRow" aria-label="${n} 的可工作时段">
      <strong>${n}</strong>${w.windows[id].map((ranges,d)=>`<span class="dayRanges"><b>${days[d]} </b>${ranges.map(rangeLabel).join('<br>')||'<span class="muted">—<span class="sr">休息</span></span>'}</span>`).join('')}
      <span class="assigned">${weekly[id]} 班</span>
      <button data-edit="${id}" aria-label="修改${n}">修改</button></section>`).join('')}</div></section>`
}
const modal=()=>$('editor')
function showEditor(html){
  modal().innerHTML=html
  if(!modal().open)modal().showModal()
  modal().scrollTop=0
}
function failEditor(text){
  $('issue').textContent=text
  $('issue').focus()
}
function editorFoot(title){
  return `<div id="issue" role="alert" tabindex="-1"></div><div class="row between buttons"><button type="button" data-cancel>取消</button><button class="primary" type="submit">${title}</button></div>`
}
function rangeRow(d,a,b){
  return `<div class="rangeRow"><input type="time" step="60" aria-label="${days[d]}开始时间" required value="${hhmm(a)}"><span>至</span>
    <input type="time" step="60" aria-label="${days[d]}结束时间" required value="${hhmm(b)}">
    <button type="button" data-remove aria-label="移除${days[d]}时段">移除</button></div>`
}
function renderDay(d,ranges){
  const day=$('ranges'+d)
  day.innerHTML=ranges.map(pair=>rangeRow(d,...pair)).join('')
}
function readRanges(){
  return days.map((_,d)=>{
    const ranges=Array.from($('ranges'+d).querySelectorAll('.rangeRow'),row=>
      Array.from(row.querySelectorAll('input'),el=>el.valueAsNumber/60000))
    try{return mergeRanges(ranges)}catch(e){throw new Error(days[d]+'，'+e.message)}
  })
}
function previewHours(){
  const warning=$('impact')
  warning.innerHTML=''
  try{
    const grid=toGrid(readRanges())
    const id=Number($('staffForm').dataset.employee)
    const changed=current().roster.filter(r=>r.id===id&&!grid[r.d][r.t])
    if(changed.length){
      warning.innerHTML='<b>保存前检查 · '+changed.length+' 个现有班次超出新时段</b>'+changed.map(r=>{
        const key=indexOfSlot(r)
        const note=fixed().some(f=>indexOfSlot(f)===key)?'已有实计，请保留时段':current().pins.some(f=>indexOfSlot(f)===key)?'请先解除固定':'保存后将重新分配'
        return '<div>'+label(r)+' · '+note+'</div>'
      }).join('')
    }

    $('eligible').textContent=`可匹配 ${grid.flat().filter(Boolean).length} 个时段，最多可排 ${grid.filter(day=>day.some(Boolean)).length} 天。`
    $('issue').textContent=''
  }catch(e){$('eligible').textContent=e.message}
}
function editStaff(id){
  if(s.active)return msg('请先结束当前计时再修改员工。')
  const adding=id===names.length
  const ranges=adding?emptyWeek():current().windows[id]
  showEditor(`<form id="staffForm" data-employee="${id}">
    <div class="row between"><h2 id="editTitle">${adding?'新增员工':'修改员工'} · ${weekTitle()} ${date(0)} – ${date(6)}</h2>
    <button type="button" data-cancel>关闭</button></div>
    <label class="nickname">虚构昵称<input id="nickname" maxlength="10" required placeholder="例如 榛果" value="${names[id]||''}"></label>
    <div class="row between"><h3>每周可工作时段</h3><div class="row">
      <button type="button" data-fill="work">周一至周五 08–17</button><button type="button" data-fill="rest">全部休息</button></div></div>
    <p class="hint">时段只修改所选周。每天可分多段，留空表示休息，重叠或相接的时段会合并。</p>
    ${days.map((day,d)=>`<div class="editDay"><strong>${day}</strong><div id="ranges${d}" class="ranges"></div>
    <button type="button" data-add="${d}" aria-label="添加${day}时段">＋ 时段</button></div>`).join('')}
    <div id="impact" role="status"></div><div id="eligible" role="status"></div>
    <label class="choice"><input type="checkbox" id="usual" ${adding?'checked':''}>设为常用时段，仅新建的周沿用</label>
    ${editorFoot(adding?'添加并排班':'保存并重新排班')}</form>`)
  ranges.forEach((day,d)=>renderDay(d,day))
  previewHours()
  const form=$('staffForm')
  form.oninput=previewHours
  form.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.hasAttribute('data-remove'))b.closest('.rangeRow').remove()
    else if(b.dataset.add!==undefined){
      const d=+b.dataset.add,day=$('ranges'+d)
      const end=day.lastElementChild?.querySelectorAll('input')[1].valueAsNumber/60000
      const start=end>0&&end<=1260?end:480
      day.insertAdjacentHTML('beforeend',rangeRow(d,start,start+180))
      day.lastElementChild.querySelector('input').focus()
    }else if(b.dataset.fill){
      days.forEach((_,d)=>renderDay(d,b.dataset.fill==='work'&&d<5?[[480,1020]]:[]))
    }else return
    previewHours()
  }
  form.onsubmit=e=>{
    e.preventDefault()
    const nickname=$('nickname').value.trim()
    if(!validNick(nickname))return failEditor('请使用 1 至 10 个字母、汉字、数字或间隔号，不能使用“待补”。')
    if(names.some((n,i)=>i!==id&&n.toLowerCase()===nickname.toLowerCase()))return failEditor('这个昵称已有同事使用，请换一个虚构昵称。')
    try{
      const windows=readRanges()
      if(adding&&!windows.some(day=>day.length))return failEditor('请先为新员工添加至少一个可工作时段。')
      updateGrid(windows,id)
      if(adding){
        s.staff.push({nickname,usual:emptyWeek()})
        for(const [stamp,other] of Object.entries(s.weeks)){
          if(+stamp===week)continue
          other.windows??=other.grid.map(toWindows)
          other.grid.push(toGrid(emptyWeek()))
          other.windows.push(emptyWeek())
        }
      }
      s.staff[id].nickname=nickname
      if($('usual').checked)s.staff[id].usual=cloneWindows(windows)
      initStaff()
      u=id
      const count=own().length
      modal().close()
      save()
      draw(`已${adding?'添加':'更新'} ${nickname}，${weekTitle()}已排 ${count} 班。${count?'':'如需指定岗位，请在值班表中手动排班。'}`)
    }catch(err){failEditor(err.message)}
  }
  $('nickname').focus()
}
function slotButton(r){
  const k=indexOfSlot(r)
  const paid=fixed().some(f=>indexOfSlot(f)===k)
  const pin=current().pins.some(f=>indexOfSlot(f)===k)
  const text=r.id<0?'待补':names[r.id]+(r.id===u?' · 我':'')
  const tag=paid?'实计':pin?'固定':''
  return `<button class="slotBtn" data-slot="${k}" aria-label="${label(r)} ${text} ${tag} ${paid?'查看':'调班'}">
  <span class="${r.id<0?'warn':r.id===u?'me':''}">${text}</span>${tag?`<small>${tag}</small>`:''}</button>`
}
function manual(k=0){
  if(s.active)return msg('请先结束当前计时再手动排班。')
  const w=current()
  const options=(arr,v)=>arr.map((x,i)=>`<option value="${i}" ${i===v?'selected':''}>${x}</option>`).join('')
  const start=slotAt(k)
  showEditor(`<form id="manualForm"><div class="row between"><h2 id="editTitle">手动排班</h2><button type="button" data-cancel>关闭</button></div>
    <div class="row pickers">
      <label>日期<select id="manualDay">${options(days.map((d,i)=>d+' '+date(i)),start.d)}</select></label>
      <label>班次<select id="manualTime">${options(times,start.t)}</select></label>
      <label>机器人<select id="manualBot">${options(['1 号机','2 号机'],start.bot-1)}</select></label></div>
    <div id="candidates"></div><div id="changes" role="status"></div>
    ${editorFoot('保存调整')}</form>`)
  const form=$('manualForm')
  const submit=form.querySelector('[type=submit]')
  let next
  function preview(){
    next=null
    $('issue').textContent=''
    submit.disabled=true
    const value=$('candidate').value
    if(value===''){$('changes').textContent='请选择同事，或将岗位留空。';return}
    const pins=w.pins.filter(r=>indexOfSlot(r)!==k)
    if(value!=='auto')pins.push({...slotAt(k),id:Number(value)})
    try{
      const roster=plan(w.grid,[...fixed(),...pins],w.roster)
      const diff=roster.filter((r,j)=>r.id!==w.roster[j].id)
      const who=id=>names[id]||'待补'
      $('changes').innerHTML=`<strong>调整预览 · ${diff.length} 处变动，${roster.filter(r=>r.id<0).length} 岗待补</strong>
      ${diff.map(r=>`<div>${label(r)}　${who(w.roster[indexOfSlot(r)].id)} → ${who(r.id)}</div>`).join('')}`
      next={pins,roster}
      submit.disabled=false
    }catch(e){$('changes').textContent=e.message}
  }
  function refresh(){
    k=8*Number($('manualDay').value)+2*Number($('manualTime').value)+Number($('manualBot').value)
    const {id,d,t}=w.roster[k]
    const pinned=w.pins.some(r=>indexOfSlot(r)===k)
    $('issue').textContent=''
    $('changes').textContent=''
    next=null
    submit.disabled=true
    if(fixed().some(r=>indexOfSlot(r)===k)){
      $('candidates').textContent=names[id]+' 已有实计记录，此岗位不能修改。'
      return
    }
    const blocked=new Set(locked().filter(r=>r.d===d&&indexOfSlot(r)!==k).map(r=>r.id))
    const eligible=names.map((n,i)=>{
      if(!w.grid[i][d][t]||blocked.has(i))return ''
      const from=w.roster.find(r=>r.id===i&&r.d===d)
      const suffix=from?(i===id?'（当前值班）':'（调自 '+times[from.t]+' '+from.bot+' 号机）'):''
      return `<option value="${i}">${n}${suffix}</option>`
    }).filter(Boolean)
    $('candidates').innerHTML=`<p>当前安排　<strong>${names[id]||'待补'}</strong> · ${pinned?'手动固定':'自动排班'}</p>
      <label>指定员工 · ${eligible.length} 人可排<select id="candidate">
      <option value="">请选择</option>${eligible.join('')}
      <option value="-1">暂留空缺</option>${pinned?'<option value="auto">解除固定，恢复自动排班</option>':''}</select></label>
      <p class="hint">只列出完整可用且当天没有其他固定班次的同事。指定后将保留此安排，其他自动班次可能调整。</p>`
    preview()
  }
  form.onchange=e=>e.target.id==='candidate'?preview():refresh()
  form.onsubmit=e=>{
    e.preventDefault()
    if(!next)return
    Object.assign(w,next)
    filter=false
    modal().close()
    save()
    draw(label(w.roster[k])+' 已更新为 '+(names[w.roster[k].id]||'待补')+'。')
  }
  refresh()
}

