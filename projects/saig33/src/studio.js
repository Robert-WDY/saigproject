// One image per set of drafts. Only the scene description reaches the image API.
function drawPhotoCover(image,night){
  const canvas=$('print'),ctx=canvas.getContext('2d');
  const w=canvas.width=Math.max(480,Math.round(canvas.clientWidth*2));
  const h=canvas.height=Math.max(200,Math.round(canvas.clientHeight*2));
  const landscape=w>h*1.35;
  const scale=Math.max((landscape?w*.64:w)/image.width,h/image.height);
  const rgb=night?'14,14,14':'250,249,246';
  ctx.fillStyle='rgb('+rgb+')';ctx.fillRect(0,0,w,h);
  const x=landscape?w*.68-image.width*scale/2:(w-image.width*scale)/2;
  ctx.drawImage(image,x,(h-image.height*scale)/2,image.width*scale,image.height*scale);
  if(landscape){
    const fade=ctx.createLinearGradient(w*.36,0,w*.75,0);
    fade.addColorStop(0,'rgb('+rgb+')');fade.addColorStop(1,'rgba('+rgb+',0)');
    ctx.fillStyle=fade;ctx.fillRect(0,0,w,h)
  }
  const wash=ctx.createLinearGradient(0,0,0,h);
  wash.addColorStop(0,'rgba('+rgb+',.97)');
  wash.addColorStop(.32,'rgba('+rgb+(landscape?',.32)':',.72)'));
  wash.addColorStop(.59,'rgba('+rgb+',0)');
  wash.addColorStop(.77,'rgba(0,0,0,.04)');
  wash.addColorStop(1,'rgba(0,0,0,.86)');
  ctx.fillStyle=wash;ctx.fillRect(0,0,w,h)
}
async function autoBackground(){
  const group=versions,source=group.brief;
  if(connected&&sessionConsent&&!source&&group.some(v=>v.generated)&&!group.started){
    group.failed=true;pictureButton();return
  }
  if(!connected||!sessionConsent||!source||group.started||artJob||![2,3].includes(stage))return;
  group.failed=false;
  group.started=true;
  const job=new AbortController();artJob=job;
  const timer=setTimeout(()=>job.abort(),165000);
  const night=document.documentElement.dataset.dark==='true';
  const targets=group.filter(v=>!v.choice&&!v.customBrief);
  for(const v of targets){v.pending=true;v.description=source}
  pictureButton();
  try{
    const res=await eventFetch('/saig33/api/picture',{method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:job.signal,
      headers:{'Content-Type':'application/json'},body:JSON.stringify({consent:true,source,style:'ink'})});
    if(!res.ok)throw Error();
    const {image}=await res.json();
    if(typeof image!=='string'||!image.startsWith('/9j/')||image.length>4000000)throw Error();
    const pic=new Image();pic.src='data:image/jpeg;base64,'+image;await pic.decode();
    if(job.signal.aborted||job!==artJob||versions!==group||!sessionConsent)return;
    for(const v of targets){
      ensureGallery(v);
      const entry={name:'随信背景',automatic:true,image:pic,ai:true,source,medium:'ink',paintedFor:v.initial,night};
      if(v.manualCover||v.gallery.length>1||v.customBrief)v.gallery.push(entry);
      else addArt(v,entry)
    }
  }catch{
    if(job!==artJob)return;
    group.failed=true;
    for(const v of targets)v.notice='未收到图片，可重新绘制。'
  }finally{
    clearTimeout(timer);
    if(artJob!==job)return;
    for(const v of targets)v.pending=false;
    artJob=null;
    if(versions===group&&route==='write'&&[2,3].includes(stage))refreshArt(activeArt())
  }
}

