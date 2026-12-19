"use strict";
// Each site has an independent session. All decisions still go through the room API.
const isShowing = false;
const edition = window.topic.id;
let writing = false;
let mode = edition === 13 ? "hold" : [11,15].includes(edition) ? "compare" : "request";
const art = [
  '<path d="M50 86h96q-10 44-48 44T50 86M63 86q4-25 31-19q20-19 40 19M108 75l37-49m-25 51 36-46M82 55c-16-13 9-15-2-30M65 61q-8-6-2-16"/>',
  '<path d="M97 27l48 19v36q-3 35-48 59-45-24-48-59V46zM73 80l17 17 33-39"/>',
  '<path d="M54 140V27l15 7 15-7 15 7 15-7 15 7 15-7v113l-15-7-15 7-15-7-15 7-15-7zM73 58h49M73 79h31M73 100h49"/>',
  '<path d="M34 126h130M51 113V97h20v16m13 0V76h20v37m13 0V54h20v59M44 76l34-30 22 3 29-27M115 22h15v14"/>',
  '<path d="M45 79q-17-19-17-32a17 17 0 1 1 34 0q0 13-17 32M129 129q-20-23-20-36a20 20 0 1 1 40 0q0 13-20 36M45 42v8m84 39v8"/><path stroke-dasharray="3 7" d="M45 89q-3 60 76 42"/>',
  '<path d="M18 38q35-12 72 13 33-24 72-13v88q-36-14-72 10-36-23-72-10zM90 51v85M38 65l31 8M38 85l31 8M112 79q-13-22 12-12 23-17 13 8l-13 18z"/>'
];
function drawing(){
  return `<svg viewBox="0 0 420 174" aria-hidden="true" class="drawing"><g stroke="#111" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.6" fill="none">
  ${art[edition-11]}<path stroke-dasharray="2 9" d="M148 111q46 6 44-32t-23 1q1 28 58 6"/>
  <path fill="white" d="M233 103Q220 62 252 42Q296 15 340 85L362 99Q375 70 404 80L391 102L399 125Q372 125 363 114Q329 155 262 124Q241 119 233 103Z"/>
  <path fill="#111" d="M233 98Q219 61 252 42Q296 15 340 85L362 99Q375 70 404 80L391 102L399 125Q372 125 363 114Q323 89 301 99Q316 117 291 126Q275 126 270 106Q241 110 233 98Z"/>
  <path stroke="white" d="M232 88q17 12 35 0"/><circle cx="253" cy="67" r="4" fill="white"/>
  <path d="M221 141h44m12 8h56m-8-11h44M207 54l-9-5m23-9-7-10m23 0-4-15M351 46h17m-9-9v18"/>
  </g></svg>`;
}
function topicOffline(){
  $("cover").hidden=true;
  $("tools").hidden=true;
  document.body.classList.remove("idle");
}
function inkCard(title,content,kicker=""){
  return `<article class="sheet"><div class="sheetLabel"><h2>${title}</h2><span>${kicker}</span></div>${content}</article>`;
}
function detailRow(k,v){return `<div class="stat"><span>${k}</span><b>${e(v)}</b></div>`}
function draft(){
  const ask = pending || O.ask || "";
  const settings = `<button class="editPrefs" data-a="prefs">${e(M.shop)}　·　${M.building} 栋　·　${e(M.avoid)}　↗</button>`;
  const question = !!O.question;
  return inkCard(question ? "补充需求" : edition===15 ? "说说你的路线" : "写下你的委托", `
    ${O.question || P==="no" ? '<div class="note">'+e(O.log.at(-1)?.text)+'</div>' : ""}
    ${S.direct?'<p>只问已邀请的同学，送到 '+e(S.routeSite || M.building+" 栋楼下")+'</p>':""}
    <textarea id="ask" rows="4" aria-label="委托内容" maxlength="140" placeholder="${question?"补充刚才的需求":e(topic.hint || "想吃什么？说说预算、时间和交接地点。")}">${e(ask)}</textarea>
    <div class="aux">${settings}<span id="counter">${ask.length} / 140</span></div>
    <div class="opts"><label><input type="checkbox" id="quoteOnly" ${mode==="compare"?"checked":""}>只比价</label><label><input type="checkbox" id="reserve" ${mode==="hold"?"checked":""}>发单前预锁</label><button id="example">试填一份委托</button></div>
    <div class="go">${primary(question?"redo":"talk",question?"继续询问 →":topic.cta || "发起委托 →")}<div id="feedback" role="alert"></div></div>
    <small id="policy"></small>
    ${P==="no"?btn("clear","重新填写"):""}`,"小禾");
}
function modeLabel(){
  const b=document.querySelector('.go [data-a=talk]');
  if(!b)return;
  b.textContent=(mode==="hold"?"核对预锁金额":mode==="compare"?(edition===15?"寻找顺路同学":"让豚豚去谈"):"发起委托")+"　↗";
  $("policy").textContent=(mode==="hold"?"先看预算，确认后才冻结。":mode==="compare"?"只询价，选定后再邀请本人。":"双方确认后才冻结积分。")+"需求由通义千问处理，请使用虚构资料。";
}
function opening(){
 const active=(S.campus||[]).filter(x=>x.free&&x.willing);
 const profile=S.profile;
 const settings=btn("prefs","编辑偏好");
 const stats=`<div class="metric">${active.length}<span> 位同学有空且愿意</span></div>`+
 places.map(k=>detailRow(k,active.filter(x=>x.shop===k).length+" 人")).join("");
 const queue=()=>inkCard("午间顺路池",stats+'<small>虚拟同学的当前状态，发单后再核对路线与时间。</small>'+row(edition===15?btn("scene","调整接单条件"):btn("helpNow","我能顺路帮忙") + btn("pool","邀请同学报路线")),"12:00");
 const fallback=()=>inkCard("委托记录", (S.past||[]).slice(0,3).map(o=>detailRow(e(o.dish),phase[o.phase])).join("")||"<p>还没有已归档的委托。</p>");
 if (writing || O.question || S.direct || P==="no") return [draft(),edition===16?fallback():queue()];
 switch(edition){
 case 11: return [draft(),queue()];
 case 12: return [
   inkCard("隐私档位",'<div class="metric">'+e(M.privacy)+'</div><div class="modes">'+presets.map((t,i)=>btn("privacy"+i,t,t===M.privacy?"main":"")).join("")+'</div><p>'+({严格:"匹配时只展示公共片区，始终不提供楼层。",常规:"匹配时只展示片区，成交后按约定提供楼层。",熟人:"只匹配模拟好友，仍需本人同意才可成交。"}[M.privacy])+'</p><small>手机号、门牌和课表始终保密。切换档位会保存到当前会话。</small>'+row(primary("permissions","设置联络权限")+"<button id='incoming'>模拟来信</button>"),"当前生效"),
   inkCard("授权记录",detailRow("待处理请求",S.requests?.filter(r=>r.status==="pending").length||0)+detailRow("已屏蔽同学",S.blocks.length)+
   (S.notices.length?S.notices.slice(-3).reverse().map(x=>'<p>'+e(x.answer)+'</p>').join(""):"<p>暂无来信。涉及花费、见面或位置的请求会在这里留下记录。</p>")+row(btn("composeHere","发起一笔委托 →")))];
 case 13:return [draft(),inkCard("可用积分",`<div class="metric">${money(S.balance)}</div>`+detailRow("单笔上限",S.limits.single+" 分")+detailRow("今日已用",money(S.limits.used)+" / "+S.limits.daily+" 分")+row(btn("prefs","调整限额")+btn("statement","账户分录"))+"<small>按预算冻结，凭小票退差。未买成退回，争议期间暂停放款。</small>","虚拟账户")];
 case 14:return [
  inkCard("我的信用",`<div class="metric">${profile.score}<span> / 100</span></div>`+score(profile)+breakdown(profile)+row(primary("risk","扫描异常与逐单复算 ↗")),"小禾"),
  inkCard("评分依据",["准时履约","低取消率","完成单量","响应速度","双盲评价"].map((s,i)=>detailRow(s,[45,25,10,10,10][i]+"%")).join("")+row(btn("composeHere","发起委托并互评 →"))+scoreNotice())];
 case 15:{
  const stops = [...new Set((S.campus||[]).map(x=>x.station))];
  const counts=stops.map(k=>detailRow(e(k),active.filter(a=>a.station===k).length+" 人")).join("");
  return [draft(),inkCard("可接单同学",stats+counts+"<small>按虚拟档案中的常去地点统计。食堂与驿站人数可能重叠，最终还要核对时间和路线。</small>"+row(primary("scene","查看与调整接单条件")+btn("helpNow","发布路线")),"午间")];
 }
 case 16:return [inkCard("我的豚豚",`<h3 class="tone">${roleStyles[M.tone]}型</h3><p>${voice("我会把你在意的小事，认真记好。","今天的故事，咱们从哪一段开聊？","条件、决定、结果。逐项可查。")}</p>`+detailRow("记得的口味",M.avoid)+detailRow("常去的食堂",M.shop)+row(primary("chat","和豚豚聊聊 ↗")+btn("prefs","切换性格"))),
 inkCard("我的日记", (S.past.length?S.past.slice(0,3).map(o=>detailRow(e(o.dish),phase[o.phase])).join(""):"<h3 class='tone'>还没有写下第一篇</h3><p>发起一次真实协商，日记会记下双方的提议、你的决定和最终结果。</p>")+row(primary("composeHere","开始一笔委托 →")+btn("diary","翻看日记")),"仅自己可见")];
 }
}

