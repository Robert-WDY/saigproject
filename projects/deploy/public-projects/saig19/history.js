let histQ='',histStatus='all',histKind='all',histIndex=0,histOrder='new',histOrigin='all';
const localTime=()=>new Date().toLocaleString('zh-CN',{hour12:false});
function showLog(){
 const sent=histStatus==='sent';
 const drafts=rows.filter(r=>(!isSent(r.id)&&edited(r))||r.revisionDraft!==undefined).length;
 $('app').innerHTML=`<div class="headline between"><div><h1>评价历史</h1><p class="sub historySub">共 ${rows.length} 条评价 · ${todo().length} 条待回复 · ${log.length} 条已回复</p></div><button class="btn" onclick="go(0)">返回工作台</button></div>
 <section class="historyTools card">
 <div class="histTabs">${[['all','全部',rows.length],['open','待回复',todo().length],['sent','已回复',log.length],['draft','草稿',drafts]].map(([id,label,n])=>`<button data-status="${id}" class="${histStatus===id?'selected':''}" onclick="histStatus='${id}';page=3;histIndex=0;render()">${label} <span>${n}</span></button>`).join('')}</div>
 <div id="concepts" class="concepts"><span>${icon('spark',16)} 语义搜索</span>${concepts.map(([label])=>`<button data-topic="${label}" onclick="pickTopic('${label}')">${label}</button>`).join('')}</div>
 <div class="filterGrid"><label class="search">${icon('search',17)}<input type="search" id="histQ" value="${esc(histQ)}" placeholder="试试「店里坐着舒服吗」「等了很久」或评价编号" aria-label="搜索评价历史"></label>
 <select id="histKind" aria-label="评价分类"><option value="all">全部分类</option>${classes.map(k=>'<option value="'+k+'">'+names[k]+'</option>').join('')}</select>
 <select id="histOrigin" aria-label="评价来源"><option value="all">全部来源</option><option value="import">导入评价</option><option value="sample">内置示例</option></select>
 <select id="histOrder" aria-label="历史排序"><option value="new">${sent?'最近发送':'最新导入'}</option><option value="old">最早优先</option></select></div></section>
 <div class="between histSummary"><span id="hits"></span><button class="link" onclick="go(3)">清除筛选</button></div>
 <div id="histList" class="block"></div><div id="paging" class="row"></div>`;
 $('histQ').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)startSearch(histQ,true)};
 $('histQ').oninput=e=>{histQ=e.target.value;histIndex=0;startSearch(histQ);drawHistory()};
 for(const [key,value] of [['histKind',histKind],['histOrder',histOrder],['histOrigin',histOrigin]]){
  $(key).value=value;$(key).onchange=e=>{
   if(key==='histKind')histKind=e.target.value;
   else if(key==='histOrder')histOrder=e.target.value;
   else histOrigin=e.target.value;
   histIndex=0;drawHistory()
  }
 }
 drawHistory()
}
function drawHistory(){
 const byId=new Map(log.map(l=>[l.id,l])),reviewMap=new Map(rows.map(r=>[r.id,r]));
 const words=histQ.trim().toLowerCase();
 const base=rows.filter(r=>{
  const l=byId.get(r.id);
  return (histKind==='all'||histKind===(l?.kind||r.result.kind))&&(histOrigin==='all'||(histOrigin==='sample')===(r.id<=50))&&searchMatches(r,words,l)
 });
 const ids=new Set(base.map(r=>r.id));
 const counts={all:base.length,open:0,sent:0,draft:0};
 for(const r of base){
  const done=byId.has(r.id);counts[done?'sent':'open']++;
  if((!done&&edited(r))||r.revisionDraft!==undefined)counts.draft++
 }
 document.querySelectorAll('[data-status]').forEach(b=>b.querySelector('span').textContent=counts[b.dataset.status]);
 document.querySelectorAll('[data-topic]').forEach(b=>b.setAttribute('aria-pressed',String(queryTags(words).includes(b.dataset.topic))));
 let matches=(histStatus==='sent'?log.filter(l=>ids.has(l.id)).map(l=>reviewMap.get(l.id)):base).filter(r=>{
  if(!r)return false;
  const l=byId.get(r.id);
  if(histStatus==='sent'&&!l||histStatus==='open'&&l||histStatus==='draft'&&(l?r.revisionDraft===undefined:!edited(r))||histStatus==='updated'&&!l?.versions.length)return false;
  return true
 });
 if(histOrder==='old')matches.reverse();
 const pages=Math.max(1,Math.ceil(matches.length/12));
 histIndex=Math.min(histIndex,pages-1);
 $('hits').textContent='找到 '+matches.length+' 条记录'+(semantic.q===norm(words)&&semantic.note?' · '+semantic.note:'');
 $('histList').innerHTML=matches.slice(histIndex*12,histIndex*12+12).map(r=>{
  const l=byId.get(r.id),k=l?.kind||r.result.kind;
  const state=l?'已回复':edited(r)?'草稿已保存':'待回复';
  const versions=l?.versions||[];
  const message=l?.reply??r.edit??'';
  return `<article class="card log histCard">
    <div class="histMain"><div class="flexLine">${badge(k)}<b>${ref(r.id)}</b><span class="ref">${esc(l?.topic||r.result.topics[0][0])}</span></div>
    <p>${esc(r.text)}</p><div class="histTags">${tagsFor(r).map(t=>`<span>${t}</span>`).join('')}${semantic.q===norm(words)&&semantic.ids.has(r.id)&&!norm(r.text).includes(norm(words))?'<span class="matched">AI 相关</span>':''}</div><span class="ref">${r.id<=50?'内置示例':'导入评价'}${r.added?' · '+esc(r.added):''}</span></div>
    <div class="histReply"><div class="flexLine"><b class="${l?'textgreen':'waiting'}">${state}</b><span class="ref">${l?esc(l.time):r.updated?'修改于 '+esc(r.updated):''}</span></div>
    ${message?`<p class="draft">${esc(message)}</p>`:!l?`<p class="sub">${edited(r)?'草稿为空，请继续编辑。':'尚未确认回复'}</p>`:''}
    ${l?`<small>${esc(l.source)} · 店主已确认 · 模拟发送成功${r.revisionDraft!==undefined?' · 有修改待确认':''}</small>`:''}
    ${versions.length?`<details><summary>查看修改记录（${versions.length}）</summary>${versions.map(v=>`<div class="oldCopy"><small>${esc(v.time)} · ${esc(v.source)}</small><p>${esc(v.reply)}</p></div>`).join('')}</details>`:''}</div>
    <button class="btn ${l?'':'goReply'}" onclick="${l?'revise':'openRow'}(${r.id})">${icon(l?'edit':'send',16)}${l?(r.revisionDraft!==undefined?'继续修改':'编辑回复'):edited(r)?'继续编辑':'去回复'}</button></article>`
 }).join('')||'<section class="card empty"><h2>暂无匹配记录</h2>试试更换关键词或清除筛选。</section>';
 $('paging').innerHTML=pages===1?'':`<button class="btn" ${histIndex===0?'disabled':''} onclick="turnHistory(-1)">上一页</button><span>${histIndex+1} / ${pages}</span><button class="btn" ${histIndex>=pages-1?'disabled':''} onclick="turnHistory(1)">下一页</button>`
}
function turnHistory(n){histIndex+=n;drawHistory();window.scrollTo(0,0)}
function openRow(id){
 page=0;viewing=matchMedia('(max-width:740px)').matches;focusId=id;query='';filter='all';render();
 $('list').querySelector('.active')?.scrollIntoView({block:'nearest'});window.scrollTo(0,0)
}
function revise(id){
 const l=log.find(x=>x.id===id),r=rows.find(x=>x.id===id);
 if(!l||!r)return;
 show('编辑已发送回复',`<div class="row">${badge(l.kind)}<small>${ref(id)} · 已发送 ${esc(l.time)}</small></div>
 <p class="revText">${esc(l.text)}</p><label for="revision"><b>店主回复</b></label><textarea id="revision" rows="5" placeholder="填写修改后的回复"></textarea>
 <small id="revHint" role="status"></small><div class="between"><button id="discardRev" class="link">恢复当前回复</button>${actions('店主确认更新')}</div>`);
 const field=$('revision'),button=$('ok');
 function check(){
  const error=replyIssue(field.value);
  button.disabled=!!error||field.value===l.reply;
  const risk=privateReply(field.value);
  button.textContent=risk?'查看脱敏版':'店主确认更新';
  $('revHint').textContent=error||(risk?'可能涉及隐私，将先自动脱敏。':button.disabled?'更新会保留原回复。':'已自动检查 · 修改稿已暂存');
  $('revHint').className=error||risk?'warning':''
 }
 field.value=r.revisionDraft??l.reply;check();
 field.oninput=()=>{if(field.value===l.reply)delete r.revisionDraft;else r.revisionDraft=field.value;check();saveWorkspace()};
 $('discardRev').onclick=()=>{field.value=l.reply;field.oninput();field.focus()};
 $('modal').addEventListener('close',()=>{if(page===1||page===3)drawHistory()},{once:true});
 button.onclick=()=>{
  check();if(button.disabled)return;
  const reply=field.value,old=l.reply;
  confirmText(reply,(confirmed,masked)=>{
   if(log.find(x=>x.id===id)!==l||old!==l.reply||r.revisionDraft!==reply||replyIssue(confirmed)||privateReply(confirmed)||confirmed===old)return;
   button.disabled=true;l.versions.unshift({time:l.time,reply:old,source:l.source});
   l.reply=confirmed;l.time=localTime();l.source='店主二次编辑'+(masked?' · 已脱敏':'');delete r.revisionDraft;
   log=[l,...log.filter(x=>x!==l)];saveWorkspace();$('modal').close();drawHistory();toast('回复已更新，原回复可在修改记录中查看')
  },()=>revise(id))
 }
}
