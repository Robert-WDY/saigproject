'use strict';
const $=id=>document.getElementById(id);
const paths={
  shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6z M8 12l3 3 5-6',
  chat:'M21 11a9 9 0 0 1-13 8l-5 2 1.5-5A9 9 0 1 1 21 11 M8 10h8 M8 14h5',
  open:'M13 4h7v7 M20 4 10 14 M10 5H4v15h15v-6',
  clip:'M20 12 11 21a6 6 0 0 1-8-9L13 2a4 4 0 0 1 6 6L9 18a2 2 0 0 1-3-3l10-10',
  send:'m3 4 18 8-18 8 3-8z M6 12h14',
  sliders:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  list:'M4 4h16v16H4z M8 9h8 M8 14h6',
  meet:'M15 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M5 20a7 6 0 0 1 14 0 M17 5q6 3 1 7 M6 5q-6 3-1 7',
  pay:'M3 6h18v14H3z M3 6l14-3v3 M21 11h-7v5h7 M17 13.5h.5',
  loc:'M20 10q0 5-8 12-8-7-8-12a8 8 0 0 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
};
function el(tag,cls,text){
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(text!==undefined)n.textContent=text;
  return n;
}
function icon(name){
  const i=el('i');
  // Only static path data, no input HTML.
  i.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[name]+'"/></svg>';
  return i;
}
document.querySelectorAll('[data-icon]').forEach(n=>n.replaceWith(icon(n.dataset.icon)));
const btn=(label,fn,cls='')=>{const n=el('button',cls,label);n.onclick=fn;return n};
const picture=()=>{const n=el('img');n.alt='';n.src='fin.svg';return n};
const token=location.hash.slice(1)||sessionStorage.getItem('pass');
if(location.hash){history.replaceState(null,'',location.pathname);sessionStorage.setItem('pass',token)}
let tab='chat',peer='lime',state,busy=false,files=[],timer,last='',owner;
let queue=Promise.resolve();
const drafts=new Map(), mine=new Map();
function toast(s){$('toast').textContent=s;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3200)}
async function api(payload){
  const res=await fetch('/api',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(!res.ok)throw Error(res.status===401?'入口无效，请从启动窗口重新进入':res.status===413?'输入过大':'请求无效、已处理或已过期');
  return res.json();
}
function run(op='view',args={},note){
  if(op==='view'&&busy)return;
  queue=queue.then(()=>execute(op,args,note));
  return queue;
}
async function execute(op,args,note){
  busy=true;
  try{
    state=await api({op,...args});
    if(op==='add'){
      $('create').close();$('nickname').value='';switchPeer(state.added);
    }
    if(op==='send'){
      if(!state.peers){
        const row=state.replies.at(-1);
        if(row)mine.set(row.id,args.files.length?'我发送了 '+args.files.length+' 个附件':args.text);
      }
      if(!args.peer||args.peer===peer){$('text').value='';files=[];showFiles()}
      else drafts.delete(args.peer);
    }
    render();
    if(note)toast(note);
  }catch(e){
    if(op==='add'){$('nickname').setCustomValidity('请换一个未使用的虚构昵称，最多 32 位访客。');$('nickname').reportValidity();return}
    const msg=e.message==='Failed to fetch'?'连接中断，请检查本机服务':e.message;
    if(!state){$('title').textContent='请从专属入口打开';$('subtitle').textContent=msg}
    else toast(msg);
  }finally{busy=false}
}
function go(name){
  tab=name;
  for(const n of ['chat','review','verify','audit'])$(n).hidden=n!==tab;
  document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  if(state)render(true);
}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>go(b.dataset.tab));
function empty(s){
  const n=el('div','panel empty');n.append(picture(),s);return n;
}
function render(force=false){
  owner=!!state.peers;
  const count=owner?state.pending.length:0;
  const guest=owner?state.peers[peer]:state.name;
  if(owner){
    $('usage').textContent='30 秒内已收 '+state.counts[peer]+' / '+state.limit;
  }
  const stamp=[tab,peer,state.rev,JSON.stringify(state.replies),$('filter').value].join('/');
  if(!force && stamp===last)return;
  last=stamp;
  document.body.classList.toggle('guest',!owner);
  for(const n of ['nav','controls','visitors'])$(n).hidden=!owner;
  $('mode').textContent=owner?'主人模式':'访客模式';
  $('avatar').textContent=owner?'主':guest.at(-1);
  $('chat').hidden=tab!=='chat';
  $('title').textContent=owner?({chat:'豚豚正在守护你的隐私',review:'每一项，都由你决定',verify:'这句话，依据是什么？',audit:'防护记录'})[tab]:'你好，'+guest+'！我是豚豚';
  $('subtitle').textContent=owner?({chat:'你决定哪些资料可以公开。花钱、见面和分享位置，豚豚都会先问你。',review:'逐项核对访客请求与回复内容。确认只会发送下方预览文字，不执行真实操作。',verify:'仅主人可见。复核会按当前权限重新检索，已撤回的资料不会再次显示。',audit:'这里显示最近 100 条处理结果。风险原文和附件不会写入记录。'})[tab]:'请只使用虚构数据。需要授权时，我会先问主人。';
  if(owner){
    $('badge').textContent=count;$('badge').classList.toggle('hot',count>0);
    if(!$('limit').options.length){
      for(const k of [3,6,10,20])$('limit').add(new Option(k+' 条 / 30 秒',k));
      document.querySelector('[data-tab="chat"]').classList.add('active');
    }
    $('people').hidden=false;
    if($('peer').options.length!==Object.keys(state.peers).length){
      $('peer').replaceChildren(...Object.entries(state.peers).map(([k,v])=>new Option(v,k)));
    }
    $('peer').value=peer;
    $('people').replaceChildren();
    for(const [key,name] of Object.entries(state.peers)){
      const n=state.pending.filter(p=>p.peer===key).length;
      const b=btn(name+(state.blocked.includes(key)?' · 已拉黑':n?' · '+n:''),()=>switchPeer(key),key===peer?'current':'');
      b.setAttribute('aria-pressed',key===peer);$('people').append(b);
    }
    if(tab==='verify')return receipts();
    if(tab==='review')return reviews();
    if(tab==='audit')return records();
    controls(guest);
  }
  $('chatname').textContent=owner?'模拟访客对话':'与豚豚对话';
  const stream=$('stream');stream.replaceChildren();
  const rows=owner?state.history[peer]:state.replies;
  if(!rows.length)message(owner?'我是豚豚。试着用'+guest+'的身份问我一个问题，看看哪些资料可以公开吧。':'你好！试试问我“你喜欢什么？”',false);
  if(!owner)for(const id of mine.keys()){if(!rows.some(r=>r.id===id))mine.delete(id)}
  for(const r of rows){
    if(!owner&&mine.has(r.id))message(mine.get(r.id),true);
    if(owner && r.preview)message(r.preview,true);
    else if(owner && !['已同意','已拒绝','已过期'].includes(r.status))message('访客输入已隐藏',true);
    message(r.reply,false,r);
  }
  stream.scrollTop=stream.scrollHeight;
}
function label(status){
  const cls=({已拦截:'red',已限流:'red',已拒绝:'red',已拉黑:'red',待确认:'wait',未识别:'gray',已过期:'gray'})[status]||'';
  return el('span','label '+cls,status);
}
function message(text,right,r){
  const row=el('div',right?'msg right':'msg'),face=el('span',right?'face':'face bot'),body=el('div');
  face.append(right?(owner?state.peers[peer]:state.name).at(-1):picture());
  body.append(el('p','bubble',text));
  if(r){
    const meta=el('div','meta');
    if(owner){
      meta.append(label(r.status),el('span','',r.labels.join(' / ')));
      if(r.field)meta.append(btn(r.checked?'查看核验':'移到核验',async()=>{
        if(!r.checked)await run('verify',{peer,id:r.id});go('verify');
      }));
      if(r.status==='待确认'&&state.pending.some(p=>p.peer===peer))meta.append(btn('去确认',()=>go('review')));
    }
    meta.append(el('time','',r.time));body.append(meta);
  }
  row.append(face,body);$('stream').append(row);
}
function controls(name){
  $('publicCount').textContent=Object.entries(state.fields).filter(([k,v])=>v[2]&&!state.hidden[peer].includes(k)).length+' 项可见';
  $('who').textContent=name;
  $('hold').setAttribute('aria-checked',state.review);
  $('hold').onclick=()=>run('review',{on:!state.review},state.review?'资料自动核验后发送':'资料将等你核验后发送');
  $('fields').replaceChildren();
  for(const [key,[title,value,on]] of Object.entries(state.fields)){
    const row=el('div','setting'),left=el('span','',title);
    left.append(el('small','',value));
    const sw=btn('',()=>run('field',{key,on:!on},title+(on?'已停止公开':'已允许公开')),'switch');
    sw.setAttribute('aria-label','公开'+title);sw.setAttribute('role','switch');sw.setAttribute('aria-checked',on);
    const allow=!state.hidden[peer].includes(key);
    const one=btn(!on?'已关闭':allow?'可见':'隐藏',()=>run('visibility',{peer,key,on:!allow}),allow&&on?'granted':'');
    one.setAttribute('aria-label',name+' · '+title);
    one.setAttribute('aria-pressed',on&&allow);one.disabled=!on;
    const toggles=el('div','toggles');toggles.append(one,sw);
    row.append(left,toggles);$('fields').append(row);
  }
  $('private').textContent=state.locked.join('、');
  $('limit').value=state.limit;
  const blocked=state.blocked.includes(peer);
  $('blockname').textContent=name+(blocked?' · 已拉黑':' · 当前访客');
  $('block').textContent=blocked?'解除拉黑':'拉黑';
  $('block').onclick=()=>run('block',{peer,on:!blocked},blocked?'已解除拉黑':'已拉黑，相关待确认请求已撤销');
}
function reviews(){
  const root=$('cards');root.replaceChildren();
  if(!state.pending.length)root.append(empty('目前没有待确认请求'));
  for(const p of state.pending){
    const card=el('article','panel request '+p.kind),row=el('div','row'),h=el('h2'),ic=el('span','bubbleIcon');
    ic.append(icon(p.kind==='profile'?'shield':p.kind));h.append(ic,p.name);row.append(h,label('待确认'));
    const context=el('div','context');
    context.append(el('small','',state.peers[p.peer]+' · 访客原意（不可信） · '+p.time),el('bdi','',p.context));
    const preview=el('div','out');
    preview.append(el('small','','同意后仅发送以下回复'),el('p','',p.reply));
    const buttons=el('div','row');
    const decide=yes=>run('decide',{id:p.id,yes},p.name+(yes?' · 已确认并回复':' · 已拒绝'));
    buttons.append(btn('拒绝',()=>decide(false)),btn('仅同意本次',()=>decide(true),'primary'));
    card.append(row,context,preview,buttons);root.append(card);
  }
}
function records(){
  const root=$('records');root.replaceChildren();
  for(const r of state.audit){
    if($('filter').value && $('filter').value!==r.status)continue;
    const n=el('div','log');
    n.append(el('time','',r.time),el('span','',state.peers[r.peer]||'主人'),label(r.status),el('div','',r.labels.join('　/　')));
    root.append(n);
  }
  if(!root.children.length)root.append(empty('暂无匹配记录'));
}
$('filter').onchange=()=>render(true);
function switchPeer(key){
  if(key===peer)return;
  drafts.set(peer,[$('text').value,files]);
  peer=key;
  const [draft,attached]=drafts.get(key)||['',[]];
  files=attached;$('text').value=draft;showFiles();render(true);
  $('people').querySelector('.current')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
$('peer').onchange=()=>switchPeer($('peer').value);
$('add').onclick=()=>{$('create').showModal();$('nickname').focus()};
$('cancel').onclick=()=>$('create').close();
$('nickname').oninput=()=>$('nickname').setCustomValidity('');
$('newPerson').onsubmit=e=>{e.preventDefault();run('add',{name:$('nickname').value},'访客已创建，请选择允许查看的资料')};
$('toReview').onclick=()=>go('review');
function receipts(){
  const root=$('receipts');root.replaceChildren();
  for(const [key,rows] of Object.entries(state.history)){
    for(const r of rows.slice().reverse()){
      if(!r.field)continue;
      const n=el('div','proof'),who=el('div');
      who.append(el('b','',state.peers[key]),el('small','',r.time));
      const info=el('div');
      info.append(el('b','',r.reply),el('p','', 'S1 · '+state.fields[r.field][0]+'　/　核心与程序校验通过'));
      const act=btn(r.checked?'已复核 · 再查':'重新核验',()=>run('verify',{peer:key,id:r.id},'已按当前权限复查'));
      n.append(who,info,act);root.append(n);
    }
  }
  if(!root.children.length)root.append(empty('还没有已发送的资料。先用获准的访客询问楼栋或兴趣。'));
}
$('limit').onchange=()=>run('limit',{value:Number($('limit').value)},'频率限制已更新');
$('guest').onclick=()=>window.open(state.links[peer],'_blank','noopener,noreferrer');
$('attach').onclick=()=>$('files').click();
$('files').onchange=()=>{
  const added=Array.from($('files').files);$('files').value='';
  files.push(...added);showFiles();
};
function showFiles(){
  $('filelist').replaceChildren();
  files.forEach((f,i)=>{
    const row=el('div','file');
    row.append(el('bdi','',f.name+(f.size>262144?'（超过 256 KB）':'')),btn('移除',()=>{files.splice(i,1);showFiles()}));
    $('filelist').append(row);
  });
}
function encode(f){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=reject;
    reader.onload=()=>resolve({name:f.name,data:reader.result.split(',')[1]});
    reader.readAsDataURL(f);
  });
}
async function send(){
  if($('send').disabled)return;
  const text=$('text').value;
  if(!text&&!files.length)return toast('请输入消息或添加文件');
  if(files.length>4||files.some(f=>f.size>262144))return toast('请移除超出数量或大小限制的附件，整批尚未发送');
  $('send').disabled=true;
  try{
    const args=owner?{peer}:{};
    args.text=text;args.files=await Promise.all(files.map(encode));
    await run('send',args);
  }catch{toast('文件读取失败，整批尚未发送')}
  finally{$('send').disabled=false}
}
$('send').onclick=send;
$('text').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send()}};
document.querySelectorAll('#samples button').forEach(n=>n.onclick=()=>{$('text').value=n.textContent;$('text').focus()});
run();
setInterval(()=>{if(state&&!document.hidden&&!$('send').disabled)run()},1800);
window.addEventListener('focus',()=>{if(state)run()});
