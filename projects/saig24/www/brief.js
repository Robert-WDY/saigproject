// Optional inputs are separate from public ticket fields. Reference notes never go to AI.
const extraKeys=['organizer','audience','bring','resources','requirements','reference']
function extraFields(){
 return '<details class="briefInputs" id="more"><summary>补充活动信息 <small id="moreCount">选填 · 时长、总预算、其他要求</small></summary>'+
 '<div class="pair"><label>时长（分钟）<input type="number" id="duration" value="90" min="30" max="240" inputmode="numeric" required></label>'+
 '<label>总预算上限（元）<input type="number" id="budget" min="0" max="1000000" inputmode="numeric" placeholder="不限"></label></div>'+
 '<h3>报名页公开显示</h3>'+
 '<label>主办方<input id="organizer" maxlength="36" placeholder="例如，江岸读书会"></label>'+
 '<label>适合人群<input id="audience" maxlength="60" placeholder="例如，亲子家庭，零基础可参加"></label>'+
 '<label>参加须知<input id="bring" maxlength="120" placeholder="如自带画板、雨天集合点"></label>'+
 '<h3>给 AI 的策划要求</h3><small>内容可能被写入文案，请勿填写隐私信息。</small>'+
 '<label>已有资源<input id="resources" maxlength="180" placeholder="场地、志愿者、已有物料"></label>'+
 '<label>其他要求<textarea id="requirements" maxlength="400" placeholder="活动目标、必做环节、场地限制等"></textarea></label>'+
 '<label>参考资料 <small>仅主办方可见，不发给 AI</small><input id="reference" maxlength="240" placeholder="如场地确认单第 3 条、资料网址"></label></details>'
}
function extraData(){
 const data={duration:+v('duration')}
 if(v('budget')!=='')data.budget=+v('budget')
 extraKeys.forEach(k=>{if(v(k))data[k]=v(k)})
 return data
}
const draftKey=key+'-draft'
function rememberForm(){
 markPreset()
 const extra=extraData()
 const count=Object.keys(extra).length-(extra.duration===90?1:0)
 $('durationBadge').textContent='免费预约 · '+(extra.duration||'—')+' 分钟'
 $('moreCount').textContent=count?'已补充 '+count+' 项':'选填 · 时长、总预算、其他要求'
 const fields={}
 for(const input of $('new').querySelectorAll('input,textarea'))fields[input.id]=input.value
 try{sessionStorage.setItem(draftKey,JSON.stringify(fields))}catch{}
}
function initForm(){
 try{
  const draft=JSON.parse(sessionStorage.getItem(draftKey)||'{}')
  for(const input of $('new').querySelectorAll('input,textarea'))if(typeof draft[input.id]==='string')input.value=draft[input.id]
 }catch{}
 rememberForm()
 $('new').oninput=rememberForm
 $('new').addEventListener('invalid',event=>{if(event.target.closest('#more'))$('more').open=true},true)
}
function publicLines(){
 return [['主办方',a.organizer],['适合人群',a.audience],['参加须知',a.bring]].filter(x=>x[1]).map(([k,x])=>k+'　'+x)
}
function timing(i){
 const period=a.plan.trace?.schedule[i]||when[i]
 if(!i)return period
 const delta=i===1?-30:parseInt(period,10)
 const at=local(a.time+delta*60000)
 return (at.slice(0,10)===local(a.time).slice(0,10)?'':at.slice(5,10)+' ')+at.slice(11)+' · '+period
}
function logged(i){
 return a.plan.changes?.[i]||[]
}
function lastChange(i){
 return logged(i).at(-1)||{done:false,note:''}
}
function currentStep(i){
 const [role,task]=a.plan.steps[i],entry=lastChange(i)
 return [entry.role||role,entry.task||task]
}
function edits(i){
 const [role,task]=a.plan.steps[i],x=v('role'+i),y=v('body'+i)
 return {role:x===role?'':x,task:y===task?'':y,note:v('note'+i)}
}
function unsaved(i){
 const previous=lastChange(i)
 return Object.entries(edits(i)).some(([k,v])=>v!==(previous[k]||''))
}
function progressText(){
 return '已完成 '+a.plan.steps.filter((_,i)=>lastChange(i).done).length+' / '+a.plan.steps.length
}
function traceText(i){
 const p=a.plan,t=p.trace
 if(!t)return '旧版活动未记录逐项依据。下列为原活动信息，不代表已核实。\n原建议　'+p.steps[i].join(' · ')+'\n'+a.name+' · '+fmt(a.time)+' · '+a.place+' · '+a.limit+' 人'
 const keys=p.refs?.[i]||[]
 const inputs=keys.length?keys.map(k=>k+'　'+t.brief[k]).join('\n'):'AI 未标注具体字段，请对照活动原始要求。'
 const time=i===0?'筹备阶段由系统预设。':'时间由系统按 '+t.brief['开始']+' 开始、共 '+t.brief['时长']+' 自动安排。'
 const original=p.rawTasks?.[i]
 return ['AI 建议 · '+t.model+' · '+fmt(t.generated),time,'模型标注的输入依据',inputs,
  'AI 原建议　'+p.steps[i][0]+' · '+(original||p.steps[i][1]),
  t.reference?'主办方参考资料（未自动核验）　'+t.reference:''].filter(Boolean).join('\n')
}
function historyText(i){
 const log=logged(i)
 return log.map((x,n)=>{
  const old=log[n-1]||{}, parts=[fmt(x.at)]
  if(x.done!==old.done)parts.push(x.done?'已完成':'待办')
  if((x.task||'')!==(old.task||'')||(x.role||'')!==(old.role||'')){
   parts.push(x.task||x.role?'主办方调整　'+(x.role||a.plan.steps[i][0])+' · '+(x.task||a.plan.steps[i][1]):'恢复初始建议')
  }
  if((x.note||'')!==(old.note||''))parts.push(x.note||'清除备注')
  return parts.join(' · ')
 }).join('\n')
}
function taskRow(i){
 const [role,task]=currentStep(i),x=lastChange(i)
 return '<div class="line task" id="task'+i+'"><label class="check"><input type="checkbox" data-task="'+i+'" '+(x.done?'checked':'')+'><span><mark>'+e(timing(i))+'</mark><b>'+e(role)+'</b><span class="taskBody">'+e(task)+'</span></span></label>'+
 '<details><summary>依据与修改'+(logged(i).length?' · '+logged(i).length+' 条':'')+'</summary>'+
 '<div class="pre source">'+e(traceText(i))+'</div>'+
 '<label>负责人或角色<input id="role'+i+'" maxlength="36" value="'+e(role)+'"></label>'+
 '<label>执行内容<textarea id="body'+i+'" maxlength="240">'+e(task)+'</textarea></label>'+
 '<label>执行备注或凭据 <small>仅主办方可见</small><input id="note'+i+'" maxlength="240" placeholder="如场地确认单编号、物料核对结果" value="'+e(x.note)+'"></label>'+
 btn('保存本项','note'+i)+'<div class="pre historyLog">'+e(historyText(i))+'</div></details></div>'
}
async function recordTask(i,patch){
 const row=$('task'+i), box=row.querySelector('input'), input=$('note'+i)
 const prev=lastChange(i)
 row.querySelectorAll('input,textarea').forEach(el=>el.disabled=true)
 try{
  const {log}=await api('task',{...credentials(),index:i,revision:logged(i).length,...patch})
  const changes={...a.plan.changes,[i]:log}
  a={...a,plan:{...a.plan,changes}}
  box.checked=lastChange(i).done
  row.querySelector('summary').textContent='依据与修改'+(log.length?' · '+log.length+' 条':'')
  row.querySelector('.historyLog').textContent=historyText(i)
  const [role,task]=currentStep(i)
  row.querySelector('b').textContent=role
  row.querySelector('.taskBody').textContent=task
  $('progress').textContent=progressText()
  if('note' in patch){
   input.value=lastChange(i).note
   $('role'+i).value=role;$('body'+i).value=task
   say('已保存本项，原建议可在依据中查看')
  }
 }catch(err){box.checked=prev.done;throw err}
 finally{row.querySelectorAll('input,textarea').forEach(el=>el.disabled=false)}
}
document.addEventListener('change',event=>{
 const node=event.target
 if(!node.matches('[data-task]'))return
 const i=Number(node.dataset.task)
 if(busy){node.checked=lastChange(i).done;say('正在保存上一项，请稍后再试');return}
 run(()=>recordTask(i,{done:node.checked}))
})
function originText(){
 const t=a.plan.trace
 if(!t)return '旧版仅保留活动信息，未记录详细输入。\n'+a.name+' · '+fmt(a.time)+' · '+a.place+' · '+a.limit+' 人'
 return [...Object.entries(t.brief).map(([k,x])=>k+'　'+x),t.reference?'主办方参考资料　'+t.reference:'','生成时间　'+fmt(t.generated)+' · '+t.model].filter(Boolean).join('\n')
}
