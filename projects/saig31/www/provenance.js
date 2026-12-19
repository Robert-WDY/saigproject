'use strict';
// The ledger is rebuilt from the recorded report, never from current draft fields or a new search.
function scopeNote(p){
 const limits={
 '客服答疑助手':'退换条件、席位等答复以本店当日记录为准。',
 '疑难工单分流助手':'转给谁、如何回填，须由团队确认。',
 '咨询缺口周报助手':'缺口分类和统计周期需用工单复查。',
 '单据核对助手':'哪些字段能配对、分批如何归并，须对照原单。',
 '差异复核助手':'差异原因必须由经办人凭原始单据确认。',
 '异常台账周报助手':'异常分类和未结口径要由主管确定。',
 '岗位带教助手':'哪些步骤必须由导师放行，要以岗位规程为准。',
 '岗位规程问答助手':'实际答案须另引企业已批准的规程和版本。',
 '错题复盘助手':'错题分类与纠正步骤由导师复核。',
 '商机跟进助手':'跟进日期以客户原话为准，未约定时留空。',
 '商机交接助手':'历史访问权限、负责人和未完事项需双方核对。',
 '逾期商机周报助手':'逾期口径及暂停联系名单需由销售确认。',
 '周报汇总助手':'同一条明细如何识别，须先核对原表字段。',
 '报表底稿核查助手':'哪些字段必填、如何判断重复，要由业务方确认。',
 '指标口径问答助手':'本企业指标定义只能从已确认的口径表中引用。'
 };
 return limits[p.title]||'实际字段和操作权限需由业务负责人确认。';
}
function basisId(r,p){
 return r.web?factName(p.fact)+' + W'+(p.ref+1):'Q2 / 本地规则 + R'+(p.ref+1);
}
function calcStep(p){
 return p.days+' × '+p.daily+' = '+fee(p.days*p.daily)+'，'+p.high+' × '+p.daily+' = '+fee(p.high*p.daily);
}
function altMath(r){
 const skip=r.setup[1][1];
 if(!skip)return '按文件导入估算，接口工作量为 0 人日。';
 const days=r.first.days-skip,high=Math.ceil(days*1.25);
 return '改用文件导入，首项 '+r.first.days+' − '+skip+' = '+days+' 人日，上限取整为 '+high+' 人日。'+calcStep({days,high,daily:r.first.daily})+'。';
}
function verifiedInputs(entry){
 const {answers}=entry.body;
 const seen=new Map();
 return answers.slice(0,6).map((a,k)=>{
   const origin=a.source.turn?'对话第 '+Number(a.source.turn)+' 轮':a.source.type;
   const raw=a.source.text;
   let first=false;
   if(raw&&!seen.has(raw)){seen.set(raw,k+1);first=true}
   const evidence=first?'<blockquote>'+esc(raw)+'</blockquote>':raw?'（原话见 Q'+seen.get(raw)+'）':'';
   return '<p><b>Q'+(k+1)+'　'+esc(a.label)+'</b>　'+esc(a.value)+'　<small>'+esc(origin)+'</small></p>'+evidence;
 }).join('');
}
function planOrigin(entry){
 const {r}=entry.body;
 const local=!r.web;
 const missing=entry.body.d[2]===null;
 const steps=missing?'首要问题未归类，按单流程试验估算。':'Q2 用于选择三个试点和先后顺序。';
 return '<section class="evidenceMap"><h2>每项结果怎么核对</h2>'+
 '<p>企业情况来自访谈 Q1–Q6。'+steps+'未说明的条件仅供试算。</p>'+
 '<p>首项建议与试做方法参考 '+esc(basisId(r,r.first))+'。示例为模拟数据。继续条件由企业结合第一项的验收方法确认。</p>'+
 '<p>'+ (local?'本机试算采用规则与预置参考资料。':'W 编号对应这次读取的外部原文。')+
 '负责人、材料、做法与验收门槛是建议，需由企业确认。工时按项目假设计算，费率见 R6。</p>'+
 consultLedger(entry.body)+'<details><summary>逐项查看金额计算</summary>'+calcLedger(entry)+'</details>'+
 '<div class="ledgerAction">'+button('ledger','下载溯源清单','link')+'<small>HTML 文件含引用的访谈内容，请核对后再转发。</small></div></section>';
}
function calcLedger(entry){
 const {r}=entry.body;
 return '<p>'+esc(costOrigin(entry))+'</p><p>问策按一个流程估算工时，三列依次为设计、开发、验收。首项另计准备时间，各项上限加 25% 后分别向上取整。按一人顺序实施。</p>'+
 r.plans.map((p,i)=>'<p><b>0'+(i+1)+'　'+esc(p.title)+'</b><br>'+esc(p.parts.join(' + '))+(i?'':' + '+Number(r.extra))+' = '+Number(p.days)+' 人日，上限 '+Number(p.high)+' 人日。<br>'+esc(calcStep(p))+'</p>').join('')+
 '<p><b>三项合计</b>　'+esc(span(r.total))+'<br>'+esc(calcStep(r.total))+'</p><p>'+esc(altMath(r))+'</p>'+
 '<p>'+esc(r.rates)+' 见 PDF 第 13 页表 4.7 武汉行及第 14 页表注。</p>'+refLink(5)+'<p>'+esc(r.risk)+'</p>';
}
function ledgerHTML(entry){
 const {r,changes,parent,answers}=entry.body,w=r.web,b=r.brief;
 const mark=w?'联网检索':'本机试算';
 const lookup=w?'<p>'+esc(stamp(w.at))+' 北京时间 · '+esc(w.model)+' · '+esc(w.mode)+'</p><p>检索词　'+w.queries.map(esc).join(' / ')+'</p>':'<p>本次没有联网，引用预置资料。</p>';
 const cite=(p,i)=>{
  if(!w)return refLink(p.ref)+'<p>'+esc(r.reading?.find(a=>a.id===p.ref)?.note||'')+'</p>';
  const doc=w.sources[p.ref],raw=factText(entry.body,p.fact);
  return '<p><b>'+esc(factName(p.fact))+'</b>　“'+esc(raw)+'”</p>'+
   webLink(doc,'W'+(p.ref+1)+'　'+doc.site+'　'+doc.title)+
   '<p>'+esc(doc.url)+'</p><blockquote>'+esc(p.quote)+'</blockquote><small>检索词　'+esc(doc.query)+
   (p.passage?'　·　当次段落编号 '+esc(p.passage):'')+'<br>提取文本 SHA-256　'+esc(doc.hash)+'</small>';
 };
 const keys=w?[...new Set([...(w.used||[]),...r.plans.map(p=>p.fact)])].filter(x=>/^(T[1-9]|B1)$/.test(x)):[];
 return '<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>问策 · 溯源清单</title>'+
 '<style>body{max-width:780px;padding:4vw;margin:auto;font:16px/1.75 system-ui,sans-serif;color:#191919;overflow-wrap:anywhere}h2{border-top:1px solid #bbb;padding-top:20px;margin-top:32px}a{color:inherit}blockquote{margin:14px 0;padding:10px 15px;border-left:3px solid #333;background:#f6f6f6}small{color:#505050}p{margin:8px 0}h2,h3{break-after:avoid}article{break-inside:avoid}</style>'+
 '<main><small>问策　/　'+mark+(entry.sample>=0?'　/　虚构样例':'')+'</small><h1>'+esc(r.name)+' · 溯源清单</h1>'+
 '<p>'+esc(entry.id)+'　/　'+esc(r.version)+'</p>'+lookup+(entry.hash?'<small>原始报告快照 SHA-256　'+esc(entry.hash)+'</small>':'')+
 (parent?'<p>上一版 '+esc(parent)+'　'+changes.map(esc).join('，')+'</p>':'')+
 '<h2>企业提供的信息</h2>'+verifiedInputs(entry)+keys.map(id=>'<p>'+esc(factName(id))+'　“'+esc(factText(entry.body,id))+'”</p>').join('')+
 '<p>Q1、Q2 描述行业与首要问题。已归类时按 Q2 选择试点，否则按通用流程试算。Q3–Q6 用于计算准备时间。未说明的项目按假设试算。'+(b.estimated?esc(r.advice):'')+'</p>'+
 consultLedger(entry.body)+'<h2>首项建议　'+esc(b.title)+'</h2><small>'+esc(basisId(r,r.first))+'　/　'+esc(b.origin)+'</small><p>'+esc(r.story.context)+'</p><p>'+esc(b.step)+'</p><p>模拟例子　'+esc(b.example)+'</p><p>建议继续条件　'+esc(b.gate)+'</p><p>'+esc(r.story.start)+'</p>'+
 '<h2>三个试点与原文</h2><p>建议结合访谈与资料推导。外部原文仅支持相应方法，无法证明实际效果。材料、角色和验收标准由企业复核。</p>'+
 r.plans.map((p,i)=>'<article><h3>0'+(i+1)+'　'+esc(p.title)+'　/　'+esc(p.owner)+'</h3><p>'+esc(basisId(r,p))+'</p>'+cite(p,i)+'<p><b>应用理由</b>　'+esc(p.why)+'</p><p><b>仍需确认</b>　'+esc(scopeNote(p))+'</p><p><b>材料</b>　'+esc(p.input)+'</p><p><b>做法</b>　'+esc(p.flow)+'</p><p><b>验收</b>　'+esc(p.test)+'</p></article>').join('')+
 '<h2>工期与预算复算</h2>'+calcLedger(entry)+'</main></html>';
}
function downloadLedger(entry){
 const a=document.createElement('a');
 a.download=entry.id+'-溯源清单.html';
 a.href=URL.createObjectURL(new Blob([ledgerHTML(entry)],{type:'text/html;charset=utf-8'}));
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
