// Store a compact, versioned payload in the URL fragment. No passphrase or plaintext is included.
function cardLink(data,compressed=false){
  const bytes=new Uint8Array([date[0]>>8,date[0]&255,date[1],date[2],scene,variation>>8,variation&255,...data.flatMap(s=>Array.from(decode(s)))]);
  return home+(compressed?'#m2.':'#m1.')+enc(bytes).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
function fromCard(hash=location.hash){
  if(hash.startsWith('#h1.'))return {hosted:true};
  if(!/^#m[12]\./.test(hash))return null;
  const token=hash.slice(4);
  try{
    if(!/^[a-zA-Z0-9_-]{70,8500}$/.test(token))throw Error();
    const bytes=Uint8Array.from(atob(token.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0));
    if(bytes.length<52||bytes[4]>2||bytes[2]<1||bytes[2]>12||bytes[3]<1||bytes[3]>31)throw Error();
    const b64=b=>btoa(String.fromCharCode(...b));
    return {compressed:hash.startsWith('#m2.'),date:[bytes[0]*256+bytes[1],bytes[2],bytes[3]],scene:bytes[4],variation:bytes[5]*256+bytes[6],
      data:[b64(bytes.slice(7,23)),b64(bytes.slice(23,35)),b64(bytes.slice(35))]}
  }catch{return {invalid:true}}
}
function ndefBytes(link){
  if(!link.startsWith(home)||!/^#(?:m1|m2|h1)\./.test(link.slice(home.length)))throw Error();
  const uri=new TextEncoder().encode(link.slice(8));
  const n=uri.length+1;
  // One NFC Forum well-known URI record, identifier code 04 for https://.
  const header=n<256?[0xd1,1,n]:[0xc1,1,0,0,n>>8,n&255];
  return new Uint8Array([...header,0x55,4,...uri])
}
function exportBlob(blob,filename){
  const a=document.createElement('a');a.download=filename;
  a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000)
}
function outputCard(){
  if(!directLink||(!sealed&&!demoOnly)||stage!==4)return;
  configureReadback();
  const record=ndefBytes(directLink);
  const estimate=record.length+(record.length<255?3:5);
  const size=$('cardSize'),short=directLink.includes('#h1.');
  $('directDescription').textContent=short?'这条短链接可读取托管的完整图文，仍需口令。':'正文直连含密文和基础封面，完整图片另存于加密文件。';
  const update=()=>{
    const available=Number(size.value),fits=estimate<=available;
    $('capacity').textContent='NDEF '+record.length+' 字节，含标签开销约 '+estimate+' 字节。'+(fits?'预计可写入，实际以空白卡为准。':'超出所选容量，请换大卡或使用图文短链接。');
    $('directWrite').disabled=!fits;
    if(!fits){$('blank').checked=false;directJob?.abort()}
  };
  size.onchange=update;update();
  $('copyCard').onclick=async()=>{
    const view=generation;
    try{await navigator.clipboard.writeText(directLink);if(view!==generation)return;$('cardStatus').textContent='已复制加密链接，请粘贴到写卡器的「网址」栏。'}
    catch{if(view!==generation)return;$('manual').hidden=false;$('manual').value=directLink;$('manual').select();$('cardStatus').textContent='请手动复制上方完整链接。'}
  };
  $('fileCard').onclick=()=>exportBlob(new Blob([record],{type:'application/octet-stream'}),'Mark-'+destination+'.ndef');
  $('testCard').href=directLink;$('testCard').onclick=previewLink;
  $('directWrite').onclick=async()=>{
    const status=$('cardStatus'),btn=$('directWrite');
    if(scanJob||directJob||Number(size.value)<estimate)return;
    if(!$('blank').checked){status.textContent='请先确认卡片空白并同意写入。';return}
    if(!window.NDEFReader){status.textContent='当前浏览器无法直接写卡。请复制加密链接到 NFC 写卡器，选择网址记录。';return}
    const job=new AbortController();
    directJob=job;
    const timer=setTimeout(()=>job.abort(),45000);
    try{
      btn.disabled=true;status.textContent='请授权并将空白卡贴近手机背面…';
      await new NDEFReader().write({records:[{recordType:'url',data:directLink}]},{overwrite:false,signal:job.signal});
      status.textContent='已写入加密链接，请重新碰卡并试读。'
    }catch{status.textContent=job.signal.aborted?'已取消或超时。':'写入未完成，请检查标签是否空白、容量和 NFC 权限。'}
    finally{clearTimeout(timer);directJob=null;update()}
  };
  $('blank').onchange=()=>{if(!$('blank').checked)directJob?.abort()};
  $('direct').ontoggle=e=>{if(e.target.isConnected&&!e.target.open){directJob?.abort();scanJob?.abort()}}
}
const recordControls=`    <p id="deviceNote"></p>
    <p id="directDescription"></p>
    <label>预计可用容量<select id="cardSize"><option value="144">NTAG213 · 144 字节</option><option value="504">NTAG215 · 504 字节</option><option value="888" selected>NTAG216 · 888 字节</option><option value="4096">大容量 · 4096 字节</option></select></label>
    <p id="capacity" class="hint"></p>
    <div class="actions"><button id="copyCard">复制加密链接</button><button id="fileCard">下载 .ndef</button></div>
    <input id="manual" aria-label="加密链接" readonly hidden>
    <label class="fileCheck">核对下载的 .ndef 文件<input type="file" id="loadTag" accept=".ndef"></label>
    <p><a id="testCard">试读这张卡 →</a></p>
    <label class="confirm"><input type="checkbox" id="blank">确认是我的空白卡，同意写入加密链接</label>
    <div class="actions"><button id="directWrite" class="primary">贴卡写入 NFC</button><button id="compareTag">读卡核对</button></div>
    <p role="status" id="cardStatus"></p>
`;
const cardPanel=`
  <div class="actions"><button id="pictureDone">纪念图 / 换图</button><button id="makeCard" class="primary">生成 NFC 卡</button></div>
  <details id="direct"><summary>我的 NFC 加密链接</summary>
    <div id="hostSlot"></div>
    ${recordControls}
  </details>`;


// Direct links retain the old format when compression isn't supported or doesn't help.
async function compactCard(text,pass){
  if(!window.CompressionStream||!window.DecompressionStream)return null;
  try{
    const bytes=new TextEncoder().encode(text);
    const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    const small=new Uint8Array(await new Response(stream).arrayBuffer());
    return small.length<bytes.length?await encrypt(small,pass):null
  }catch{return null}
}
async function decodeStory(bytes,compressed){
  if(!compressed)return new TextDecoder().decode(bytes);
  if(!window.DecompressionStream)throw Error('unsupported');
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
  const result=new Uint8Array(6000);let used=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    if(used+value.length>result.length){await reader.cancel();throw Error()}
    result.set(value,used);used+=value.length
  }
  return new TextDecoder('utf-8',{fatal:true}).decode(result.subarray(0,used))
}
const safe64=bytes=>enc(bytes).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const privateOptions={method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'};
async function cardRequest(action,params){
  const job=new AbortController(),timer=setTimeout(()=>job.abort(),18000);
  try{
    const r=await fetch('/saig33/api/'+action,{...privateOptions,signal:job.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(params)});
    if(!r.ok)throw Error();
    return await r.arrayBuffer()
  }finally{clearTimeout(timer)}
}
async function fetchHosted(hash){
  const match=/^#h1\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(hash);
  if(!connected||!match)throw Error();
  const key=await crypto.subtle.importKey('raw',decode(match[2].replaceAll('-','+').replaceAll('_','/')),'AES-GCM',false,['decrypt']);
  const bytes=new Uint8Array(await cardRequest('read',{id:match[1]}));
  if(bytes.length>4194304||bytes.length<100)throw Error();
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12)},key,bytes.subarray(12));
  const payload=JSON.parse(new TextDecoder().decode(raw));
  if(!validPacket(payload)||!Number.isInteger(payload.variation)||payload.date[0]<2000||payload.date[0]>9999)throw Error();
  const {data,illustration,date,variation,scene}=payload;
  return {data,illustration,date,variation,scene}
}
async function readHosted(){
  render(5,'<h2>正在读取加密明信片…</h2>','口令只在本机使用');
  try{
    const payload=await fetchHosted(location.hash);
    Object.assign(pack,payload);delete pack.hosted;
    date.splice(0,3,...payload.date);day=date.join('.');destination=date[0]+10;
    $('from').textContent=date[0];$('to').textContent=destination;
    scene=payload.scene;variation=payload.variation;draw();locked()
  }catch{
    render(5,'<h2>暂时无法取回这封信</h2><p>请检查网络和完整链接。若托管已删除或网站失效，请打开离线备份。</p><div class="actions"><button class="primary" id="tryHosted">再试一次</button></div>','');
    $('tryHosted').onclick=readHosted
  }
}
const hostPanel='<div id="hostBox" hidden><b>小卡也能带完整图文</b><p class="hint">把已加密的正文和图片存到本站，卡里只写短链接。口令、对话和草稿不会上传。托管持续至主动删除或服务结束，无法保证十年可用，请保留离线文件。</p>'+
  '<label class="confirm"><input type="checkbox" id="hostConsent">同意本站托管这封信的加密图文</label>'+
  '<button class="primary" id="makeShort" disabled>生成图文短链接</button>'+
  '<p role="status" id="hostStatus"></p><input id="hostLink" aria-label="图文短链接" readonly hidden>'+
  '<div class="hostManage"><button id="saveReceipt" hidden>下载删除凭据</button><button id="deleteHosted" hidden>删除本站副本</button></div></div>';
