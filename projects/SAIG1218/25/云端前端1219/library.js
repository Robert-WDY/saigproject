// Local files and sample selections stay in a draft until the user confirms.
let drafts=[], db=null, restored=false, group='B', expanded=false, standards=[];
const fileKeys=new WeakMap();
let existing=new Set();
const groups=()=>group==='E'?standards:scenes.filter(s=>s.code[0]===group);
const selected=s=>drafts.some(d=>d.meta?.url===s.url);
function warnStorage(){$('storageWarning').hidden=false}
function saveSession(){
 if(!restored||!db)return;
 try{
  const tx=db.transaction('cache','readwrite'), store=tx.objectStore('cache');
  const used=new Set();
  function ref(blob){
   if(!fileKeys.has(blob))fileKeys.set(blob,crypto.randomUUID());
   const id=fileKeys.get(blob);
   if(!existing.has(id))store.put(blob,id);
   used.add(id);
   return id
  }
  const entries=items.map(({parent,rechecked,previewUrl,copy,file,...r})=>({
   ...r,active:false,file:ref(file),parent:items.indexOf(parent),rechecked:items.indexOf(rechecked),
   copy:copy?{...copy,bytes_b64:undefined,url:undefined,blob:ref(copy.blob)}:null
  }));
  const pending=drafts.map(({file,meta})=>({file:file?ref(file):null,meta}));
  store.put({entries,pending,tab,selectedIdx,open:!$('desk').hidden,group,expanded,batch:$('batchSource').value},'state');
  for(const key of existing)if(!used.has(key))store.delete(key);
  tx.onabort=()=>{db=null;warnStorage()};
  tx.commit?.();existing=used;
 }catch{db=null;warnStorage()}
}
function requestResult(req){
 return new Promise((ok,fail)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)})
}
async function restore(){
 try{
  const req=indexedDB.open('saig25.workspace',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('cache');
  db=await requestResult(req);
  const store=db.transaction('cache').objectStore('cache');
  const [keys,vals]=await Promise.all([requestResult(store.getAllKeys()),requestResult(store.getAll())]);
  const data=new Map(keys.map((k,i)=>[k,vals[i]])), state=data.get('state');
  if(state){
   function get(id){
    const blob=data.get(id);
    fileKeys.set(blob,id);existing.add(id);return blob
   }
   drafts=state.pending.map(d=>({meta:d.meta,file:d.file?get(d.file):null}));
   const entries=state.entries.map(r=>{
    r.file=get(r.file);r.previewUrl=URL.createObjectURL(r.file);
    if(r.copy){r.copy.blob=get(r.copy.blob);r.copy.url=URL.createObjectURL(r.copy.blob)}
    return r
   });
   for(const r of entries){
    r.parent=entries[r.parent]||null;r.rechecked=entries[r.rechecked]||null
   }
   items.push(...entries);
   selectedIdx=items[state.selectedIdx]?state.selectedIdx:items.length?0:-1;
   group=state.group;expanded=state.expanded;
   $('batchSource').value=state.batch||'';
   desk(state.open&&items.length>0);
   setTab(state.tab);
  }
 }catch{db=null;warnStorage()}
 $('btnUpload').disabled=false;
 renderQueue();updateSummary();renderDetail();renderDrafts();
 restored=true;
 showGroup(group,true);
}
function syncTray(){
 const n=drafts.length, wait=items.filter(x=>!x.done).length;
 $('tray').hidden=!n;
 $('draftInfo').textContent='待检 '+n+' 张';
 $('startCheck').disabled=loading||busy||writing||!n;
 $('startCheck').textContent=loading?'准备图片…':busy?'检测中…':items.length?'追加并检测':'开始检测';
 $('resetDraft').disabled=loading;
 $('trayHint').textContent=(wait?'将同时继续上次未完成的 '+wait+' 张。':'')+'确认后上传检测。图片和进度仅缓存在此浏览器。';
 $('continueCheck').hidden=busy||!wait;
 $('continueCheck').disabled=loading||writing;
 $('resumeInfo').textContent='已检 '+(items.length-wait)+' / '+items.length+' 张';
 $('historyBack').hidden=!items.length;
 $('historyBack').textContent='返回工作台 · '+items.length+' 张';
 $('draftBack').hidden=!n;
 $('draftBack').textContent='查看待检 · '+n+' 张';
 $('btnUpload').disabled=!restored||loading;
 $('pickGroup').disabled=!groups().length||loading;
 $('pickGroup').textContent=(groups().length&&groups().every(selected)?'取消全选':'全选')+' '+groups().length+' 张';
 document.querySelectorAll('.sample').forEach(b=>{
  const on=drafts.some(d=>d.meta?.url===b.dataset.url);
  b.setAttribute('aria-pressed',String(on));
  b.querySelector('i').textContent=on?'✓':'+';
 });
}
function renderDrafts(){
 const row=$('drafts');
 row.replaceChildren();
 drafts.forEach((d,i)=>{
  const b=document.createElement('button'),label=document.createElement('span');
  const name=d.meta?.file||d.file.name;
  label.textContent=name;b.title=name;b.setAttribute('aria-label','移除 '+name);
  b.append(label,'×');
  b.onclick=()=>{if(!loading){drafts.splice(i,1);renderDrafts()}};
  row.append(b)
 });
 syncTray();saveSession();
}
function addSample(s,toggle=false){
 if(loading||!s)return;
 if(!selected(s))drafts.push({meta:s});
 else if(toggle)drafts=drafts.filter(x=>x.meta?.url!==s.url);
 renderDrafts()
}
function stageLocal(files){
 if(!restored||loading)return banner('正在准备图片，请稍后重试');
 const valid=files.filter(f=>f.size>0&&f.size<=20*1024*1024&&/\.(png|jpe?g|webp)$/i.test(f.name));
 if(valid.length!==files.length)banner('已跳过 '+(files.length-valid.length)+' 个文件。请选择 20 MB 内的 PNG、JPEG 或 WebP。',true);
 if(!valid.length)return;
 drafts.push(...valid.map(file=>({file})));
 if(!$('desk').hidden)desk(false);
 renderDrafts()
}
$('resetDraft').onclick=()=>{drafts=[];renderDrafts()};
$('historyBack').onclick=()=>{$('past').close();desk(true)};
$('draftBack').onclick=()=>{$('past').close();desk(false)};
$('continueCheck').onclick=()=>{goTo(items.find(x=>!x.done));processQueue()};
$('startCheck').onclick=async()=>{
 if(busy||writing||loading||!drafts.length)return;
 const list=drafts.slice();
 loading=true;syncView();
 try{
  const files=await Promise.all(list.map(async d=>{
   if(d.file)return d.file;
   const r=await fetch(d.meta.url);
   if(!r.ok)throw Error('无法读取 '+d.meta.file);
   const blob=await r.blob();
   return new File([blob],d.meta.file,{type:blob.type})
  }));
  loading=false;drafts=[];
  const task=enqueueFiles(files,list.map(d=>d.meta||null));
  renderDrafts();await task
 }catch(e){banner('图片准备失败，请重试。'+e.message,true)}
 finally{loading=false;syncView()}
};
$('pickGroup').onclick=()=>{
 const list=groups();
 if(list.every(selected))drafts=drafts.filter(d=>!list.some(s=>d.meta?.url===s.url));
 else for(const meta of list)if(!selected(meta))drafts.push({meta});
 renderDrafts()
};
const dragType='application/x-saig25-sample';
function renderCards(){
 const cards=$('cards'),list=groups();
 cards.replaceChildren();
 for(const s of list.slice(0,expanded?list.length:8)){
  const el=document.createElement('article');
  el.innerHTML='<button class="sample"><img loading="lazy" alt=""><em></em><i aria-hidden="true"></i><b></b></button><div><small></small><a>下载</a></div>';
  const b=el.querySelector('button'),img=el.querySelector('img'),link=el.querySelector('a');
  img.src=s.url;img.draggable=true;
  b.title=s.file;b.dataset.url=s.url;b.setAttribute('aria-label',s.file);
  b.onclick=()=>addSample(s,true);
  img.ondragstart=e=>{
   e.dataTransfer.setData(dragType,s.url);e.dataTransfer.effectAllowed='copy';
   document.body.classList.add('fromGallery')
  };
  el.querySelector('em').textContent=s.category||'自测';
  el.querySelector('b').textContent=(s.code||'')+' '+s.title;
  el.querySelector('small').textContent=s.author;
  link.href=s.url;link.download=s.file;link.setAttribute('aria-label','下载 '+s.file);
  cards.append(el);
 }
 $('moreScenes').hidden=list.length<=8;
 $('moreScenes').textContent=expanded?'收起样图 ↑':'查看全部 '+list.length+' 张 ↓';
 syncTray();
}
async function showGroup(g,keep=false){
 group=g;if(!keep)expanded=false;
 document.querySelectorAll('[data-group]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.group===g)));
 renderCards();if(!keep)saveSession();
 if(g!=='E'||standards.length)return;
 $('cards').textContent='正在加载自测图…';
 try{
  const res=await fetch('api/demo-list');
  standards=(await res.json()).items.map(s=>({...s,url:'demo/'+encodeURIComponent(s.file),title:s.file.split('.')[0]}));
  if(group===g)renderCards();
 }catch{if(group===g)$('cards').textContent='加载失败，请重新点击「标准自测」。'}
}
function openStandard(){desk(false);showGroup('E');$('library').scrollIntoView()}
document.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>showGroup(b.dataset.group));
$('moreScenes').onclick=()=>{expanded=!expanded;renderCards();saveSession();if(!expanded)$('library').scrollIntoView()};
function endDrag(){document.body.classList.remove('fromGallery');$('dropHint').hidden=true}
document.ondragend=endDrag;
document.ondragover=e=>{
 const types=e.dataTransfer.types;
 if(!types.includes('Files')&&!types.includes(dragType))return;
 e.preventDefault();e.dataTransfer.dropEffect='copy';
 if(!document.querySelector('dialog[open]'))$('dropHint').hidden=false
};
document.ondragleave=e=>{if(!e.relatedTarget)$('dropHint').hidden=true};
document.ondrop=e=>{
 const dt=e.dataTransfer,src=dt.getData(dragType);
 endDrag();
 if(!src&&!dt.types.includes('Files'))return;
 e.preventDefault();
 if(document.querySelector('dialog[open]'))return;
 if(src)addSample([...scenes,...standards].find(s=>s.url===src));
 else stageLocal([...dt.files])
};
for(const id of ['batchSource','markActor','markLabel','markVisPos','markVisText','chkAddVisible']){
 $(id).addEventListener(id==='chkAddVisible'?'change':'input',saveSession)
}
$('btnUpload').disabled=true;
restore();

