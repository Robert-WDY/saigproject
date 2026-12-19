function login(action){
 loginAction=action
 $('#notice').textContent=''
 $('#login').showModal()
}
function resetUser(){
 epoch++;user='';tracking='';newest=[];submitting=false;clearTimeout(timer);setBusy(false)
 $('#jobs').replaceChildren();$('#auth').textContent='店主登录';$('#banner').textContent=''
 $('#pass').value='';$('#paper').replaceChildren();$('#large img').removeAttribute('src')
 for(const k of kinds){
  const s=state[k];s.seq++;s.pages.forEach(x=>URL.revokeObjectURL(x));s.pages=[];s.parent=null
  part(k,'.art img').src=sampleImg(k);part(k,'.caption').textContent='样稿预览';part(k,'.page').textContent=''
  part(k,'.controls').hidden=true;part(k,'.status').textContent='';part(k,'.foot').textContent='提交需求后在此显示新作品。'
  part(k,'.source').value='';part(k,'.style').value='-1';brief(k).value=samples[k][0][1];hint(k)
 }
}
$('#auth').onclick=()=>user?jump('history'):login(null)
$('#exit').onclick=()=>{resetUser();msg('已退出店主模式')}
$('#refresh').onclick=()=>user?sync().catch(e=>msg(e.message)):login(null)
$('#enter').onsubmit=async e=>{
 e.preventDefault()
 const btn=$('#enter button');btn.disabled=true
 try{
  user=$('#pass').value.trim()
  $('#notice').textContent='正在核对店主码…'
  await sync()
  $('#auth').textContent='店主已登录';$('#pass').value='';$('#login').close()
  if(loginAction&&!working)loginAction()
  else if(working)msg('正在生成，可以切换栏目。')
 }catch(err){user='';$('#notice').textContent=err.message}
 finally{btn.disabled=false;loginAction=null}
}
async function api(path,data={}){
 const id=epoch
 let err
 for(let i=0;i<(path==='create'?1:3);i++){
  if(id!==epoch||!user)throw Error('已退出')
  try{
   const r=await fetch('api/'+path,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+user},body:JSON.stringify(data),cache:'no-store',signal:AbortSignal.timeout(path==='image'?90000:18000)})
   if(!r.ok){const d=await r.json().catch(()=>({}));throw Error(d.error||'服务暂不可用')}
   const val=await (path==='image'?r.blob():r.json())
   if(id!==epoch)throw Error('已退出')
   return val
  }catch(e){
   if(e.name==='Error')throw e
   err=Error('网络不稳定，请到作品库刷新进度。')
   await new Promise(resolve=>setTimeout(resolve,900))
  }
 }
 throw err
}
function setBusy(value){working=value;for(const k of kinds)part(k,'.go').disabled=value||submitting}
function showState(k,text){
 if(kinds.includes(k))part(k,'.status').textContent=text
 $('#banner').textContent=text
 $('#banner').onclick=()=>{
  jump(kinds.includes(k)?k:'history')
  if(text.includes('点击查看成品'))requestAnimationFrame(()=>part(k,'.art').scrollIntoView({behavior:'smooth',block:'center'}))
 }
}
async function submit(k){
 if(working||submitting)return
 let s=state[k],id=epoch
 submitting=true;setBusy(true);showState(k,'正在提交'+titles[k]+'要求…')
 try{
  const j=await api('create',{kind:k,ref:reference(k),style:Number(part(k,'.style').value),brief:brief(k).value.trim(),parent:s.parent?.id||''})
  if(id!==epoch)return
  tracking=j.id
  part(k,'.caption').textContent=s.pages.length?'上次作品 · 正在重新生成':'样稿 · 正在生成'
  showState(k,'正在生成'+titles[k]+'，可切换栏目，稍后从作品库取图。')
  poll()
 }catch(e){
  if(id===epoch){showState(k,e.message);setBusy(false);poll()}
 }finally{if(id===epoch){submitting=false;setBusy(working)}}
}
function poll(delay=3500){
 clearTimeout(timer);const id=epoch
 timer=setTimeout(()=>sync().catch(e=>{if(id===epoch&&user){showState('history',e.message);poll(7000)}}),delay)
}
async function output(j){
 const k=j.kind,s=state[k],seq=++s.seq,id=epoch
 showState(k,'正在载入'+titles[k]+'高清图…')
 const blob=await api('image',{id:j.id})
 const im=new Image();im.src=URL.createObjectURL(blob)
 try{
  await im.decode()
  if(id!==epoch||s.seq!==seq)return
  const imgs=sheet(j,im)
  const pages=await Promise.all(imgs.map(async src=>URL.createObjectURL(await (await fetch(src)).blob())))
  if(id!==epoch||s.seq!==seq){pages.forEach(x=>URL.revokeObjectURL(x));return}
  s.pages.forEach(x=>URL.revokeObjectURL(x));s.pages=pages;s.page=0;draw(k)
  showState(k,titles[k]+'已生成，共 '+pages.length+' 张。点击查看成品。')
  if(active===k&&innerWidth<=740)part(k,'.art').scrollIntoView({behavior:'smooth'})
 }finally{URL.revokeObjectURL(im.src)}
}
function action(label,fn){
 const b=document.createElement('button');b.textContent=label;b.onclick=fn;return b
}
function renderJobs(rows){
 $('#jobs').replaceChildren()
 if(!rows.length)$('#jobs').textContent='还没有生成记录。'
 for(const j of rows){
  const box=document.createElement('div'),meta=document.createElement('small'),txt=document.createElement('p'),row=document.createElement('div')
  box.className='job';row.className='row'
  meta.textContent=(titles[j.kind]||'旧参考图')+'　'+new Date(j.time*1000).toLocaleString('zh-CN')+'　'+({done:'已完成',error:'未完成',matching:'识别参考',planning:'整理菜单',painting:'绘制中'}[j.status])
  txt.textContent=j.brief
  if(j.status==='done'){
   if(kinds.includes(j.kind))row.append(action('查看成品',()=>{jump(j.kind);output(j).catch(e=>msg(e.message))}))
   if(kinds.includes(j.kind))row.append(action('沿用这份需求',()=>{
    const k=j.kind
    state[k].parent=j;brief(k).value=j.brief;part(k,'.style').value='-1';part(k,'.source').value=''
    hint(k);jump(k);requestAnimationFrame(()=>brief(k).focus({preventScroll:true}))
   }))
   for(let k of kinds)row.append(action('参考生成'+titles[k],()=>{state[k].parent=j;hint(k);jump(k);brief(k).focus()}))
  }else if(j.status==='error'){
   txt.textContent+='　'+(j.message||'请稍后重新提交')
   if(kinds.includes(j.kind))row.append(action('载入原需求',()=>{brief(j.kind).value=j.brief;state[j.kind].parent=null;part(j.kind,'.style').value=j.style;hint(j.kind);jump(j.kind)}))
  }
  box.append(meta,txt,row);$('#jobs').append(box)
 }
}
async function sync(){
 clearTimeout(timer)
 const {items}=await api('history')
 newest=items;renderJobs(items)
 const pending=items.find(j=>['matching','planning','painting'].includes(j.status))
 if(pending){
  const phase={matching:'识别门店参考',planning:'提取菜名、核对单价',painting:'正在绘制新画面'}[pending.status]
  tracking=pending.id;setBusy(true);showState(pending.kind,(titles[pending.kind]||'图片')+' · '+phase+'，可以切换栏目。');poll();return
 }
 setBusy(false)
 const done=items.find(j=>j.id===tracking);tracking=''
 if(done&&kinds.includes(done.kind)){
  if(done.status==='done')await output(done).catch(e=>showState(done.kind,e.message+' 可从作品库重新打开。'))
  else {part(done.kind,'.caption').textContent=state[done.kind].pages.length?'上次作品':'样稿预览';showState(done.kind,done.message||'未能生成，请稍后重试。')}
 }
}
navigate()