let inlineLink='',hostedInfo=null;
function resetHosting(){inlineLink='';hostedInfo=null}
function useLink(link){
  scanJob?.abort();directJob?.abort();
  directLink=writerLink=link;
  $('blank').checked=false;$('manual').hidden=true;$('manual').value='';
  $('cardStatus').textContent='';outputCard()
}
async function removeHosted(receipt){
  if(!confirm('删除后，这个短链接和已写入它的卡片将失效。确认已另存离线文件？'))return false;
  await cardRequest('remove',{id:receipt.id,revoke:receipt.revoke});
  if(hostedInfo?.id===receipt.id){
    hostedInfo=null;
    if(route==='write'&&stage===4){useLink(inlineLink);bindHosting()}
    else writerLink=inlineLink
  }
  return true
}
function bindHosting(){
  if(!connected||!$('hostBox'))return;
  $('hostBox').hidden=false;
  const consent=$('hostConsent'),btn=$('makeShort'),status=$('hostStatus'),field=$('hostLink');
  const info=hostedInfo;
  consent.checked=false;btn.disabled=true;
  btn.hidden=consent.closest('label').hidden=!!info;
  field.hidden=$('saveReceipt').hidden=$('deleteHosted').hidden=!info;
  field.value=info?.url||'';
  $('hostBox').querySelector('b').textContent=info?'已生成图文短链接':'小卡也能带完整图文';
  $('hostBox').querySelector('.hint').hidden=!!info;
  status.textContent=info?'短链接已启用。请保存删除凭据，离开后可在「历史」导入凭据删除本站副本。':'';
  if(info){
    field.onclick=()=>field.select();
    $('saveReceipt').onclick=()=>exportBlob(new Blob([JSON.stringify({markDelete:1,id:info.id,revoke:info.revoke})],{type:'application/json'}),'Mark-删除凭据.json');
    $('deleteHosted').onclick=async()=>{try{if(await removeHosted(info))status.textContent='本站副本已删除，已恢复正文直连。'}catch{status.textContent='删除未确认，请检查网络后重试。'}};
    return
  }
  consent.onchange=()=>{btn.disabled=!consent.checked};
  btn.onclick=async()=>{
    if(!consent.checked||btn.disabled||!privatePacket)return;
    btn.disabled=consent.disabled=true;status.textContent='正在上传密文并核对…';
    const original=privatePacket,job=new AbortController(),timer=setTimeout(()=>job.abort(),30000);
    let receipt;
    try{
      const secret=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12));
      const key=await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt']);
      const raw=new TextEncoder().encode(JSON.stringify(original));
      const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,raw);
      if(!btn.isConnected||privatePacket!==original||!consent.checked)return;
      const r=await eventFetch('/saig33/api/store',{...privateOptions,signal:job.signal,headers:{'Content-Type':'application/octet-stream','X-Mark-Consent':'store'},body:new Blob([iv,ciphertext])});
      if(!r.ok)throw Error();
      receipt=await r.json();
      const hash='#h1.'+receipt.id+'.'+safe64(secret),verified=await fetchHosted(hash);
      if(JSON.stringify(verified.data)!==JSON.stringify(original.data)||JSON.stringify(verified.illustration)!==JSON.stringify(original.illustration)||privatePacket!==original||!btn.isConnected)throw Error();
      hostedInfo={...receipt,url:home+hash};
      useLink(hostedInfo.url);bindHosting()
    }catch{
      if(receipt)await cardRequest('remove',receipt).catch(()=>{});
      status.textContent='未能确认托管，请保留离线文件或稍后重试。'
    }finally{clearTimeout(timer);consent.disabled=false;consent.checked=false;btn.disabled=true}
  }
}
function setupBackup(){
  const getFile=()=>new File([JSON.stringify([privatePacket])],'Mark-'+destination+'-加密图文.json',{type:'application/json'});
  const share=$('shareBackup');
  let supported=false;
  try{supported=!!navigator.canShare?.({files:[getFile()]})}catch{}
  if(supported)share.textContent='分享或保存加密备份';
  share.onclick=async()=>{
    const file=getFile();
    if(supported){
      try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}
    }
    exportBlob(file,file.name)
  };
  if(/MicroMessenger/i.test(navigator.userAgent))$('mobileTip').hidden=false
}
