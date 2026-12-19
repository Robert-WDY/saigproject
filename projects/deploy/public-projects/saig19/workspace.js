const storageKey='saig19.workspace.v3', joinKey=storageKey+'.linked';
let storageError=false,link=null,dirty=false,busySync=false,conflict=false,retrySync,serial=0,lastSave='',cloudStatus='',activeStore=storageKey;
const snapshot=()=>({rows:rows.map(({result,pending,attempted,fail,...r})=>({...r,kind:result.kind,topics:result.topics.map(t=>t[0])})),log});
function loadSnapshot(data){
 if(!data||!Array.isArray(data.log)||!Array.isArray(data.rows))throw Error('无效记录');
 const newLog=data.log.filter(l=>Number.isSafeInteger(l.id)&&classes.includes(l.kind)&&typeof l.reply==='string').map(l=>({...l,versions:Array.isArray(l.versions)?l.versions:[]}));
 const next=data.rows.map(d=>{
  if(!Number.isSafeInteger(d.id)||typeof d.text!=='string'||!classes.includes(d.kind))throw Error('评价格式有误');
  const pool=d.kind==='good'?praise:d.kind==='bad'?issues:neutral;
  const topics=pool.filter(t=>d.topics?.includes(t[0]));
  const r=make(d.text,d.id,d.id<=50?'模拟评价':'导入评价');
  r.result={kind:d.kind,topics:topics.length?topics:[pool.at(-1)]};
  for(const k of ['manual','private','checked','revised','locked'])r[k]=!!d[k];
  for(const k of ['ai','source','edit','added','updated','revisionDraft'])r[k]=typeof d[k]==='string'?d[k]:undefined;
  r.version=d.version===1?1:0;r.variant=Number(d.variant)||0;r.extra=[0,1].includes(d.extra)?d.extra:-1;
  return r
 });
 rows.forEach(stopAI);rows=next;log=newLog;
}
function persist(){
 try{
  localStorage.setItem(activeStore,JSON.stringify({state:snapshot(),link,dirty}));
  storageError=false
 }catch{storageError=true}
 updateStatus()
}
function saveWorkspace(){
 serial++;dirty=!!link;persist();
 clearTimeout(retrySync);if(link)retrySync=setTimeout(syncNow,550)
}
function saveSent(entry){
 if(log.some(l=>l.id===entry.id))return;
 const row=rows.find(r=>r.id===entry.id);
 delete row.edit;entry.versions=[];log.unshift(entry);saveWorkspace()
}
function updateStatus(){
 const el=$('storageState');if(!el)return;
 el.textContent=storageError?'本机保存失败':conflict?'同步冲突':!link?'已存本机':cloudStatus|| (dirty?'待同步':'已同步');
 el.classList.toggle('warning',storageError||conflict||!!cloudStatus)
}
function boot(){
 try{
  if(localStorage.getItem(joinKey))activeStore=joinKey;
  const saved=JSON.parse(localStorage.getItem(activeStore)||'null');
  if(saved){
   loadSnapshot(saved.state);link=saved.link;dirty=saved.dirty;
  }else{
   const old=JSON.parse(localStorage.getItem('saig19.sent.v1')||'[]');
   if(Array.isArray(old))for(const l of old){
    if(!Number.isSafeInteger(l.id)||!classes.includes(l.kind)||typeof l.reply!=='string')continue;
    if(!rows.some(r=>r.id===l.id))rows.unshift(make(l.text,l.id,'导入评价'));
    log.push({...l,versions:[]})
   }
   persist()
  }
 }catch{storageError=true}
 updateStatus();focusId=todo()[0]?.id
}
window.addEventListener('storage',e=>{
 if(e.key!==activeStore&&e.key!==joinKey)return;
 if(e.key===joinKey&&activeStore!==joinKey||e.newValue===null){location.reload();return}
 const saved=JSON.parse(e.newValue);
 if($('modal').open)$('modal').close();
 loadSnapshot(saved.state);link=saved.link;dirty=saved.dirty;updateStatus();render()
})
function cloudCopy(state){
 return JSON.parse(JSON.stringify(state,(key,v)=>['edit','revisionDraft','ai','reply','text'].includes(key)&&typeof v==='string'&&privateReply(v)?scrub(v):v))
}
async function api(op,extra={}){
 if(extra.state)extra.state=cloudCopy(extra.state);
 const response=await fetch('/saig19/api/sync',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',body:JSON.stringify({op,key:link?.key,rev:link?.rev,...extra}),signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error(String(response.status));
 return response.json()
}
async function syncNow(){
 if(!link||!online||busySync||conflict)return;
 busySync=true;
 const session=link,id=serial,push=dirty;
 try{
  const res=await api(push?'write':'read',push?{state:snapshot()}:{});
  if(session!==link)return;
  cloudStatus='';
  if(push){link.rev=res.rev;dirty=id!==serial;persist()}
  else if(res.state&&id===serial&&!$('modal').open&&!document.activeElement.matches('textarea,input')){
   loadSnapshot(res.state);link.rev=res.rev;persist();render()
  }
 }catch(e){
  if(session!==link)return;
  if(e.message==='409'){conflict=true;toast('另一台设备有更新，请点击同步冲突选择版本')}
  else cloudStatus=e.message==='401'?'连接已失效':e.message==='413'?'数据过大':'同步暂停'
 }finally{busySync=false;updateStatus()}
}
setInterval(()=>{if(!document.hidden)syncNow()},6000);
window.addEventListener('online',syncNow);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncNow()});
function conflictDialog(){
 show('两台设备都修改了数据','<p>两端的记录不同。选择要保留的整份数据，另一份会被替换。关闭窗口可暂时保留两份。</p><button id="cloudFirst" class="btn">使用云端数据</button><button id="hereFirst" class="btn">用本机数据覆盖云端</button>');
 async function resolve(local){
  try{
   const fresh=await api('read',{rev:-1});
   if(!local)loadSnapshot(fresh.state);
   link.rev=fresh.rev;dirty=local;conflict=false;persist();$('modal').close();go(0);syncNow()
  }catch{toast('连接失败，请稍后再试')}
 }
 $('cloudFirst').onclick=()=>resolve(false);$('hereFirst').onclick=()=>resolve(true)
}
const publicUrl='https://projects.wuduoyi.cn/saig19/';
function qrDialog(){
 if(conflict)return conflictDialog();
 const guest=link&&!link.owner;
 show('手机扫码',`<div class="qrBox"><canvas id="qr" aria-label="公开演示二维码"></canvas><b id="qrName">扫码打开独立演示</b><small id="qrNote">适合投屏分享。不会显示你保存的评价。</small></div>
 <div class="divider"></div><div class="block" style="gap:8px"><h3>${link?(guest?'已连接另一台设备':'店主设备同步已开启'):'想在手机上接着处理？'}</h3><p class="sub">${!online?'离线版不支持配对，请在公网版开启。':guest?'退出后恢复此浏览器原有的数据。':'开启后，模拟评价、手改草稿和回复记录会存到云服务器，配对设备可以查看和修改。请只使用虚构数据。'}</p>
 ${online&&!guest?'<button class="btn primary" id="pair">'+(link?'生成临时配对码':'开启云同步并生成配对码')+'</button>':''}
 ${link?'<button class="link" id="leave">'+(guest?'退出配对':'关闭同步并删除云端副本')+'</button>':''}<small id="pairMsg" class="warning" role="status"></small></div>`);
 drawCode(publicUrl);
 if($('pair'))$('pair').onclick=async e=>{
  const b=e.currentTarget;b.disabled=true;
  try{
   if(!link){
    const start=serial,resp=await api('create',{state:snapshot()});
    link={...resp,owner:true};dirty=serial!==start;persist()
   }
   await syncNow();
   if(conflict||dirty)throw Error('pending');
   const res=await api('pair');
   if(!b.isConnected)return;
   drawCode(publicUrl+'#join='+res.code);
   $('qrName').textContent='仅限本人扫码 · 两分钟内有效';
   $('qrNote').textContent='单次有效，扫码后可读写，请勿投屏或转发。';
   $('qr').setAttribute('aria-label','临时配对二维码');
   b.textContent='重新生成配对码';
   const canvas=$('qr');
   setTimeout(()=>{if(canvas.isConnected&&canvas.dataset.nonce===res.code){drawCode(publicUrl);$('qrName').textContent='配对码已过期 · 现为公开演示码';$('qrNote').textContent='如需同步，请重新生成。'}},120000);
   canvas.dataset.nonce=res.code
  }catch{if(b.isConnected)$('pairMsg').textContent='配对码生成失败，请检查网络或同步状态后重试。'}
  finally{b.disabled=false}
 };
 if($('leave'))$('leave').onclick=()=>{
  show(guest?'退出配对？':'关闭同步？','<p>'+(guest?'此设备会切回原有本机数据。':'云端副本会删除，已配对设备将无法继续同步。本机保留当前数据。')+'</p>'+actions('确认'));
  $('ok').onclick=async()=>{
   try{await api('leave')}catch(e){if(e.message!=='401'){$('ok').textContent='网络异常，重试';return}}
   if(guest)localStorage.removeItem(joinKey);
   else{link=null;dirty=false;persist()}
   location.reload()
  }
 }
}
function checkJoin(){
 const code=location.hash.match(/^#join=([A-Za-z0-9_-]{32})$/)?.[1];
 if(!online||!code)return;
 history.replaceState(null,'',location.pathname);
 if(link){show('设备已连接','<p>请先从手机扫码菜单退出当前同步，再重新扫码。</p>');return}
 show('连接店主工作台？','<p>连接后可查看并编辑对方的模拟评价和回复。此浏览器原有数据将单独保留，退出配对后恢复。</p><small id="joinInfo">请仅连接你信任的工作台。</small>'+actions('确认连接'));
 $('ok').onclick=async e=>{
  const b=e.currentTarget;b.disabled=true;
  try{
   const result=await api('join',{code});
   loadSnapshot(result.state);link={key:result.key,rev:result.rev,owner:false};activeStore=joinKey;dirty=false;persist();$('modal').close();go(0);toast('已连接店主工作台')
  }catch{if(b.isConnected)$('joinInfo').textContent='配对码无效、已用过或已过期，请重新生成。'}
 }
}
