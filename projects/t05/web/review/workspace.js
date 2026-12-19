'use strict';
// Metadata lives separately so opening the home page never deserializes artwork.
window.FieldDesk=(()=>{
 const q=s=>document.querySelector(s),root=document.documentElement;
 const paths={
  home:'M3 10 12 3l9 7v10H3z M9 20v-7h6v7',
  time:'M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v5l3 2',
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  moon:'M20.5 14A9 9 0 0 1 10 3.5a9 9 0 1 0 10.5 10.5Z',
  plus:'M5 12h14M12 5v14',arrow:'M5 12h14m-6-6 6 6-6 6',up:'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',
  tools:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  press:'M6 9V3h12v6m-12 8H3V9h18v8h-3M6 14h12v7H6zM17 11.5h1',
  search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15 15l6 6',
  shield:'M12 2 4 5v6c0 5 4 9 8 11 4-2 8-6 8-11V5zM9 12l2 2 4-5',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
  cam:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  folder:'M3 19V5h7l2 3h9v11zM3 11h18',down:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5'
 };
 const icon=k=>`<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
 function get(k){try{return localStorage.getItem('field-'+k)}catch{return null}}
 function set(k,v){try{localStorage.setItem('field-'+k,v)}catch{}}
 root.dataset.palette=get('palette')==='color'?'color':'mono';
 const dark=get('theme')==='night';
 root.dataset.theme=dark?'night':'day';
 let enabled=get('history')!=='off',db,entries=[],busyRead=0;
 const ids=new WeakMap(),timers=new Map(),writing=new Map(),failed=new Set();
 const onHome=()=>!!q('#history');
 function connect(){
  return db??=new Promise((resolve,reject)=>{
   const r=indexedDB.open('t05-field-history',1);
   r.onupgradeneeded=()=>{for(const key of ['index','payload'])r.result.createObjectStore(key)};
   r.onerror=r.onblocked=()=>reject(Error('无法打开历史记录'));
   r.onsuccess=()=>resolve(r.result)
  })
 }
 async function access(store,cb,mode='readonly'){
  const conn=await connect();
  return new Promise((resolve,reject)=>{
   const tx=conn.transaction(store,mode),req=cb(n=>tx.objectStore(n));
   tx.oncomplete=()=>resolve(req?.result);tx.onabort=tx.onerror=()=>reject(tx.error||Error('本机存储失败'))
  })
 }
 function message(msg,bad=false){
  const t=q('#autosave');if(t){t.textContent=msg;t.classList.toggle('saveFail',bad)}
 }
 function paint(){
  if(!onHome())return;
  const box=q('#recent'),s=q('#lookup').value.trim().toLowerCase(),filter=q('#kindFilter').value;
  const rows=entries.filter(r=>(!filter||filter===r.kind)&&[r.title,r.file].join(' ').toLowerCase().includes(s));
  q('#totalHistory').textContent=entries.length;
  box.replaceChildren();
  if(!rows.length){
   box.innerHTML=`<div class="noRows">${icon(entries.length?'search':'folder')}<div><b>${entries.length?'没有匹配的记录':'还没有项目记录'}</b><small>${entries.length?'试试其他项目名或文件名。':enabled?'导入文件或新建项目后，可在这里继续编辑。':'自动记录已关闭，可在上方开启。'}</small></div></div>`;
   return
  }
  for(const r of rows){
   const row=document.createElement('div');row.className='recentRow';
   row.innerHTML=`<button class="reopen"><i>${icon(r.kind==='press'?'press':r.kind==='map'?'map':'folder')}</i><span><b></b><small></small></span><time></time><em>继续${icon('arrow')}</em></button><button class="remove" title="删除记录">${icon('trash')}</button>`;
   row.querySelector('b').textContent=r.title;
   row.querySelector('small').textContent=r.detail;
   row.querySelector('time').textContent=new Date(r.time).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
   row.querySelector('.reopen').onclick=async()=>{
    if(r.kind!=='quote'){location.href=(r.kind==='press'?'bleed':'roadshow')+'.html#resume-'+r.id;return}
    try{
     const data=await payload(r.id);ids.set(data,r.id);FieldDesk.resume(data,r.id)
    }catch{message('无法读取此记录，请用原件或项目备份恢复',true)}
   };
   const del=row.querySelector('.remove');del.setAttribute('aria-label','删除 '+r.title);
   del.onclick=async()=>{
    if(!confirm('从当前浏览器删除「'+r.title+'」的历史和本机副本？已下载的文件保留。'))return;
    try{
     await flush();
     await access(['index','payload'],store=>{store('payload').delete(r.id);store('index').delete(r.id)},'readwrite');
     FieldDesk.removed?.(r.id);await list();message('已删除本机记录')
    }catch{message('删除失败，请稍后重试',true)}
   };
   box.append(row)
  }
 }
 async function payload(id){
  const data=await access('payload',s=>s('payload').get(id));if(!data)throw Error('历史已清除或当前浏览器没有此记录');
  return data
 }
 async function list(){
  if(!onHome())return;
  const seq=++busyRead;
  try{
   const items=await access('index',s=>s('index').getAll());
   if(seq!==busyRead)return;entries=items.sort((a,b)=>b.time-a.time);paint()
  }catch{q('#recent').textContent='浏览器存储不可用，请下载项目备份。'}
 }
 function commit(key){
  const job=timers.get(key);if(!job)return;
  clearTimeout(job.timer);timers.delete(key);
  const id=ids.get(key);
  const work=(async()=>{
   try{
    const {meta,value}=job.read();
    await access(['index','payload'],s=>{
     s('payload').put(value,id);s('index').put({...meta,time:Date.now(),id},id)
    },'readwrite');
    failed.delete(key);job.success?.();list()
   }catch{failed.add(key)}
  })();
  writing.set(key,work);
  work.finally(()=>{
   if(writing.get(key)===work)writing.delete(key);
   if(failed.size)message('未保存，请检查浏览器空间并下载备份',true);
   else if(!timers.size&&!writing.size)message(enabled?'已保存到本机':'自动记录已关闭')
  });
  return work
 }
 function schedule(key,read,success,now=false){
  if(!enabled||window.seed)return;
  if(!ids.has(key)){
   const hex=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
   ids.set(key,[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-'))
  }
  clearTimeout(timers.get(key)?.timer);
  timers.set(key,{read,success,timer:setTimeout(()=>commit(key),now?0:550)});
  message('正在保存…')
 }
 async function flush(){
  for(const key of timers.keys())commit(key);
  await Promise.all(writing.values())
 }
 function toggleTheme(){
  const button=q('#theme');if(!button)return;
  let style=q('#palette');
  if(!style){
   style=document.createElement('button');style.id='palette';style.type='button';button.before(style);
   style.onclick=()=>{root.dataset.palette=root.dataset.palette==='mono'?'color':'mono';set('palette',root.dataset.palette);toggleTheme()}
  }
  const mono=root.dataset.palette==='mono';
  style.textContent=mono?'◐ 黑白':'◉ 彩色';style.title=style.ariaLabel=mono?'当前黑白，切换彩色':'当前彩色，切换黑白';style.setAttribute('aria-pressed',String(mono));
  const night=root.dataset.theme==='night';
  button.innerHTML=icon(night?'sun':'moon')+'<span>'+(night?'日间':'夜间')+'</span>';
  button.title=button.ariaLabel=night?'切换到日间风格':'切换到夜间风格';
  button.onclick=()=>{root.dataset.theme=night?'day':'night';set('theme',root.dataset.theme);toggleTheme()}
 }
 function mount(){
  toggleTheme();
  document.addEventListener('keydown',e=>{
   if((e.key==='Enter'||e.key===' ')&&e.target.matches('label[role="button"]')){e.preventDefault();e.target.click()}
   if(e.key==='Escape'&&q('#more'))q('#more').open=false
  });
  document.querySelectorAll('[data-symbol]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.symbol)));
  document.addEventListener('click',e=>{const m=q('#more');if(m&&!m.contains(e.target))m.open=false});
  if(onHome()){
   q('#lookup').oninput=q('#kindFilter').onchange=paint;
   const toggle=q('#autoToggle');toggle.checked=enabled;
   toggle.onchange=async()=>{
    enabled=toggle.checked;set('history',enabled?'on':'off');
    if(!enabled){for(const job of timers.values())clearTimeout(job.timer);timers.clear()}
    message(enabled?'后续修改将保存到本机':'自动记录已关闭');paint()
   };
   list();window.addEventListener('pageshow',list);
   if(location.hash==='#history')q('#history').scrollIntoView()
  }
  if(!enabled)message('自动记录已关闭')
  window.addEventListener('storage',event=>{
   if(event.key==='field-palette'){root.dataset.palette=event.newValue==='color'?'color':'mono';toggleTheme()}
   if(event.key==='field-theme'){root.dataset.theme=event.newValue==='night'?'night':'day';toggleTheme()}
   if(event.key==='field-history'){
    enabled=event.newValue!=='off';
    if(!enabled){for(const job of timers.values())clearTimeout(job.timer);timers.clear()}
    if(onHome())q('#autoToggle').checked=enabled;
    message(enabled?'后续修改将保存到本机':'自动记录已关闭')
   }
  })
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();else list()});
 window.addEventListener('pagehide',flush);
 window.addEventListener('beforeunload',e=>{if(timers.size||writing.size||failed.size){flush();e.preventDefault();e.returnValue=true}});
 document.addEventListener('DOMContentLoaded',mount);
 return {schedule,flush,list,icon,message,id:key=>ids.get(key),payload,bind:(key,id)=>ids.set(key,id),resuming:location.hash.match(/^#resume-([0-9a-f-]{36})$/)?.[1]}
})();
