"use strict";
// Presentation layer only. Never initiates a model run, confirms a promise or edits a ledger.
const isShowing = location.protocol !== "file:" && !location.hash &&
  new URLSearchParams(location.search).get("show") === "1";
const stageExample = "我在图书馆赶小组汇报，能帮我带份鸡腿饭吗？一点辣都不要，别放香菜。能在12点20前送到图书馆东门吗？饭钱加跑腿一共最多20分，跑腿最多3分。没鸡腿饭的话番茄炒蛋盖饭也行。";
const stageArchive = '<a href="showcase.html" target="_blank" rel="noopener">看实测回放 ↗</a>';
if (isShowing) {
  document.body.classList.add("presenting");
  const entry = document.getElementById("startShow");
  entry.textContent = "普通版 ↗";
  entry.href = "meal.html";
  showOffline("正在连接在线协商服务…");
} else if (location.hash || location.protocol === "file:") {
  document.getElementById("startShow").hidden = true;
}
function showOffline(message = "暂时无法继续现场演示") {
  const block = document.getElementById("stage");
  block.hidden = false;
  block.innerHTML = '<div class="cue"><b>' + message + '</b>' + stageArchive + '<a href="meal.html?show=1">重新连接</a></div>';
}
function stageCue() {
  const hold = "当前冻结 " + money(O.held || 0);
  const to = (num, title, text, target="") => ({num,title,text,target});
  const other = (n,title,desc) => to(n,title,desc,"switch");
  if (tab !== "home") return to(tab==="diary"?5:2,tab==="diary"?"日记能不能对回原账？":"谁说了什么，有回执吗？",
    tab==="diary"?"对照最初的要求、实际买到的菜和结算。分享图隐藏位置和身份。":"逐条展开 SendMessage 和 Task。模型的推荐不代表已获授权。","home");
  if (!P) return O.question ? to(1,"还有条件没说清",O.question,"redo") :
    to(1,"让两只豚豚替同学谈一单午饭","示例可以改。先比价看双方怎么谈，再选一人。只用虚构资料和积分。","talk");
  if (P==="preview") return to(1,"先核对预锁额度","你选择了先预锁，只有本人确认才扣减可用余额。","fund");
  if (P==="talk") return to(2,"哪几个人真的顺路？","每轮最多问 3 位。看中栏的候选、排除理由和协议消息。"+hold+"。");
  if (P==="compare") return to(2,"报价还不算接单", "收到 "+(O.options?.length||0)+" 份可选提议，"+hold+"。先看中栏的 A2A 报文，再选一位。","pickOne");
  if (P==="offer") return H ? to(3,"接单人愿意跑这一趟吗？","此刻能看见「"+(S.address||"仅片区")+"」。先核对费用和时间，接受后仍要等求助人确认。","yes") :
    other(3,"请接单人本人决定",hold+"。单机切换身份后再点接受。留意邀请倒计时。");
  if (P==="confirm") return H ? other(3,"接单人已点头，先别出发","等求助人核对同一份约定。"+hold+"。") :
    to(3,"这一刻，才由小禾拍板","核对费用上限、交接方式和分阶段位置授权。"+hold+"，成交保留 "+money((T.budget+Q.fee)*100)+"。","agree");
  if (P==="replace") return H ? other(4,"换新菜要再请示","未获同意前不能买。") : to(4,"超出原授权，必须再问","看清新菜、价格和原预算，也可以选择退款。","substitute");
  if (P==="agreed") {
    if (!H) return other(4,"两人同意，积分进入担保",hold+"。接单方还没有收到积分，下一步核对实际交付。");
    if (isParcel()) return to(4,"取件不用垫付餐费","只演示普通小包裹，不填取件码。","collect");
    return canUseBackup() ? to(4,"试一下，原菜卖完了怎么办？","按约换成「"+T.backup+"」可直接填模拟小票。换其他菜必须先问。","useBackup") :
      to(4,"只买约定内的菜","按小票实付退差，若要购买未授权的新菜须重新请示。","bill");
  }
  if (P==="bought" || P==="near") {
    if (!H) return other(4,"看交接进度",hold+"。接单方报告快到后才能看到具体交接点。");
    return P==="bought" ? to(4,isParcel()?"取件完成，准备交接":"小票已登记，核对退差",hold+"。当前可见「"+(S.address||"未披露")+"」，报告快到后再看。","near") :
      to(4,"快到了，交接点才开放","接单人看到「"+S.address+"」。按约定留模拟送达凭证。","photo");
  }
  if (P==="delivered") return H ? other(4,"送达了，仍在担保中",hold+"。由求助人核对凭证，未找到可暂停放款。") :
    to(4,"找到饭或包裹了吗？",hold+"。核对后签收，找不到就先暂停，别急着放款。","receive");
  if (P==="issue" || P==="arbitration") return to(4,"争议中，放款暂停",hold+"。先核对事实，再协商退款或交给裁决人。");
  if (P==="paid") {
    const totals="实付 "+money(O.paid)+"，退回 "+money(O.returned)+"。";
    if (O.revealed) return H ? other(5,"互评已揭晓",totals+"回到小禾核对信用、日记和账本。") :
      to(5,"把结果交还给主人",totals+(O.quarantine?"本单已隔离，互评不加分。可从信用扫描查原因。":"可核对信用异常，再打开日记和匿名分享图。"),"diary");
    return O.stars?.[S.role] ? other(5,"评价已经封存",totals+"双方都评完或超时才揭晓，单方评分不计星。") :
      to(5,"结算完成，给一次真实评价",totals+"先单方评价，再换身份看双盲结果。","star");
  }
  return to(2,P==="no"?"没谈成也要说清原因":"订单已结束", (O.question || O.log?.at(-1)?.text || "查阅本单记录")+"　"+hold+"。");
}
function drawStage() {
  document.querySelectorAll(".showTarget").forEach(el=>el.classList.remove("showTarget"));
  const panel=$("stage");
  panel.hidden=!!S.waiting;
  if (panel.hidden) return;
  const cue=stageCue();
  const buttons=[...document.querySelectorAll("main [data-a],nav [data-a]")];
  const target=cue.target && buttons.find(n=>(["star","pickOne"].includes(cue.target)? n.dataset.a.startsWith(cue.target):n.dataset.a===cue.target) && n.getClientRects().length);
  const jump=target?(cue.target==="switch"?btn("switch",H?"回到小禾 →":"扮演"+S.other.name+" →"):
    ["home","diary"].includes(cue.target)?btn(cue.target,cue.target==="home"?"返回互助单":"看日记与账本"):
    '<button id="locateStep">定位'+({star:"评分",pickOne:"报价",talk:"发单",yes:"接单",agree:"确认",useBackup:"备选菜",receive:"签收"}[cue.target]||"操作")+' ↓</button>'):"";
  const chips=["说需求","看协商","人拍板","验交付","查结果"].map((v,i)=>
    `<span ${i+1===cue.num?'aria-current="step"':""}>${i+1}　${v}</span>`).join("");
  panel.innerHTML=`<div class="steps"><strong>现场演示</strong>${chips}${stageArchive}</div>
  <div class="cue"><div><h2>${e(cue.title)}</h2><p>${e(cue.text)}</p></div><div class="cueButtons">${!H && tab==="home" && O.wire?.length ? '<button id="seeTalk">双方原话</button>':""}${jump}</div></div>`;
  if (target) {
    target.classList.add("showTarget");
    if ($("locateStep")) $("locateStep").onclick=()=>{
      target.scrollIntoView({block:"center"}); target.focus({preventScroll:true});
    };
  }
  if ($("seeTalk")) $("seeTalk").onclick=()=>{
    const rows=O.wire.map(w=>{
      const task=w.res?.result?.task, parts=task?.status?.message?.parts||[];
      const d=parts.find(x=>x.data)?.data;
      return `<div class="item"><b>${e(w.agent)} · ${e(d?.action||"Task")}</b><p>${e(d?.say || parts.find(x=>x.text)?.text || task?.status?.state)}</p>
      <details><summary>SendMessage ↔ Task</summary><pre>${e(JSON.stringify({request:w.req,response:w.res},null,2))}</pre></details></div>`;
    }).join("");
    pop("本单 A2A 协商",'<small>按会话核对双方的原话。报价或推荐仍需本人确认，倒计时继续。</small>'+rows);
  };
  const ask=$("ask");
  if (ask && !P && !O.question) {
    const alt=$("aside").querySelector(".card:has([data-a='routeForm'])");
    if (alt) alt.outerHTML=card('<h3>如果鸡腿饭卖完了呢？</h3><p>先看可否按约换菜，再试临时改菜。哪一步应该把决定权交还给主人？</p><div class="tint"><b>现场改题</b><p>把最后一句改成「卖完就算了」，观察授权卡上的备选是否消失。</p></div><small>单机轮流扮演双方。进入后请留意邀请倒计时。</small>');
  }
  if (ask && !P && !O.question && !ask.value && !pending) {
    ask.value=stageExample;
    ask.rows=5;
    $("quoteOnly").checked=true;
  }
}

