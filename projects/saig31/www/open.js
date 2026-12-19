'use strict';
const paperKind={guide:'操作指南 · Odoo',case:'企业实施案例 · Odoo 厂商发布',paper:'研究摘要 · OpenAlex 索引',method:'操作文档 · Microsoft Learn'};
const stageName=['流程设计','开发','试用验收'];
const dayRate=Math.round(23589/21.75);
const newProtocol='open1';
function openPayload(body){
 const description=body?.answers[1].source.type==='AI 识别后确认'?body.answers[1].source.text:'';
 return {protocol:newProtocol,turns:(body?.dialog||turns).map(t=>t.q),values:body?body.d.slice(1):draft.slice(0,6),description};
}
function priceAgent(body,doc){
 const r=body.r;
 const facts=id=>/^(T[1-9]|Q[1-6]|B1)$/.test(id)&&factText(body,id);
 if(doc.protocol!==newProtocol||!facts(doc.fact)||!doc.problem||!doc.title||!doc.gate||!doc.experiment||
    doc.plans?.length!==3||!Array.isArray(doc.sources)||new Set(doc.sources.map(s=>s.url)).size<2||
    doc.sources.some(s=>!publicUrl(s.url)||!paperKind[s.kind]||!s.title||!s.quote||!/^D\d+\.\d+$/.test(s.passage)||
       !/^[a-f0-9]{64}$/.test(s.hash)||!doc.audit.log.some(q=>q.query===s.query&&q.kind===s.kind))||
    doc.audit.log.length>6||doc.audit.attempted>12||!doc.audit.reason||
    doc.example&&doc.sources[doc.example.ref]?.kind!=='case')throw Error('verification');
 const plans=doc.plans.map(p=>{
    if(!facts(p.fact)||!Number.isInteger(p.ref)||!doc.sources[p.ref]||!p.title||!p.why||!p.flow||!p.owner||!p.input||!p.test||
      p.parts?.length!==3||p.work?.length!==3||!p.parts.every((n,i)=>Number.isInteger(n)&&n>0&&n<=(i===1?12:5)))throw Error('verification');
    const days=p.parts.reduce((a,b)=>a+b,0);
    return {...p,days,high:Math.ceil(days*1.25),daily:dayRate};
 });
 const first=plans[0],cap=body.fund?.value;
 const low=first.days*dayRate,high=first.high*dayRate;
 const status=body.d[4]===3?'先补资料':cap==null?'先核实条件':cap<low?'先用现成工具':cap<high?'缩小范围':'可评估试点';
 const limit=cap==null?'验证前不建议采购。':cap<low?'首项估算比上限至少高 '+fee(low-cap)+'，先不定制。':cap<high?'仍可能超出 '+fee(high-cap)+'，先缩小范围。':'上限可覆盖首项原型的人力估算。仍需验证可行性和运行成本。';
 body.r={agent:doc,version:'问策 · 开放调研 1.0',name:r.name,decision:{status,limit},plans,first,brief:{title:doc.title},web:{at:doc.at}};
}
function auditBlock(a){
 return '<div class="auditBlock"><h3>检索目标与停止条件</h3><p>'+esc(a.goal)+'</p><p>'+esc(a.criteria)+'</p><p>最多 '+Number(a.limits.rounds)+' 轮、'+Number(a.limits.queries)+' 个检索词、'+Number(a.limits.documents)+' 份资料，检索与筛选最多 '+Number(a.limits.seconds)+' 秒。写作另计。</p>'+
 a.log.map(x=>'<div class="queryLine"><small>第 '+Number(x.round)+' 轮 · '+esc(paperKind[x.kind])+'</small><b>'+esc(x.query)+'</b><span>'+(x.failed?'查询未完成':'读到 '+Number(x.read)+' 份')+'</span></div>').join('')+
 '<p>检索和筛选用时 '+Number(a.seconds)+' 秒，读到 '+Number(a.read)+' 份，筛选后留下 '+Number(a.kept)+' 份。'+esc(a.reason)+'。</p>'+(a.gap?'<p>'+esc(a.gap)+'</p>':'')+'</div>';
}
function costBlock(body){
 const {plans,decision}=body.r;
 return '<h3>估算范围</h3><p>下表是各自独立试做一个原型的人力费，按已有文件或手工录入、单人依次完成计算。不含系统对接、硬件、软件许可、模型用量和后续运维。不要把三个选项直接相加。</p>'+
 '<p>人日是一个人工作一天。各步骤的人日由 AI 根据任务估计，需实施方确认。上限按基础人日增加四分之一并向上取整，作为联调和修改余量。这是本工具的估算假设。</p>'+
 '<p>日费参考武汉软件开发人月中位数。每人每月 23,589 元 ÷ 21.75 个工作日，四舍五入为每天 1,085 元。原表见第 13 页武汉行，折算说明见第 14 页。</p>'+refLink(5)+
 plans.map(p=>'<h4>'+esc(p.title)+'</h4>'+p.work.map((work,i)=>'<div class="quoteRow"><span>'+stageName[i]+' · '+esc(work)+'</span><b>'+p.parts[i]+' 人日</b></div>').join('')+
 '<p>'+p.parts.join(' + ')+' = '+p.days+' 人日。加上预留时间，上限为 '+p.high+' 人日。<br>'+esc(calcStep(p))+'。</p>').join('')+
 '<p>'+esc(fundOrigin(body))+'。'+esc(decision.limit)+'</p>';
}
function agentSource(s,i){
 return '<article class="sourceRow" id="origin'+i+'"><small>资料 '+(i+1)+'　'+esc(paperKind[s.kind])+(s.year?' · '+esc(s.year)+' 年':'')+'</small>'+webLink(s,s.title)+'<blockquote lang="auto">'+esc(s.quote)+'</blockquote><small>检索词　'+esc(s.query)+' · 本次摘录编号 '+esc(s.passage)+'</small><details><summary>提取文本校验值</summary><code>SHA-256　'+esc(s.hash)+'</code></details></article>';
}
function agentReport(entry,standalone=false){
 const body=entry.body,{r,answers,dialog,changes,parent}=body,d=r.agent;
 const fact=k=>'<p class="basisLine"><b>'+esc(factName(k))+'</b>　“'+esc(factText(body,k))+'”</p>';
 const src=k=>'<a href="#origin'+k+'" class="cite">资料 '+(k+1)+' ↓</a>';
 const details=(title,subtitle,inner)=>'<details class="chapter"'+(standalone?' open':'')+'><summary><b>'+title+'</b><small>'+esc(subtitle)+'</small></summary><div>'+inner+'</div></details>';
 const example=d.example?'<h3>相近企业怎么做</h3><p>'+esc(d.example.text)+' '+src(d.example.ref)+'</p><small>厂商发布的案例，仅借鉴相似步骤，成效未经独立验证。</small>':'<p class="missingCase">本次未找到足够相似且可核实的企业案例。以下资料用于说明方法。</p>';
 const sources=d.sources.map(agentSource).join('');
 const record='<h3>报告记录</h3><p>'+esc(entry.id)+'　·　'+esc(r.version)+' · '+esc(d.model)+(d.review?' · '+esc(d.review):'')+'</p>'+
 (parent?'<p>上一版 '+esc(parent)+'。'+esc(changes.join('，')||'按当前资料重新评估')+'</p>':'')+
 answers.slice(0,6).map((a,i)=>body.d[i+1]==null?'':'<p>'+esc(a.label)+'　'+esc(a.value)+' · '+esc(a.source.turn?'对话第 '+a.source.turn+' 轮':a.source.type)+'</p>').join('')+
 (answers[1].source.type==='AI 识别后确认'?'<blockquote>'+esc(answers[1].source.text)+'</blockquote>':'')+
 '<p>'+esc(fundOrigin(body))+'</p>'+dialog.map((row,i)=>'<p><b>对话第 '+(i+1)+' 轮</b>　'+esc(row.q)+'</p><p>'+esc(row.answer)+'</p>').join('')+
 (entry.hash?'<small>访谈与报告快照 SHA-256</small><code>'+esc(entry.hash)+'</code>':'');
 const plans=r.plans.map((p,i)=>'<article class="design"><small>方案 '+(i+1)+'　/　'+esc(p.owner)+'</small><h3>'+esc(p.title)+'</h3><p><b>原文支持的部分</b>　'+esc(p.why)+' '+src(p.ref)+'</p>'+
 fact(p.fact)+'<h4>先准备</h4><p>'+esc(p.input)+'</p><h4>建议这样试</h4><p>'+esc(p.flow)+'</p><h4>怎么验收</h4><p>'+esc(p.test)+'</p>'+
 '<div class="estimate">'+esc(span(p))+'　·　'+esc(price(p))+'</div></article>').join('');
 return '<article class="agentReport" id="openReport"><header class="docTop"><span>企业 AI 转型诊断报告</span><span>'+esc(stamp(d.at))+' 北京时间</span></header>'+
 '<div class="docBody"><small>'+(entry.sample>=0?(d.review?'虚构样例 · 示范版　':'虚构样例　'):'')+esc(r.name)+'　/　'+esc(r.decision.status)+'</small><h1>'+esc(d.title)+'</h1>'+
 '<h3>最值得先解决的问题</h3><p>'+esc(d.problem)+'</p>'+fact(d.fact)+'<p><b>判断依据</b>　'+esc(d.reason)+'</p>'+
 '<div class="smallTrial"><h3>先用现有工具验证</h3><p>'+esc(d.experiment)+'</p><p><b>何时值得继续</b>　'+esc(d.gate)+'</p></div>'+
 '<h3>现在先不做什么</h3><p>'+esc(d.avoid)+'</p><p><b>还要确认</b>　'+esc(d.unknown)+'</p>'+example+
 '<div class="budgetNote"><small>首项定制原型 · 人力费估算</small><strong>'+esc(price(r.first))+'</strong><p>'+esc(fundOrigin(body))+'。'+esc(r.decision.limit)+'</p><small>从已导出的文件起步，按一人开发 '+esc(span(r.first))+' 估算。试验沿用手头工具，内部人工另计。</small></div>'+
 details('实施方案','三个备选，先验证第一项',plans)+
 details('工期与费用怎么算','任务、人日、费率与不含项',costBlock(body))+
 details('原文与检索记录',d.sources.length+' 份引用 · '+d.audit.log.length+' 次检索',sources+auditBlock(d.audit))+
 details('访谈与版本','核对原话和来源',record)+
 '<p class="docEnd">方案和工时属于分析建议。引用仅支持对应做法，不能证明企业现状、效果或实际报价。</p>'+
 (!standalone?'<div class="exportBar">'+button('pdf',icon('down')+'导出 PDF','primary')+button('ledger','导出带原文的报告','link')+button('print','打印','link')+(entry.sample>=0?(location.protocol==='file:'?'':button('reSearch','重新联网调研','link')):button('editBrief','修改条件','link'))+'</div><small id="saved">'+esc(statusLine(entry))+'</small><small>导出内容可能含访谈原话，请在转发前核对。</small>':'')+
 '</div></article>';
}
function exportOpen(e){
 const a=document.createElement('a');
 const page='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>问策 · 诊断报告</title><style>body{font:16px/1.75 system-ui;max-width:780px;margin:auto;padding:4vw;overflow-wrap:anywhere}summary,small,code,span{display:block}summary,h3{margin-top:24px}summary{font-size:20px;border-top:1px solid #aaa;padding:14px 0;cursor:pointer}summary small,small{font-size:14px;color:#666}a{color:inherit}blockquote,.basisLine,.smallTrial,.budgetNote{padding:16px;margin:16px 0;background:#f5f5f5;border-left:3px solid #222}code{font-size:12px}h3,h4,summary{break-after:avoid}</style>'+agentReport(e,true)+'</html>';
 a.download=e.id+'-诊断报告与原文.html';a.href=URL.createObjectURL(new Blob([page],{type:'text/html;charset=utf-8'}));document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}

