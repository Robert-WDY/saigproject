// Separate selections per draft. Only the chosen canvas is encrypted.
let finishedArt=null,photoRequest=0,revisionJob=0;
const activeArt=()=>(stage===2||stage===3)?versions[current]:stage===4&&route==='write'&&sealed?finishedArt:null;
const selectedArt=item=>item?.gallery?.[item.choice];
const artLabel=item=>selectedArt(item)?.name||'文字封面';
function clearArtHistory(){
  photoRequest++;finishedArt=null;
  $('choices').replaceChildren();$('photoFile').value='';clearRevision()
}
function clearRevision(){
  revisionJob++;
  $('newFile').open=false;$('verifyPass').value='';$('replaceOk').checked=false;
  $('newDownload').disabled=false;$('revisionStatus').textContent=''
}
function ensureGallery(item){
  if(!item.gallery){
    item.gallery=[{name:'文字封面',night:artNight,typography:true}];item.choice=0
  }
}
function chooseArt(item,index){
  const pic=item.gallery[index];
  if(pic.typography)item.allowText=true;item.choice=index;item.useAI=pic.ai===true;
  item.painting=pic.image;item.paintedFor=pic.paintedFor;
  item.notice=pic.paintedFor!==undefined&&pic.paintedFor!==item.value?'信稿有改动，请检查配图。':'';
  if(pic.source!==undefined){
    item.description=pic.source;
    if(pic.medium)item.artStyle=pic.medium;
    if(item===activeArt()&&$('picture').open){$('artText').value=pic.source;$('artStyle').value=item.artStyle||'ink'}
  }
  if(item===activeArt())clearRevision()
}
function addArt(item,pic){
  // Preserve the original and up to five alternatives.
  if(item.gallery.length>=6){
    const remove=item.gallery.findIndex((x,i)=>i>0&&i!==item.choice&&x!==item.saved);
    item.gallery.splice(remove,1)
  }
  item.gallery.push(pic);
  chooseArt(item,item.gallery.length-1)
}
function renderChoices(item){
  const selected=selectedArt(item);
  if(!selected.thumb){
    const small=document.createElement('canvas');small.width=90;small.height=120;
    small.getContext('2d').drawImage($('poster'),0,0,90,120);
    selected.thumb=small.toDataURL('image/jpeg',.85)
  }
  $('choices').replaceChildren(...item.gallery.map((pic,i)=>{
    const b=document.createElement('button'),img=new Image();
    b.type='button';if(pic.thumb)img.src=pic.thumb;img.alt='';
    b.setAttribute('aria-label','第 '+(i+1)+' 张，'+pic.name);
    b.setAttribute('aria-pressed',String(pic===selected));
    b.disabled=!!item.pending;
    if(pic.typography&&!pic.thumb)b.textContent='文字';else b.append(img);
    b.onclick=()=>{
      item.manualCover=true;photoRequest++;chooseArt(item,i);refreshArt(item);
      $('choices').children[i].focus({preventScroll:true})
    };
    return b
  }));
  $('picNote').textContent=selected.name+' · 已选 '+(item.choice+1)+' / '+item.gallery.length;
  $('newFile').hidden=stage!==4||selected===item.saved||!!item.pending;
  $('fileNote').hidden=stage!==4;
  $('fileNote').textContent=selected===item.saved?'当前图片已随信封存。':'新图尚未写进信件。保存 PNG 只会导出图片。';
}
function rememberSealedPoster(){
  const frame=document.createElement('canvas');
  frame.width=1080;frame.height=1440;
  frame.getContext('2d').drawImage($('poster'),0,0);
  const first={frame,name:'封存原图'};
  stopPainting();clearArtHistory();
  finishedArt={gallery:[first],choice:0,saved:first,description:'',value:''}
}
async function usePhoto(){
  const file=$('photoFile').files[0],item=activeArt(),ticket=++photoRequest;
  $('photoFile').value='';
  if(!file||!item||item.pending)return;
  paintConsent();
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12*1024*1024){
    $('artStatus').textContent='请选择 12 MB 以内的 JPG、PNG 或 WebP 图片。原图已保留。';return
  }
  let bmp;
  try{
    bmp=await createImageBitmap(file);
    if(ticket!==photoRequest||activeArt()!==item||!$('picture').open||item.pending)return;
    const side=Math.min(bmp.width,bmp.height),image=document.createElement('canvas');
    image.width=image.height=996;
    const ctx=image.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,996,996);
    ctx.drawImage(bmp,(bmp.width-side)/2,(bmp.height-side)/2,side,side,0,0,996,996);
    addArt(item,{name:'我的图片',image,night:artNight});
    item.notice='仅在本机使用，已居中裁成方形。封存前请检查照片中的个人信息。';
    refreshArt(item);$('picture').scrollTop=0
  }catch{
    if(ticket===photoRequest)$('artStatus').textContent='图片无法打开，原图已保留。请换一张图片。'
  }finally{bmp?.close()}
}
async function replaceSealedImage(){
  const item=activeArt(),choice=selectedArt(item),pass=$('verifyPass').value;
  if(!finishedArt||item!==finishedArt||!privatePacket||choice===item.saved||item.pending)return;
  const status=$('revisionStatus');
  if(!pass||!$('replaceOk').checked){
    status.textContent='请输入原口令，并勾选确认。';return
  }
  const ticket=++revisionJob,packet=privatePacket;
  const valid=()=>ticket===revisionJob&&activeArt()===item&&selectedArt(item)===choice&&
    $('newFile').open&&$('picture').open&&$('replaceOk').checked&&$('verifyPass').value===pass;
  $('newDownload').disabled=true;status.textContent='正在核对口令…';
  try{
    await unlock(packet.data,pass);
    if(!valid())return;
    const illustration=await encrypt($('poster').toDataURL('image/jpeg',.88),pass);
    if(!valid())return;
    packet.illustration=illustration;sealed=sealedFile(packet,illustration);
    if(hostedInfo){
      hostedInfo=null;useLink(inlineLink);bindHosting();
      $('hostStatus').textContent='旧短链接仍对应原图。请为新图重新生成短链接。'
    }
    save('新版-');item.saved=choice;clearRevision();renderChoices(item);
    item.notice='已下载新版加密信。旧文件未改动，NFC 直连网址保持不变。';
    $('artStatus').textContent=item.notice;
    if($('url')){$('url').value='';$('ok').checked=false;controller?.abort()}
  }catch{
    if(valid()){status.textContent='未能保存，请检查原口令后再试。';$('verifyPass').value='';$('replaceOk').checked=false}
  }finally{if(ticket===revisionJob)$('newDownload').disabled=false}
}
function setupGallery(){

  $('uploadArt').onclick=()=>$('photoFile').click();
  $('photoFile').onchange=usePhoto;
  $('newDownload').onclick=replaceSealedImage;
  $('newFile').ontoggle=()=>{if(!$('newFile').open)clearRevision()};
  for(const id of ['verifyPass','replaceOk'])$(id).oninput=()=>{
    revisionJob++;$('newDownload').disabled=false;$('revisionStatus').textContent=''
  };
  $('picture').onclose=()=>{photoRequest++;paintConsent();clearRevision()};
  $('useArt').onclick=()=>$('picture').close();
  $('clearBrief').onclick=()=>{
    $('artText').value='';$('artText').oninput();$('artText').focus()
  }
}
