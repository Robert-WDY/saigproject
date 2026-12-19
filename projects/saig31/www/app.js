const $=s=>document.querySelector(s), app=$('#app'), modal=$('#modal');
const paths={
 list:'M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1',
 chat:'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3v-3H3V6a2 2 0 0 1 2-2ZM7 9h10m-10 4h6',
 jump:'M6 18 18 6M7 6h11v11',
 star:'M11 2Q12 11 21 12Q12 13 11 22Q10 13 1 12Q10 11 11 2ZM19 2V8M16 5H22',
 bag:'M4 7H20L21 21H3ZM8 9V6A4 4 0 0 1 16 6V9',
 plant:'M3 21V4H7L8 13L14 8V13L21 8V21ZM7 17H8M12 17H13M17 17H18',
 work:'M3 7H21V20H3ZM8 7V4H16V7M3 12Q12 16 21 12M12 13V16',
 food:'M4 3V8Q4 12 8 12Q12 12 12 8V3M8 3V21M20 21V3Q15 5 16 14H20',
 box:'M3 7L12 2L21 7V17L12 22L3 17ZM3 7L12 12L21 7M12 12V22M7.5 4.5L16.5 9.5',
 more:'M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z',
 clock:'M21.5 12A9.5 9.5 0 1 1 2.5 12A9.5 9.5 0 0 1 21.5 12M12 6V12L16 14',
 lock:'M5 10H19V21H5ZM8 10V7A4 4 0 0 1 16 7V10M12 14V17',
 arrow:'M4 12H20M14 6L20 12L14 18',
 doc:'M5 2H14L19 7V22H5ZM14 2V8H19M9 12H15M9 16H15',
 down:'M12 3V16M7 11L12 16L17 11M4 16V21H20V16',
 check:'M4 12L9 17L20 6',reset:'M3 4V10H9M3 10A9 9 0 1 1 5 18'
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>';
const icons=['bag','plant','work','food','box','more'];
const labels=['主营行业','首要痛点','业务量','资料类型','系统接入','数据权限','报告抬头'];
const fmt=(k,v)=>k===6?v:choices[k][v];
const blank=()=>Array(7).fill(null);
let draft=blank(),pos=0,pending=null,flashTimer;
const button=(action,content,cls='')=>'<button type="button" data-act="'+action+'" class="'+cls+'">'+content+'</button>';
function toast(s){clearTimeout(flashTimer);$('#notice').textContent=s;flashTimer=setTimeout(()=>$('#notice').textContent='',4000)}
function sampleRows(){
 return openSamples.map(({name,industry:i,scene},k)=>button('sample-'+k,'<i>'+icon(icons[i])+'</i><span><b>'+name+'</b><small>'+scene+'</small></span>'+icon('arrow'),'sample')).join('');
}
function sidebar(conversation=false){
 const intro=conversation?firstPrompt:'先用手头工具试一件事。看清哪些值得定制、要花多少钱，哪些现在先别做。';
 return '<aside><h1>企业 AI 转型<br>快速诊断</h1><p>'+intro+'</p>'+
 '<div class="facts"><span>'+icon('clock')+(conversation?'最多 9 轮':'7 项信息')+'</span><span>'+icon('doc')+'可下载 PDF</span></div>'+
 '<img class="art" src="layers.svg" alt=""></aside>';
}
function reset(){trialFund=null;turns=[];asked=1;sources=[];parentRecord=null;current=null;draft=blank();pos=0;render()}
function lines(){
 return draft.map((v,k)=>v===null?(pos===7?button('edit-'+k,'<small>'+labels[k]+'</small><b>未说明</b><span>补充</span>','line'):''):button('edit-'+k,'<small>'+labels[k]+'</small><b>'+fmt(k,v)+'</b><span>修改</span>','line')).join('');
}
function render(){
 if(pending)pending.abort();pending=null;
 if(talking)return openChat(current?.body?.r?.agent?current:null);
 const done=pos===7, count=draft.filter(v=>v!==null).length;
 const title=done?'核对访谈记录':pos===0?'贵公司主要做哪一行？':questions[pos];
 const opts=done?'':pos===6?'<form id="name"><input aria-label="企业简称" placeholder="输入企业简称，最多 24 字" maxlength="24" autocomplete="off" value="'+(draft[6]||'')+'"><button class="primary">确认抬头 '+icon('arrow')+'</button></form>'+button('anonymous','匿名生成','link'):
 '<div class="options">'+choices[pos].map((s,k)=>button('opt-'+k,(pos===0?icon(icons[k]):'')+s,draft[pos]===k?'on':'')).join('')+'</div>';
 const prompt=pos<6?'<form id="parse"><div class="compose"><textarea rows="2" maxlength="180" aria-label="描述业务情况" placeholder="或直接说说你的情况，例如：我们是零件厂，每天有 150 张入库单要人工核对。"></textarea><button>'+icon('star')+'AI 识别</button></div><small>'+icon('lock')+'点击识别会发送描述到云端模型，请先脱敏。仅在本机处理请逐项选择，最后选本机试算。</small><div id="feedback" role="status"></div></form>':'';
 app.className='home';
 app.innerHTML=sidebar()+'<section class="chat">'+modeSwitch()+'<div class="top"><b>'+(done?'访谈记录':labels[pos])+'</b>'+(count?button('reset',icon('reset')+'重新开始','link'):'')+'<strong>'+(done?'已完成':String(pos+1).padStart(2,'0')+' <small>/ 07</small>')+'</strong></div><div class="meter">'+draft.map((v,k)=>'<span class="'+(k===pos?'now':v!==null?'past':'')+'"></span>').join('')+'</div>'+
 (!done&&count?'<details><summary>已记录 '+count+' 项 · 查看或修改</summary>'+lines()+'</details>':'')+
 '<div class="talk" aria-live="polite">'+(!done&&pos>0&&draft[pos-1]!==null?'<div class="user">'+fmt(pos-1,draft[pos-1])+'</div>':'')+'<h2>'+title+'</h2></div>'+
 (done?lines()+fundEditor()+saveNotice()+searchNotice()+button('generate',(location.protocol==='file:'?'本地试算 ':'联网检索并生成报告 ')+icon('arrow'),'primary wide'):opts+prompt)+
 '</section><footer>想先看看诊断结果？'+button('examples','查看样例报告 '+icon('jump'),'link')+'</footer>';
 bindFund();
 if($('#name'))$('#name').onsubmit=e=>{e.preventDefault();const s=$('input').value.normalize('NFKC').trim();if(!validName(s))return toast('请仅填企业简称，去掉特殊符号、联系方式或收益描述');choose(s)};
 if($('#parse'))$('#parse').onsubmit=parse;
 if(pos===6)$('input').focus({preventScroll:true});
 if(window.innerWidth<800&&count) $('.chat').scrollIntoView({block:'start'});else window.scrollTo(0,0);
}
function advance(){pos=draft.indexOf(null);if(pos<0)pos=7;render()}
function choose(v){const updating=!!parentRecord&&draft[6]!==null;sources[pos]={type:pos===6?(v==='匿名企业'?'匿名':'手动填写'):'手动选择'};draft[pos]=v;if(updating){pos=7;render()}else advance()}
async function parse(e){
 e.preventDefault();
 const s=$('textarea').value.normalize('NFKC').trim(), feedback=$('#feedback'),send=$('#parse button');
 if(!s||/(?<!\d)1[3-9]\d{9}(?!\d)|(?<!\d)\d{15,18}[\dXx]?(?!\d)|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|https?:\/\/|(?:身份证号?|手机号?|微信号?|电话号码?)\s*[:：=是为]?\s*[A-Za-z0-9_]{6,}/i.test(s.replace(/[\s-]+/g,'')))return toast('请填写简短的业务情况，去掉个人信息和联系方式');
 pending=new AbortController();
 const ac=pending;const timer=setTimeout(()=>ac.abort(),20000);
 send.disabled=true;send.textContent='识别中…';feedback.textContent='正在整理业务信息，也可直接点选上方答案。';
 try{
  const r=await fetch('./api/parse',{method:'POST',body:JSON.stringify({text:s}),headers:{'Content-Type':'application/json'},signal:ac.signal});
  if(!r.ok)throw Error();
  const model=r.headers.get('X-Classification-Model')||'云端分类模型';const fields=await r.json();
  const found=choices.map((row,k)=>Number.isInteger(fields[k])&&row[fields[k]]&&(draft[k]===null||pos===k)?k:-1).filter(k=>k>=0);
  const fund=readFund(s);
  if(!found.length&&!fund)throw Error();
  if(pending!==ac)return;
  feedback.innerHTML='<b>AI 识别结果 · 取消勾选可跳过</b>'+found.map(k=>'<label><input type="checkbox" checked value="'+k+'">'+labels[k]+' · '+fmt(k,fields[k])+'</label>').join('')+(fund?'<label><input type="checkbox" checked value="fund">试错上限 · '+fundText(fund)+'</label>':'')+button('accept','确认所选，继续','primary');
  feedback.querySelector('button').onclick=()=>{
    const list=feedback.querySelectorAll('input:checked');if(!list.length)return toast('请选择至少一项，或直接点选上方答案');
    list.forEach(el=>{if(el.value==='fund'){trialFund=fund;return}draft[el.value]=fields[el.value];sources[el.value]={type:'AI 识别后确认',model,text:s}});advance();
  };
  feedback.scrollIntoView({block:'nearest'});
 }catch{feedback.textContent='暂未识别到可填项，请直接选择上方答案，仍可生成完整报告。'}
 finally{clearTimeout(timer);send.disabled=false;send.innerHTML=icon('star')+'AI 识别'}
}
function showReport(d,id=-1,entry=snapshot(d,id)){
 current=entry;
 if(pending)pending.abort();pending=null;
 if(entry.body.r.agent)return showOpen(entry);
 const r=safeObject(entry.body.r),p=r.first;
 if(r.brief)return decisionPage(entry,r);
 app.className='report';
 app.innerHTML='<div class="actions">'+button('back','← '+(id<0?'修改访谈':'返回访谈'),'link')+'<div class="spacer"></div>'+button('print','打印','link')+button('pdf',icon('down')+'下载 PDF','primary')+'</div>'+
 '<div class="record-meta"><span id="saved">'+statusLine(entry)+'</span>'+button('trace','查看溯源 ↓','link')+'</div><section class="banner"><small>企业 AI 转型快速诊断　/　'+(id<0?'访谈报告':'虚构样例 0'+(id+1))+'</small><h1>'+r.name+'</h1><p>'+r.overview+'</p><div class="summary"><div>建议先试点<b>'+p.title+'</b></div><div>首项工期<b>'+span(p)+'</b></div><div>首项预算<b>'+price(p)+'</b></div></div></section>'+
 contextNote(entry)+'<section class="tip"><b>实施前提</b><p>'+r.advice+'</p><b>第一步 · '+p.owner+'</b><p>'+p.start+'</p></section>'+
 '<div class="heading"><h2>三个智能体试点</h2>'+button('cost','查看估算依据 ↓','link')+'</div><div class="plans">'+r.plans.map((a,k)=>'<section><small>0'+(k+1)+'　/　'+(k?'后续备选':'优先启动')+'</small><h3>'+a.title+'</h3><b>'+a.owner+' · '+span(a)+'</b><strong>'+price(a)+'</strong><h4>推荐依据</h4><p>'+a.why+'</p><h4>准备资料</h4><p>'+a.input+'</p><h4>工作流程</h4><p>'+a.flow+'</p><h4>如何验收</h4><p>'+a.test+'</p>'+refLink(a.ref)+'</section>').join('')+'</div>'+
 '<section id="cost"><h2>工期与预算依据</h2><div class="sum"><b>三项合计</b><b>'+span(r.total)+'</b><strong>'+price(r.total)+'</strong></div><p>'+r.scope+'</p><h4>一次性准备 · '+r.extra+' 人日，计入首项</h4><p>'+r.setup.map(a=>a[0]+' = '+a[1]+' 人日').join('　/　')+'</p><h4>各项人日拆分 · 流程设计 + 开发 + 验收</h4>'+r.plans.map((a,k)=>'<div class="calc"><b>'+a.title+'</b><span>'+a.parts.join(' + ')+' = '+a.base+(k?'':'，另加准备 '+r.extra)+'</span><b>'+a.days+'–'+a.high+' 人日</b></div>').join('')+'<p>每项在低位人日基础上加 25% 联调缓冲并向上取整，再逐项求和。'+r.rates+'</p><p>'+r.risk+'</p>'+(r.refs?refLink(5):'')+'</section>'+trace(entry)+referenceList(entry)+'<footer>'+button('back',id<0?'修改访谈':'返回访谈','link')+button('pdf',icon('down')+'下载 PDF','primary')+'</footer>';
 window.scrollTo(0,0);
}
function openExamples(){
 modal.className='';
 modal.innerHTML='<div class="heading"><h2>样例报告</h2>'+button('close','关闭','link')+'</div><p>三家虚构企业，依据在线调研快照编辑。可查看原文、下载或重新检索。</p>'+sampleRows()+'<details><summary>动手试试 · 采购核单技术演示</summary><div id="cases"></div></details>';mountCases($('#cases'),1,[{q:'采购单分批到货'}]);modal.showModal();
}
$('#examples').onclick=openExamples;
modal.addEventListener('close',()=>{modal.setAttribute('aria-label','样例报告');if(location.search==='?library=1')history.replaceState(null,'',location.pathname)});
$('#history').onclick=library;
document.addEventListener('click',e=>{
 const ref=e.target.closest('.agentReport .cite');
 if(ref){e.preventDefault();const target=document.getElementById(ref.hash.slice(1));if(target){target.closest('.chapter').open=true;target.scrollIntoView({block:'center'})}return}
 const b=e.target.closest('[data-act]');if(!b)return;
 const [act,n]=b.dataset.act.split('-'),k=+n;
 if(act==='chatMode')switchMode(true);
 if(act==='selectMode')switchMode(false);
 if(act==='revise'){talking=false;pos=k;render()}
 if(act==='opt')choose(k);
 if(act==='anonymous')choose('匿名企业');
 if(act==='reset')reset();
 if(act==='edit'){pos=k;render()}
 if(act==='generate')generate(b);
 if(act==='localReport'){
   if(talking){const name=$('#org').value.trim().normalize('NFKC')||'匿名企业';if(!validName(name))return toast('请检查企业简称');draft[6]=name}
   generate(b,true);
 }
 if(act==='reSearch'&&current?.sample>=0)generate(b,false,current.sample);
 if(act==='trace')$('#sourcesFold')?expandSection('sourcesFold'):$('#trace').scrollIntoView({behavior:'smooth'});
 if(act==='askReport'){talking=true;openChat(current);$('#talk textarea')?.focus()}
 if(act==='resumeChat'){current=null;talking=true;render();window.scrollTo(0,0)}
 if(act==='editBrief'){current=null;talking=false;pos=7;render()}
 if(act==='restore')restorePanel();
 if(act==='examples')openExamples();
 if(act==='sources')browseSources();
 if(act==='close')modal.close();
 if(act==='sample'){modal.close();openExample(k)}
 if(act==='back'){current=null;render()}
 if(act==='cost')expandSection('cost');
 if(act==='ledger'&&current)current.body.r.agent?exportOpen(current):downloadLedger(current);
 if(act==='print')window.print();
 if(act==='pdf'){
   try{downloadPDF(current)}catch{toast('当前浏览器无法下载，请使用打印并另存为 PDF')}
 }
});
const match=location.search.match(/^\?sample=([123])$/);
if(match)openExample(+match[1]-1);else render();
if(location.search==='?library=1')browseSources();