function showOpen(entry){
 if(entry.body.inChat){
   talking=true;
   openChat(entry);
   $('#openReport')?.scrollIntoView({block:'start'});
 }else{
   app.className='decision agentSolo';
   app.innerHTML='<div class="actions">'+button('back','← 返回访谈','link')+(entry.sample<0?button('askReport','在对话中继续','link'):'虚构样例 · 调研快照')+'</div>'+agentReport(entry);
   window.scrollTo(0,0);
 }
}
function openChat(entry=null){
 const intro=!turns.length&&!entry,limit=turns.length>=9,last=turns.at(-1);
 const at=entry?.body.dialog.length??-1;
 const exchange=(t,i)=>'<div class="bubble mine">'+esc(t.q)+'</div><div class="say"><i>'+icon('star')+'</i><div class="bubble bot">'+esc(t.answer)+'</div></div>';
 const items=entry?turns.slice(0,at).map(exchange).join('')+agentReport(entry)+turns.slice(at).map(exchange).join(''):turns.map(exchange).join('');
 const ready=turns.length>=2||last?.ready||draft[1]!=null||limit||entry;
 const reportButton=button('quickReport',(entry?'更新报告':'联网调研并出报告')+' '+icon('arrow'),'primary');
 app.className=intro?'home conversationStart':'consult active agentThread';
 app.innerHTML=(intro?sidebar(true)+'<section class="chat consult">':'')+
  '<div class="consultTop">'+modeSwitch()+(intro?'':button('reset',icon('reset')+'新访谈','link'))+'</div>'+
  (intro?'<div class="opening"><h2>最近哪件事最耽误生意？</h2><p>可以同时讲几件事，我会帮你判断先解决哪一件。</p></div>':'')+
  '<div class="conversationLog" role="log" aria-label="诊断对话">'+items+'</div>'+
  (ready?'<div class="offer"><div><small>'+(entry?'可继续追问或纠正，再生成新版本':'当前优先核实')+'</small><b>'+esc(last?.focus||entry?.body.r.agent.problem||'已选择的业务环节')+'</b></div>'+reportButton+'</div>':'')+
  (!limit?'<form id="talk"><div class="compose"><textarea maxlength="240" rows="2" aria-label="对话消息" placeholder="'+(entry?'追问这份报告，或补充新情况…':intro?'说说你在做什么，最近一次卡在哪里…':'继续说，或输入「出报告」')+'"></textarea><button aria-label="发送">'+icon('arrow')+'发送</button></div><small id="chatStatus" role="status">对话和报告会使用云端 AI，请先脱敏。公开检索只用通用业务词。</small></form>':'<p>本次已满 9 轮，可按现有信息出报告，或开始新访谈。</p>')+
  (trialFund?'<div class="fundTag">试错上限　'+esc(fundText(trialFund))+' · 可在下方修正</div>':'')+
  (!intro||draft.some(x=>x!=null)?'<details class="factsheet"><summary>查看已知条件、试错上限及报告抬头</summary><div class="tags">'+shortFields()+'</div>'+fundEditor()+'<input id="org" aria-label="对话企业简称" placeholder="企业简称（可匿名）" maxlength="24" value="'+esc(draft[6]||'')+'">'+saveNotice()+'</details>':'')+
  (intro?'</section><footer>想先看看诊断结果？'+button('examples','查看样例报告 '+icon('jump'),'link')+'</footer>':'<div class="consultFoot">'+button('examples','看样例报告','link')+'<small>最多 9 轮 · 可直接要求出报告</small></div>');
 bindFund();
 const name=$('#org');
 if(name)name.oninput=()=>{if(validName(name.value.trim()))draft[6]=name.value.trim()};
 const btn=$('[data-act=quickReport]');
 if(btn)btn.onclick=()=>{
   const s=name?.value.trim().normalize('NFKC')||'匿名企业';
   if(!validName(s))return toast('请只填写企业简称或留空');
   draft[6]=s;
   generate(btn);
 };
 const talk=$('#talk');
 if(talk){
   talk.onsubmit=e=>sendOpen(e,entry);
   $('#talk textarea').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();talk.requestSubmit()}};
 }
}
async function sendOpen(e,entry){
 e.preventDefault();
 if(pending||turns.length>=9||($('#fund')&&!$('#fund').reportValidity()))return;
 const field=$('#talk textarea'),q=field.value.trim(),send=$('#talk button'),status=$('#chatStatus');
 if(draft[5]===0)return toast('当前已选择「仅限内网」，不会把对话发往云端 AI；请切换到「逐项选择」后使用本机试算');
 const qCompact=q.normalize('NFKC').replace(/[\s-]+/g,'');
 if(!q||/(?<!\d)1[3-9]\d{9}(?!\d)|(?<!\d)\d{15,18}[\dXx]?(?!\d)|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|https?:\/\/|(?:身份证号?|手机号?|微信号?|电话号码?)\s*[:：=是为]?\s*[A-Za-z0-9_]{6,}/i.test(qCompact))return toast('请填写业务描述，去掉个人号码和联系方式');
 const ac=pending=new AbortController(),timer=setTimeout(()=>ac.abort(),25000);
 const fund=readFund(q,/预算|上限|花多少钱|投入多少钱|试错/.test(turns.at(-1)?.question||'')||(!!trialFund&&/改为|改成/.test(q)),turns.length+1);
 const payload=openPayload();
 payload.turns.push(q);
 payload.prior=turns.map(({answer,topic})=>({answer,topic:topic||''}));
 payload.hasFund=!!(fund||trialFund);
 if(entry){
   const {agent}=entry.body.r;
   payload.report=[agent.problem,agent.experiment,agent.avoid,...agent.plans.map(p=>[p.title,p.flow,p.test].join(' ')),...entry.body.r.plans.map(p=>p.title+' '+price(p)+' '+span(p)),'人日是一个人工作一天。按武汉基准每月23589元除以21.75折合1085元一天，基础人日由AI逐任务估计，上限加四分之一向上取整。各方案人日（设计、开发、验收）'+agent.plans.map(p=>p.parts.join('+')).join('、'),agent.sources.map(s=>s.title+' '+s.quote).join('；')].join('\n').slice(0,2100);
 }
 send.disabled=field.disabled=true;status.textContent='正在对照你前面说的情况…';
 try{
   const res=await fetch('./api/dialog',{method:'POST',headers:{'Content-Type':'application/json'},signal:ac.signal,body:JSON.stringify(payload)});
   if(!res.ok)throw Error(String(res.status));
   const row=await res.json();
   if(!row.reply||row.turn!==turns.length+1)throw Error('invalid');
   if(pending!==ac||!field.isConnected)return;
   turns.push({q,answer:row.reply+(row.question?'\n'+row.question:''),question:row.question,topic:row.topic,label:'AI 顾问',ready:row.ready,focus:row.focus});
   if(fund)trialFund=fund;
   for(const [k,f] of Object.entries(row.updates||{})){
     if(!choices[k]?.[f.value]||!q.includes(f.quote))continue;
     draft[k]=f.value;sources[k]={type:'对话确认',text:q,quote:f.quote,turn:turns.length,model:row.model};
   }
   pending=null;openChat(entry);
   $('.conversationLog .say:last-child')?.scrollIntoView({block:'nearest'});
   if(row.report)$('[data-act=quickReport]')?.click();
   else if($('#talk'))$('#talk').scrollIntoView({block:'nearest'});
 }catch(err){
   if(field.isConnected){field.disabled=send.disabled=false;status.textContent=err.message==='403'?'当前为「仅限内网」权限，未向云端发送对话。请改用逐项选择与本机试算。':err.message==='429'?'本分钟访谈较多，稍后重试。':'未收到可靠答复，原话已保留。请稍后重试。'}
 }finally{clearTimeout(timer);if(pending===ac)pending=null}
}
function openPDF(entry){
 const {r,dialog,answers}=entry.body,d=r.agent;
 const pages=[],blocks=[];
 function page(title){blocks.push({title,rows:[]})}
 function line(s,style='body',url=null){blocks.at(-1).rows.push({s:String(s),style,url})}
 const fact=k=>line(factName(k)+'　'+factText(entry.body,k),'note');
 page(d.title);line('核心问题','h');line(d.problem);fact(d.fact);line(d.reason);
 line('先用现有工具验证','h');line(d.experiment);line('继续条件　'+d.gate);line('现在先不做什么','h');line(d.avoid);line('还要确认　'+d.unknown);
 line('首项原型人力费估算　'+price(r.first),'h');line(fundOrigin(entry.body)+'。'+r.decision.limit);
 if(d.example){line('相近企业案例 · 资料 '+(d.example.ref+1),'h');line(d.example.text)}
 else line('未找到可核实的相近企业案例，参考资料只说明方法。','note');
 page('备选实施方案');
 for(const [i,p] of r.plans.entries()){
   line('方案 '+(i+1)+'　'+p.title+'　/　'+p.owner,'h');
   line(factName(p.fact)+'　·　资料 '+(p.ref+1)+'　'+p.why,'note');
   line('材料　'+p.input);line('实施　'+p.flow);line('验收　'+p.test);
   line(span(p)+'　·　'+price(p),'note');
 }
 page('工作量和人力费估算');
 line('按已有文件做独立原型，每项由一人依次完成。人日是一个人工作一天，以下是 AI 对各任务的估计，需由实施方确认。每项额外留四分之一的联调时间，向上取整。');
 for(const p of r.plans){
   line(p.title,'h');p.work.forEach((w,i)=>line(stageName[i]+'　'+w+'　·　'+p.parts[i]+' 人日'));
   line(p.parts.join(' + ')+' = '+p.days+' 人日，含预留上限 '+p.high+' 人日。'+calcStep(p)+'。','note');
 }
 line('武汉人月费率 23,589 元 ÷ 21.75 个工作日，取整为每天 1,085 元。未含接口、软件、硬件、模型及运维费用。不要将三个方案直接相加。');
 line('查看费率原表　·　第 13 页表 4.7 及下一页表注 ↗','link',referenceBook[5][2]);
 page('访谈记录与依据');line('报告编号　'+entry.id+'　'+r.version+(d.review?' · '+d.review:''),'note');
 if(entry.body.parent)line('上一版　'+entry.body.parent+'　'+entry.body.changes.join('，'),'note');
 line(fundOrigin(entry.body));answers.slice(0,6).forEach((a,i)=>{if(entry.body.d[i+1]!=null)line(a.label+'　'+a.value+'　'+a.source.type)});
 if(answers[1].source.type==='AI 识别后确认')line('业务描述　'+answers[1].source.text);
 dialog.forEach((t,i)=>line('对话第 '+(i+1)+' 轮　'+t.q));
 line('研究目标','h');line(d.audit.goal);line(d.audit.criteria);
 page('在线资料与检索边界');line('本次检索最多两轮、六个检索词、十二份资料，检索和筛选上限二十八秒。');
 line('用时 '+d.audit.seconds+' 秒，读到 '+d.audit.read+' 份。'+d.audit.reason+'。'+(d.audit.gap||''),'note');
 line(d.audit.log.map(x=>'第'+x.round+'轮 · '+x.query+'（'+x.read+'份）').join('　'),'note');
 for(const [i,s] of d.sources.entries()){
   line('资料 '+(i+1)+'　'+paperKind[s.kind]+'　·　'+s.passage,'h');
   line(s.title+(publicUrl(s.url)?' ↗':''),'link',publicUrl(s.url)?s.url:null);line(s.quote,'note');
 }
 line('点击带箭头的标题可复查原文。外部案例不代表本企业效果，完整检索信息及校验值见 HTML 导出。','note');
 let canvas,ctx,y,title,links;
 function start(t){
   title=t;canvas=document.createElement('canvas');canvas.width=1588;canvas.height=2246;
   ctx=canvas.getContext('2d');ctx.scale(2,2);ctx.textBaseline='top';ctx.fillStyle='white';ctx.fillRect(0,0,794,1123);
   ctx.fillStyle='#151515';ctx.fillRect(0,0,794,9);ctx.font='600 15px "Microsoft YaHei",sans-serif';ctx.fillText('问策　 /　 企业 AI 转型诊断报告　 ·　 '+(entry.sample>=0?(d.review?'虚构样例 · 示范版　':'虚构样例　'):'')+r.name,54,38,446);
   ctx.font='14px sans-serif';ctx.textAlign='right';ctx.fillText(stamp(d.at)+' 北京时间',740,38,217);ctx.textAlign='left';
   ctx.font='700 25px "Microsoft YaHei",sans-serif';ctx.fillText(t,54,83,682);y=136;links=[];
 }
 function finish(){
   ctx.fillStyle='#333';ctx.font='13px sans-serif';ctx.fillText(entry.id+'　·　'+d.model,54,1067);ctx.fillText('第 '+(pages.length+1)+' 页',667,1067);
   pages.push(canvas.toDataURL('image/jpeg',.95).split(',')[1]);pages.linkSets.push(links);canvas.width=0;
 }
 pages.linkSets=[];
 for(const block of blocks){
   start(block.title);
   for(const row of block.rows){
     const header=row.style==='h',size=header?18:row.style==='body'?16:14;
     const font=(header||row.url?'650 ':'400 ')+size+'px "Microsoft YaHei",sans-serif';
     ctx.font=font;
     const lines=[];let s='';
     for(const ch of row.s.match(/¥?[0-9]+(?:[.,][0-9]+)*|[a-zA-Z]{2,22}|./gu)||[]){
       if(s&&ctx.measureText(s+ch).width>675){lines.push(s);s=''}s+=ch;
     }lines.push(s);
     if(y+lines.length*(size+9)+(header?72:12)>1040){finish();start(title.replace('（续）','')+'（续）');ctx.font=font}
     if(header)y+=10;
     for(const str of lines){
       const safeUrl=row.url&&(publicUrl(row.url)||row.url===referenceBook[5][2])?row.url:null;
       if(safeUrl){ctx.fillStyle='#efefef';ctx.fillRect(50,y-3,690,size+9);links.push({y:y-4,url:safeUrl})}
       ctx.fillStyle=row.style==='note'?'#4a4a4a':'#131313';ctx.fillText(str,55,y);y+=size+9;
     }y+=7;
   }finish();
 }
 return pages;
}

function openExample(i){
 const s=openSamples[i],created=s.result.at,id='DEMO-A'+(i+1),d=[s.name,...Array(6).fill(null)];
 const answers=labels.map((label,i)=>({label,value:i===6?s.name:'未说明',source:{type:'虚构样例'}}));
 const dialog=s.turns.map(q=>({q,answer:'',label:'虚构样例'}));
 const fund=s.turns.map((q,i)=>readFund(q,false,i+1)).filter(Boolean).at(-1)||null;
 const body={id,created,d,sample:i,answers,dialog,fund,changes:[],parent:null,r:{name:s.name}};
 priceAgent(body,s.result);
 showReport(d,i,{id,body,created,sample:i});
}
let beforePrint=[];
window.addEventListener('beforeprint',()=>{
 beforePrint=[...document.querySelectorAll('#openReport details:not([open])')];
 beforePrint.forEach(d=>d.open=true);
});
window.addEventListener('afterprint',()=>{beforePrint.forEach(d=>d.open=false);beforePrint=[]});
