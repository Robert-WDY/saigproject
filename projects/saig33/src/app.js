'use strict';
// Build the reader from the original static shell, before any draft fields exist.
const template=(()=>{
  const shell=document.documentElement.cloneNode(true);
  shell.querySelector('#artPlanner')?.remove();
  return '<!doctype html>\n'+shell.outerHTML
})();
const $=id=>document.getElementById(id);
const icons={
 sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
 moon:'M21 14A9.2 9.2 0 0 1 10 3a9.1 9.1 0 1 0 11 11Z',
 auto:'M4 4h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V6q0-2 2-2Zm8 14v3m-4 0h8',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.25q-2 1.25-2 2.75m0 3v.2',
 left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',arrow:'M3 12h17m-7-7 7 7-7 7',
 lock:'M7 10V7a5 5 0 0 1 10 0v3M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2Zm6 5v2',
 edit:'M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1Zm10-10 4 4M4 16l4 4',
 refresh:'M4 10a8 8 0 0 1 14-4l2 3m0-5v5h-5m5 5a8 8 0 0 1-14 4l-2-3m0 5v-5h5',
 spark:'M10 5q1 8 8 9-7 1-8 8-1-7-8-8 7-1 8-9ZM19 2v6m-3-3h6',
 check:'M4 12l5 5L20 6',close:'M5 5l14 14M5 19 19 5',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 mail:'M2 5h20v14H2ZM2 5l10 8L22 5'
};
const icon=name=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[name]+'"/></svg>';
const home='%%URL%%';
const pack=JSON.parse($('payload').textContent)||fromCard();
let variation=pack?.variation||0,directLink='',directJob;
const today=new Date(), date=pack?.date||[today.getFullYear(),today.getMonth()+1,today.getDate()];
let destination=date[0]+10, day=date.join('.');
const modes=['跟随系统','浅色主题','深色主题'],themes=['山水来信','月相星轨','海岸灯塔'];
const dark=matchMedia('(prefers-color-scheme:dark)'), wide=matchMedia('(max-width:900px)');
let scene=pack?.scene??0,mode=0,stage=0;
let answers=[],letter='',sealed='',attempt=0,controller;
const errorBox='<div class="error" id="error" role="status" tabindex="-1"></div>';
const button=(id,label,svg='arrow')=>'<button class="primary" id="'+id+'">'+label+icon(svg)+'</button>';
function notify(s){$('error').textContent=s;$('error').focus()}
function draw(){
  const night=mode===0?dark.matches:mode===2;
  document.documentElement.dataset.dark=night;
  document.body.dataset.scene=scene;
  if(stage!==2&&stage!==3)paint($('print'),scene,night,wide.matches,variation);
  $('print').setAttribute('aria-label',themes[scene]);
  $('number').textContent='0'+(scene+1)+' / 03';
  $('scene').textContent=themes[scene];
  $('modes').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)));
}
function changeScene(offset){
  if(stage>=2||pack)return;
  scene=(scene+offset+3)%3;
  draw()
}
$('phone').hidden=!!pack;
$('phone').onclick=()=>$('qr').showModal();
$('saveQr').href=$('qrImg').src;
$('closeQr').innerHTML=$('closePicture').innerHTML=icon('close');
$('closeQr').onclick=()=>$('qr').close();
$('closePicture').onclick=()=>$('picture').close();
setupStudio();
setupGallery();
$('savePic').onclick=()=>{
  if(!sealed||stage!==4)return;
  const a=document.createElement('a');
  a.href=$('poster').toDataURL('image/png');a.download='Mark-'+destination+'.png';a.click()
};
$('from').textContent=date[0];$('to').textContent=destination;
$('prev').innerHTML=icon('left');$('next').innerHTML=icon('right');
$('prev').onclick=()=>changeScene(-1);$('next').onclick=()=>changeScene(1);
$('help').insertAdjacentHTML('afterbegin',icon('help'));
$('help').onclick=()=>{accessLabel();$('guide').showModal()};
setupAccess();
$('close').innerHTML=icon('close');$('close').onclick=()=>$('guide').close();
$('guideText').innerHTML=pack?
 '<p>请确认文件或链接来自可信来源。输入封存时的口令即可读信，不必等到纪念日。口令无法找回。</p>':
 `<p><b>开始写信</b>回车发送，Shift + 回车换行。没想好时点「给我提示」，再点句子填入。点「写成信」结束对话。联网模式的追问、提示、信稿和配图均由模型生成。仅在本机写时保留原话，离线也可手动编辑。</p>
 <p><b>预览明信片</b>选一版信稿校对，点「去封存」查看配图。点图片看正面，点「翻面读信」看背面。想换图时可重画或选本机照片。</p>
 <p><b>保存与找回</b>草稿默认仅在当前页面。点击「加密存草稿」设口令后，后续修改才会加密保存到本机历史。共用设备离开前请关闭页面。封存时，下载文件只含选中稿和配图。勾选保留历史，还能凭口令查看原问答和各版信稿。清除网站数据会删除历史，请另存下载文件。</p>
 <p><b>十年后怎么打开</b>把加密 HTML 文件备份到两个地方，口令分开保管，遗失无法找回。用电脑浏览器打开文件，断网也能凭口令查看。请现在试开一次，换设备时再检查。十年是纪念日，随时可读。网站和 NFC 链接可能失效。</p>
 <p><b>手机与 NFC</b>首页二维码打开空白写信页。没有卡可用「NFC 自测」模拟碰卡。封存后可生成含正文和基础封面的加密链接。小卡可在生成制卡链接时主动同意托管密文，凭口令查看完整图文。保留删除凭据，可在「历史」导入并撤销托管。</p>
 <p><b>云端处理</b>首次发送后，llm.markyin.com 会处理本次问答，用于追问、写信和自动配图。额外绘图需另行同意。服务方可能留存内容，停用无法撤回已发内容。</p>`;
