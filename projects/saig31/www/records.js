'use strict';
const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
const safeObject=obj=>JSON.parse(JSON.stringify(obj),(key,value)=>typeof value==='string'?esc(value):value);
const encoder=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const stamp=t=>new Date(t).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai',hour12:false});
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(s)));
let sources=[],parentRecord=null,current=null,dbPromise;
const ram=new Map(),uploading=new Set();
function database(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
   const req=indexedDB.open('saig31-reports',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('reports',{keyPath:'id'});
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>reject(req.error);
 });
 return dbPromise;
}
async function storage(op,arg){
 const db=await database();
 return new Promise((resolve,reject)=>{
   const tx=db.transaction('reports',op==='getAll'?'readonly':'readwrite');
   const store=tx.objectStore('reports'),req=op==='getAll'?store.getAll():store[op](arg);
   tx.oncomplete=()=>resolve(req.result);
   tx.onabort=()=>reject(tx.error);
 });
}
async function persist(entry){
 try{await storage('put',entry);ram.delete(entry.id);return true}
 catch{ram.set(entry.id,entry);return false}
}
async function allRecords(){
 let list=[];
 try{list=await storage('getAll')}catch{}
 return [...list.filter(e=>!ram.has(e.id)),...ram.values()].sort((a,b)=>b.created-a.created);
}
function snapshot(d,sample=-1,online=false){
 const isSample=sample>=0, created=Date.now();
 const missing=scenario.flatMap((_,i)=>d[i+1]===null?[i]:[]);
 const r=online?{name:d[0]}:diagnose(d.map((v,i)=>v===null?scenario[i-1]:v));
 const answers=[...d.slice(1),d[0]].map((v,i)=>({
   question:questions[i],label:labels[i],value:v===null?'未说明':fmt(i,v),
   source:v===null?{type:online?'未说明':'试算 · '+assumptions[i]}:isSample?{type:'虚构样例'}:structuredClone(sources[i]||{type:'人工确认'})
 }));
 if(!online){
 if(d[2]!==null)personalize(r,answers,d);
 r.brief=briefFor(r,answers,d.map((v,i)=>v===null?scenario[i-1]:v),missing,isSample?[]:turns);
 explainReport(r,answers,d,missing,isSample?[]:turns);
 }
 const parent=isSample?null:parentRecord;
 const changes=parent?answers.flatMap((a,k)=>{
   const old=parent.answers[k];
   return a.value!==old.value?[a.label+' · '+old.value+' → '+a.value]:
      JSON.stringify(a.source)!==JSON.stringify(old.source)?[a.label+' · 已重新确认来源']:[];
 }):[];
 const id=isSample?'DEMO-0'+(sample+1)+'-V8':'QC-'+stamp(created).slice(2,10).replaceAll('-','')+'-'+random(6).toUpperCase();
 const fund=isSample?{value:[0,25000,3000][sample],origin:'虚构样例'}:structuredClone(trialFund);
 if(parent&&fundText(parent.fund)!==fundText(fund))changes.push('试错上限 · '+fundText(parent.fund)+' → '+fundText(fund));
 const body={fund,id,created,sample,dialog:isSample?[]:structuredClone(turns),d:d.slice(),r,answers,parent:parent?.id||null,changes};
 if(!online)attachDecision(body);
 return {id,created,sample,body};
}
function saveNotice(){
 const cloud=location.protocol==='https:'&&draft[5]===1;
 return '<div class="save-note">生成后自动保存到本浏览器，含本次对话与已采纳的识别原文。共用设备请及时删除。'+(cloud?'<label><input type="checkbox" id="cloud">联网生成时加密备份到服务器，可用恢复码跨设备读取</label>':' 当前权限下仅在本机保存。')+'</div>';
}
function statusLine(entry){
 if(entry.sample>=0)return '样例不计入历史';
 if(ram.has(entry.id))return '本机保存失败，仅本次页面可用，请下载报告';
 if(uploading.has(entry.id))return '已保存本机，正在加密备份…';
 if(entry.cloud?.created)return '已保存本机及加密备份';
 if(entry.cloud)return '已保存本机，云备份未确认，请在历史中重试';
 return '已保存至本机历史';
}
async function generate(btn,local=false,sample=-1){
 if(btn.disabled||pending||($('#fund')&&!$('#fund').reportValidity()))return;
 document.querySelectorAll('.searchState').forEach(box=>box.remove());
 btn.disabled=true;
 const online=!local&&location.protocol!=='file:';
 const cloud=online&&$('#cloud')?.checked,entry=sample>=0?structuredClone(current):snapshot([draft[6],...draft.slice(0,6)],-1,online);
 try{
   if(online){
     entry.body.inChat=talking&&sample<0;
     if(!await fetchResearch(entry,btn))return;
   }else entry.body.r.localOnly=true;
   if(sample>=0){entry.body.r.web.refreshed=true;entry.id=entry.body.id='DEMO-0'+(sample+1)+'-'+entry.body.r.web.at;openRecord(entry);return}
   if(!btn.isConnected)return;
   entry.hash=await digest(JSON.stringify(entry.body));
   if(cloud)entry.cloud=await seal(entry);
   await persist(entry);
   if(!btn.isConnected)return;
   openRecord(entry);
   if(cloud)await sendBackup(entry);
 }catch{
   if(!btn.isConnected||sample>=0)return;
   if(online&&!entry.body.r.web){toast('无法生成联网报告，请重试');return}
   ram.set(entry.id,entry);openRecord(entry);
 }finally{btn.disabled=false}
}
function openRecord(entry){
 if(entry.sample<0){
   const {d,answers}=entry.body;
   trialFund=structuredClone(entry.body.fund||null);talking=false;turns=structuredClone(entry.body.dialog||[]);asked=null;
   draft=[...d.slice(1),d[0]];sources=answers.map((a,k)=>draft[k]===null?null:structuredClone(a.source));
   parentRecord=entry.body;pos=7;
 }
 showReport(entry.body.d,entry.sample,entry);
}
function trace(entry){
 const {r,answers,changes,parent}=entry.body;
 const text=[...new Set(answers.map(a=>a.source.text).filter(Boolean))];
 const origin=a=>a.source.turn?'对话第 '+a.source.turn+' 轮 · 原文 '+(text.indexOf(a.source.text)+1):a.source.text?'AI 识别后确认 · 原文 '+(text.indexOf(a.source.text)+1):a.source.type;
 return '<section id="trace"><div class="heading"><h2>报告溯源</h2><small>'+esc(r.version)+'</small></div>'+
 '<p>报告编号 '+esc(entry.id)+'　·　'+(entry.sample<0?stamp(entry.created)+' 北京时间':'预设样例')+'</p>'+
 (parent?'<div class="delta">基于 '+esc(parent)+' 生成'+(changes.length?'<br>'+changes.map(esc).join('<br>'):' · 已记录的条件未变')+'</div>':'')+
 dialogHistory(entry)+'<h4>访谈依据</h4>'+answers.map((a,k)=>'<div class="answer"><small>Q'+(k+1)+' '+esc(a.label)+'</small><b>'+esc(a.value)+'</b><span>'+esc(origin(a))+'</span></div>').join('')+
 text.map((s,i)=>'<details><summary>查看原文 '+(i+1)+' · '+esc(answers.find(a=>a.source.text===s).source.model)+'</summary><blockquote>'+esc(s)+'</blockquote></details>').join('')+
 '<h4>推荐顺序与资料来源</h4><p>'+esc(r.basis)+'</p><h4>费用如何产生</h4><p>'+esc(costOrigin(entry))+'</p>'+
 (r.refs?'<p>日费见 R6。工时、联调缓冲和验收样本量是项目假设，需通过试点核实。未接入企业数据库。</p>':'<p>行业排序、工时、日费及验收用例均来自问策预设规则。模型只辅助提取答案，未查询外部报价或企业数据库。</p>')+
 (entry.hash?'<details><summary>查看报告内容校验值</summary><p>SHA-256 · 用于核对已保存的访谈与结果。无法证明企业陈述真实。</p><code>'+esc(entry.hash)+'</code></details>':'')+'</section>';
}
function costOrigin(entry){
 const {r,answers}=entry.body;
 return [3,4,5,2].map((k,i)=>'Q'+(k+1)+' '+(answers[k].value==='未说明'?assumptions[k]:answers[k].value)+' → '+r.setup[i][0]+' = '+r.setup[i][1]+' 人日').join('，')+'。首次准备合计 '+r.extra+' 人日。';
}
function openPanel(title,html){
 modal.className='library';modal.setAttribute('aria-label',title);
 modal.innerHTML='<div class="heading"><h2>'+title+'</h2>'+button('close','关闭','link')+'</div>'+html;
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
}
async function verifyEntry(e){
 const b=e.body;
 const fundOk=b?.fund==null||(typeof b.fund==='object'&&(b.fund.value==null||(Number.isSafeInteger(b.fund.value)&&b.fund.value>=0&&b.fund.value<=999999)));
 const agentOk=!b?.r?.agent||(Array.isArray(b.r.agent.sources)&&b.r.agent.sources.every(s=>s&&typeof s.url==='string'&&publicUrl(s.url)));
 if(!b||b.id!==e.id||b.created!==e.created||!/^QC-[0-9]{6}-[A-F0-9]{12}$/.test(e.id)||
    e.sample!==-1||b.sample!==-1||!Array.isArray(b.d)||b.d.length!==7||!validName(b.d[0],true)||!fundOk||!agentOk||
    !choices.every((row,i)=>(b.r?.brief&&b.d[i+1]===null)||(Number.isInteger(b.d[i+1])&&row[b.d[i+1]]))||
    b.answers.length!==7||b.r.plans.length!==3||e.hash!==await digest(JSON.stringify(b)))throw Error('invalid');
}
async function library(){
 const list=await allRecords();
 const categories=[...new Set(list.map(e=>e.body.r.decision?.status).filter(Boolean))];
 const filter=categories.length?'<label class="stageFilter">跟进建议<select id="stage"><option value="">所有报告</option>'+categories.map(s=>'<option>'+esc(s)+'</option>').join('')+'</select></label>':'';
 openPanel('历史记录','<p>本浏览器生成或恢复的报告。修改后重新生成会保留原版。</p><div class="search"><input id="search" placeholder="搜索企业、编号、试点或跟进建议" aria-label="搜索历史">'+(location.protocol==='https:'?button('restore','输入恢复码','link'):'')+'</div>'+filter+'<div id="items"></div>');
 const draw=()=>{
  const q=$('#search').value.trim().toLowerCase(),box=$('#items'),stage=$('#stage')?.value;
  box.innerHTML='';
  list.forEach(e=>{
   const {r,parent}=e.body;
   if(stage&&stage!==r.decision?.status)return;
   if(![r.name,e.id,r.decision?.status||'',...r.plans.map(p=>p.title)].join(' ').toLowerCase().includes(q))return;
   const item=document.createElement('article');item.className='record';
   item.innerHTML='<small>'+stamp(e.created)+'　·　'+(parent?'修订版':'初版')+'　·　'+statusLine(e)+'</small>'+
     '<h3>'+esc(r.name)+'</h3>'+(r.decision?'<p><b>'+esc(r.decision.status)+'</b> · 试错上限 '+esc(fundText(e.body.fund))+'</p>':'')+'<p>'+esc(r.first.title)+'　·　首项 '+esc(price(r.first))+'</p><small>'+esc(e.id)+'</small>'+
     '<div class="row">'+button('reopen','查看报告','primary')+button('redownload','下载 PDF','link')+
     (e.cloud?button('code',e.cloud.created?'恢复码':'重试备份','link'):'')+button('remove','删除','danger')+'</div>';
   item.onclick=async ev=>{
    const action=ev.target.closest('button')?.dataset.act;
    if(!action)return;
    ev.stopPropagation();
    if((action==='remove'||action==='code')&&uploading.has(e.id)){item.querySelector('p').textContent='正在备份，请稍后重新打开历史。';return}
    if(action==='remove')return confirmRemoval(e);
    try{
      await verifyEntry(e);
      if(action==='code')return e.cloud.created?showCode(e):sendBackup(e);
      if(action==='redownload')return downloadPDF(e);
      if(action==='reopen'){modal.close();openRecord(e)}
    }catch{item.querySelector('p').textContent='校验或读取失败，请检查保存的记录。'}
   };
   box.append(item);
  });
  if(!box.children.length)box.innerHTML='<p class="empty">'+(q||stage?'没有匹配的报告':'还没有记录。完成一次访谈后，报告将显示在这里。')+'</p>';
 };
 if($('#stage'))$('#stage').onchange=draw;
 $('#search').oninput=draw;draw();
}
function confirmRemoval(e){
 openPanel('删除这份报告？','<p>'+esc(e.body.r.name)+' · '+esc(e.id)+'</p><p>删除本机记录'+(e.cloud?.removal?'和服务器备份，恢复码随之失效':'')+'。其他版本、其他设备已保存的副本及已下载的文件不会消失。</p><div class="row">'+button('cancel','取消','link')+button('confirm','确认删除','primary')+'</div><p id="issue"></p>');
 $('[data-act=cancel]').onclick=library;
 $('[data-act=confirm]').onclick=async ev=>{
   ev.currentTarget.disabled=true;
   try{
     if(e.cloud?.removal){
       const res=await archiveRequest('delete',e.cloud.key,{removal:e.cloud.removal});
       if(!res.ok&&res.status!==404)throw Error();
     }
     if(!ram.has(e.id))await storage('delete',e.id);
     else try{await storage('delete',e.id)}catch{}
     ram.delete(e.id);
     if(parentRecord?.id===e.id||current?.id===e.id)reset();
     await library();
   }catch{if($('#issue'))$('#issue').textContent='删除未确认，请检查网络后重试。'}
 };
}
// A recovery code stays on the client. The server only receives a lookup token and ciphertext.
const unhex=s=>Uint8Array.from(s.match(/../g),pair=>parseInt(pair,16));
const aes=(key,use)=>crypto.subtle.importKey('raw',unhex(key),'AES-GCM',false,[use]);
async function seal(entry){
 const key=random(32),iv=crypto.getRandomValues(new Uint8Array(12));
 const data=encoder.encode(JSON.stringify(entry));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await aes(key,'encrypt'),data);
 return {key,removal:random(32),payload:btoa(String.fromCharCode(...iv,...new Uint8Array(cipher)))};
}
async function archiveRequest(op,key,extra={}){
 const token=await digest('saig31-archive:'+key);
 return fetch('./api/archive',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,token,...extra}),signal:AbortSignal.timeout(12000)});
}
async function sendBackup(e){
 const c=e.cloud;
 uploading.add(e.id);
 if(current===e&&$('#saved'))$('#saved').textContent=statusLine(e);
 try{
   const res=await archiveRequest('put',c.key,{removal:c.removal,payload:c.payload});
   if(!res.ok)throw Error();
   c.created=(await res.json()).created;
   delete c.payload;
   await persist(e);
   if(current===e&&$('#saved'))$('#saved').textContent=statusLine(e);
   if(current===e&&!modal.open)toast('加密备份成功，可在历史记录中查看恢复码');
 }catch{ /* Keep the sealed payload for retry. */ }
 finally{
   uploading.delete(e.id);
   if(current===e&&$('#saved'))$('#saved').textContent=statusLine(e);
   if(modal.open&&$('#items'))await library();
 }
}
function showCode(e){
 openPanel('本报告的恢复码','<p>在另一台设备打开问策，在历史记录中选择「输入恢复码」。持码人可以读取整份报告和原文，请单独妥善保管。清除浏览器数据前请先留存此码。</p><input readonly aria-label="本报告恢复码" value="'+esc(e.cloud.key)+'"><div class="row">'+button('copy','复制恢复码','primary')+button('return','返回历史','link')+'</div>');
 $('[data-act=return]').onclick=library;
 $('[data-act=copy]').onclick=async ev=>{
   const b=ev.currentTarget;
   try{await navigator.clipboard.writeText(e.cloud.key);b.textContent='已复制'}catch{$('dialog input').select();b.textContent='请手动复制'}
 };
}
function restorePanel(){
 openPanel('恢复单份报告','<p>输入原设备上备份这份报告时的恢复码。恢复后本浏览器会保留一份副本。</p><input id="secret" type="password" autocomplete="off" aria-label="恢复码" placeholder="64 位恢复码"><div class="row">'+button('import','恢复报告','primary')+button('return','返回历史','link')+'</div><p id="issue"></p>');
 $('[data-act=return]').onclick=library;
 $('[data-act=import]').onclick=async ev=>{
   const key=$('#secret').value.trim(),b=ev.currentTarget,issue=$('#issue');
   if(!/^[a-f0-9]{64}$/.test(key)){issue.textContent='请检查恢复码格式。';return}
   b.disabled=true;
   try{
    const res=await archiveRequest('get',key);
    if(!res.ok)throw Error();
    const {payload,created}=await res.json();
    const data=Uint8Array.from(atob(payload),x=>x.charCodeAt(0));
    const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12)},await aes(key,'decrypt'),data.slice(12));
    const e=JSON.parse(new TextDecoder().decode(raw));
    await verifyEntry(e);
    if(e.body.d[6]!==1)throw Error();
    const old=(await allRecords()).find(x=>x.id===e.id);
    if(old&&old.hash!==e.hash)throw Error();
    if(!b.isConnected)return;
    if(!old){e.cloud={key,created};await persist(e)}
    modal.close();openRecord(old||e);
   }catch{issue.textContent='无法恢复，请核对恢复码、网络和备份状态。'}finally{b.disabled=false}
 };
}
