// Consent and request state are per writing session and are never persisted.
const connected=location.origin==='https://projects.wuduoyi.cn';
let sessionConsent=connected?null:false;
let pendingReply=null,composeJob=null,composeNote='';
const voices={warm:'原声轻校',plain:'合段版',brief:'短笺版'};
function stopReply(){
  const job=pendingReply;pendingReply=null;job?.abort();stopIdeas()
}
function stopComposition(){
  const job=composeJob;composeJob=null;job?.abort()
}
function clearSession(){
  stopReply();stopComposition();composeNote='';
  sessionConsent=connected?null:false;recentIdeas=[];recentQuestions=[]
}
function setupAccess(){
  const control=$('cloudAccess');
  control.hidden=!connected||!!pack;
  control.onclick=()=>{
    $('guide').close();stopReply();stopComposition();
    stopPainting();sessionConsent=sessionConsent===false?null:false;
    if(route==='write'&&stage===1)chat();
    if(route==='write'&&stage===2){composeNote='';edit()}
  }
}
function accessLabel(){
  $('cloudAccess').textContent=sessionConsent===false?'下次发送前重新询问授权':'停用云端对话，仅在本机写信'
}
function turnKey(){return JSON.stringify(turns.map(t=>[t.question,t.text]))}
function sourceFor(kind){
  const extra=kind==='drafts'||kind==='reply'?'':'\n【当前问题】'+question+
    (kind==='hint'&&recentIdeas.length?'\n【已用提示】'+recentIdeas.slice(-5).join(' / '):'')+
    (kind==='rephrase'&&recentQuestions.length?'\n【已问】'+recentQuestions.slice(-6).join(' / '):'');
  const part=turns.map(t=>(t.question?'【问】'+t.question+'\n':'')+'【答】'+t.text);
  const fits=s=>s.length<=2300&&new TextEncoder().encode(JSON.stringify({consent:true,style:kind,source:s})).length<=8192;
  let s=part.join('\n')+extra;
  if(kind==='drafts'){
    for(let i=0;i<part.length&&!fits(s);i++){part[i]=turns[i].text;s=part.join('\n')}
  }else{
    while(part.length>1&&!fits(s)){part.shift();s=part.join('\n')+extra}
  }
  if(!fits(s))throw Error('size');
  return s
}
async function askWriter(kind,job,ms,partial){
  const publicPrompt=!turns.length&&sessionConsent===null&&['rephrase','hint'].includes(kind);
  if(!connected||(!publicPrompt&&!sessionConsent)||job.signal.aborted)throw Error();
  const timer=setTimeout(()=>job.abort(),ms);
  try{
    const res=await eventFetch('/saig33/api/letter',{...privateOptions,signal:job.signal,
      headers:{'Content-Type':'application/json','Accept':'text/event-stream'},
      body:JSON.stringify({consent:true,style:kind,source:sourceFor(kind)})});
    if(!res.ok)throw Error(res.status===429?'busy':'failed');
    if(!res.headers.get('content-type')?.includes('text/event-stream'))return await res.json();
    const reader=res.body.getReader(),decoder=new TextDecoder();
    let buffer='',output='';
    for(;;){
      const {value,done}=await reader.read();
      if(done)throw Error('incomplete');
      buffer+=decoder.decode(value,{stream:true});
      let pos;
      while((pos=buffer.indexOf('\n'))!==-1){
        const line=buffer.slice(0,pos);buffer=buffer.slice(pos+1);
        if(!line.startsWith('data:'))continue;
        const event=JSON.parse(line.slice(5));
        if(event.error)throw Error();
        if(event.result)return event.result;
        if(event.delta){output+=event.delta;partial?.(output)}
      }
    }
  }finally{clearTimeout(timer)}
}
let recentQuestions=[],recentIdeas=[];
function busyMessage(e){
  return e.message==='busy'?'模型暂时繁忙或已达限额，请稍后重试。':'模型没有完成回复，请重试。'
}
async function followUp(kind='reply'){
  if(stage!==1||sessionConsent===false)return;
  if(turns.length&&!sessionConsent)return notify('续写时，请先同意发送，再继续对话。');
  stopReply();
  const job=pendingReply=new AbortController(),node=$('question'),log=$('thread');
  const active=()=>job===pendingReply&&node.isConnected&&route==='write';
  const show=text=>{node.textContent=text;log.scrollTop=log.scrollHeight};
  const prev=question;node.hidden=false;
  $('error').textContent='';$('spark').hidden=true;
  $('inspire').disabled=$('swap').disabled=true;
  if($('detail'))$('detail').disabled=true;
  node.classList.add('pending');node.setAttribute('aria-busy','true');show('正在想…');
  try{
    const data=await askWriter(kind,job,18000,s=>{
      if(!active()||s.trim().startsWith('#')&&!s.startsWith('#SKIP'))return;
      const live=s.replace(/^#SKIP\s*/,'').trim();
      if(live){node.classList.add('writing');show(live)}
    });
    if(!active())return;
    if(kind==='reply'&&['skip','end'].includes(data.action)){
      turns.pop();answers=turns.map(t=>t.text);
      if(data.action==='end'){
        choose({text:'',title:'写给未来'});chat();
        if(turns.length)arrange();else notify('还没有可整理的内容。');
        return
      }
    }
    const text=data.replies?.[0];
    if(typeof text!=='string'||!text.trim())throw Error();
    choose({text,title:'接着聊',model:true});
    recentQuestions.push(text);recentQuestions=recentQuestions.slice(-8);
    recentIdeas=[];
    if(data.action==='skip'){chat();return}
    show(text);$('chatTitle').textContent='模型追问';recordDraft()
  }catch(e){
    if(!active())return;
    show(prev);node.hidden=!prev;
    const error=$('error');error.textContent=busyMessage(e);
    const retry=document.createElement('button');retry.textContent='重新提问';retry.id='retryReply';
    retry.onclick=()=>{node.hidden=false;followUp(kind)};error.append(retry)
  }finally{
    if(job===pendingReply){
      pendingReply=null;
      if(node.isConnected){
        node.classList.remove('pending','writing');node.removeAttribute('aria-busy');
        $('inspire').disabled=$('swap').disabled=false;
        if($('detail'))$('detail').disabled=false
      }
    }
  }
}
async function writeVersions(){
  if(!sessionConsent||composeJob)return;
  const job=composeJob=new AbortController(),owner=versions,key=turnKey();
  const preview=$('liveDraft');
  try{
    const {drafts,scene:brief}=await askWriter('drafts',job,55000,s=>{
      if(job!==composeJob||!preview?.isConnected)return;
      const match=s.match(/"warm"\s*:\s*"((?:[^"\\]|\\.)*)/);
      if(match){
        try{preview.textContent=JSON.parse('"'+match[1]+'"');preview.scrollTop=preview.scrollHeight}catch{}
      }
    });
    if(job!==composeJob||!sessionConsent||owner!==versions||key!==turnKey())return;
    if(job.signal.aborted)throw Error();
    const added=Object.entries(voices).map(([id,name])=>{
      const text=drafts?.[id];
      if(typeof text!=='string'||!text.trim()||text.length>1440)return null;
      const value=wrapLetter(text);
      return {id,name,value,initial:value,generated:true}
    }).filter(Boolean);
    if(added.length!==3)throw Error();
    if(typeof brief==='string'&&brief.length>=5&&brief.length<=180)versions.brief=brief;
    versions.push(...added);
    current=versions.length-added.length;letter=versions[current].value;
    composeNote=''
  }catch(e){
    if(job===composeJob)composeNote=busyMessage(e)
  }finally{if(job===composeJob)composeJob=null}
}
// Anonymous, per tab. Only start a session for an explicitly requested operation.
let sessionJob=null;
function startSession(){
    if(!sessionJob){
      const timeout=new AbortController(),timer=setTimeout(()=>timeout.abort(),6500);
      sessionJob=fetch('/saig33/api/session',{method:'POST',headers:{'Content-Type':'application/json'},
        credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',body:'{"start":true}',signal:timeout.signal})
        .then(async r=>{if(!r.ok)throw Error();const x=await r.json();if(!x.token)throw Error();return x.token})
        .catch(e=>{sessionJob=null;throw e}).finally(()=>clearTimeout(timer))
    }
  return sessionJob
}
async function eventFetch(path,options){
  for(let n=0;n<2;n++){
    const pending=startSession(),token=await pending;
    if(options.signal?.aborted)throw Error();
    const res=await fetch(path,{...options,headers:{...options.headers,'X-Mark-Session':token}});
    if(res.status!==401)return res;
    if(sessionJob===pending)sessionJob=null
  }
  throw Error()
}