let artJob=null,draftPoster='',artNight=false;
function stopPainting(){
  if(artJob){artJob.abort();artJob=null;versions.failed=true;for(const v of versions)v.pending=false}
}
function forgetPainting(){
  stopPainting();clearArtHistory();
  if($('picture').open)$('picture').close();
  $('artText').value='';$('allowImage').checked=false;$('artStatus').textContent='';
  $('poster').width=1080;
  draftPoster=''
}
let cardTimer,cardRevision=0;
function syncCard(item){
  if(stage!==2||activeArt()!==item)return;
  clearTimeout(cardTimer);

  pictureButton()
}
function pictureButton(){
  if(stage!==2||!$('artBadge'))return;
  const item=versions[current];
  const badge=$('artBadge'),failed=versions.failed&&!item.choice&&!item.allowText;
  badge.classList.toggle('drawing',!!item.pending);
  badge.textContent=item.pending?'正在绘制明信片，可继续校对':failed?
    (versions.brief&&sessionConsent?'配图未生成，下一步可重试':'下一步可使用文字封面或自己的图片'):
    item.choice?'明信片已就绪，下一步预览':'下一步可查看文字封面或上传图片';
  if(!item.pending)badge.insertAdjacentHTML('afterbegin',icon(item.choice?'check':'mail'))
}
function revealCard(){
  const item=versions[current];
  if(!item.pending&&(item.choice||item.allowText||sessionConsent===false)){
    if(preparePoster())confirmLetter();
    return
  }
  const waiting=item.pending;
  draftPoster='';
  render(3,`<h2 tabindex="-1">你的明信片</h2>
    <p role="status" id="waitingArt" class="hint ${waiting?'drawing':''}">${waiting?'正在绘制，画好后会自动显示。':'尚未收到配图。可以先用文字封面，之后可换成自己的照片。'}</p>
    <div class="actions"><button id="back">返回校对</button>${waiting?'':button('retryArt','重新绘制')}</div>
    <button id="useLocalArt">仅用文字封面</button>
    ${waiting?'<button id="stopAuto">停止等待，返回校对</button>':''}`,'');
  $('back').onclick=edit;
  if(waiting){
    $('stopAuto').onclick=()=>{stopPainting();edit()};
    $('useLocalArt').onclick=()=>{item.allowText=true;stopPainting();revealCard()}
  }else{
    if(!versions.brief||!sessionConsent)$('retryArt').hidden=true;
    $('retryArt').onclick=()=>{
      if(!sessionConsent||!versions.brief)return edit();
      versions.started=false;autoBackground();revealCard()
    };
    $('useLocalArt').onclick=()=>{item.allowText=true;revealCard()}
  }
}
function poster(){
  const paper=$('poster'),c=paper.getContext('2d');
  const pic=selectedArt(activeArt());
  pic.renderRevision=++cardRevision;
  if(pic.frame){c.drawImage(pic.frame,0,0);return}
  const {image,night}=pic;
  const color=night?'#f8f8f8':'#191919';
  c.fillStyle=night?'#111':'#fff';c.fillRect(0,0,1080,1440);
  if(image){
    const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height,side=Math.min(w,h);
    c.drawImage(image,(w-side)/2,(h-side)/2,side,side,42,42,996,996);
  }else{
    c.fillStyle=color;c.textAlign='center';
    c.font='italic 88px Georgia';c.fillText('to',540,330);
    c.font='240px Georgia';c.fillText(destination,540,615);
    c.font='42px Georgia';c.fillText('M A R K   /   + 1 0 Y',540,775);
    c.textAlign='left'
  }
  c.fillStyle=color;
  c.font='italic 30px Georgia';c.fillText(date[0]+'    ────    '+destination,66,1110);
  c.font='bold 64px "Songti SC",SimSun,serif';c.fillText('写给十年后的自己',60,1220);
  c.fillRect(65,1268,690,2);
  c.font='32px "Songti SC",SimSun,serif';
  c.fillText('Mark印   /   '+day+'    ·    '+(image?'未来一帧':'十年之约'),65,1347);
  c.save();c.translate(911,1225);c.rotate(-.22);
  for(const r of [95,84]){c.beginPath();c.arc(0,0,r,0,7);c.strokeStyle=color;c.lineWidth=2;c.stroke()}
  c.font='italic bold 46px Georgia';c.textAlign='center';c.fillText(destination,0,15);c.restore()
}
function paintConsent(){
  $('allowImage').checked=false;$('paintAI').disabled=true
}
function studioState(item){
  const waiting=!!item.pending;
  for(const id of ['artText','artStyle','allowImage','uploadArt','artReset','clearBrief','localToggle'])$(id).disabled=waiting;
  $('paintAI').textContent=waiting?'正在绘制…':item.useAI?'再生成一张 AI 图':'按描述生成 AI 图';
  $('cancelDraw').hidden=!waiting;
  $('localToggle').hidden=item.choice===0;
  $('localToggle').textContent=item.gallery[0].typography?'使用文字封面':'选回原图';
  $('artStatus').textContent=waiting?'生成可能需要两分钟。可以关闭窗口继续校对。':item.notice||'';
  $('poster').hidden=waiting;$('choices').hidden=waiting;$('picNote').hidden=waiting;
  paintConsent();if(!waiting){poster();renderChoices(item)}
}
function showPoster(){
  const item=activeArt();
  if(!item)return;
  clearRevision();
  artNight=document.documentElement.dataset.dark==='true';
  ensureGallery(item);
  $('artForm').hidden=false;
  $('useArt').hidden=stage===4;$('savePic').hidden=stage!==4;
  $('artReset').hidden=stage===4||!versions.brief;
  $('artText').value=item.description??versions.brief??'';
  $('artStyle').value=item.artStyle||'ink';
  const online=location.origin===new URL(home).origin;
  $('cloudArt').hidden=!online;$('offlineArt').hidden=online;
  studioState(item);
  $('picture').showModal();$('picture').scrollTop=0
}
function refreshArt(item){
  if(item!==activeArt())return;
  if(stage===2)syncCard(item);
  if(stage===3){
    if($('waitingArt')){revealCard();return}
    if($('confirmArt')){
      $('consent').checked=false;attempt++;
      $('seal').disabled=!!item.pending;
      $('confirmArt').hidden=!!item.pending;
      $('artName').textContent=item.pending?'正在绘制中…':artLabel(item);
      if(!item.pending&&preparePoster())$('confirmArt').src=draftPoster
    }
  }
  pictureButton();
  if($('picture').open)studioState(item)
}
function setupStudio(){
  $('allowImage').onchange=()=>{
    $('paintAI').disabled=!$('allowImage').checked||!$('artText').value.trim()
  };
  $('artText').oninput=()=>{activeArt().description=$('artText').value;activeArt().customBrief=true;paintConsent()};
  $('artStyle').onchange=()=>{activeArt().artStyle=$('artStyle').value;paintConsent()};
  $('artReset').onclick=()=>{
    activeArt().customBrief=false;delete activeArt().description;$('artText').value=versions.brief||'';paintConsent()
  };
  $('localToggle').onclick=()=>{
    const item=activeArt();item.manualCover=true;photoRequest++;chooseArt(item,0);refreshArt(item)
  };
  $('cancelDraw').onclick=()=>{artJob?.abort()};
  $('paintAI').onclick=async()=>{
    if(!activeArt()||!$('picture').open||!$('allowImage').checked||$('cloudArt').hidden)return;
    if(artJob){$('artStatus').textContent='另一个版本还在绘制中，请稍后再试。';return}
    const item=activeArt(),source=$('artText').value.trim(),style=$('artStyle').value;
    if(!source)return;
    const job=new AbortController();artJob=job;
    const timeout=setTimeout(()=>job.abort(),165000);
    photoRequest++;clearRevision();item.pending=true;item.description=source;item.artStyle=style;
    const atStart=item.value,night=artNight;
    refreshArt(item);
    try{
      const res=await eventFetch('/saig33/api/picture',{method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:job.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({consent:true,source,style})});
      if(!res.ok)throw new Error(res.status===429?'busy':'failed');
      const {image}=await res.json();
      if(typeof image!=='string'||!image.startsWith('/9j/')||image.length>4000000)throw Error();
      const pic=new Image();pic.src='data:image/jpeg;base64,'+image;
      await pic.decode();
      if(job.signal.aborted||artJob!==job||(!versions.includes(item)&&item!==finishedArt))return;
      addArt(item,{name:'AI 画作',image:pic,ai:true,source,medium:style,paintedFor:atStart,night});
      item.notice=atStart===item.value?'已生成新图。点缩略图可以选回之前的画面。':'信稿有改动，请检查配图是否仍合适。'
    }catch(e){
      item.notice=(job.signal.aborted?'已停止等待，无法撤回已发送的请求。':e.message==='busy'?'绘图额度已用完或服务繁忙。':'本次绘制未完成。')+' 原配图仍可使用，重试需重新同意。'
    }finally{
      clearTimeout(timeout);item.pending=false;
      if(job===artJob)artJob=null;
      refreshArt(item);if(activeArt()===item&&$('picture').open)$('picture').scrollTop=0
    }
  }
}
function preparePoster(){
  const item=versions[current];
  if(item.pending)return false;

  artNight=document.documentElement.dataset.dark==='true';
  ensureGallery(item);

  if(selectedArt(item).renderRevision!==cardRevision)poster();
  draftPoster=$('poster').toDataURL('image/jpeg',.88);
  return true
}
