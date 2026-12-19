// A separate empty page deliberately uses public, fictional content. No draft is imported.
let demoOnly=false;
let scanJob;
function configureReadback(){
  const status=$('cardStatus'),check=$('compareTag'),write=$('directWrite');
  const support=typeof window.NDEFReader==='function'&&window.isSecureContext;
  $('deviceNote').textContent=support?
    '浏览器有 Web NFC 接口。开启手机 NFC，写入后先移开卡片，再点「读卡核对」重新贴卡。':
    '当前浏览器没有 Web NFC 接口。可复制完整加密链接，用写卡工具选择「网址」写入。贴卡后应打开口令页。';
  check.hidden=write.hidden=$('blank').closest('label').hidden=write.parentElement.hidden=!support;
  if($('write')){
    $('write').textContent=support?'核对并写入 NFC':'核对网页内容';
    if(!support)$('ok').parentElement.lastChild.textContent='同意访问该地址核对加密网页';
    $('makeCard').textContent=support?'生成 NFC 卡':'获取制卡链接'
  }
  $('loadTag').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    e.target.value='';
    try{
      const wanted=ndefBytes(directLink);
      const same=file.size===wanted.length&&new Uint8Array(await file.arrayBuffer()).every((b,i)=>b===wanted[i]);
      status.textContent=same?'文件校验通过，内容与本次生成的 NFC 记录一致。尚未验证实体卡。':'文件与本次记录不一致。请选本页面刚下载的 .ndef 文件。'
    }catch{status.textContent='未能读取文件，请重新选择。'}
  };
  check.onclick=async()=>{
    if(scanJob){scanJob.abort();return}
    if(directJob||!support)return;
    const job=new AbortController();scanJob=job;
    const reader=new NDEFReader(),original=directLink;
    let done=false;
    const stop=msg=>{
      if(done)return;done=true;
      clearTimeout(timer);job.abort();scanJob=null;
      check.textContent='读卡核对';$('cardSize').onchange();
      status.textContent=msg
    };
    const timer=setTimeout(()=>stop('等待读卡超时，请再试一次。'),30000);
    job.signal.addEventListener('abort',()=>stop('已取消读卡。'),{once:true});
    reader.onreading=e=>{
      const rows=e.message.records;
      const same=rows.length===1&&rows[0].recordType==='url'&&new TextDecoder().decode(rows[0].data)===original;
      stop(same?'读卡核对通过，卡内网址与本次加密链接完全一致。请再碰卡试读并输入口令。':'卡内记录与本次链接不一致，请确认使用的是刚写入的卡。')
    };
    reader.onreadingerror=()=>stop('未能读取这张卡，请移开后重试。');
    check.textContent='取消读卡';write.disabled=true;
    status.textContent='请允许读卡，再将刚写入的卡片贴近手机背面。';
    try{await reader.scan({signal:job.signal})}
    catch{stop('读卡未启动，请检查 NFC 开关、硬件和浏览器授权。')}
  }
}
// Simulate the URL record our card writer exports, then use the real reader.
const demoPass='Mark2036Test';
const demoBody='这是一封 NFC 测试信。\n\n十年后，记得去看一次海。';
function unpackTrial(bytes){
  const short=bytes[0]===0xd1;
  const pos=short?3:6;
  const size=short?bytes[2]:new DataView(bytes.buffer,bytes.byteOffset).getUint32(2);
  if((!short&&bytes[0]!==0xc1)||bytes[1]!==1||bytes[pos]!==0x55||
     bytes[pos+1]!==4||size!==bytes.length-pos-1)throw Error();
  const link='https://'+new TextDecoder().decode(bytes.slice(pos+2));
  if(link!==demoPacket.link)throw Error();
  const out=fromCard(new URL(link).hash);
  if(!out||out.invalid)throw Error();
  return out
}
function drawTrialQr(){
  const canvas=$('trialQr');
  if(!canvas||canvas.dataset.ready)return;
  const code=new QRCode(0,0);
  code.addData(demoPacket.link);code.make();
  const count=code.getModuleCount(),unit=6;
  canvas.width=canvas.height=(count+8)*unit;
  const pen=canvas.getContext('2d');
  pen.fillStyle='#fff';pen.fillRect(0,0,canvas.width,canvas.height);
  pen.fillStyle='#000';
  for(let r=0;r<count;r++)for(let c=0;c<count;c++)
    if(code.isDark(r,c))pen.fillRect((c+4)*unit,(r+4)*unit,unit,unit);
  canvas.dataset.ready='yes'
}
function trialProgress(step){
  const labels=['模拟碰卡','解锁测试信','查看结果'];
  return '<ol class="trialSteps" aria-label="无卡测试进度">'+labels.map((text,i)=>
    '<li '+(i+1===step?'aria-current="step"':i+1<step?'class="done"':'')+'><b>'+
    (i+1<step?icon('check'):i+1)+'</b>'+text+'</li>').join('')+'</ol>'
}
function trialUnlock(){
  render(5,trialProgress(2)+`
    <h2 tabindex="-1">已读到测试卡里的链接</h2>
    <p class="hint">不用输入文字。点下面的按钮，打开这封虚构信。</p>
    <div class="actions">${button('autoTrial','用测试口令解锁','mail')}</div>
    <label class="manualLabel">也可以手动试错 · 正确口令为 Mark2036Test<input id="pwd" type="password" autocomplete="off" placeholder="选填，试试输错会怎样"></label>
    <div class="testFill"><button type="button" id="fillRead">填入测试口令</button></div>
    ${errorBox}
    <button id="read" class="trialManual">用我输入的口令打开</button>`,
    '正在模拟读卡，无需打开手机 NFC');
  $('autoTrial').onclick=()=>{$('pwd').value=demoPass;$('read').click()}
}
function trialResult(story){
  if(story!==demoBody){
    render(6,'<h2>内容核对未通过</h2><p>请返回自测页重新生成测试卡。</p>','');
    return
  }
  demoPacket.passed=true;
  render(6,trialProgress(3)+`
    <h2 tabindex="-1">无卡自测通过</h2>
    <p class="hint">已读取模拟卡里的链接，解锁后的内容与原信一致。</p>
    <div class="story trialStory" id="story"></div>
    <p class="hint">这次验证了链接和口令。手机 NFC 感应、实体卡写入和读回还没有测试。</p>
    <div class="actions"><button id="lock">再试一次</button>${button('tryWrite',sealed?'返回信件':writeStep>1?'继续写信':'去写一封信')}</div>`,
    '本次只使用虚构测试信');
  $('story').textContent=story;
  $('lock').onclick=locked;
  $('tryWrite').onclick=()=>visit('write')
}
function startTrial(){
  try{
    demoPacket.read=unpackTrial(demoPacket.record);
    locked()
  }catch{
    render(5,'<h2>没有读到完整的测试链接</h2><p>请返回 NFC 自测重试。</p>','')
  }
}
const tapMark='<svg width="72" height="56" viewBox="0 0 72 56" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><g transform="rotate(-12 24 30)"><rect x="5" y="12" width="40" height="30" rx="5"/><path d="M13 33h10m-10 4h17M33 20q3 4 0 8m4-11q6 7 0 14"/></g><rect x="45" y="3" width="24" height="48" rx="5" fill="var(--flat)"/><path d="M54 7h6m-5 40h4"/></svg>';
async function demoCard(){
  const ticket=generation;
  render(4,'<h2 tabindex="-1">正在生成测试卡…</h2>','');
  try{
    if(!demoPacket){
      const data=await encrypt(demoBody,demoPass);
      if(ticket!==generation)return;
      const link=cardLink(data);
      demoPacket={link,record:ndefBytes(link),passed:false}
    }
    directLink=demoPacket.link;
    if(route==='sample'){startTrial();return}
    render(4,`<div class="row"><h2 tabindex="-1">NFC 自测</h2><a href="./" id="home">返回写信</a></div>
      ${trialProgress(1)}
      <div id="example">
        <div class="trialTitle">${tapMark}<div><b>${demoPacket.passed?'无卡自测已通过':'没有 NFC 卡也能试'}</b>
          <p>只用当前手机或电脑，无需安装应用。</p></div></div>
        <p>${demoPacket.passed?'已核对测试信。想体验真实碰卡，还需要空白卡和支持 NFC 的设备。':'点「模拟碰卡」，下一页点「用测试口令解锁」。看到「无卡自测通过」就完成了。'}</p>
        <a id="tryDemo">${demoPacket.passed?'重新模拟碰卡':'模拟碰卡'} ${icon('arrow')}</a>
      </div>
      <details id="otherPhone"><summary>用另一部手机扫码试读</summary>
        <p>用手机相机扫下方二维码，打开和这张测试卡相同的链接。输入 <strong>Mark2036Test</strong>，点「打开信件」。</p>
        <canvas id="trialQr" role="img" aria-label="虚构测试信的加密链接二维码"></canvas>
        <p>读到「十年后，记得去看一次海。」就成功了。扫码可验证跨设备打开链接，无法验证 NFC 感应。</p>
      </details>
      <details id="direct"><summary>有空白 NFC 卡？写入并读回</summary>
        <p><b>1　确认设备和卡片</b></p>
        <p>只用自己的空白可写标签。开启手机 NFC，确认卡片容量足够。后续核对时请保持此页打开。</p>
        ${recordControls}
        <p><b>3　移开卡片，再碰一次</b></p>
        <p>先点「读卡核对」再贴卡，或用写卡工具读回完整网址进行比对。结束读卡后，手机重新碰卡打开网页，输入 <strong>Mark2036Test</strong>。读到「十年后，记得去看一次海。」即为这张测试信。</p>
      </details>`,
      '只使用虚构测试信，不读取你的草稿');
    $('home').href=pathFor('write');
    $('home').textContent=sealed?'返回信件':writeStep>1?'继续写信':'返回写信';
    $('home').onclick=e=>{e.preventDefault();visit('write')};
    $('tryDemo').onclick=previewLink;
    $('tryDemo').href=directLink;
    $('otherPhone').ontoggle=e=>{if(e.target.open&&e.target.isConnected)drawTrialQr()};
    outputCard();
    $('deviceNote').insertAdjacentHTML('beforebegin','<p><b>2　把测试链接写进卡片</b></p>');
    const canWrite=typeof window.NDEFReader==='function'&&window.isSecureContext;
    $('blank').closest('label').hidden=$('directWrite').hidden=!canWrite;
    if(!canWrite){
      $('deviceNote').textContent='当前浏览器不能直接写卡。点「复制加密链接」，在 NFC 写卡工具中选择「网址」，粘贴后按提示贴卡写入。';
      $('directWrite').parentElement.hidden=true
    }else $('deviceNote').textContent='勾选空白卡确认，点「贴卡写入 NFC」，允许访问后把卡贴近手机背面，等到显示写入结果。';
    $('direct').open=demoExpanded
  }catch{
    if(ticket!==generation)return;
    render(4,'<h2>无法生成测试卡</h2><p>请用支持本地加密的浏览器打开 HTTPS 页面。</p>','')
  }
}
