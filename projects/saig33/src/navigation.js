// History contains route names and step numbers only. Drafts, keys and cards stay in memory.
let route=pack?'reader':'write',writeStep=1,restoring=false;
let demoPacket=null,privatePacket=null,writerLink='',demoExpanded=false,cardExpanded=false;
let generation=0;
const externalReader=!!pack;
const originalTagline=$('tagline').textContent;
const localFile=location.protocol==='file:';
function pathFor(page){
  const root=externalReader?home:location.pathname;
  if(page==='demo')return root+'?nfc=1';
  if(page==='sample')return root+'?nfc=1&read=1';
  return externalReader?root+'?write=1':root
}
function recordRoute(replace=false){
  if(externalReader)return;
  const state={mark:route,step:writeStep};
  const url=localFile?location.href.split('#')[0]+'#view='+route:pathFor(route);
  history[replace?'replaceState':'pushState'](state,'',url)
}
function updateNav(){
  const reading=route==='reader'||route==='preview'||route==='sample';
  $('readLink').hidden=!reading;
  $('readLink').textContent=route==='sample'?'测试信':'读信';
  $('writeLink').textContent=sealed&&route!=='write'?'返回信件':'写信';
  for(const [id,on] of [['writeLink',route==='write'],['demoLink',route==='demo'],['readLink',reading]]){
    if(on)$(id).setAttribute('aria-current','page');
    else $(id).removeAttribute('aria-current')
  }
  $('stages').hidden=route!=='write'||stage===4;
  $('phone').hidden=reading;
  $('tagline').textContent=route==='demo'||route==='sample'?'NFC 自测 · 仅使用虚构信件':reading?'从 '+date[0]+' 年寄来的一封信。':originalTagline;
  document.title='Mark印 · '+(route==='demo'?'NFC 自测':route==='sample'?'测试信':reading?'读信':'写给十年后的自己');
  if(!reading)return;
  const back=document.createElement('a');
  back.className='returnLink';back.id='returnLink';
  const target=route==='sample'?'demo':'write';
  back.href=pathFor(target);
  back.textContent=route==='sample'?'← 返回 NFC 自测':route==='preview'?'← 返回制卡页':'← 去写一封信';
  if(!externalReader)back.onclick=e=>{e.preventDefault();visit(target)};
  $('screen').prepend(back)
}
function readPacket(){
  return route==='sample'?demoPacket?.read:route==='preview'?privatePacket:pack
}
function navigateStep(n){
  if($('preparing')||$('allowDraft')||route!=='write'||n===stage||stage===4)return;
  if(n===1){if(stage===2)$('back').click();else chat();return}
  if(stage===1){
    if(!turns.length&&!draft.trim()){
      notify('先写一句想对未来说的话，就可以整理成信。');$('answer').focus();return
    }
    if($('arrange'))$('arrange').click();
    else{sendReply(false,true);if(turns.length)arrange()}
    if(n===3&&stage===2)notify('请先校对图文，再点「去封存」。');
    return
  }
  if(n===2)edit();
  else if(n===3)$('finish').click()
}
function stepChanged(n){
  if(n!==2){stopComposition();composeNote=''}
  if(n!==1)stopReply();
  if(route==='write'&&n<=4){
    const changed=writeStep!==n;
    writeStep=n;
    if(changed&&!restoring)recordRoute(n===4)
  }
  updateNav()
}
function leaveView(){
  stopReply();stopComposition();composeNote='';
  generation++;attempt++;
  if(route==='demo')demoExpanded=!!$('direct')?.open;
  if(route==='write'&&stage===4)cardExpanded=!!$('direct')?.open;
  controller?.abort();directJob?.abort();scanJob?.abort();

  for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
  for(const field of document.querySelectorAll('#screen input[type=password]'))field.value='';
  for(const field of document.querySelectorAll('input[type=checkbox]'))field.checked=false;
}
function visit(next,fromHistory=false,step=writeStep){
  if(externalReader)return;
  if(!['write','sample','demo','preview'].includes(next))next='write';
  if(next==='preview'&&!privatePacket)next='write';
  if(next===route&&!fromHistory&&stage){
    if(route==='write'&&stage>1&&stage<4)navigateStep(1);
    else window.scrollTo(0,0);
    return
  }
  leaveView();
  route=next;demoOnly=next==='demo'||next==='sample';
  if(next==='write'){
    const valid=versions.length&&(!sessionConsent||versions.some(v=>v.generated)||versions[0].reviewed)&&sourceKey===turnKey()&&!draft.trim();
    writeStep=sealed?4:valid&&step===3&&letter.trim()&&draftPoster?3:valid&&step>=2?2:1
  }
  recordRoute(fromHistory);
  directLink=demoOnly?'':writerLink;
  restoring=true;
  try{
    if(demoOnly)demoCard();
    else if(next==='preview')locked();
    else if(writeStep===4){complete();$('direct').open=cardExpanded}
    else if(writeStep===3)confirmLetter();
    else if(writeStep===2)edit();
    else chat()
  }finally{restoring=false}
  window.scrollTo(0,0)
}
function previewLink(e){
  e.preventDefault();
  visit(demoOnly?'sample':'preview')
}
function initializeNavigation(){
  history.scrollRestoration='manual';
  // Navigating to a card in this same tab only changes the fragment. Re-initialize
  // the reader, without dropping unsaved writing on an unsolicited hash change.
  const initialHash=location.hash;
  function openIncomingCard(){
    if(location.hash===initialHash||!/^#(?:m[12]|h1)\./.test(location.hash))return false;
    if(!externalReader&&route==='write'&&(turns.length||draft.trim())&&!draftKey&&
      !confirm('打开卡片将离开当前未保存的信。继续吗？')){
      history.replaceState(history.state,'',location.pathname+location.search+initialHash);return true
    }
    location.reload();return true
  }
  window.addEventListener('hashchange',openIncomingCard);
  $('writeLink').href=pathFor('write');
  $('demoLink').setAttribute('href',externalReader?pathFor('demo'):'?nfc=1');
  if(externalReader){
    if(pack.hosted)readHosted();
    else if(pack.invalid)render(5,'<h2>卡片链接不完整</h2><p>请重新碰卡，或使用下载的加密网页。</p>','');
    else locked()
  }else{
    $('writeLink').onclick=e=>{e.preventDefault();visit('write')};
    $('demoLink').onclick=e=>{e.preventDefault();visit('demo')};
    $('stages').onclick=e=>{
      const button=e.target.closest('button[data-step]');
      if(button)navigateStep(Number(button.dataset.step))
    };
    const urlRoute=()=>{
      if(localFile&&location.hash.startsWith('#view='))return location.hash.slice(6);
      const q=new URLSearchParams(location.search);
      return q.get('nfc')==='1'?(q.get('read')==='1'?'sample':'demo'):'write'
    };
    visit(urlRoute(),true,1);
    window.addEventListener('popstate',e=>{if(!/^#(?:m[12]|h1)\./.test(location.hash))visit(e.state?.mark||urlRoute(),true,e.state?.step||1)})
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&stage===6&&readPacket()&&!readPacket().invalid)locked()
  });
  window.addEventListener('pagehide',()=>{
    leaveView();
    if(externalReader){
      if(!pack.invalid&&!pack.hosted)locked();
      return
    }
    resetHosting();forgetPainting();clearChat();directLink=writerLink=sealed='';
    privatePacket=demoPacket=null;writeStep=1;
    $('screen').replaceChildren()
  });
  window.addEventListener('pageshow',e=>{
    if(e.persisted&&pack?.hosted)readHosted();
    if(e.persisted&&!externalReader)visit(route,true,1)
  })
}
