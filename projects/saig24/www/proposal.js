// Currency calculations use integer cents. The service keeps organizer edits separate from public tickets.
const cents=n=>Math.round(Number(n||0)*100)
const money=n=>'¥'+(n/100).toLocaleString('zh-CN',{minimumFractionDigits:n%100?2:0,maximumFractionDigits:2})
function figures(p){
 const staff=(p.staff||[]).reduce((sum,[,n,rate])=>sum+Number(n)*cents(rate),0)
 const materials=p.materials.reduce((sum,[,value])=>sum+cents(value),0)
 const budget=Object.hasOwn(p,'budget')?p.budget:p.trace?.budget
 const total=staff+materials
 const diff=budget==null?null:cents(budget)-total
 return {staff,materials,budget,total,diff}
}
function balanceLabel(x){
 if(x.diff===null)return '未设预算上限'
 return '上限 '+money(cents(x.budget))+' · '+(x.diff<0?'超出 '+money(-x.diff):'剩余 '+money(x.diff))
}
function proposalTitle(p){return p.title||a.name}
const fields={title:'方案标题',intro:'活动目标',backup:'现场预案',budget:'总预算',staff:'人员费用',materials:'物料与场地'}
function revisions(p){
 const lines=(p.amendments||[]).map(x=>fmt(x.at)+'　主办方修改'+x.fields.map(k=>fields[k]).join('、'))
 if(p.initial){
  const o=p.initial
  lines.push('初始方案',o.title||a.name,o.intro,'原总预算上限　'+(o.budget==null?'未设':money(cents(o.budget))),
   ...(o.staff||[]).map(([r,n,f])=>r+'　'+n+' 人 × '+money(cents(f))),
   ...(o.materials||[]).map(([m,f])=>m+'　'+money(cents(f))),o.backup)
 }
 return lines.join('\n')
}
function feePanel(p,x){
 const staff=(p.staff||[]).map(([role,n,rate])=>'<div class="costLine"><div>'+e(role)+'<small>'+n+' 人 × '+money(cents(rate))+' / 人</small></div><b>'+money(cents(rate)*n)+'</b></div>').join('')
 const materials=p.materials.map(([name,value])=>'<div class="costLine"><span>'+e(name)+'</span><b>'+money(cents(value))+'</b></div>').join('')
 const share=x.total?Math.round(100*x.staff/x.total):0
 return '<section class="expenseBox"><div class="ledger">'+
 '<div class="row"><span>'+(staff?'本场预计支出':'已列支出 · 人员待补')+'</span>'+btn('编辑预算','editBudget','onDark')+'</div>'+
 '<strong class="mainTotal">'+money(x.total)+'</strong><div class="leftover '+(x.diff<0?'over':'')+'">'+balanceLabel(x)+'</div>'+
 '<div class="expenseBar" aria-hidden="true"><span style="width:'+share+'%"></span></div>'+
 '<div class="row costLegend"><span>人员 '+(staff?money(x.staff):'待补充')+'</span><span>物料与场地 '+money(x.materials)+'</span></div></div>'+
 '<div class="costBody"><h3>人员费用 <small>按每人每场计算</small></h3>'+
 (staff||'<p class="missing">这场活动尚未单列人员费。请核对原预算，避免重复计费。</p>')+
 '<details class="materialList" '+(matchMedia('(min-width:791px)').matches?'open':'')+'><summary>物料与场地　'+money(x.materials)+'</summary>'+(materials||'<small>暂无支出</small>')+'</details>'+
 '<p class="costNote">'+(p.planRevision?'主办方已编辑':'AI 估算')+' · 支出以实际结算为准</p></div></section>'
}
function plan(){
 const p=a.plan,x=figures(p)
 return '<div class="planHead"><div><span class="eyebrow">活动策划案　/　'+a.limit+' 人　·　'+a.duration+' 分钟</span><h1>'+e(proposalTitle(p))+'</h1>'+
 '<p>'+fmt(a.time)+'　·　'+e(a.place)+'</p></div><div class="planTools">'+btn('编辑策划案','editPlan','primary')+btn('导出','plan')+btn('分享海报','nav3')+'</div></div>'+
 (drawing()||!hasArt()?'<p class="artState muted" id="artState">'+e(artStatus())+'</p>':'')+
 '<div class="planGrid"><div class="expenses">'+feePanel(p,x)+'</div>'+
 '<section class="outline"><div class="row"><h2>执行清单</h2><span class="badge" id="progress">'+progressText()+'</span></div>'+
 '<p class="goal pre">'+e(p.intro)+'</p><details class="origin"><summary>原始要求与修改记录</summary>'+
 '<div class="pre source">'+e(originText()+(p.initial?'\n\n'+revisions(p):''))+'</div></details>'+
 '<small>勾选记录完成时间，展开可改分工和执行内容。</small>'+p.steps.map((_,i)=>taskRow(i)).join('')+'</section>'+
 '<section class="backup"><div class="row"><h2>现场预案</h2>'+btn('修改','editBackup','subtle')+'</div><p class="pre">'+e(p.backup)+'</p></section></div>'
}
function planText(){
 const p=a.plan,x=figures(p)
 return [proposalTitle(p),a.name+' · '+fmt(a.time)+' · '+a.place+' · '+a.limit+' 人 · '+a.duration+' 分钟',p.intro,
  '支出预算（估算，以实际结算为准）','人员费用　'+(p.staff?.length?money(x.staff):'待补充，未单独计入'),
  ...(p.staff||[]).map(([role,n,f])=>role+'　'+n+' 人 × '+money(cents(f))+' / 人 = '+money(n*cents(f))),
  '物料与场地　'+money(x.materials),...p.materials.map(([m,f])=>m+'　'+money(cents(f))),
  '合计 '+money(x.total)+'　'+balanceLabel(x),'执行清单 · '+progressText(),
  ...p.steps.map((_,i)=>[(lastChange(i).done?'☑ ':'☐ ')+timing(i)+'　'+currentStep(i).join('　'),traceText(i),historyText(i)].filter(Boolean).join('\n')),
  '现场预案',p.backup,'原始要求',originText(),revisions(p)].filter(Boolean).join('\n\n')
}
function costRow(kind,values){
 const staff=kind==='staff', [label,n,rate]=values||(staff?['',1,0]:['',0])
 return '<div class="editLine '+kind+'"><input class="feeName" required maxlength="'+(staff?36:100)+'" aria-label="'+(staff?'岗位':'物料或场地')+'" placeholder="'+(staff?'岗位名称':'项目名称')+'" value="'+e(label)+'">'+
 (staff?'<input class="people" type="number" inputmode="numeric" aria-label="人数" required min="1" max="300" step="1" value="'+n+'">':'')+
 '<input class="charge" type="number" aria-label="'+(staff?'每人费用':'项目总价')+'" inputmode="decimal" required min="0" step=".01" max="1000000" value="'+(staff?rate:n)+'">'+
 '<button type="button" class="remove" aria-label="移除此项">×</button></div>'
}
function gather(){
 const rows=kind=>Array.from($(kind+'Lines').children,el=>Array.from(el.querySelectorAll('input'),node=>node.type==='number'?Number(node.value):node.value.trim()))
 return {title:v('proposalName'),intro:v('purpose'),backup:v('precautions'),budget:v('ceiling')===''?null:+v('ceiling'),staff:rows('staff'),materials:rows('materials')}
}
function previewFees(){
 const x=figures(gather())
 $('liveTotal').textContent=money(x.total)
 $('liveBalance').textContent=balanceLabel(x)
 $('liveBalance').classList.toggle('negative',x.diff<0)
 $('staffTotal').textContent=money(x.staff)
 $('materialsTotal').textContent=money(x.materials)
 $('emptyStaff').hidden=$('staffLines').children.length>0
 const remove=$('staffLines').querySelectorAll('button')
 remove.forEach(b=>b.disabled=remove.length===1&&Boolean(a.plan.staff?.length))
}
let initialEdit='',editingRevision=0
const editor=$('editor')
function closeEditor(){
 if(initialEdit===JSON.stringify(gather())||confirm('放弃本次未保存的修改？'))editor.close()
}
function openEditor(target){
 const p=a.plan,x=figures(p)
 editingRevision=p.planRevision||0
 const staff=p.staff||[]
 editor.innerHTML='<form id="proposalForm"><div class="editTop row"><h2 id="editorTitle">编辑策划案</h2><button id="exitEdit" type="button" class="subtle">取消</button></div>'+
 '<div class="editBody"><label>方案标题<input id="proposalName" maxlength="60" required value="'+e(proposalTitle(p))+'"></label>'+
 '<p class="note">只修改内部方案，报名页和已发布的海报保持不变。</p>'+
 '<label>活动目标<textarea id="purpose" maxlength="500" required>'+e(p.intro)+'</textarea></label>'+
 '<label id="feeStart">总预算上限（元）<input id="ceiling" type="number" inputmode="decimal" min="0" step=".01" max="1000000" placeholder="不限" value="'+(x.budget??'')+'"></label>'+
 '<div class="row"><h3>人员费用</h3><b id="staffTotal"></b></div>'+
 '<p class="note">按每人每场计算，无偿岗位填 0，同一人兼岗只计一次。</p>'+
 '<div class="editLine staff labels"><span>岗位</span><span>人数</span><span>元 / 人</span></div>'+
 '<p id="emptyStaff" class="note">本场尚未单列人员费，可点下方按钮添加岗位。</p><div id="staffLines">'+staff.map(r=>costRow('staff',r)).join('')+'</div><button type="button" data-add="staff">＋ 添加岗位</button>'+
 '<div class="row"><h3>物料与场地</h3><b id="materialsTotal"></b></div>'+
 '<div class="editLine materials labels"><span>项目与数量</span><span>总价（元）</span></div>'+
 '<div id="materialsLines">'+p.materials.map(r=>costRow('materials',r)).join('')+'</div><button type="button" data-add="materials">＋ 添加支出</button>'+
 '<label id="backupStart">现场预案<textarea id="precautions" required maxlength="500">'+e(p.backup)+'</textarea></label></div>'+
 '<div class="editBottom"><div id="editError" role="alert"></div><div class="row"><div aria-live="polite">合计 <b id="liveTotal"></b><small id="liveBalance"></small></div><button class="primary" id="saveProposal">保存修改</button></div></div></form>'
 initialEdit=JSON.stringify(gather())
 previewFees()
 editor.showModal()
 $('exitEdit').focus({preventScroll:true})
 if(target)$(target).scrollIntoView({block:'start'})
}
editor.addEventListener('cancel',ev=>{ev.preventDefault();if(!busy)closeEditor()})
editor.addEventListener('click',ev=>{
 const b=ev.target.closest('button')
 if(!b||busy)return
 if(b.id==='exitEdit')return closeEditor()
 if(b.dataset.add){
  const kind=b.dataset.add,rows=$(kind+'Lines')
  if(rows.children.length>=12){$('editError').textContent='每类最多 12 项';return}
  rows.insertAdjacentHTML('beforeend',costRow(kind))
  rows.lastElementChild.querySelector('input').focus()
 }else if(b.classList.contains('remove')){
  b.closest('.editLine').remove()
 }else return
 $('editError').textContent=''
 previewFees()
})
editor.addEventListener('input',()=>{$('editError').textContent='';previewFees()})
editor.addEventListener('submit',ev=>{
 ev.preventDefault()
 run(async()=>{
  const data=gather()
  if(!data.title||!data.intro||!data.backup||[...data.staff,...data.materials].some(r=>!r[0])){
   $('editError').textContent='请填写标题、目标、预案和每项支出的名称';return
  }
  if(new TextEncoder().encode(JSON.stringify(data)).length>7800){
   $('editError').textContent='内容过长，请精简项目描述后再保存';return
  }
  $('proposalForm').inert=true
  $('saveProposal').textContent='保存中…'
  try{
   const result=await api('proposal',{...credentials(),revision:editingRevision,...data})
   // Preserve the current server clock offset when changing the private proposal.
   adopt({...a,plan:result.plan,now:now()})
   editor.close()
   go(2)
   say('策划案已保存')
  }catch(err){
   $('editError').textContent=err.message
   $('proposalForm').inert=false
   $('saveProposal').textContent='保存修改'
  }
 })
})
