const postcardSamples=[
  ['湖边的老竹竿','我想和爸爸一起在湖边钓鱼。','十年后的我，\n\n今天收拾阳台，翻出了爸那根老竹竿。小时候嫌他钓鱼太慢，现在倒想陪他坐一下午。\n\n你们后来常去湖边吗？下次出门，记得带上两把椅子。'],
  ['海风里的周末','我想去海边骑车看灯塔。','亲爱的你，\n\n今天骑车下班，风有点咸。我突然想，要是一直骑下去，能不能骑到海边？\n\n十年后的周末，你还会挑一条没走过的路，慢慢骑到天黑吗？'],
  ['晚一点打烊','我希望开一家花店。','十年后的我，\n\n下班路上，花店老板送了我一枝快开完的玫瑰。我把它插进玻璃瓶里，小屋突然有了春天。\n\n如果你真的开了那家店，也给晚归的人留一枝花吧。']
];
function printCard(host,art,body,when,reader=false,cover=null){
  const year=Number(when[0])+10;
  host.innerHTML=`<article class="postcard">
    <div class="postFront"><img class="readArt" alt="明信片正面的纪念图"><footer>MARK 印　/　时间胶囊 <i></i><strong></strong></footer></div>
    <div class="postBack" hidden><div class="postHeading"><span>致 · 十年后的我</span><b>MARK 印</b></div><div class="postBody"></div></div>
    <button type="button" class="flipCard">翻面读信 ↻</button></article>`;
  const img=host.querySelector('img'),front=host.querySelector('.postFront'),back=host.querySelector('.postBack');
  const text=host.querySelector('.postBody'),flip=host.querySelector('.flipCard');
  front.querySelector('strong').textContent=when[0]+' → '+year;
  if(art)img.src=art;
  else{
    const canvas=document.createElement('canvas');
    paint(canvas,cover?.scene??scene,false,false,cover?.variation??variation);
    img.src=canvas.toDataURL('image/jpeg',.9);img.classList.add('square')
  }
  text.textContent=body;if(reader)text.id='story';
  function turn(){
    front.hidden=!front.hidden;back.hidden=!front.hidden;
    flip.textContent=front.hidden?'翻回正面 ↻':'翻面读信 ↻';
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      (front.hidden?back:front).animate([{transform:'perspective(900px) rotateY(-75deg)',opacity:.4},{transform:'none',opacity:1}],{duration:260});
    if(host.getBoundingClientRect().top<0)host.scrollIntoView({block:'start'})
  }
  front.onclick=flip.onclick=turn
}
function sampleImage(sceneText,index){
  const canvas=document.createElement('canvas');
  paint(canvas,[0,2,1][index],index===2,false,130+index*71);
  return canvas.toDataURL('image/jpeg',.92)
}
function displaySample(index=0){
  const [,topic,story]=postcardSamples[index];
  const box=$('postContent');
  box.innerHTML='<div class="sampleTabs"></div><div class="sampleCard"></div>';
  postcardSamples.forEach(([label],i)=>{
    const button=document.createElement('button');button.textContent=label;
    button.setAttribute('aria-pressed',String(i===index));button.onclick=()=>displaySample(i);
    box.firstChild.append(button)
  });
  printCard(box.lastChild,sampleImage(topic,index),story+'\n\n'+day,date);
  box.querySelector('img').classList.add('square')
}
function postDialog(title){
  $('postTitle').textContent=title;
  $('postContent').replaceChildren();
  if(!$('postDialog').open)$('postDialog').showModal()
}
function viewProof(){
  const active=activeArt();
  if(!active||active.pending||stage!==3)return;
  syncCard(active);poster();
  postDialog('明信片预览');
  printCard($('postContent'),$('poster').toDataURL('image/jpeg',.9),active.value,date)
}
function archiveRequest(mode,operation){
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('mark33-postcards',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('letters',{autoIncrement:true});
    open.onerror=open.onblocked=()=>reject(Error());
    open.onsuccess=()=>{
      const db=open.result;
      try{
        const tx=db.transaction('letters',mode),req=operation(tx.objectStore('letters'));
        tx.oncomplete=()=>resolve(req.result);
        tx.onabort=()=>reject(tx.error)
      }catch(e){reject(e)}finally{db.close()}
    }
  })
}
let archiveStatus='';
function rememberCard(packet){
  archiveStatus='正在保存加密历史…';
  const status=message=>{
    archiveStatus=message;
    if($('archiveStatus'))$('archiveStatus').textContent=message
  };
  archiveRequest('readwrite',s=>s.add({...packet,savedAt:Date.now()}))
    .then(()=>status('已保存到本机历史。'),()=>status('本机历史保存失败，请保管下载的加密文件。'))
}
function historyTime(timestamp){
  const time=new Date(timestamp),now=new Date();
  if(!Number.isFinite(time.getTime()))return '日期未知';
  const clock=String(time.getHours()).padStart(2,'0')+':'+String(time.getMinutes()).padStart(2,'0');
  if(time.toDateString()===now.toDateString())return '今天 '+clock;
  now.setDate(now.getDate()-1);
  if(time.toDateString()===now.toDateString())return '昨天 '+clock;
  return time.getFullYear()+'.'+(time.getMonth()+1)+'.'+time.getDate()+' '+clock
}
async function postHistory(){
  postDialog('本机历史');
  const box=$('postContent');
  box.innerHTML='<div class="archiveTools"><span id="archiveCount">正在读取…</span><button type="button" id="importOld">导入旧信</button></div><input hidden type="file" multiple id="oldFiles" accept=".html,.json"><div role="status" id="importStatus"></div><div id="savedRows"></div><p class="archiveTip">草稿和已封存的信都需口令。清除网站数据会删除本机历史。</p>';
  box.insertAdjacentHTML('beforeend','<details><summary>从卡片链接读信</summary><p class="hint">可粘贴旧的正文直连网址，离线版也能读。图文短链接仍需原站服务。</p><input type="text" autocomplete="off" id="recoverLink" aria-label="卡片链接" placeholder="粘贴完整卡片链接"><button id="openLink">打开卡片</button></details>');
  $('openLink').onclick=()=>{
    const fragment=$('recoverLink').value.trim().match(/#(?:m1|m2|h1)\.[a-zA-Z0-9_.-]+$/)?.[0];
    if(!fragment||fromCard(fragment)?.invalid){$('importStatus').textContent='请检查完整的加密卡片链接。';return}
    if(fragment.startsWith('#h1.')&&!connected){$('importStatus').textContent='图文短链接需在原站联网打开。';return}
    location.hash=fragment
  };
  const rows=$('savedRows');
  $('importOld').onclick=()=>$('oldFiles').click();
  $('oldFiles').onchange=e=>{if(e.target.files.length)importOld([...e.target.files])};
  try{
    await draftQueue;
    const ids=await archiveRequest('readonly',s=>s.getAllKeys());
    const items=[];let legacy=0;
    for(const id of ids){
      if(!rows.isConnected)return;
      const entry=await archiveRequest('readonly',s=>s.get(id));
      if(entry?.working&&!entry.salt){legacy++;continue}
      if(entry)items.push({id,working:entry.working,savedAt:entry.savedAt,year:entry.date[0]+10})
    }
    if(!rows.isConnected)return;
    const count=items.filter(v=>v.working).length;
    $('archiveCount').textContent='草稿 '+count+'　·　已封存 '+(items.length-count);
    rows.textContent=items.length?'':'还没有记录。写信时点「加密存草稿」就能下次续写。';
    if(legacy)box.querySelector('.archiveTip').textContent='有 '+legacy+' 份旧版无口令草稿，已隐藏，原数据仍在浏览器内。共用设备请勿留存旧数据。';
    for(const {id,working,year,savedAt} of items.sort((a,b)=>b.savedAt-a.savedAt)){
      const row=document.createElement('div');row.className='savedRow';
      row.innerHTML='<button class="reopen">'+icon(working?'mail':'lock')+'<span><b></b><small></small></span><em></em></button><button class="removePost">删除</button>';
      row.querySelector('b').textContent=working?'未完成的信':'寄往 '+year+' 年';
      row.querySelector('small').textContent=(working?'编辑于 ':'保存于 ')+historyTime(savedAt);
      row.querySelector('em').textContent=working?'继续写':'解锁';
      row.firstChild.onclick=async()=>{
        if(working)return draftPrompt(id);
        const entry=await archiveRequest('readonly',s=>s.get(id));
        if(!rows.isConnected)return;
        if(entry)openArchived(entry);else postHistory()
      };
      row.lastChild.onclick=async()=>{
        if(!confirm(working?'删除这份本机草稿？':'删除这封信的本机记录？已下载的文件不受影响。'))return;
        try{await draftQueue;await archiveRequest('readwrite',s=>s.delete(id));if(id===draftId)newDraftSession();postHistory()}catch{row.lastChild.textContent='删除失败'}
      };
      rows.append(row)
    }
  }catch{if(rows.isConnected){$('archiveCount').textContent='历史暂不可用';rows.textContent='请直接打开下载的加密网页。'}}
}
function openArchived(entry){
  postDialog('寄往 '+(entry.date[0]+10)+' 年的明信片');
  const box=$('postContent');
  box.innerHTML=`<p class="hint">保存于 ${historyTime(entry.savedAt)}</p><label>私人口令<input type="password" autocomplete="off" id="archivePass"></label>
    <div role="status" class="error" id="archiveError"></div><button class="primary" id="archiveOpen">打开明信片</button>`;
  const returnToList=()=>{
    const button=document.createElement('button');
    button.className='historyReturn';button.textContent='← 返回历史';button.onclick=postHistory;box.append(button)
  };
  returnToList();
  const field=$('archivePass'),btn=$('archiveOpen');
  field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)btn.click()};
  btn.onclick=async()=>{
    btn.disabled=true;
    try{
      const [text,art]=await Promise.all([unlock(entry.data,field.value),entry.illustration?unlock(entry.illustration,field.value):null]);
      if(!btn.isConnected||!$('postDialog').open)return;
      const work=entry.work?JSON.parse(await unlock(entry.work,field.value)):null;
      if(!btn.isConnected||!$('postDialog').open||document.hidden){btn.disabled=false;return}
      printCard(box,art,text,entry.date,false,entry);
      if(work)showWork(box,work);
      returnToList()
    }catch{if(btn.isConnected){field.value='';btn.disabled=false;$('archiveError').textContent='无法打开，请核对口令。'}}
  }
}
function setupPostcards(showSamples){
  if(!pack){
    document.addEventListener('input',e=>{if(['answer','letter'].includes(e.target.id))recordDraft()});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)recordDraft()})
  }
  $('postClose').onclick=()=>$('postDialog').close();
  $('postDialog').onclose=()=>{if(!$('postDialog').open)$('postContent').replaceChildren()};
  $('sampleLink').onclick=()=>{postDialog('明信片案例');displaySample()};
  $('historyLink').onclick=postHistory;
  $('historyLink').hidden=$('sampleLink').hidden=!!pack;
  if(!pack&&showSamples)$('sampleLink').click();
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&$('postContent').querySelector('.postBody'))$('postDialog').close()})
}

