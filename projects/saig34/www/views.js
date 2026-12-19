'use strict'
const boardHashes=['#week','#day','#check']
let viewMode=Math.max(0,boardHashes.indexOf(location.hash))
let viewDay=(new Date().getDay()+6)%7
let viewPerson=-1
const briefTime=t=>rangeLabel([startMinute(t),startMinute(t)+180])
const hoursOf=day=>day.map(rangeLabel).join(' / ')||'休息'
const longHours=day=>day.map(([a,b])=>hhmm(a)+'–'+hhmm(b)).join('、')||'休息'
const hasIssue=list=>list.some(c=>c.reasons.size)
const totalSlots=schedule=>schedule.reduce((sum,day)=>sum+day.length,0)
const modeNames=['全员周表','每日时间轴','冲突与空缺']
function setViewHash(){
  const dest=page===5?boardHashes[viewMode]:''
  if(location.hash!==dest&&(dest||boardHashes.includes(location.hash))){
    try{history.replaceState(null,'',dest||location.href.split('#')[0])}catch{}
  }
}
function timeline(ranges,entries,big=false){
  const bar=(a,b,cls,txt)=>{
    const start=Math.max(480,a),end=Math.min(1200,b)
    if(end<=start)return ''
    return `<span class="${cls}" style="left:${(start-480)/7.2}%;width:${(end-start)/7.2}%">${txt}</span>`
  }
  return `<div class="track ${big?'longTrack':''}" aria-hidden="true">
    ${ranges.map(([a,b])=>bar(a,b,'free','')).join('')}
    ${entries.map(c=>bar(startMinute(c.t),startMinute(c.t)+180,c.reasons.size?'collision':'booked',big?c.bot+' 号机':'')).join('')}
  </div>`
}
function viewLegend(){
  return `<div class="keyLine"><span><i class="free"></i>可用</span><span><i class="booked"></i>已排</span><span><i class="collision"></i>冲突</span><span><i class="offDuty"></i>不可用</span></div>`
}
function personLink(id,stats){
  const list=stats.byPerson[id]
  const n=totalSlots(list)
  return `<button class="personLink" data-person="${id}" aria-label="查看${names[id]}的整周详情，共${n}班">
  <strong>${names[id]}</strong><small>${viewMode===1?'本周 ':''}${n} 班 · ${n*3} 小时</small></button>`
}
function weekGrid(w,stats,ids){
  return `<div class="weekGrid">
  <div class="wkRow wkHead"><strong>员工 / 周工时</strong>${days.map((d,i)=>`<button data-daypick="${i}" class="${today(i)?'isToday':''}" aria-label="查看${d}时间轴">${d}　${date(i)}</button>`).join('')}</div>
  ${ids.map(id=>`<section class="wkRow wkBody" aria-label="${names[id]} 的周班表">
  ${personLink(id,stats)}
  ${w.windows[id].map((ranges,d)=>{
    const list=stats.byPerson[id][d]
    const error=hasIssue(list)
    const subtitle=list.map(c=>briefTime(c.t)).join('、')
    return `<div class="wkCell ${error?'trouble':list.length?'hasShift':!ranges.length?'resting':''}" data-detail="${id}" title="${names[id]} · ${days[d]}　可用 ${longHours(ranges)}　${list.map(c=>times[c.t]+' '+c.bot+' 号机').join('、')||'未排班'}">
      <span class="dLabel dayName">${days[d]}</span>
      <span class="rangeTxt">${ranges.length?'可 '+hoursOf(ranges):'休息'}</span>
      ${timeline(ranges,list)}
      <strong>${error?'冲突 ':list.length?'班 ':''}${subtitle||(!ranges.length?'':'未排')}</strong>
    </div>`
  }).join('')}</section>`).join('')}</div>`
}
function dayGrid(w,stats,ids){
  const d=viewDay
  const count=ids.filter(id=>stats.byPerson[id][d].length).length
  const available=ids.filter(id=>stats.availability[id][d].some(Boolean)).length
  const marks=`<div class="scale" aria-hidden="true">${['08','11','14','17','20'].map(x=>`<b>${x}:00</b>`).join('')}</div>`
  return `<div class="dayStrip">${days.map((day,i)=>`<button data-daypick="${i}" aria-pressed="${d===i}">${day}<small>${date(i)}</small></button>`).join('')}</div>
    <div class="dayInfo">${days[d]}　可覆盖整班 ${available} 人　·　已排 ${count} 人</div>
    <div class="dayList"><div class="axisRow timeHead"><span>员工</span><span>可用时间</span>${marks}<span>已排时间</span></div>
    ${ids.map(id=>{
      const ranges=w.windows[id][d],list=stats.byPerson[id][d]
      return `<section aria-label="${names[id]} ${days[d]}" class="axisRow timeBody ${hasIssue(list)?'trouble':''}" data-detail="${id}">
        ${personLink(id,stats)}
        <div class="timesText"><span class="dLabel">可用 </span>${longHours(ranges)}</div>
        <div class="axisTrack">${marks}${timeline(ranges,list,true)}</div>
        <div class="assignedTime">${list.map(c=>`<strong>${c.reasons.size?'冲突 ':''}${times[c.t]}</strong> <small>${c.bot} 号机</small>`).join('<br>')||(ranges.length&&!stats.availability[id][d].some(Boolean)?'不足完整班次':'未排班')}</div>
      </section>`
    }).join('')}</div>`
}
function auditGrid(w,stats){
  const {issues,gaps,cells}=stats
  function notices(c){
    const extra=c.ids.map(i=>names[i]?names[i]+' 可用 '+longHours(w.windows[i][c.d]):'未登记员工').join('，')
    const eligible=stats.availability.filter((g,id)=>g[c.d][c.t]&&!stats.byPerson[id][c.d].length).length
    const reason=c.reasons.size?[...c.reasons].join('、'):c.pin?'手动留空':'缺少值班员工'
    const info=c.reasons.size?extra:(eligible?'当天还有 '+eligible+' 位可用且未排班的同事。':'当天没有可直接补班的空闲同事，可调整时段或新增员工。')
    return `<div class="problemLine"><div><strong>${label(c)}</strong>　<b class="${c.reasons.size?'warn':'gapTxt'}">${reason}</b>
      <div>${info}</div></div><div class="row">${c.ids.filter(i=>names[i]).map(i=>`<button data-edit="${i}">修改${names[i]}</button>`).join('')}
      <button data-slot="${c.k}">${c.ids.length?'调整班次':'补班'}</button></div></div>`
  }
  return `<div class="inspection">
    <div class="auditNote ${issues.length?'trouble':''}"><h2>${issues.length?'发现 '+issues.length+' 个冲突岗位':icon('tick')+' 未发现排班冲突'}</h2>
    <div>已核对个人可用时段、每天最多一班、机器人占用及固定安排。${gaps.length?'另有 '+gaps.length+' 个岗位待补。':'全周 56 个岗位均有人值班。'}</div></div>
    ${issues.map(notices).join('')}${gaps.filter(c=>!c.reasons.size).map(notices).join('')}
    <div class="row between"><h2>各时段岗位覆盖</h2><span>每个时段需要 2 人，点格子查看详情</span></div>
    <div class="heatGrid"><span></span>${days.map((day,d)=>`<strong>${day} <small>${date(d)}</small></strong>`).join('')}
    ${times.map((t,i)=>`<strong>${briefTime(i)} 时</strong>`+days.map((day,d)=>{
      const n=8*d+2*i,pair=cells.slice(n,n+2)
      const total=pair.filter(c=>c.ids.length).length
      const bad=hasIssue(pair)
      const text=bad?'冲突':total<2?'缺'+(2-total):'2/2'
      return `<button class="${bad?'trouble':total<2?'missing':''}" style="--seq:${d*4+i}" data-short="${day} ${briefTime(i)}" data-pair="${n}" aria-label="${day} ${t} ${text}">${text}</button>`
    }).join('')).join('')}</div></div>`
}
function dashboard(){
  const w=current(),stats=inspectWeek(w,fixed())
  if(viewPerson>=names.length)viewPerson=-1
  const ids=names.map((_,i)=>i).filter(i=>viewPerson<0||viewPerson===i)
  const n=stats.byPerson.filter(schedule=>totalSlots(schedule)).length
  const metrics=[
    ['已排岗位',56-stats.gaps.length,'/ 56','calendar',0],
    ['已排员工',n,'/ '+names.length,'person',0],
    ['冲突岗位',stats.issues.length,'个','alert',2],
    ['待补岗位',stats.gaps.length,'个','vacancy',2]
  ]
  return `<div class="row between vizTitle"><div class="row intro"><h1>排班看板</h1><span>${weekTitle()}　${date(0)} – ${date(6)}</span></div>
    <div class="row">${week>=monday()?button('prev','上一周'):''}${week!==monday()?button('this','回本周'):''}${week<=monday()?button('next','下一周'):''}</div></div>
    <div class="vizMetrics">${metrics.map(([txt,val,unit,sym,to],i)=>`<button data-visual="${to}" class="stat ${i>1&&val?(i===2?'badStat':'gapStat'):''}"><i>${icon(sym)}</i><span>${txt}<strong>${val} <small>${unit}</small></strong></span></button>`).join('')}</div>
    <section class="board vizPanel"><div class="row between vizTools">
    <div class="segment">${modeNames.map((txt,i)=>`<button aria-pressed="${i===viewMode}" data-visual="${i}">${txt}</button>`).join('')}</div>
    ${viewMode===2?button('plan','重新排班','primary','magic'):`<select id="viewPerson" aria-label="筛选员工"><option value="-1">全部员工（${names.length}）</option>${names.map((n,i)=>`<option value="${i}" ${i===viewPerson?'selected':''}>${n}</option>`).join('')}</select>`}
    </div>
    ${viewMode===2?auditGrid(w,stats):`<div class="row between vizKey">${viewLegend()}<span>时间条显示 08–20 时，点姓名可查看详情或修改</span></div>${viewMode===0?weekGrid(w,stats,ids):dayGrid(w,stats,ids)}`}</section>`
}
function personDetails(id){
  const w=current(),stats=inspectWeek(w,fixed())
  const list=stats.byPerson[id],n=totalSlots(list)
  showEditor(`<div class="row between"><h2 id="editTitle">${names[id]} · ${n} 班 / ${n*3} 小时</h2><button data-cancel>关闭</button></div>
    <p>${date(0)} – ${date(6)}　点班次可以查看或调班。</p>
    ${viewLegend()}
    ${list.map((entries,d)=>`<div class="detailRow ${hasIssue(entries)?'trouble':''}">
      <b>${days[d]}</b><div><div>可用　${longHours(w.windows[id][d])}</div>
      ${timeline(w.windows[id][d],entries)}</div>
      <div>${entries.map(c=>`<button data-slot="${c.k}">${times[c.t]} · ${c.bot} 号机${c.pin?' · 固定':''}</button>${c.reasons.size?`<strong class="warn">${[...c.reasons].join('、')}</strong>`:''}`).join('')||'未排班'}</div></div>`).join('')}
      <div class="buttons row between">${button('manual','手动排班')}<button class="primary" data-edit="${id}">修改可用时间</button></div>`)
}
function pairDetails(k){
  const stats=inspectWeek(current(),fixed())
  const {d,t}=stats.cells[k]
  const candidates=names.filter((_,i)=>stats.availability[i][d][t]&&!stats.byPerson[i][d].length)
  showEditor(`<div class="row between"><h2 id="editTitle">${days[d]} ${date(d)}　${times[t]}</h2><button data-cancel>关闭</button></div>
    ${stats.cells.slice(k,k+2).map(c=>`<div class="detailRow">
    <b>${c.bot} 号</b><div>${c.ids.map(i=>names[i]||'未登记').join('、')||'待补'}${c.pin?' · 固定':''}
    <div class="warn">${[...c.reasons].join('、')}</div></div><button data-slot="${c.k}">${c.ids.length?'查看或调班':'安排补班'}</button></div>`).join('')}
    <p>当天未排班且时段可用的同事　${candidates.join('、')||'暂无'}</p>`)
}
document.addEventListener('change',e=>{
  if(e.target.id==='viewPerson'){
    viewPerson=Number(e.target.value)
    draw('','init')
    $('viewPerson').focus({preventScroll:true})
  }
})
document.addEventListener('click',e=>{
  const item=e.target.closest('[data-visual],[data-daypick],[data-person],[data-detail],[data-pair]')
  if(!item)return
  const {visual,daypick,person,detail,pair}=item.dataset
  if(person!==undefined||detail!==undefined)return personDetails(Number(person??detail))
  if(pair!==undefined)return pairDetails(Number(pair))
  if(daypick!==undefined){viewDay=Number(daypick);viewMode=1}
  else{
    viewMode=Number(visual)
    if(item.classList.contains('stat'))viewPerson=-1
  }
  draw('','init')
  const focus=daypick===undefined?document.querySelector('.vizTools [aria-pressed=true]'):document.querySelector('.dayStrip [aria-pressed=true]')
  focus.focus({preventScroll:true})
})



window.addEventListener('hashchange',()=>{
  const target=boardHashes.indexOf(location.hash)
  if(target<0)return
  if(modal().open)modal().close()
  viewMode=target
  page=5
  draw()
})
