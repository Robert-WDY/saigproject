function counts(){
 return '<span class="count">'+a.total+' / '+a.limit+'</span> 人已报名　·　'+a.members.filter(x=>x.attended).length+' 人到场'
}
function roster(){
 const term=$('find')?v('find').toLowerCase():''
 const matches=a.members.filter(m=>m.name.toLowerCase().includes(term))
 return '<p>'+counts()+'</p>'+ (matches.map(m=>'<div class="row line"><strong>'+e(m.name)+'</strong>'+btn(m.attended?'已签到 · 撤销':'签到','check'+m.id,m.attended?'':'primary')+'</div>').join('')||'<p class="muted">'+(term?'未找到这个代号':'还没有人报名，可以先分享海报。')+'</p>')
}
function check(){
 if(!a)return
 if(guest&&!a.joined&&now()>=a.time&&$('join')&&!$('join').hidden)guestStatus()
 if($('artState')&&drawing()&&$('artState').textContent!==artStatus())$('artState').textContent=artStatus()
}
function registration(){
 return heading()+'<div class="cols attendance">'+box('现场签到','<input id="find" type="search" placeholder="搜索报名代号" aria-label="搜索报名代号"><div id="roster">'+roster()+'</div><small id="sync">名单自动同步 · 仅主办方可见</small><div class="actions">'+btn('刷新名单','refresh')+(a.closed||now()>=a.time?'<mark>已截止</mark>':btn('截止报名','close'))+'</div>')+
 '<div><section><div class="miniShare"><div id="miniPoster">'+posterBlock()+'</div><div><h2>选手报名</h2><small>点海报放大，或直接分享链接。</small>'+btn('海报与报名码','nav3')+'</div></div>'+shareButtons()+'</section>' +'</div></div>'
}
function summary(){
 const n=a.members.filter(x=>x.attended).length
 return a.name+' · '+fmt(a.time)+' · '+a.place+'\n报名 '+a.total+' 人，实到 '+n+' 人，到场率 '+(a.total?(100*n/a.total).toFixed(1)+'%':'暂无')+'。\n\n活动目标\n'+a.plan.intro+'\n\n观察记录和改进\n'+($('review')?v('review'):a.notes)
}
function review(){
 return '<div class="cols">'+box('活动小结','<p class="pre" id="sum">'+e(summary())+'</p><div class="actions">'+btn('下载小结','summary','primary')+btn('打印','print')+'</div>')+
 '<div class="noPrint">'+box('复盘笔记','<label>观察记录和改进<textarea id="review" maxlength="350" placeholder="哪些环节最受欢迎？下次怎么改？请勿写入个人信息。">'+e(a.notes)+'</textarea></label>'+btn('保存记录','review')+'<p class="muted" id="saved"></p>')+
 box('结束与清理','<p>请先下载小结。删除后本场名单、策划案、海报、记录和报名码将同时失效。</p>'+btn('删除本场活动','delete','danger'))+'</div></div>'
}
function availability(){
 return a.closed||now()>=a.time?'报名已截止':a.total>=a.limit?'名额已满':'还剩 '+(a.limit-a.total)+' 个名额'
}
function guestView(){
 const details='<div class="eventInfo"><span class="eyebrow">免费预约　·　'+a.duration+' 分钟</span><h1>'+e(a.name)+'</h1><p>'+fmt(a.time)+'（北京时间）<br>'+e(a.place)+'</p></div>'
 const about='<details class="about"><summary>活动介绍</summary><p class="whenWhere">'+e(a.name)+'<br>'+fmt(a.time)+'（北京时间） · '+a.duration+' 分钟<br>'+e(a.place)+'</p><p>'+e(a.copy)+'</p><p class="pre">'+e(publicLines().join('\n'))+'</p></details>'
 const form='<div class="row"><h2>选手报名</h2><span class="badge" id="remaining" aria-live="polite">'+availability()+'</span></div>'+
 '<form id="join" novalidate><label for="nick">报名代号</label><input id="nick" required maxlength="15" autocomplete="off" enterkeyhint="done" placeholder="输入代号，现场签到用">'+
 '<label class="check"><input type="checkbox" id="grant" required><span>同意代号仅用于本场报名和签到，活动结束 7 天后删除。</span></label>'+
 '<div role="alert" id="formError"></div><button type="submit" class="wide primary" id="submit">确认报名</button></form>'
 const success='<div class="success" role="status"><i>✓</i><h2>已报名</h2></div><p>到场后向工作人员报出代号即可签到。</p>'
 return '<div class="guest'+(a.joined?' joined':'')+'"><div id="guestArt">'+posterBlock()+'</div><section class="ticket">'+details+(a.bring?'<p class="bring">'+e(a.bring)+'</p>':'')+(a.joined?success:form)+about+'</section></div>'
}
function guestStatus(){
 if(!$('remaining'))return
 const closed=a.closed||now()>=a.time||a.total>=a.limit
 $('remaining').textContent=availability()
 $('join').hidden=closed
 $('submit').disabled=closed||$('join').ariaBusy==='true'
}
function updateArt(){
 if(guest)$('guestArt').innerHTML=posterBlock()
 else if(page===3)$('art').innerHTML=artBlock()
 else if(page===4)$('miniPoster').innerHTML=posterBlock()
 else if(page===2&&$('artState'))$('artState').textContent=artStatus()
 showPoster()
}
function go(i){
 if(guest){
  document.title=a.name+' · 活动报名'
  $('screen').innerHTML=guestView();guestStatus();showPoster();check()
  if(a.joined)window.scrollTo(0,0)
  return
 }
 if(i!==1&&!a){say('先生成一场活动，再查看活动内容。');return}
 page=i;say('')
 $('menu').hidden=!hosts.length
 $('menu').innerHTML=tabs.map((t,j)=>btn(t,'nav'+(j+1),i===j+1?'active':'')).join('')
 $('screen').innerHTML=[null,workspace,plan,posterPage,registration,review][i]()
 if(i===1)initForm()
 if(i===3||i===4)showPoster()
 if(i===4)$('find').oninput=()=>{$('roster').innerHTML=roster()}
 $('menu').querySelector('.active')?.setAttribute('aria-current','page')
 if(i===5)$('review').oninput=()=>{$('sum').textContent=summary();$('saved').textContent='修改尚未保存'}
 window.scrollTo(0,0)
}
async function refresh(){
 if(!a||loading)return
 loading=true
 const old=a
 try{
  const next=await api('read',credentials())
  if(a!==old)return
  if(!guest&&page===2){
   // Keep the visible plan revision until the owner reloads. Never replace a draft during art polling.
   next.plan=old.plan
   a=next
   a.duration ||= 90
   offset=a.now-Date.now()
  }else adopt(next)
  if(guest){
   if(a.joined!==old.joined){go(0);return}
   guestStatus()
  }else if(page===4){
   if(roster()!==$('roster').innerHTML)$('roster').innerHTML=roster()
   $('sync').textContent='名单已同步 · 仅主办方可见'
  }else if(page===5)$('sum').textContent=summary()
  if(a.art!==old.art||a.artVersion!==old.artVersion)updateArt()
 }catch(err){
  if(err.code===404&&a===old){
   if(!guest){hosts=hosts.filter(h=>h.id!==old.id);remember()}
   a=null
   if(guest){$('lightbox').close();$('screen').textContent='活动已清理。'}
   else go(1)
  }
  if($('sync'))$('sync').textContent='同步失败，正在重试'
  throw err
 }finally{loading=false}
}
async function copyText(s){
 try{await navigator.clipboard.writeText(s);say('已复制')}
 catch{prompt('请长按复制',s)}
}
async function act(action){
 if(['editPlan','editBudget','editBackup'].includes(action)){
  if(a.plan.steps.some((_,i)=>unsaved(i)))throw Error('请先保存执行清单中已修改的条目')
  openEditor(({editBudget:'feeStart',editBackup:'backupStart'})[action])
 }else if(action.startsWith('nav')){
  const i=+action.slice(3)
  if(i===page)return
  if(page===2&&a.plan.steps.some((_,j)=>unsaved(j))&&!confirm('有未保存的修改，仍要离开吗？'))return
  if(page===5&&v('review')!==a.notes&&!confirm('复盘修改未保存，仍要离开吗？'))return
  if(!a&&i>1&&hosts.length)return openHost(hosts[0].id,i)
  go(i);if(a&&i>1)refresh().catch(err=>say(err.message))
 }else if(action.startsWith('preset')){
  const [name,place]=presets[+action.slice(6)];$('n').value=name;$('p').value=place;rememberForm()
 }else if(action.startsWith('open'))await openHost(action.slice(4))
 else if(action.startsWith('check')){
  const row=+action.slice(5)
  const m=a.members.find(m=>m.id===row)
  adopt(await api('check',{...credentials(),row,attended:!m.attended}))
  $('roster').innerHTML=roster();say(m.attended?'已撤销签到':'签到成功')
 }else if(action==='plan'){
  if(a.plan.steps.some((_,i)=>unsaved(i)))throw Error('有未保存的修改，请先点「保存本项」再导出')
  save('活动策划案.txt',planText())
 }
 else if(action==='copy')await copyText(copy())
 else if(action==='text')save('邀请.txt',copy())
 else if(action==='link')await copyText(joinUrl())
 else if(action==='retry'||action==='redraw'){
  if(action==='redraw'&&!confirm('重新绘制一张插画？新图生成后会替换旧图，报名码和名单不变。'))return
  await api(action,credentials());await refresh();say('正在后台绘制，可以先做其他操作。')
 }
 else if(action.startsWith('note')){
  const i=+action.slice(4);await recordTask(i,edits(i))
 }
 else if(action==='refresh'){await refresh();say('已刷新')}
 else if(action==='close'&&confirm('截止后将不再接受新报名，确定吗？')){
  await api('close',credentials());await refresh();go(4)
 }else if(action==='review'){
  const notes=v('review')
  await api('review',{...credentials(),notes});a={...a,notes};$('saved').textContent=v('review')===notes?'已保存到本场活动':'有新修改尚未保存'
 }else if(action==='summary'){await refresh();save('活动小结.txt',summary())}
 else if(action==='print')window.print()
 else if(action==='delete'&&confirm('永久删除本场活动、报名和复盘，确定吗？')){
  await api('delete',credentials());hosts=hosts.filter(h=>h.id!==a.id);remember()
  a=null;go(1);say('本场活动已删除')
 }
}
async function run(fn){
 if(busy){say('正在同步，请稍后再试');return}
 busy=true
 try{await fn()}
 catch(error){say(error instanceof TypeError?'连接失败，请检查网络后重试':error.message,10000)}
 finally{busy=false}
}
document.addEventListener('click',event=>{
 const b=event.target.closest('[data-act]')
 if(b)run(()=>act(b.dataset.act))
})
document.addEventListener('submit',event=>{
 event.preventDefault()
 if(event.target.id==='new')run(create)
 if(event.target.id==='join')run(async()=>{
  const nick=v('nick'),grant=$('grant').checked
  const form=$('join')
  $('formError').textContent=''
  if(!nick||!grant){
   $('formError').textContent=nick?'请先勾选同意本场报名用途':'请填一个签到用的代号'
   $(nick?'grant':'nick').focus()
   return
  }
  form.ariaBusy='true';$('submit').disabled=true;$('submit').textContent='正在报名…'
  try{
   adopt(await api('join',{...credentials(),nick,grant}))
   go(0)
  }catch(error){
   if(!form.isConnected)return
   $('formError').textContent=error instanceof TypeError?'连接失败，请重新提交':error.message
   form.ariaBusy='false';$('submit').textContent='确认报名';guestStatus()
   if(error.code===409)refresh().catch(()=>{})
  }
 })
})
$('lightbox').onclick=event=>{
 const dialog=$('lightbox')
 if(event.target!==$('largePoster'))return dialog.close()
 const rect=event.target.getBoundingClientRect()
 const x=(event.clientX-rect.left)/rect.width, y=(event.clientY-rect.top)/rect.height
 const zoom=dialog.classList.toggle('magnified')
 const pan=$('pan')
 pan.scrollTo(zoom?x*pan.scrollWidth-pan.clientWidth/2:0,zoom?y*pan.scrollHeight-pan.clientHeight/2:0)
}
$('lightbox').onclose=()=>$('lightbox').classList.remove('magnified')
document.addEventListener('input',event=>{
 if(event.target.closest('#join'))$('formError').textContent=''
})
$('share').onclick=()=>$('dialog').showModal()
$('dismiss').onclick=()=>$('dialog').close()
window.addEventListener('hashchange',()=>location.reload())
async function start(){
 document.body.classList.toggle('public',guest)
 $('guestLabel').hidden=!guest
 try{
  localStorage.setItem(key+'-check','1');localStorage.removeItem(key+'-check')
  if(guest){
   const id=location.hash.slice(6)
   if(!/^[0-9a-f]{24}$/.test(id))throw Error('活动链接无效')
   const k=key+'-ticket-'+id
   ticket=localStorage.getItem(k)||rand(16);localStorage.setItem(k,ticket)
   adopt(await api('read',credentials(id)));go(0)
  }else{
   hosts=JSON.parse(localStorage.getItem(key)||'[]')
   $('share').hidden=false;go(1)
   if(hosts.length){
    const last=await api('read',credentials(hosts[0].id))
    if(!a&&!busy)adopt(last)
   }
  }
 }catch(error){
  if(!guest&&[403,404].includes(error.code)&&hosts.length&&!a){
   hosts.shift();remember();go(1)
  }
  const msg=error.name==='SecurityError'?'请在支持本地存储的浏览器中打开':error.message
  if(guest||!$('new'))$('screen').textContent=msg
  else say(msg)
 }
 setInterval(check,500)
 setInterval(()=>{
  if(!document.hidden&&!busy&&a&&(drawing()||page>=4||guest&&!a.joined))
   refresh().catch(()=>{})
 },4000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!busy&&a)refresh().catch(()=>{})})
}
start()
