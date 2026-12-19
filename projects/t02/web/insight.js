"use strict";
// Read-only visuals derive from current authenticated responses. No control mutates the ledger.
function lane(label, value, max, suffix=""){
 const width=Math.max(0,Math.min(100,100*value/Math.max(1,max)));
 return `<div class="lane"><span>${e(label)}</span><i><em style="width:${width}%"></em></i><b>${e(value)}${suffix}</b></div>`;
}
function trail(labels){
 return '<ol class="trail">'+labels.map((x,i)=>`<li><span>0${i+1}</span><div><b>${e(x[0])}</b><small>${e(x[1])}</small></div></li>`).join("")+'</ol>';
}
function pot(funds){
 const sum=funds.reduce((a,b)=>a+b,0);
 return `<div class="pot"><div class="potTitle"><b>资金去向</b><span>${sum?"合计 "+money(sum):"尚未冻结"}</span></div>
 <div class="stackBar">${funds.map(v=>`<i style="width:${100*v/(sum||1)}%"></i>`).join("")}</div>
 <div class="legend">${funds.map((v,i)=>`<div><small>${["托管中","退回","放款"][i]}</small><b>${money(v)}</b></div>`).join("")}</div></div>`;
}
function funnel(sample){
 if(!sample)return "";
 const {total,eligible,fresh,sent,cuts}=sample;
 return `<div class="screening"><b>这轮怎么选</b>${lane("纳入筛选",total,total," 人")}${lane("符合条件",eligible,total," 人")}${lane("还未询问",fresh,total," 人")}${lane("本轮询价",sent,total," 人")}
 <small>${Object.entries(cuts).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([k,v])=>e(k)+" "+v+" 人").join("　")||"本轮无人被排除"}</small></div>`;
}
function auditLabel(x,old){
 if(!old&&x.rev>1)return "当时的状态";
 if(x.phase!==old?.phase && x.phase)return phase[x.phase]||x.phase;
 if(x.approval && old?.approval!==x.approval)return {denied:"主人已拒绝",approved:"授权已复核",pending:"敏感动作已挂起"}[x.approval]||"请求已更新";
 if(x.received>(old?.received||0))return "来信已过滤";
 if(x.blocks!==(old?.blocks||0))return "屏蔽名单更新";
 if(x.mail!==(old?.mail||0))return x.mail?"开启限时来信":"已关闭来信";
 if(x.contacts!==(old?.contacts||0))return "联络权限已保存";
 if(x.privacy!==old?.privacy)return "隐私档位 · "+x.privacy;
 if(x.public&&!old?.public)return "互评已揭晓";
 if(x.reviews>(old?.reviews||0))return "收到独立评价";
 if(x.tone!==old?.tone)return "口吻 · "+x.tone;
 if(x.rounds.length!==old?.rounds.length)return "已更新候选范围";
 return "已保存";
}
function checkpoint(x,old){
 const stats={
  12:x.privacy+" · 来信 "+x.received+" · 屏蔽 "+x.blocks,
  13:"担保 "+money(x.funds[0])+" · 退回 "+money(x.funds[1])+" · 放款 "+money(x.funds[2]),
  14:"履约记录 "+x.completed+" · 评价 "+x.reviews+" 份 · "+(x.public?"已揭晓":"未公开"),
  15:"每轮询问 "+(x.rounds.join(" / ")||0)+" 人 · 协商往返 "+x.exchanges+" 次",
  16:"履约事件 "+x.events+" · 协商往返 "+x.exchanges+" 次 · 放款 "+money(x.funds[2])
 };
 return `<div class="checkpoint"><time>${new Date(x.at*1000).toLocaleTimeString("zh-CN",{hour12:false})}</time><div><b>${e(auditLabel(x,old))}</b><small>${e(stats[edition])}</small></div><span>v${x.rev}</span></div>`;
}
async function activity(){
 const {current:x,changes:list}=await api("activity");
 const summary=edition===13?pot(x.funds):edition===15?funnel(x.screened.at(-1)):"";
 const rows=list.map((r,i)=>checkpoint(r,list[i-1])).reverse();
 pop("后台记录",`<div class="auditView"><div class="potTitle"><b>SQLite　/　当前会话</b><span>版本 ${x.rev}</span></div>
 <small>仅自己可见 · 每次打开重新查询。最多保留最近 60 次变更。</small>
 ${summary}<div class="auditStats">${(edition===12?[["收到来信",x.received],["屏蔽人数",x.blocks],["余额",money(x.balance)]]:edition===14?[["本次履约",x.completed],["本单互评",x.reviews+" 份"],["状态",x.public?"已揭晓":"未公开"]]:[["协商往返",x.exchanges],["履约事件",x.events],["当前余额",money(x.balance)]]).map(([k,v])=>`<div><small>${k}</small><b>${e(v)}</b></div>`).join("")}</div>
 ${rows.join("")||"<p>还没有变化。保存设置或发起一笔委托后可回到这里查看。</p>"}
 <details><summary>查看本次查询返回的字段</summary><pre>${e(JSON.stringify(x,null,2))}</pre></details></div>`);
 modal.scrollTop=0;
}
function notes12(){
 const cards=(S.notices||[]).slice(-2).reverse().map(n=>`<div class="letter"><b>${e(names[n.peer])}</b> · ${e(n.answer)}</div>`).join("");
 const gate=freshGates().length?primary("openGate","处理待审批请求"):"";
 const revoke=S.mailboxUntil>S.now?btn("closeMail","关闭来信链接"):"";
 return inkCard("来信与授权",cards||"<p>把限时链接发给同学。对方只能提问，看不到你的个人档案。</p>",
   S.blocks.length+" 人已屏蔽").replace("</article>",row(gate+primary("chooseMail","邀请同学来信 ↗")+revoke)+row(btn("permissions","设置联络权限")+btn("composeHere","发起委托"))+"</article>");
}
function letterEntry(key){
 history.replaceState(null,"",location.pathname);
 token=null;
 document.querySelector("nav").hidden=true;
 document.querySelector("footer").hidden=true;
 $("identity").textContent="受邀发信人";
 $("content").innerHTML=inkCard("给豚豚写一封信",`<p>仅可提问。请勿填写真实个人信息。</p><textarea id="incomingText" maxlength="130" rows="4" aria-label="来信内容" placeholder="想问些什么？"></textarea><button id="sendLetter" class="main">发送给豚豚 ↗</button><div id="letterReply" aria-live="polite"></div>`,"仅限本次邀请");
 $("aside").innerHTML=inkCard("发信范围",trail([["交给豚豚","站内传递，隐藏双方联系方式。"],["按对方授权回复","不能查看档案或替对方做决定。"],["链接有时限","十分钟后、对方关闭或发单即失效。"]]));
 document.body.classList.add("idle");
 $("sendLetter").onclick=async()=>{
  const send=$("sendLetter"),response=$("letterReply");
  send.disabled=true;response.textContent="正在发送…";
  try{
   const {answer}=await api("deliverLetter",{text:$("incomingText").value},key);
   response.textContent=answer;$("incomingText").value="";
  }catch(err){response.textContent=err.message}finally{send.disabled=false}
 };
}
async function insightAction(a){
 if(a==="activity")return activity();
 if(a==="chooseMail"){
  pop("邀请同学来信",opt("mailPeer","为发信人选择席位",names.slice(1),names[1])+"<p>仅可向你发信，一次只保留一个链接。有效期十分钟，生成新链接后旧链接失效。</p>"+primary("openMail","生成限时链接"));return;
 }
 if(a==="openMail"||a==="closeMail"){
  const v=await api(a,a==="openMail"?{peer:$("mailPeer").selectedIndex+1}:{});
  const key=v.contactKey;delete v.contactKey;modal.close();sync(v);
  if(key)pop("把链接交给同学",`<input id="guestLink" readonly value="${e(location.origin+location.pathname+"#letter="+key)}">${row(primary("copy","复制链接"))}<small>请私下分享。对方只能发信，不能查看授权和订单。</small>`);
 }
}
function scanGraph(scan){
 const types=[...new Set(scan.flags.map(f=>f.label))];
 const groups=types.map(t=>[t,new Set(scan.flags.filter(f=>f.label===t).flatMap(f=>f.ids)).size]);
 const highest=Math.max(1,...groups.map(x=>x[1]));
 return '<div id="scanGraph"><small>按涉及订单数筛选 · 一单可能命中多类</small>'+groups.map(([t,n])=>`<button type="button" aria-pressed="false" data-filter="${e(t)}">${lane(t,n,highest," 单")}</button>`).join("")+"</div>";
}
function insightView(){
 if(H||edition===11)return;
 document.querySelector("nav").insertAdjacentHTML("beforeend",btn("activity","后台记录"));
 if(tab==="home" && P==="void" && O.ask){
  $("content").insertAdjacentHTML("afterbegin",'<div class="pathline"><small>本单已结束 · 当前托管 '+money(O.held||0)+' · 累计退回 '+money(O.returned||0)+'</small>'+btn("restartDraft","用原话重新填写")+'</div>');
 }
 if(edition===15&&O.screenings?.length&&tab==="home"){
  const target=P==="no"?$("aside"):$("relay");
  target.insertAdjacentHTML("afterbegin",card(funnel(O.screenings.at(-1))));
 }
 if(edition===16&&P&&tab==="home"){
  const t=(S.changes||[]).filter((x,i,a)=>x.order===O.id&&x.phase&&x.phase!==a[i-1]?.phase);
  if(t.length)$("content").insertAdjacentHTML("afterbegin",`<div class="pathline"><small>决定足迹</small>${t.slice(-5).map(x=>`<span>${e(phase[x.phase]?.split(" · ")[0])}</span>`).join("")}</div>`);
 }
}
document.addEventListener("click",ev=>{
 const t=ev.target.closest("[data-filter]");if(!t)return;
 const active=t.getAttribute("aria-pressed")==="true";
 document.querySelectorAll("#scanGraph button").forEach(n=>n.setAttribute("aria-pressed",String(n===t&&!active)));
 document.querySelectorAll("[data-risk-type]").forEach(n=>n.hidden=!active&&n.dataset.riskType!==t.dataset.filter);
});