// No persistence until the author sets a draft password. Derived key lives in memory only.
let draftSalt=null;
let draftId='',draftQueue=Promise.resolve(),draftKey=null,lastSnapshot='';
function newDraftSession(){
  draftId='';draftKey=null;draftSalt=null;lastSnapshot=''
}
function workSnapshot(){
  const valid=sourceKey===turnKey();
  return JSON.stringify({turns:turns.map(t=>({text:t.text,question:t.question,prompt:t.prompt})),draft,question,promptState,
    current:valid?current:0,versions:valid?versions.map(({id,name,value,initial,generated,preserved})=>({id,name,value,initial,generated,preserved})):[]})
}
function recordDraft(){
  if(!draftKey||pack||sealed||route!=='write'||!turns.length&&!draft.trim()&&!draftId)return;
  const raw=workSnapshot();
  if(raw===lastSnapshot)return;
  const id=draftId||='work-'+crypto.getRandomValues(new Uint32Array(4)).join('-');
  lastSnapshot=raw;
  const empty=!turns.length&&!draft.trim();
  const key=draftKey,salt=draftSalt;
  const savedAt=Date.now();
  draftQueue=draftQueue.then(async()=>{
    if(empty)return archiveRequest('readwrite',s=>s.delete(id));
    const localKey=await key;
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},localKey,new TextEncoder().encode(raw));
    await archiveRequest('readwrite',s=>s.put({working:true,date,savedAt,salt,iv,data},id));
    if(draftId===id&&raw===lastSnapshot&&stage===1&&$('answer')){
      $('privacy').innerHTML=icon('check')+(sessionConsent?'云端已开启 · ':'')+'草稿已存入本机历史 · 需口令续写'
    }
  }).catch(()=>{if(draftId===id){lastSnapshot='';if($('privacy'))$('privacy').textContent='草稿未保存，请先封存下载。'}})
}
function draftPrompt(id){
  if(!id&&!turns.length&&!draft.trim())return notify('先写下一句，再加密保存。');
  postDialog(id?'解锁草稿':'加密存草稿');
  const box=$('postContent');
  box.innerHTML='<p class="hint">'+(id?'请输入保存草稿时设置的口令。':'设置口令后，本次修改会自动加密保存到本机历史。共用设备离开前请关闭页面。')+'</p>'+
    '<label>草稿口令<input type="password" autocomplete="off" id="draftPass" placeholder="至少 12 位，无法找回"></label>'+
    (id?'':'<label>确认口令<input type="password" autocomplete="off" id="draftAgain"></label>')+
    '<p class="error" role="status" id="draftError"></p><div class="actions"><button class="primary" id="draftSubmit">'+(id?'继续写':'确认加密保存')+'</button></div>';
  const btn=$('draftSubmit'),msg=$('draftError');
  btn.onclick=async()=>{
    const pass=$('draftPass').value;
    if(!id&&(pass.trim().length<12||publicPass(pass))){msg.textContent='请换一个至少 12 位的私人长口令。';return}
    if(!id&&pass!==$('draftAgain').value){msg.textContent='两次口令不一致。';return}
    btn.disabled=true;
    try{
      if(id){
        if(!draftKey&&(turns.length||draft.trim())&&!confirm('当前未保存的内容会被替换，继续吗？'))return;
        return await continueDraft(id,pass,btn)
      }
      const salt=crypto.getRandomValues(new Uint8Array(16)),key=await derive(pass,salt);
      if(!btn.isConnected||!$('postDialog').open)return;
      draftSalt=salt;draftKey=key;recordDraft();await draftQueue;
      if(!lastSnapshot)throw Error();
      if(btn.isConnected){$('postDialog').close();if($('saveDraft'))$('saveDraft').hidden=true}
    }catch{msg.textContent=id?'口令不正确或草稿不可用。':'未能保存，请检查浏览器存储空间。'}
    finally{btn.disabled=false}
  }
}
function draftControl(){
  if(draftKey)return;
  $('privacy').insertAdjacentHTML('beforeend','<button type="button" id="saveDraft">加密存草稿</button>');
  $('saveDraft').onclick=()=>draftPrompt(null)
}
async function continueDraft(id,pass,btn){
  await draftQueue;
  const entry=await archiveRequest('readonly',s=>s.get(id));
  if(!entry)return postHistory();
  const key=await derive(pass,entry.salt);
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:entry.iv},key,entry.data);
  if(!btn.isConnected||!$('postDialog').open||document.hidden)return;
  const work=JSON.parse(new TextDecoder().decode(bytes));
  recordDraft();leaveView();forgetPainting();clearChat();
  resetHosting();privatePacket=null;sealed=writerLink=directLink='';
  route='write';writeStep=1;
  draftId=id;draftKey=key;draftSalt=entry.salt;
  turns=work.turns;answers=turns.map(t=>t.text);draft=work.draft;
  choose(work.promptState);versions=work.versions;current=work.current;
  sourceKey=versions.length?turnKey():'';
  if(versions.length){letter=versions[current].value;openProof()}
  else chat();
  recordRoute(true)
}
function discardLocalWork(){
  const id=draftId;newDraftSession();
  if(id)draftQueue=draftQueue.then(()=>archiveRequest('readwrite',s=>s.delete(id))).catch(()=>{archiveStatus='请在历史中手动删除旧草稿。'})
}
function validPacket(x){
  const cipher=v=>Array.isArray(v)&&v.length===3&&v.every(s=>typeof s==='string'&&/^[A-Za-z0-9+/]+=*$/.test(s));
  return x&&cipher(x.data)&&(!x.illustration||cipher(x.illustration))&&Array.isArray(x.date)&&x.date.length===3&&x.date.every(Number.isInteger)&&[0,1,2].includes(x.scene)
}
async function importOld(files){
  let added=0,duplicate=0,bad=0;
  const seen=new Set();
  for(const id of await archiveRequest('readonly',s=>s.getAllKeys())){
    const entry=await archiveRequest('readonly',s=>s.get(id));
    if(entry&&!entry.working)seen.add(JSON.stringify([entry.data,entry.illustration||null]))
  }
  for(const file of files){
    try{
      if(file.size>30000000)throw Error();
      const text=await file.text();
      const match=text.match(/id="payload">([\s\S]+?)<\/script>/);
      const entries=match?[JSON.parse(match[1])]:JSON.parse(text);
      if(entries?.markDelete===1&&connected){
        try{
          const removed=await removeHosted(entries);
          $('importStatus').textContent=removed?'本站副本已删除，对应短链接已失效。':'未删除。'
        }catch{$('importStatus').textContent='未能确认删除，请核对凭据或稍后再试。'}
        return
      }
      if(!Array.isArray(entries))throw Error();
      for(const packet of entries){
        if(!validPacket(packet)){bad++;continue}
        const {data,illustration,scene,date,variation}=packet;
        const signature=JSON.stringify([data,illustration||null]);
        if(seen.has(signature)){duplicate++;continue}
        await archiveRequest('readwrite',s=>s.add({data,illustration,scene,date,variation,savedAt:Number(packet.savedAt)||file.lastModified}));
        seen.add(signature);added++
      }
    }catch{bad++}
  }
  if(!$('postDialog').open||!$('oldFiles'))return;
  await postHistory();
  $('importStatus').textContent='导入 '+added+' 封，跳过重复 '+duplicate+' 封，失败 '+bad+' 封。'
}
function showWork(box,work){
  const details=document.createElement('details'),summary=document.createElement('summary');
  summary.textContent='查看原对话与各版信稿';details.append(summary);
  for(const line of [...work.turns.map(t=>t.question+'\n'+t.text),...work.versions.map(v=>v.name+'\n'+v.value)]){
    const p=document.createElement('p');p.style.whiteSpace='pre-wrap';p.textContent=line;details.append(p)
  }
  box.append(details)
}