modes.forEach((label,i)=>{
  const b=document.createElement('button');b.title=label;b.setAttribute('aria-label',label);
  b.innerHTML=icon(['auto','sun','moon'][i]);b.onclick=()=>{mode=i;draw()};$('modes').append(b)
});
dark.addEventListener('change',draw);
let lastRatio=0;
new ResizeObserver(()=>{
  const ratio=$('print').clientWidth/$('print').clientHeight;
  if(Math.abs(ratio-lastRatio)>.005){lastRatio=ratio;draw()}
}).observe($('print'));
function render(n,html,note){
  const first=!stage,resetCover=[2,3].includes(stage)&&![2,3].includes(n);
  document.body.dataset.chatting=String(n===1&&turns.length>0);
  stage=n;attempt++;document.body.dataset.stage=n;
  $('stages').innerHTML=pack?'':['聊一聊','校对信笺','私密封存'].map((t,i)=>
    '<li '+(i+1<n?'class="done"':i+1===n?'aria-current="step"':'')+'><button type="button" data-step="'+(i+1)+'"><b>'+(i+1<n?icon('check'):i+1)+'</b>'+t+'</button></li>').join('');
  $('screen').innerHTML=html;
  $('privacy').innerHTML=note?(n===1||n===2?icon('mail'):icon('lock'))+note:'';
  $('privacy').hidden=!note;
  stepChanged(n);if(resetCover)draw();
  document.querySelector('.switches').hidden=n>=4;
  if(!first){
    $('screen').querySelector('h2')?.focus({preventScroll:true});
    window.scrollTo(0,0)
  }
}
/*LETTER*/
function publicPass(value){
  return value.normalize('NFKC').trim().toLowerCase()===demoPass.toLowerCase()
}
function confirmLetter(){
  render(3,`<h2 tabindex="-1">封存这封信</h2>
    <p class="hint">文件可离线读。十年是纪念日，凭口令随时能打开。</p>
    <div class="checkArt"><button type="button" id="cardPreview" aria-label="翻开明信片"><img alt="选中的纪念图" id="confirmArt"></button><div class="sealDetails"><strong>寄往 ${destination} 年</strong><span>${versions[current].name} · <b id="artName">${artLabel(versions[current])}</b></span><p>${versions[current].useAI&&versions[current].paintedFor!==letter?'正文已经修改，请检查配图。':''}</p><button id="flipPreview">翻面读信</button><button id="backArt">替换或重画</button></div></div>
    <details class="reviewCopy"><summary>展开核对正文</summary><div class="original" id="preview"></div></details>
    <label class="keyLabel">设置口令<small>至少 12 位，遗失无法找回</small><input id="pass" autocomplete="new-password" type="password" placeholder="输入专用口令"></label>
    <label>确认口令<input id="again" type="password" autocomplete="new-password" placeholder="再输入一次"></label>
    <label class="confirm"><input type="checkbox" id="keepArchive" checked>在本机历史保留明信片、问答和各版信稿</label>
    <label class="confirm"><input type="checkbox" id="consent">我已核对图文，同意加密下载</label>
    ${errorBox}<div class="actions"><button id="back">再改一改</button>${button('seal','确认并下载','download')}</div>`,
    '加密文件含选中稿和配图，请单独保管口令');
  $('confirmArt').src=draftPoster;
  $('backArt').onclick=showPoster;
  $('cardPreview').onclick=viewProof;
  $('flipPreview').onclick=()=>{viewProof();$('postContent').querySelector('.flipCard')?.click()};
  $('preview').textContent=letter;
  $('back').onclick=edit;
  for(const id of ['pass','again','consent'])$(id).oninput=()=>{
    attempt++;$('error').textContent='';
    if(publicPass($('pass').value))$('error').textContent='这是公开测试口令，请换一个私人长口令。'
  };

  $('seal').onclick=seal
}
function enc(bytes){
  let s='';
  for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(s)
}
const decode=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
async function derive(pass,salt){
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function encrypt(text,pass){
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},await derive(pass,salt),typeof text==='string'?new TextEncoder().encode(text):text);
  return [enc(salt),enc(iv),enc(new Uint8Array(bytes))]
}
async function unlock([s,i,c],pass,compressed=false){
  return decodeStory(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(i)},await derive(pass,decode(s)),decode(c)),compressed)
}
function sealedFile({date,scene,data,variation},illustration){
  return template.replace('connect-src https:',"connect-src 'none'").replace('id="payload">null','id="payload">'+JSON.stringify({date,scene,data,variation,illustration}))
}
function save(prefix=''){
  if(!sealed)return;
  const a=document.createElement('a');
  a.download='Mark印-'+destination+'-'+prefix+'加密信件.html';
  a.href=URL.createObjectURL(new Blob([sealed],{type:'text/html;charset=utf-8'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
async function seal(){
  if(stage!==3||versions[current]?.pending||!answers.length||!letter.trim()||answers.some(a=>!a.trim()))return;
  const pass=$('pass').value;
  if(publicPass(pass))return notify('不能使用公开测试口令。请换一个私人长口令。');
  if(pass.trim().length<12)return notify('口令至少需要 12 位。');
  if(pass!==$('again').value)return notify('两次口令不一致，请重新核对。');
  if(!$('consent').checked)return notify('请本人确认图文并勾选同意。');
  if(!crypto.subtle)return notify('请使用本机浏览器打开文件，或使用可信的 HTTPS 站点。');
  const ticket=++attempt,btn=$('seal');btn.disabled=true;btn.textContent='加密中…';
  try{
    const keep=$('keepArchive').checked;
    const [data,illustration,work,small]=await Promise.all([encrypt(letter,pass),encrypt(draftPoster,pass),keep?encrypt(workSnapshot(),pass):null,compactCard(letter,pass)]);
    if(ticket!==attempt||stage!==3||keep!==$('keepArchive').checked||!$('consent').checked||pass!==$('pass').value||pass!==$('again').value){
      if(stage===3)notify('封存条件已改变，未下载。请重新确认。');
      return
    }
    privatePacket={data,date,scene,variation,illustration};
    sealed=sealedFile(privatePacket,illustration);
    rememberSealedPoster();
    resetHosting();inlineLink=writerLink=directLink=cardLink(small||data,!!small);
    save();
    archiveStatus='本次未保留历史，请保管下载文件。';discardLocalWork();if(keep)rememberCard({...privatePacket,work});
    clearChat();draftPoster='';$('artText').value='';$('allowImage').checked=false;$('artStatus').textContent='';complete()
  }catch{if(stage===3)notify('生成文件失败，请检查浏览器是否支持本地加密。')}
  finally{btn.disabled=false;btn.innerHTML='确认并下载'+icon('download')}
}
function saveReminder(){
  const d=new Date(destination,date[1]-1,1);
  d.setDate(Math.min(date[2],new Date(destination,date[1],0).getDate()));
  const stamp=dt=>dt.toISOString().replace(/[-:]|\.\d+/g,'');
  const ymd=dt=>stamp(new Date(Date.UTC(dt.getFullYear(),dt.getMonth(),dt.getDate()))).slice(0,8);
  const start=ymd(d);d.setDate(d.getDate()+1);
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Mark//Time Capsule//ZH','BEGIN:VEVENT',
    'UID:'+crypto.randomUUID()+'@mark.local','DTSTAMP:'+stamp(new Date()),
    'DTSTART;VALUE=DATE:'+start,'DTEND;VALUE=DATE:'+ymd(d),'CLASS:PRIVATE',
    'SUMMARY:打开十年前写给自己的信','DESCRIPTION:用浏览器打开备份的加密 HTML 文件。',
    'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:今天读一封旧信','TRIGGER:PT9H','END:VALARM',
    'END:VEVENT','END:VCALENDAR',''];
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}));
  link.download='Mark-'+destination+'.ics';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000)
}
function complete(){
  render(4,`<div class="eyebrow">${icon('check')}明信片已加密</div>
  <h2 tabindex="-1">寄往 ${destination} 年的信，封好了</h2>
  <section class="keepsake"><div class="row"><h3>十年后，怎么读这封信？</h3>${postmark()}</div>
    <p>用电脑浏览器打开下载的 <b>HTML 文件</b>，输入口令。断网也能读，现在就可以试一次。</p>
    <p>文件请备份两份，口令另外保管。换设备时记得试开，别只留 NFC 链接，网址可能失效。</p>
    <button id="reminder">${icon('download')}下载 ${destination} 年日历提醒</button>
    <small>导入日历后生效，不含信件或口令。</small></section>
  <p class="hint" id="archiveStatus" role="status">${archiveStatus}</p>
  <div class="actions">${button('download' ,'再次下载加密信件','download')}</div>
  <button id="shareBackup">另存加密图文备份</button>
  <p class="hint">在「历史 → 导入旧信」打开 JSON 备份。</p>
  <p class="hint" id="mobileTip" hidden>微信如果拦截下载，可先生成图文短链接并复制到系统浏览器，解锁后另存。不要只保存在微信缓存里。</p>
  ${cardPanel}
  <details id="nfc"><summary>卡片容量不足？使用自托管短网址</summary>
  <p>将刚下载的文件原样放到你控制的可信 HTTPS 站点。需允许跨域读取 HTML 原文。卡上只写网址，不写口令。</p>
  <label>加密网页地址<input type="url" id="url" placeholder="https://…" autocomplete="off" spellcheck="false"></label>
  <label class="confirm"><input id="ok" type="checkbox">同意访问该地址核对文件，并写入我的空白卡</label>
  <div class="actions">${button('write','核对并写入 NFC')}</div>${errorBox}</details>
  <button id="reset" class="subtle">结束并写下一封</button>`,'请分开保管文件和口令');
  $('reminder').onclick=saveReminder;
  $('download').onclick=()=>save();
  $('savePic').hidden=false;$('artForm').hidden=true;
  $('pictureDone').onclick=showPoster;
  $('hostSlot').innerHTML=hostPanel;
  outputCard();bindHosting();setupBackup();
  $('makeCard').onclick=()=>{$('direct').open=true;$('direct').scrollIntoView({block:'nearest'})};
  $('reset').onclick=()=>{
    leaveView();resetHosting();forgetPainting();clearChat();sealed=directLink=writerLink='';privatePacket=null;
    scene=variation=0;cardExpanded=false;draw();visit('write',true,1)
  };
  $('write').onclick=writeCard;
  for(const id of ['url','ok'])$(id).oninput=()=>{controller?.abort();$('error').textContent=''};
  $('nfc').ontoggle=e=>{if(e.target.isConnected&&!e.target.open)controller?.abort()}
}
async function writeCard(){
  if(!sealed||stage!==4)return;
  const url=$('url').value.trim();
  try{
    const u=new URL(url);
    if(u.protocol!=='https:'||u.username||u.password||u.hash)throw Error()
  }catch{return notify('请填写不含账号、密码及片段的 HTTPS 网址。')}
  if(!$('ok').checked)return notify('请先同意核对并写卡。');
  controller=new AbortController();
  const signal=controller.signal,btn=$('write');
  btn.disabled=true;
  const job=controller;
  const timeout=setTimeout(()=>job.abort(),45000);
  const report=msg=>{if(btn.isConnected)notify(msg)};
  try{
    report('正在核对加密网页…');
    const res=await fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal});
    if(!res.ok||!res.headers.get('content-type')?.toLowerCase().startsWith('text/html')||await res.text()!==sealed)
      return report('页面与加密文件不一致，已停止写卡。');
    if(signal.aborted||!$('ok').checked||url!==$('url').value.trim())return;
    if(!window.NDEFReader)return report('文件一致。此设备不支持 Web NFC，可用外部写卡器把上述网址写入空白卡。');
    report('核对通过，请将空白卡贴近手机。');
    await new NDEFReader().write({records:[{recordType:'url',data:url}]},{overwrite:false,signal});
    report('网址已写入。请重新碰卡，核对地址后再输口令。')
  }catch{report(signal.aborted?'操作取消或超时。':'未完成，请检查跨域权限、浏览器授权及卡片是否空白。')}
  finally{clearTimeout(timeout);btn.disabled=false}
}
function locked(){
  const packet=readPacket();
  const testing=route==='sample';
  if(testing)trialUnlock();
  else render(5,`<div class="eyebrow">${icon('lock')}私人信件 · ${day}</div>
  <h2 tabindex="-1">十年后，见字如面</h2>
  <p class="hint">确认来源可信后，输入封存时的口令。</p>
  <label>私人口令<input id="pwd" type="password" autocomplete="off" placeholder="输入口令解锁"></label>
  ${errorBox}<div class="actions">${button('read','打开信件','mail')}</div>`,'只在本机解密，口令无法找回');
  if(testing)$('fillRead').onclick=()=>{$('pwd').value=demoPass;$('pwd').focus()};
  $('pwd').onkeydown=e=>{if(e.key==='Enter')$('read').click()};
  $('read').onclick=async()=>{
    const ticket=++attempt;
    $('read').disabled=true;
    try{
      const pass=$('pwd').value;
      const [story,art]=await Promise.all([unlock(packet.data,pass,packet.compressed),packet.illustration?unlock(packet.illustration,pass):null]);
      if(ticket!==attempt)return;
      if(document.hidden&&!testing){locked();return}
      if(testing){trialResult(story);return}
      render(6,'<div id="receivedPost"></div><div class="actions">'+button('lock','合上信件','lock')+'</div>','离开页面或切换标签时会重新上锁');
      printCard($('receivedPost'),art,story,packet.date,true);
      $('lock').onclick=locked;
      if(packet.illustration){
        $('lock').insertAdjacentHTML('afterend',button('saveCopy','存离线信','download'));
        $('saveCopy').onclick=()=>exportBlob(new Blob([sealedFile(packet,packet.illustration)],{type:'text/html;charset=utf-8'}),'Mark-'+destination+'-离线信.html')
      }
    }catch{
      if(ticket!==attempt)return;
      $('pwd').value='';$('read').disabled=false;
      if(testing)return notify('口令不正确，测试信没有打开。点「用测试口令解锁」继续。');
      if(packet.compressed&&!window.DecompressionStream)return notify('请换用新版浏览器，或打开离线备份。');
      notify(crypto.subtle?'口令不正确或文件损坏。':'请在支持本地加密的浏览器中打开。')
    }
  }
}
/*NFCTEST*/
/*NAVIGATION*/
draw();
const showSamples=new URLSearchParams(location.search).get('postcards')==='1';
initializeNavigation();
setupPostcards(showSamples);