function conversation(){
 const rows=(O.wire||[]).map(w=>{
  const task=w.res?.result?.task, parts=task?.status?.message?.parts||[];
  const d=parts.find(x=>x.data)?.data;
  return `<section class="item"><b>${e(w.agent)} · ${e(d?.action||"Task")}</b>
    <p>${e(d?.say || parts.find(x=>x.text)?.text || task?.status?.state)}</p>
    <details><summary>SendMessage ↔ Task</summary><pre>${e(JSON.stringify({request:w.req,response:w.res},null,2))}</pre></details></section>`;
 }).join("");
 pop("双方原话 · A2A","<small>当前订单的代理协商记录。报价不代表本人已确认。</small>"+rows);
}
function renderTopic(){
 const intro=!P||P==="no";
 const home=tab==="home";
 const idle=home&&intro&&!H;
 const root=document.body;
 root.classList.toggle("idle",idle);
 root.classList.toggle("reading",!home);
 if(P && P!=="no")writing=false;
 const nav=document.querySelector("nav");
 nav.innerHTML=btn("home",["我的委托","授权中心","担保订单","信用概览","匹配订单","我的豚豚"][edition-11],home?"chosen":"")+
  (edition===16?btn("diary","日记本",tab==="diary"?"chosen":""):edition===11?btn("wire","A2A 记录",tab==="wire"?"chosen":""):"")+
  (!H?[btn("prefs","偏好设置"),btn("permissions","联络权限"),btn("statement","积分流水"),btn("risk","异常扫描"),btn("scene","接单条件"),btn("chat","聊一聊")][edition-11]:"");
 $("identity").innerHTML=tab==="home"?btn("account",S.profile.name+"　·　"+money(S.balance)):e(S.profile.name);
 const cover=$("cover"),tools=$("tools");
 if(home && !H)accountBody=accountBody.replace(/<button[^>]*data-a="risk"[^>]*>[^<]*<\/button>/g,"");
 cover.hidden=!idle;
 tools.hidden=idle||!home;
 const left=$("content"),right=$("aside");
 if(idle){
  cover.innerHTML=`<div><div class="over">T02–${edition}　 /　 ${topic.section}</div><h1>${topic.title}</h1><p>${topic.sub}</p></div>${drawing()}`;
  const [a,b]=opening();
  left.innerHTML=a;
  right.innerHTML=b;
  $("relay").hidden=true;
  if ($("ask")){
   const box=$("ask");
   box.oninput=()=>{$("counter").textContent=box.value.length+" / 140";pending=box.value};
   $("example").onclick=()=>{box.value=topic.hint||"帮我从一食堂带一份鸡腿饭，不辣，餐费最多18分，跑腿3分，30分钟内送到六栋楼下。";box.oninput();box.focus()};
   modeLabel();
  }
  if($("incoming"))$("incoming").onclick=()=>{access(1);modal.querySelector('[data-a="sandboxPing"]')?.click()};
 }else if(home){
  const due=!H&&O.wire?.length?'<button id="seeTalk">双方原话 ↗</button>':"";
  const change=document.querySelector('main [data-a="switch"]');
  const switcher=change?primary("switch",H?"回到求助人 →":"切到接单人 →"):"";
  const steps=["协商","确认","履约","交接","结算"];
  const step=["paid","void"].includes(P)?4:["near","delivered","dispute","arbitration"].includes(P)?3:["agreed","bought","substitute"].includes(P)?2:["offer","confirm"].includes(P)?1:0;
  tools.innerHTML='<div class="progress">'+steps.map((t,i)=>'<span class="'+(i===step?'now':'')+'">'+(i+1)+' '+t+'</span>').join("")+'</div>'+
   row(due+(!H&&edition===15?btn("scene","接单条件"):"")+(!H&&edition===12?btn("permissions","来信与授权"):"")+(!H&&edition===14?btn("risk","信用复核"):"")+
   (P==="paid"||edition===16?btn("diary","查看日记"):"")+switcher);
  if($("seeTalk"))$("seeTalk").onclick=conversation;
  right.querySelectorAll('.card:has(a[href="meal-cases.html"])').forEach(n=>n.remove());
  if(P==="compare")right.querySelectorAll(".card").forEach((n,i)=>{if(i>0)n.remove()});
  if(edition!==15)$("relay").querySelectorAll('[data-a="scene"]').forEach(n=>n.remove());
  if(edition===13)left.insertAdjacentHTML("afterbegin", '<div class="hold">'+detailRow("托管中",money(O.held||0))+detailRow("已退回",money(O.returned||0))+detailRow("已放款",money(O.paid||0))+'</div>');
  if(edition===16 && P==="paid"&&!H)left.insertAdjacentHTML("afterbegin",row(primary("diary","读本单日记 ↗")));
 }else{
  right.innerHTML="";
  left.querySelectorAll('a[href$=".html"]').forEach(n=>n.remove());
 }

}
document.addEventListener("change",ev=>{
 if(["quoteOnly","reserve"].includes(ev.target.id)){
  mode=$("reserve").checked?"hold":$("quoteOnly").checked?"compare":"request";
  modeLabel();
 }
});
document.addEventListener("click",ev=>{
 const node=ev.target.closest("[data-a]");
 if(!node||locked||!S)return;
 const a=node.dataset.a;
 if(a==="home")writing=false;
 if(a==="composeHere"||/^privacy[0-2]$/.test(a)){
  ev.stopImmediatePropagation();
  if(a==="composeHere"){writing=true;render();$("ask").focus()}
  else{
   preferences();
   $("privacy").value=presets[Number(a.at(-1))];
   modal.querySelector('[data-a="settings"]')?.click();
  }
 }
 if(["home","wire","diary"].includes(a))window.scrollTo(0,0);
});
