'use strict';
// Missing answers stay null in the interview. These values are only a costing scenario.
const scenario=[5,5,3,1,4,2];
const assumptions=['通用流程','先做单步试验','用量待测','按可导出的文件','先不接系统','只用模拟样本'];
const presets=[
 ['先把最常问的一件事答准','选一条客服反复回答的问题，把有效规则和必须转人工的例外放在一起。','顾客问能否退换 → 找出适用条款；超出条款的情况交店员确认。','抽查旧问题。答复能找到原文，遇到例外能停下来，再开放给客服。'],
 ['先找出对不上的那一行','从同一批已结案的单据中各拿一份副本，按编号配对，只把差异交给人看。','采购单 A 写了 100 件，入库记录合计 96 件 → 标记相差 4 件，等仓管核实。','用已知错单试跑。漏掉差异或找不到原始行，就先修配对规则。'],
 ['让新人先独立做对一个步骤','挑一次真实返工，请老师傅把出错前要检查的项目写成一张短清单。','新人准备交稿 → 提醒先对版本、尺寸和校对状态，缺确认就暂停。','请一名新人对照清单独立试做。仍漏关键步骤，就改清单再试。'],
 ['先捞出没人接手的跟进任务','取最近一轮客户沟通，把明确约好的时间和负责人并排放到一张表。','客户说周五前要样品 → 生成周五前的待办；未写负责人就标为待分配。','每个待办都要能找到原话。缺日期不猜测，未确认不自动联系客户。'],
 ['先让一个周报数字能追到原表','选一个每周都要复算的指标，固定统计周期、去重规则和数据来源。','本周完结工单 → 同一编号只算一次，缺少完结日期的记录单列。','用上周数据重算，逐行解释与人工结果的差异，再扩到其他指标。'],
 ['先试一个能由人核对的步骤','拿一件已经完成的工作，遮住最终结果，交给助手试做最重复的一步。','输入一份旧记录 → 整理关键事项，缺失信息标待确认，交负责人复核。','与当时的结果逐项比对。无法解释差异时，保留原来的人工流程。']
];
function briefFor(r,answers,d,missing,dialog){
 const j=d[2],known=answers.slice(0,6).filter((a,k)=>!missing.includes(k));
 let [title,step,example,gate]=presets[j];
 const src=answers[1].source;
 const description=src.text||src.quote||'';
 const context=dialog.slice(Math.max(0,(src.turn||1)-1)).map(t=>t.q).join(' ');
 const latest=Math.max(0,...known.map(a=>a.source.turn||0),...dialog.map((t,i)=>/更正|说错了|改成|改为|其实是|改主意|不是.+是/.test(t.q)?i+1:0));
 const localSheet=d[4]===1&&/excel/i.test(context);
 function compatible(trial){
   const s=[trial.title,trial.step,trial.example,trial.gate].join('。');
   if(/收益|回本|保底|[％%]|承诺|利润|翻倍|百分之|(?:省|节约|少花|降本|减少|增长|提升|提高|压降|缩短|少用|节支|降低).{0,9}[\d零一二两三四五六七八九十百千万亿半]/.test(s.normalize('NFKC').replace(/\s/g,'')))return false;
   if(d[5]===0&&/自动回复|自动发|自动写|实时同步|直接对接|调用接口/.test(s))return false;
   if(d[6]!==1&&/上传|云端|上云|在线服务/.test(s))return false;
   if(j===0&&description.includes('包间')&&/自动订|自动预订|自动确认|无需人工/.test(s))return false;
   return true;
 }
 const matches=dialog.map((t,i)=>({trial:t.trial,index:i+1})).reverse();
 const hit=matches.find(x=>x.trial&&x.index>=latest&&compatible(x.trial)&&dialog[x.trial.turn-1]?.q.includes(x.trial.anchor)&&
   ['title','step','example','gate'].every(k=>typeof x.trial[k]==='string'&&x.trial[k].length<=90));
 let origin='问策试点建议',turn=src.turn;
 if(j===0&&description.includes('包间')){
   title='座位数查表，空位让前台确认';
   step='请前台列出每个包间的座位数和拼桌限制。只让助手回答容量，预订仍由前台确认。';
   if(localSheet)step='前台用'+(d[6]===0?'内网的 ':'')+'Excel 列出包间名、座位上限和拼桌限制。按人数筛选，再由前台单独确认当天空位。';
   example='“今晚八个人坐得下吗？” → “有适合八人的包间，今晚是否有空位要再问前台。”';
   gate='用旧咨询试答。只要出现一次把“坐得下”说成“已经订好”，就先停用并改规则。';
 }
 if(j===1&&/分批/.test(description+context)&&!/(没有|并非|不是|从不|不再)分批/.test(description+context)){
   title='先合并分批到货，再找差额';
   step='按采购单号和物料行归组，统一计量单位后合计各批入库量，再与该行订购量相减。';
   example='订单 A 订了 100 件，分两次收到 60 件和 40 件 → 数量一致，不报少货。';
 }
 if(j===1&&/编号不统一|没有编号|没有共同|没编号|对不上编号|没有订单号|缺订单号|没有单号/.test(context)){
   title='先让仓管确认两张单是否对应';
   step='按物料、批次和到货时间列出候选。仓管核实原单后，再给每条入库记录补上对应的订单行。';
   example='两张订单都有物料 M8，收货单缺订单号 → 标为待认领，不自动合并。';
   gate='用已结案的入库记录复查。只要出现把不同订单合并的情况，就暂停自动匹配。';
   r.first.flow=step+'保留原始行和确认人，不改写原单。';
   r.first.start=step;
 }else if(hit&&src.type!=='手动选择'){
   ({title,step,example,gate,turn}=hit.trial);
   origin='AI 建议 · 依据第 '+turn+' 轮';
 }
 const assumed=missing.map(k=>labels[k]+'未确认').join('、');
 if(missing.length){
   r.overview=known.map(a=>a.value).join(' · ')||'按单个重复工作环节做初步评估';
   r.advice='暂按'+missing.map(k=>assumptions[k]).join('、')+'估算。条件改变后可修改重算。';
   r.basis='只采用已说明的条件。未提供的信息标为待确认，费用按单流程试算。';
   r.reason='试验通过前，先不投入后续开发。'+r.advice;
 }
 if(j===5){
   const p=r.first;
   p.why='先验证提取和复核能否减少重复工作，保留原记录。';
   p.start=step;p.flow='从脱敏样本提取处理要点，标出缺项和对应的原文位置，提交业务负责人确认。';
 }
 const effort=missing.length?'按假设试算':'按当前条件估算';
 return {title,step,example,gate,origin,turn,assumed,effort,estimated:missing.length>0};
}
function planCard(a,k,online){
 const cite=online?webLink(online.sources[a.ref],'W'+(a.ref+1)+' · '+online.sources[a.ref].title)+'<blockquote>'+a.quote+'</blockquote>':refLink(a.ref);
 return '<details class="option"><summary><span class="num">0'+(k+1)+'</span><span><b>'+a.title+'</b><small>'+a.owner+' · '+span(a)+'</small></span><strong>'+price(a)+'</strong></summary>'+
 '<div class="optionBody"><small>'+esc(online?factName(a.fact)+' · W'+(a.ref+1):'Q2 · 本地规则 · R'+(a.ref+1))+'　/　以下角色、步骤和验收为试点建议</small><p>'+a.why+'</p><h4>准备资料</h4><p>'+a.input+'</p><h4>怎么做</h4><p>'+a.flow+'</p><h4>验收</h4><p>'+a.test+'</p>'+cite+'</div></details>';
}
function decisionPage(entry,r){
 const p=r.first,b=r.brief;
 const showChat=entry.sample<0&&entry.body.dialog?.length;
 const action=showChat?'返回对话':entry.sample<0?'调整答案':'返回访谈';
 const head=entry.sample>=0?'虚构样例 · '+r.name:r.name==='匿名企业'?'本次诊断':r.name;
 const detail=(id,title,hint,html)=>'<details class="fold" id="'+id+'"><summary><b>'+title+'</b><small>'+hint+'</small></summary><div class="foldBody">'+html+'</div></details>';
 const plan=r.plans.map((p,k)=>planCard(p,k,entry.body.r.web)).join('');
 const s=r.story;
 const support=r.web?researchHighlight(entry):s?'<aside class="readMore"><div><small>做法依据</small>'+readingLink(entry.body.r.story.method)+'<p>'+s.method.note+'</p></div><div><small>'+s.lead.role+'</small>'+readingLink(entry.body.r.story.lead)+'<p>'+s.lead.note+'</p></div></aside>':'';
 const sources=r.web?searchPanel(entry)+trace(entry):s?referenceList(entry)+'<p>'+b.origin+'。可在下方核对访谈条件。</p>'+trace(entry):
   '<div class="basisIntro"><b>现状</b><p>'+r.overview+'</p><p>'+r.advice+'</p><b>建议依据</b><p>'+b.origin+'。'+r.reason+'</p></div>'+trace(entry)+referenceList(entry);
 const math='<div class="sum"><b>三项全做</b><b>'+span(r.total)+'</b><strong>'+price(r.total)+'</strong></div>'+
 '<p>'+r.scope+'</p><h4>一次性准备 · '+r.extra+' 人日</h4><p>'+r.setup.map(a=>a[0]+' = '+a[1]+' 人日').join('　/　')+'</p><h4>设计 + 开发 + 验收</h4>'+r.plans.map((a,k)=>'<div class="calc"><b>'+a.title+'</b><span>'+a.parts.join(' + ')+' = '+a.base+(k?'':'，另加准备 '+r.extra)+'</span><b>'+a.days+'–'+a.high+' 人日</b></div>').join('')+
 '<p>设计、开发和验收工时按问策经验试算，准备工作量取自 Q3–Q6。预算上限为每项多留 25% 的联调时间，天数向上取整。'+r.rates+'</p>'+refLink(5)+'<p>'+r.risk+'</p>';
 app.className='report decision';
 app.innerHTML='<div class="actions">'+button(showChat?'resumeChat':'back','← '+action,'link')+'<div class="spacer"></div>'+button('print','打印','link')+button('pdf',icon('down')+'下载完整 PDF','primary')+'</div>'+
 (r.decision&&r.story?decisionTop(entry,r,head):'<section class="lead"><div class="kicker">'+icon('star')+head+'　/　'+(r.web?(entry.sample>=0&&!r.web.refreshed?'联网报告快照':'联网检索 · AI 诊断'):r.localOnly?'本地试算 · 未联网':'建议先试这件事')+'</div><h1>'+b.title+'</h1>'+(s?'<p class="context">'+s.context+'</p><h3>今天怎么试</h3>':'')+'<p>'+b.step+'</p><div class="demo"><small>试做示例 · 模拟数据</small><p>'+b.example+'</p></div>'+
 '<div class="gate">'+icon('check')+'<div><b>怎样才值得继续</b><p>'+b.gate+'</p></div></div>'+(s?'<p class="premise">'+s.start+'</p>':'')+'</section>'+
 '<section class="ready"><div><small>若开发'+p.title+' · '+b.effort+'</small><div class="summary"><strong>'+price(p)+'</strong><b>'+span(p)+'</b></div></div>'+button('cost','怎么算的 '+icon('arrow'),'link')+
 (b.estimated?'<p>'+r.advice+'</p>':'')+(s?'<p>'+s.alternative+'</p>':'')+'</section>')+support+
 '<div class="decide-actions">'+(showChat?button('resumeChat','继续聊这个方案 '+icon('arrow'),'primary'):'')+button('trace','看依据和来源','link')+(r.web?(entry.sample>=0&&location.protocol!=='file:'?button('reSearch','重新联网检索','link'):''):button('sources','参考资料库 ↗','link'))+(entry.sample<0?button('editBrief','修改条件','link'):'')+'</div>'+
 detail('plansFold','三个定制方案怎么做','先验证，后两项按需考虑','<div class="plans">'+plan+'</div>')+
 detail('cost','工期与预算明细','按人日展开',math)+
 detail('sourcesFold','访谈与参考来源',r.web?r.web.sources.length+' 份在线资料、费率和访谈记录':s?r.reading.length+' 份参考资料和访谈记录':'原话、假设和外部资料',(r.story?planOrigin(entry):'')+sources)+
 '<div class="record-meta"><span id="saved">'+statusLine(entry)+'</span><small>'+esc(entry.id)+'</small></div>';
 window.scrollTo(0,0);
}
function expandSection(id){
 const el=document.getElementById(id);
 if(el){el.open=true;el.scrollIntoView({block:'start',behavior:'smooth'})}
}
let opened=[];
window.addEventListener('beforeprint',()=>{opened=[...document.querySelectorAll('.decision .fold:not([open]),.decision .option:not([open])')];opened.forEach(x=>x.open=true)});
window.addEventListener('afterprint',()=>opened.forEach(x=>x.open=false));
