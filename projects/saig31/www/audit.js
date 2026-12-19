'use strict';
const get=s=>document.querySelector(s);
const kinds={case:'企业案例',guide:'操作指南',method:'技术文档',paper:'研究摘要'};
let entries=[],tab=0;
function demo(s,i){
 return {example:true,id:'DEMO-A'+(i+1),body:{r:{name:s.name,agent:s.result},dialog:s.turns.map(q=>({q})),answers:[]}};
}
function draw(){
 const entry=entries[Number(get('#records').value)];
 const box=get('#result');
 if(!entry)return;
 const b=entry.body,d=b.r.agent,a=d.audit,l=a.limits;
 const metric=(label,v,more)=>'<div><small>'+label+'</small><strong>'+esc(v)+' <span>'+esc(more)+'</span></strong></div>';
 const log='<h3>取证目标</h3><p>'+esc(a.goal)+'</p><div class="step"><strong>查询明细</strong><span>最多 '+esc(l.rounds)+' 轮 · 检索与筛选限时 '+esc(l.seconds)+' 秒</span></div>'+
 a.log.map(q=>'<div class="item"><span>第 '+esc(q.round)+' 轮</span><span>'+esc(kinds[q.kind]||q.kind)+'</span><strong>'+esc(q.query)+'</strong><span>'+(q.failed?'未完成':esc(q.read)+' 份')+'</span></div>').join('')+
 '<div class="hint"><b>停止原因　'+esc(a.reason)+'</b><p>'+esc(a.gap||a.criteria)+'</p></div>';
 const links=d.plans.map((p,i)=>{
   const doc=d.sources[p.ref];
   const n=Number(p.fact.slice(1))-1;
   const fact=p.fact[0]==='T'?b.dialog[n]?.q:p.fact[0]==='Q'?b.answers[n]?.value:b.answers[1]?.source?.text;
   return '<article><small>方案 0'+(i+1)+'　·　'+esc(p.owner)+'</small><h3>'+esc(p.title)+'</h3><p>企业依据　'+esc(fact||'待核对')+'</p><p>引用范围　'+esc(p.why)+'</p>'+webLink(doc,doc.title)+'<blockquote>'+esc(doc.quote)+'</blockquote><small>摘录 '+esc(doc.passage)+'　·　提取文本 SHA-256</small><code>'+esc(doc.hash)+'</code></article>';
 }).join('');
 const cost=d.plans.map((p,i)=>{
   const days=p.parts.reduce((n,x)=>n+x,0);
   return '<article><h3>'+esc(p.title)+'</h3>'+p.work.map((x,j)=>'<p>'+esc(['设计','开发','验收'][j])+'　'+esc(x)+' · '+esc(p.parts[j])+' 人日</p>').join('')+'<b>合计 '+days+' 人日　·　含联调上限 '+Math.ceil(days*1.25)+' 人日</b></article>';
 }).join('');
 box.innerHTML='<div class="step"><h2>'+esc(d.title)+'</h2><span>'+esc(entry.id)+'　·　'+(entry.example?'虚构样例 · 已编辑':'本机记录 · 快照校验通过')+'</span></div>'+
 '<div class="metrics">'+metric('检索用时',a.seconds,'秒')+metric('检索词组',a.log.length,'/ '+l.queries+' 组')+metric('读到资料',a.read,'/ '+l.documents+' 份')+metric('报告引用',d.sources.length,'份原文')+'</div>'+
 '<div class="tabs">'+['检索过程','逐项证据','工作量'].map((s,i)=>'<button aria-pressed="'+(tab===i)+'">'+s+'</button>').join('')+'</div><div class="panel">'+[log,'<h3>访谈与原文</h3><p>核对引用是否适用。校验值只用于比对文本变化。</p>'+links,'<h3>单项原型估算</h3><p>按一人顺序完成，预留四分之一并向上取整。需实施方复核。</p>'+cost][tab]+'</div><small>'+esc(d.model)+'　·　报告生成于 '+esc(stamp(d.at))+' 北京时间</small>';
 box.querySelectorAll('.tabs button').forEach((button,i)=>button.onclick=()=>{tab=i;draw()});
}
async function load(){
 const service=get('#service');
 fetch('./api/health',{cache:'no-store',signal:AbortSignal.timeout(7000)}).then(r=>r.json()).then(x=>{
  if(!x.ok||x.service!=='saig31')throw Error();
  service.innerHTML='<b class="ok">● 服务在线</b>　'+esc(x.ai?'模型已配置':'模型未配置')+' · '+esc(x.service);
 }).catch(()=>{service.textContent='服务状态暂不可用 · 仅查看快照'});
 const saved=await allRecords();
 entries=[];
 for(const e of saved){
    if(!e.body?.r?.agent)continue;
    try{if(e.hash===await digest(JSON.stringify(e.body)))entries.push(e)}catch{}
 }
 const count=entries.length;
 entries.push(...openSamples.map(demo));
 const select=get('#records');
 select.replaceChildren(...entries.map((e,i)=>new Option((i<count?'本机 · ':'样例 · ')+e.body.r.name+'　 /　'+stamp(e.body.r.agent.at),i)));
 draw();
}
get('#records').onchange=()=>{tab=0;draw()};
get('#refresh').onclick=load;
load();
