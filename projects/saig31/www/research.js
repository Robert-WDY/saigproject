'use strict';
function publicUrl(raw){
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.href!==raw||/[()\\\s%?#]/.test(raw))return false;
  if(u.hostname==='learn.microsoft.com')return u.pathname.startsWith('/zh-cn/');
  if(u.hostname==='support.microsoft.com')return /^\/zh-cn\/(excel|sharepoint|forms|teams|outlook|bookings|planner)\//.test(u.pathname);
  if(u.hostname==='www.odoo.com')return u.pathname.startsWith('/documentation/18.0/zh_CN/applications/')||/^\/blog\/customer-reviews-6\/[a-z0-9-]+-\d+$/.test(u.pathname);
  return u.hostname==='openalex.org'&&/^\/W\d+$/.test(u.pathname);
 }catch{return false}
}
function webLink(row,caption){
 const label=esc(caption||row.title);
 return publicUrl(row.url)?'<a class="reference" target="_blank" rel="noopener noreferrer" href="'+esc(row.url)+'">'+label+' ↗</a>':label;
}
function factName(id){
 if(/^T[1-9]$/.test(id))return '对话第 '+id[1]+' 轮';
 if(/^Q[1-6]$/.test(id))return id+' '+labels[+id[1]-1];
 return '业务描述';
}
function factText(body,id){
 if(/^T[1-9]$/.test(id))return body.dialog[+id[1]-1]?.q;
 if(/^Q[1-6]$/.test(id))return body.d[+id[1]]===null?null:body.answers[+id[1]-1].value;
 if(id==='B1')return body.answers[1].source.text;
}
function searchPanel(entry){
 const {web,plans}=entry.body.r;
 return '<section class="tip references online"><h2>建议是怎么得出的</h2><p>'+esc(web.mode)+' · '+esc(web.model)+' · '+esc(stamp(web.at))+' 北京时间</p><p>本次读取 '+Number(web.read)+' 份文档或摘要，引用 '+web.sources.length+' 份。下列摘录来自检索时的正文或摘要，网页后续可能更新。</p>'+
 '<details><summary>查看检索词和检索范围</summary><p>'+web.queries.map(esc).join('　·　')+'</p><p>搜索 Microsoft Learn、适用的微软支持文章、Odoo 在线文档索引和 OpenAlex 研究摘要。只使用成功读到的内容。检索词为通用业务词。</p></details>'+
 plans.map((p,i)=>{
  const doc=web.sources[p.ref];
  return '<article><h3>0'+(i+1)+'　'+esc(p.title)+'</h3><small>'+esc(factName(p.fact))+'</small><p>“'+esc(factText(entry.body,p.fact))+'”</p>'+
  webLink(doc,'W'+(p.ref+1)+' · '+doc.site+' ｜ '+doc.title)+'<blockquote>'+esc(p.quote)+'</blockquote>'+
  '<small>AI 如何应用这段原文</small><p>'+esc(p.why)+'</p><p><b>仍需确认　</b>'+esc(scopeNote(p))+'</p><details><summary>检索记录</summary><p>'+esc(doc.query)+(p.passage?'　·　本次段落 '+esc(p.passage):'')+(doc.year?' · 发表年份 '+Number(doc.year):'')+'</p><small>提取文本的 SHA-256</small><code>'+esc(doc.hash)+'</code></details></article>';
 }).join('')+'<article><small>费用另按行业费率估算</small>'+refLink(5)+'<p>工时和预留时间由问策估算，外部资料不能证明企业现状或实际效果。</p></article></section>';
}
function researchHighlight(entry){
 const {web,first:p}=entry.body.r,doc=web.sources[p.ref];
 const quote=factText(entry.body,p.fact);
 return '<aside class="online focus"><small>为什么这样建议　/　'+esc(factName(p.fact))+' + W'+(p.ref+1)+'</small><p>“'+esc(quote.length>65?quote.slice(0,65)+'…':quote)+'”</p><p>'+esc(p.why)+'</p>'+webLink(doc,doc.site+' ｜ '+doc.title)+'<blockquote>'+esc(p.quote)+'</blockquote>'+
 '<small>检索于 '+esc(stamp(web.at))+' 北京时间 · 共引用 '+web.sources.length+' 份在线资料</small></aside>';
}
function searchNotice(){
 return location.protocol==='file:'?'<p class="netNote">离线试算只使用本地资料，未联网检索。</p>':
 '<div class="netNote">联网调研会将条件与访谈原话交给云端 AI。请先脱敏，公开检索使用通用业务词。'+button('localReport','仅在本机试算','link')+'</div>';
}
async function fetchResearch(entry,btn){
 if(entry.body.d[6]===0){
  const wait=document.createElement('div');
  wait.className='searchState';wait.setAttribute('role','status');
  wait.innerHTML='<b>当前已选择「仅限内网」，未向云端发送业务描述</b><p>为保障内网数据不出域，请使用本机规则试算生成报告。</p>'+(entry.sample<0?button('localReport','使用本机试算','primary'):'');
  (btn.closest('.offer')||btn).after(wait);
  wait.scrollIntoView({block:'nearest'});
  return false;
 }
 const ac=pending=new AbortController();
 const wait=document.createElement('div');
 wait.className='searchState';wait.setAttribute('role','status');
 wait.innerHTML='<b>正在确定优先问题和检索目标</b><p>最多两轮检索、六个词组、十二份资料。证据达标提前停止，随后撰写和核验报告。</p>'+button('cancelResearch','取消','link');
 (btn.closest('.offer')||btn).after(wait);
 const cancel=wait.querySelector('button');
 cancel.onclick=()=>{ac.abort();wait.remove();if(pending===ac)pending=null};
 wait.scrollIntoView({block:'nearest'});
 const timer=setTimeout(()=>ac.abort(),70000);
 const began=Date.now();
 const interval=setInterval(()=>{wait.querySelector('b').textContent='正在检索和撰写报告 · '+Math.floor((Date.now()-began)/1000)+' 秒'},1000);
 try{
  const res=await fetch('./api/research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(openPayload(entry.body)),signal:ac.signal});
  if(pending!==ac||!btn.isConnected)return false;
  const result=await res.json();
  if(!res.ok){
    if(result.audit){
     wait.innerHTML='<b>本次没有足够的相关原文</b>'+(result.audit.focus?'<p>目前判断　'+esc(result.audit.focus)+'</p><p>'+esc(factName(result.audit.fact))+'　'+esc(factText(entry.body,result.audit.fact))+'</p>':'')+'<p>请补充具体业务环节或可用材料，再试一次。未保存为正式报告。</p>'+auditBlock(result.audit);
     return false;
    }
    throw Error((result.error||'input').split('-')[0]);
   }
  if(pending!==ac||!btn.isConnected)return false;
  priceAgent(entry.body,result);wait.remove();return true;
 }catch(e){
  if(pending===ac&&wait.isConnected){
   wait.innerHTML='<b>本次未生成联网报告</b><p></p>'+(entry.sample<0&&!entry.body.inChat?button('localReport','改用本地试算','link'):'');
   wait.querySelector('p').textContent=({intranet:'当前为「仅限内网」权限，未将原始描述发往云端，请改用本机试算。',busy:'当前检索较多，请稍后重试。',verification:'引用或建议未通过校验，请重试。',sources:'未读到足够的相关原文，请稍后重试或补充业务细节。',input:'请补充一条业务信息，并去掉联系方式等敏感内容。'})[e.message]||'检索或模型服务超时，请检查网络后重试。';
  }
  return false;
 }finally{clearTimeout(timer);clearInterval(interval);if(pending===ac)pending=null}
}
