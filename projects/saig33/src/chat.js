// The first line is general page copy. All responses to writing come from the gateway.
const firstQuestion={text:'今天的哪一幕，你想留到十年后？',title:'写给未来'};
let turns=[],question='',draft='',promptState=firstQuestion;
let ideaJob=null;
function choose(next){promptState=next;question=next.text}
function clearChat(){
  newDraftSession();clearSession();discardDrafts();turns=[];answers=[];draft=letter='';choose(firstQuestion)
}
function undoTurn(){
  if(!turns.length)return;
  if(draft.trim()&&!confirm('撤回上一句会替换输入框里未发送的内容，继续吗？'))return;
  stopReply();const t=turns.pop();
  answers=turns.map(t=>t.text);
  recentQuestions=[];recentIdeas=[];choose(t.prompt);draft=t.text;
  chat()
}
async function arrange(){
  if(!answers.length||composeJob)return;
  stopReply();prepareDrafts();recordDraft();
  if(sessionConsent===null&&!versions.some(v=>v.generated)){
    render(1,'<h2>继续整理这封信</h2><p class="hint">同意后，本次问答将发至 llm.markyin.com 用于成信和配图，内容可能留存。</p><div class="actions"><button id="cancelDraft">返回</button><button class="primary" id="allowDraft">同意并生成</button></div>','');
    $('cancelDraft').onclick=()=>chat();
    $('allowDraft').onclick=()=>{sessionConsent=true;arrange()};
    return
  }
  if(sessionConsent&&!versions.some(v=>v.generated)){
    render(1,'<h2 id="preparing" role="status">模型正在整理你的信…</h2><div id="liveDraft" aria-label="生成中的信稿"></div><div class="actions"><button id="cancelDraft">返回聊天</button></div>','三版生成完成后进入校对');
    const marker=$('preparing');
    $('cancelDraft').onclick=()=>{stopComposition();chat()};
    await writeVersions();
    if(!marker.isConnected||stage!==1||route!=='write')return;
    if(!versions.some(v=>v.generated)){
      marker.textContent=composeNote||'生成中断，请重试。';
      $('liveDraft').textContent='';
      $('privacy').textContent='原话仍在当前页';
      $('cancelDraft').insertAdjacentHTML('afterend','<button class="primary" id="retryDraft">重新生成</button>');
      $('retryDraft').onclick=arrange;return
    }
  }
  openProof()
}
function openProof(){
  versions[0].reviewed=true;
  variation=crypto.getRandomValues(new Uint16Array(1))[0];draw();edit()
}
function sendReply(consented=false,ending=false){
  const value=$('answer').value;
  if(!value.trim())return notify('写一句自己的话就好。');
  if(answers.join('\n\n').length+value.length>1420)return notify('信纸快写满了，请缩短这句。');
  if(sessionConsent===null){
    if(!consented){$('continue').focus();return}
    sessionConsent=true
  }
  stopReply();
  turns.push({text:value,question,prompt:promptState});answers.push(value);
  draft='';recentIdeas=[];recentQuestions=[];
  choose({text:'',title:sessionConsent?'接着聊':'手写原文'});
  chat();
  if(!ending&&sessionConsent)followUp()
}
function stopIdeas(){
  const job=ideaJob;ideaJob=null;job?.abort()
}
function bindIdeas(field){
  const more=$('inspire'),idea=$('spark');
  let inserted=null,options=[],context=question;
  function applyIdea(){
    field.value=idea.textContent;field.dispatchEvent(new Event('input',{bubbles:true}));inserted=field.value
  }
  idea.onclick=()=>{applyIdea();field.focus()};
  field.addEventListener('input',()=>{inserted=null;idea.dataset.action=field.value?'替换':'填入'});
  more.onclick=async()=>{
    if(ideaJob||pendingReply||sessionConsent===false)return;
    if(turns.length&&!sessionConsent)return notify('请先同意发送本次对话。');
    if(context!==question){options=[];context=question}
    $('error').textContent='';
    if(!options.length){
      const job=ideaJob=new AbortController();more.disabled=true;more.lastChild.textContent='生成中…';
      try{
        const {hints}=await askWriter('hint',job,18000);
        if(ideaJob!==job||!idea.isConnected||context!==question)return;
        options=[...new Set(hints)].filter(x=>typeof x==='string'&&x.trim()&&!recentIdeas.includes(x));
        if(!options.length)throw Error()
      }catch(e){
        if(ideaJob===job&&field.isConnected)notify(busyMessage(e));return
      }finally{
        if(ideaJob===job)ideaJob=null;
        if(more.isConnected&&!pendingReply){more.disabled=false;more.lastChild.textContent='给我提示'}
      }
    }
    idea.textContent=options.shift();recentIdeas.push(idea.textContent);recentIdeas=recentIdeas.slice(-8);
    idea.hidden=false;more.setAttribute('aria-expanded','true');more.lastChild.textContent='换个提示';
    if(inserted!==null&&field.value===inserted)applyIdea()
  }
}
function chat(){
  if(!question&&!turns.length)choose(firstQuestion);
  const nextText='换个方向';
  render(1,`
    <div class="row chatHead"><h2 id="chatTitle" tabindex="-1" class="eyebrow">${icon('mail')}${turns.length?promptState.title:date.join(' . ')}</h2>
    <button id="swap" class="subtle">${icon('refresh')}换个问法</button></div>
    <div id="thread" role="log" aria-label="写信对话"></div>
    <div class="write">
      <textarea id="answer" aria-label="写下你的回答" autocomplete="off" spellcheck="false" maxlength="220" placeholder="${turns.length?'想说多少都可以…':'就像给自己发条消息…'}"></textarea>
      <div class="inputbar"><button class="subtle" id="inspire" aria-expanded="false" aria-controls="spark">${icon('spark')}给我提示</button><span id="count"></span></div>
      <button id="spark" type="button" aria-live="polite" data-action="填入" title="用这句替换回复" hidden></button>
    </div>${errorBox}
    ${sessionConsent===null?'<p id="consentNotice">回车或发送即同意 llm.markyin.com 处理问答、成信和配图，内容可能留存。点提示或换问法仅发送已显示的问题。<button type="button" id="onlyHere">仅在本机写</button></p>':''}
    <div class="actions">${turns.length?'<button id="back">撤回</button>':''}${button('continue',sessionConsent===null?'同意并发送':sessionConsent===false?'写下这句':'发送')}</div>
    <div id="chatOptions">${turns.length?'<button id="detail">'+nextText+'</button>':''}${turns.length?'<button id="arrange">写成信 '+icon('mail')+'</button>':''}</div>
`,
    (sessionConsent?'模型对话 · ':sessionConsent===false?'手写原文 · ':'')+(draftKey?'草稿自动加密保存':'草稿仅在当前页'));
  draftControl();

  if($('onlyHere'))$('onlyHere').onclick=()=>{
    sessionConsent=false;chat();$('answer').focus({preventScroll:true})
  };
  $('inspire').hidden=$('swap').hidden=sessionConsent===false;
  if(sessionConsent===false&&!turns.length)$('answer').placeholder='直接写信，不调用模型…';
  const log=$('thread');
  function bubble(text,own=false){
    const item=document.createElement('div');item.className=own?'mine':'reply';
    item.textContent=text;log.append(item);return item
  }
  for(const t of turns){if(t.question)bubble(t.question);bubble(t.text,true)}

  bubble(question).id='question';
  $('question').hidden=!question;
  log.scrollTop=log.scrollHeight;
  if(turns.length){
    $('back').onclick=undoTurn;
    if(sessionConsent===false){$('detail').hidden=true;$('arrange').textContent='校对原话'}
    $('arrange').onclick=()=>{
      if(draft.trim()){
        if(answers.join('\n\n').length+draft.length>1420)return notify('请先缩短或清空输入框中的内容。');
        const size=turns.length;sendReply(false,true);if(stage!==1||turns.length===size)return
      }
      arrange();
    };
    if($('detail'))$('detail').onclick=()=>{
      if(draft.trim())return notify('请先发送输入框里的内容，或清空后再换话题。');
      followUp('direction')
    }
  }
  const field=$('answer');field.value=draft;
  field.oninput=()=>{
    if(connected&&sessionConsent!==false&&field.value.trim())startSession().catch(()=>{});
    draft=field.value;$('count').textContent=draft.length+' / 220';$('error').textContent=''};
  field.oninput();
  field.onfocus=()=>{if(connected&&sessionConsent!==false)startSession().catch(()=>{})};
  field.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();sendReply(true)}};
  $('swap').onclick=()=>{
    followUp('rephrase')
  };
  bindIdeas(field);
  $('continue').onclick=()=>sendReply(true);recordDraft()
}
