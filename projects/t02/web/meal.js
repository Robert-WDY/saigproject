"use strict";
const $ = (x) => document.getElementById(x),
  e = (x) =>
    String(x ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
const modal = $("modal"),
  money = (n) => Number((n / 100).toFixed(2)) + " 分",
  btn = (a, l, c = "") => `<button class="${c}" data-a="${a}">${e(l)}</button>`,
  primary = (a, l) => btn(a, l, "main");
const roleStyles = { 温柔: "软萌操心", 活泼: "社牛话痨", 直爽: "高冷精算" };
const opt = (id, name, list, value) =>
  `<label>${name}<select id="${id}">${list.map((x) => `<option value="${e(x)}" ${x == value ? "selected" : ""}>${e(roleStyles[x] ? x + " · " + roleStyles[x] : x)}</option>`).join("")}</select></label>`;
const input = (id, name, x, type = "text") =>
  `<label>${name}<input id="${id}" type="${type}" value="${e(x)}"></label>`;
const sideCard = (cls, x) => `<div class="card ${cls}">${x}</div>`;
const card = (x) => `<div class="card">${x}</div>`,
  row = (x) => `<div class="row">${x}</div>`,
  line = (a, b) => `<div class="line">${a}${b}</div>`;
const storage = window.topic ? "t02-topic-" + window.topic.id : isShowing ? "t02-food-stage-v1" : "t02-food-v2",
  val = (id) => $(id).value.trim(),
  num = (id) => Number(val(id)),
  active = (p) => p && !["no", "paid", "void"].includes(p);
const places = ["一食堂", "二食堂", "三食堂"],
  modes = ["放取餐架", "当面交", "楼下自取", "公共点自取"],
  tones = ["温柔", "活泼", "直爽"],
  presets = ["严格", "常规", "熟人"],
  points = ["蓝色取餐架", "门厅前台", "门外长椅"];
let S,
  O,
  M,
  P,
  T,
  Q,
  H,
  tab = "home",
  token = sessionStorage.getItem(storage),
  locked = false,
  off = 0,
  pending = "",
  timer,
  proof = "",
  chatStyle = "",
  chatHistory = {},
  polling = false,
  poolInvite = "",
  advisor = "";
const names = [
  "小禾",
  "橘子",
  "阿栗",
  "小竹",
  "小满",
  "小林",
  "叶子",
  "南瓜",
  "云朵",
  "星子",
  "汤圆",
  "阿柏",
  "阿岚",
  "小橙",
  "海盐",
  "安安",
  "竹青",
  "元宝",
  "青柠",
  "朵朵",
  "麦子",
  "果果",
];
const phase = {
  preview: "先核对预锁额度",
  arbitration: "争议冻结 · 等待人工裁决",
  talk: "豚豚正在商量",
  compare: "只询价 · 未通知本人",
  offer: "等接单人点头",
  confirm: "等小禾拍板",
  agreed: "已约好 · 等待购买",
  replace: "菜卖完了，等你决定",
  bought: "已买到",
  near: "快到了",
  delivered: "已送达 · 等待签收",
  paid: "已结算",
  issue: "放款已暂停",
  no: "还没有成交",
  void: "本单已结束",
};
function tip(msg) {
  if ($("feedback") && !modal.open) $("feedback").textContent = msg;
  clearTimeout(timer);
  if (modal.open) {
    $("err").textContent = msg;
    return;
  }
  const n = $("notice");
  n.textContent = msg;
  n.hidden = false;
  timer = setTimeout(() => (n.hidden = true), 4600);
}
async function api(op, b = {}, t = token) {
  const r = await fetch(window.topic ? "/t02/api/meal" : "api/meal", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(window.topic ? {"X-T02-Topic": String(window.topic.id)} : {}), ...(t ? { Authorization: "Bearer " + t } : {}) },
    body: JSON.stringify({ op, rev: S?.rev, ...b }),
  }).catch((err)=>{
    if(!isShowing && !window.topic) throw err;
    throw Error("连接中断，请核对最新状态，暂勿重复操作。");
  });
  const v = await r.json().catch(() => ({ error: "暂时连不上服务。" }));
  if (!r.ok) {
    if (r.status === 401 && op !== "deliverLetter" && !advisor && !seat) {
      sessionStorage.removeItem(storage);
      token = null;
      stop(v.error);
    }
    throw Error(v.error || "服务繁忙，请稍后再试。");
  }
  if (v.token) {
    token = v.token;
    sessionStorage.setItem(storage, token);
  }
  return v;
}
function stop(text) {
  token = null;
  modal.close();
  $("content").innerHTML = card(`<h2>${e(text)}</h2>` + btn("fresh", "开启独立体验"));
  if (isShowing) showOffline();
  if (window.topic) topicOffline();
  $("aside").innerHTML = "";
  $("identity").textContent = "已退出";
  S = null;
  layOutRoom();
}
function sync(v) {
  off = v.now - Date.now() / 1000;
  if (v.same) {
    if (v.stream && O && v.stream.length !== (O.stream || []).length) {
      O.stream = v.stream;
      if ($("liveFeed")) $("liveFeed").innerHTML = liveLog();
    }
    return;
  }
  if (v.waiting) tab = "home";
  if (v.order?.solo && v.order?.phase === "offer" && v.role === "helper" && P === "talk")
    window.scrollTo(0, 0);
  if (v.ended) {
    sessionStorage.removeItem(storage);
    stop("邀约已结束，不用出发，不影响信用。");
    return;
  }
  if (v.waiting && !v.claimed && S?.ticket && !v.ticket) {
    v.ticket = S.ticket;
    v.qr = S.qr;
  }
  S = v;
  O = v.order;
  M = v.settings;
  T = O.terms;
  P = O.phase;
  Q = O.quote;
  H = v.role === "helper";
  render();
  showGate();
}
async function refresh() {
  if (!token || locked || polling || !S) return;
  polling = true;
  const before = S;
  try {
    let v = await api("state");
    if (before === S && !locked) {
      if (!v.same && modal.open && !($("privateCard") && v.order?.phase === "arbitration")) {
        modal.close();
        tip("进度已更新，请核对最新状态。");
      }
      sync(v);
    }
  } catch (ex) {
    if (token) tip(ex.message);
  } finally {
    polling = false;
  }
}
function pop(title, html) {
  modal.innerHTML =
    line(`<h2>${title}</h2>`, btn("close", "关闭", "flat")) + html + '<div id="err" role="alert"></div>';
  modal.showModal();
}
function clock() {
  const remaining = $("routeWait");
  if (remaining && S?.waiting)
    remaining.textContent =
      "还可等候约 " + Math.max(0, Math.ceil((S.ride.until - off - Date.now() / 1000) / 60)) + " 分钟";
  let n = $("clock");
  if (!n) return;
  const now = off + Date.now() / 1000;
  const onWay = ["bought", "near"].includes(P) && O.deadline;
  const expected = onWay && O.deadline > now;
  const stage = onWay
    ? expected
      ? "距约定送达"
      : "已超时，转协商还剩"
    : {
        preview: "确认预锁",
        talk: "本轮协商",
        compare: "选单剩余",
        offer: "接单剩余",
        confirm: "确认约定",
        agreed: isParcel() ? "取件剩余" : "购买剩余",
        replace: "换菜确认",
        delivered: "距自动放款",
        issue: "距转人工",
        paid: "互评剩余",
      }[P] || "剩余";
  if ($("clockStage") && $("clockStage").textContent !== stage) $("clockStage").textContent = stage;
  let t = Math.max(0, Math.ceil((expected ? O.deadline : O.due) - now));
  n.textContent = Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
}
function compose() {
  const q = O.question;
  return `<div class="card flush"><div class="hero"><img src="${window.topic ? '../mark.svg' : 'fin.svg'}" alt=""><small>小禾的豚豚　/　${roleStyles[M.tone]}型</small><h1>${M.tone == "活泼" ? "午饭想吃点啥？" : M.tone == "直爽" ? "吃什么？我来问。" : "今天想吃什么？"}</h1><p>带饭、取快递都可以。<br>先问顺路的人，确认后才锁积分。</p></div><div class="pad">
 ${P === "no" ? `<div class="note">${e(O.log.at(-1).text)}</div>` : ""}
 ${S.direct ? '<div class="tint">你已加入同学的路线。只询问这位接单人，请写明送到' + e(S.routeSite || M.building + "栋楼下") + "。</div>" : ""}
 <textarea id="ask" rows="3" maxlength="140" placeholder="${q ? "补充刚才的需求" : "比如：帮我带碗牛肉面，别放香菜，卖完换番茄鸡蛋面。"}" aria-label="一句话带饭或取件">${e(pending || (q ? "" : O.ask || ""))}</textarea>
 ${line(btn("prefs", `${M.shop} · ${M.building} 栋 · ${M.avoid}　修改`, "flat"), primary(q ? "redo" : "talk", q ? "补充后再问" : "让豚豚去谈 ↗"))}
 <small>餐费上限 ${M.budget} 分，跑腿最多 ${M.tip} 分，${M.minutes} 分钟内到。${M.dish ? "记得你上次点了" + e(M.dish) + "。" : ""}</small>
 <small>也可写「取个快递，送到 6 栋楼下」。只演练 1–3 件轻小包裹，不用取件码，只付跑腿费。</small>
 <label class="reserve"><input id="quoteOnly" type="checkbox"> 只比价 · 选定后才请一位同学接单</label>
 <label class="reserve"><input id="reserve" type="checkbox"> 先预锁再发单 · 可选，无人接单自动全退</label>
 <small>公共地点可直接写在需求里，例如三教一楼大厅、图书馆东门。总预算可以写「饭钱加跑腿最多 18 分」。</small><div id="feedback" role="alert"></div>
 <div class="note">仅限虚构信息。点击后，需求和偏好由 Qwen 处理。对方只收到任务、要求、配送条件与片区。请勿输入真实住址、电话或支付资料。</div>
 ${P == "no" ? btn("clear", "重新写一单") : ""}
 ${!S.direct ? `<small>本房间有 ${S.poolCount || 0} 条同学发布的路线，优先匹配。可写「两份鸡腿饭加一瓶500ml可乐」，同食堂整单购买。</small>` : ""}
 </div></div>`;
}
function score(a) {
  return `<b>${a.name} · 互助信用 ${a.score}</b><small>完成 ${a.orders} 单　履约 ${a.fulfilled == null ? "暂无" : a.fulfilled + "%"}　准时 ${a.ontime === null ? "暂无" : a.ontime + "%"}　取消 ${a.cancel}%</small><small>平均响应 ${a.response === null ? "暂无" : a.response + " 秒"}　双盲评价 ${a.stars ?? "暂无"} ${a.cool > S.now ? " · 冷静期中" : ""}</small>`;
}
function log(o) {
  return (o.log || [])
    .slice()
    .reverse()
    .map(
      (x) =>
        `<div class="item"><small>${new Date(x.at * 1000).toLocaleTimeString("zh-CN", { hour12: false })}</small>${e(x.text)}</div>`,
    )
    .join("");
}
function timeline() {
  if (H && !O.log.length) return "";
  return card(line("<h3>豚豚刚才做了什么</h3>", !H ? btn("wire", "查看 A2A", "flat") : "") + log(O));
}
function roleTools(side = false) {
  if (!H && !side) return "";
  if (!Q || P == "no" || !S.other) return "";
  if (H) return O.guestMode || S.simulated ? btn("switch", "回到小禾") : "";
  if (O.linked) return "<small>接单人已在另一台设备接管，请等待对方操作。</small>";
  return row(
    primary("switch", "扮演" + S.other.name) +
      (!O.solo && !["arbitration", "void"].includes(P) ? btn("ticket", "邀请对方扫码") : ""),
  );
}
function clockLabel(m) {
  return String(12 + Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
}
function agreedTime() {
  if (!T) return "";
  return T.notBefore
    ? `交接时段 ${clockLabel(T.notBefore)}–${clockLabel(T.minutes)}，不能提前`
    : `最晚 ${clockLabel(T.minutes)}`;
}
function fitInfo(fit) {
  if (!fit || (!fit.range && fit.detour === undefined)) return "";
  if (fit.range) return "顺路筛选通过 · 预计绕路 " + e(fit.range);
  return (
    (fit.same ? "同楼 · " : "") +
    (fit.frequent ? (isParcel() ? "常去这个驿站 · " : "常去这家食堂 · ") : "") +
    "预计绕路 " +
    fit.detour +
    " 分钟"
  );
}
function terms() {
  if (!T) return "";
  if (O.bill && O.item && Q) {
    const original = O.initialQuote || Q;
    const finished = P === "paid" || P === "void";
    const total = O.cost + Q.fee * 100;
    return `<section class="tint receiptInfo">
    <small>${O.item !== T.dish ? "已按约换菜" : "实际买到"} · ${e(T.shop)}</small>
    <h2>${e(O.item)}</h2>
    <div><b>小票实付 ${money(O.cost)}</b>　跑腿 ${Q.fee} 分</div>
    <p>${finished ? "接单人实收 " + money(O.paid) + " · 累计返还 " + money(O.returned) : "合计 " + money(total) + (O.returned ? " · 已退差 " + money(O.returned) : "")}</p>
    <p>${e(T.avoid)} · ${e(T.mode)}<br>${e(S.address)} · ${agreedTime()}</p>
    ${finished ? "" : "<small>只发站内消息，不打电话。请留意本页。</small>"}
    <details><summary>查看原约定与预估</summary>
      <p>原菜 ${e(T.dish)}<br>成交时拟购 ${e(original.item)} · 预估餐费 ${original.cost} 分<br>餐费上限 ${T.budget} 分 · 跑腿 ${Q.fee} 分</p>
    </details></section>`;
  }
  const permission = O.permission || M;
  let privacy =
    !H && T.public
      ? "成交后给公共地标，快到时才给具体交接点，不提供宿舍信息"
      : !H && (T.mode == "楼下自取" || T.downstairs)
        ? "只给楼栋，快到时给" + e(T.pointOverride || permission.point) + "，不用上楼"
        : !H
          ? permission.privacy === "严格"
            ? "接单后只给楼栋，到达时给公共交接点"
            : `接单后给 ${T.building} 栋 ${permission.floor} 层，快到时给${permission.point}`
          : "";
  return `<div class="tint"><h2>${e(Q?.item || T.dish)}</h2>
 ${isParcel() ? `${e(T.shop)} · ${e(T.dish)}<br>模拟取件 · 不垫资、不用取件码` : `${e(T.shop)} · ${e(T.avoid)}<br>原菜 ${e(T.dish)}　缺货${T.backup == "不替换" ? "不换菜" : "可换 " + e(T.backup)}`}<br>
 ${e(S.address)} · ${e(T.mode)} · ${Q ? Q.eta + " 分钟送到" : T.minutes + " 分钟内"} · ${agreedTime()}
 ${T.notBefore ? "<small>从双方成交起计时。可在时段开始前 3 分钟报告快到，不能提前交付。</small>" : ""}
 ${T.requestedMinutes ? "<small>你要求 " + clockLabel(T.requestedMinutes) + " 前到，本次只找 13:30 前能到的同学。</small>" : ""}
 <small>快到、送达时只发站内消息，不打电话。请留意本页。</small>
 ${Q ? `<div class="item">${isParcel() ? "只收" : `预计餐费 ${Q.cost} 分　`}跑腿 ${Q.fee} 分</div>` : ""}
 ${H ? `<small>${fitInfo(O.fit)}${O.fit?.upstairs === undefined ? "" : O.fit.upstairs ? " · 需到公共楼层" : " · 不用上楼"}${T.budget ? " · 餐费最多 " + T.budget + " 分" : ""}</small>` : `<small>${isParcel() ? "" : `餐费上限 ${T.budget} 分 + `}${Q ? (O.agreed ? "议定跑腿 " : "提议跑腿 ") + Q.fee : "跑腿上限 " + T.tip} 分 = 最多 ${T.budget + (Q?.fee ?? T.tip)} 分<br>${e(privacy)}</small>`}</div>`;
}
const handoffSpots = [
  "取餐架上层",
  "取餐架中层",
  "取餐架下层",
  "面对约定入口的左侧",
  "面对约定入口的右侧",
  "约定处的长椅旁",
  "约定处的前台",
  "约定入口外的台阶边",
  "约定入口的门内侧",
  "约定入口的门外侧",
  "约定点内的长椅下方",
];
const clarifications = {
  inside: "是在入口外的台阶边、门外，还是门里？",
  side: "面对入口，是左侧还是右侧？",
  shelf: "在取餐架的哪一层？",
  nearby: "是靠近前台、长椅，还是入口？",
};
function followChoices() {
  return Object.entries(clarifications).filter(([key, q]) => !O.checks?.some((x) => x.question === q));
}
function orderedSpots() {
  const focus =
    O.query === clarifications.inside
      ? /入口外的台阶边|入口的门[内外]侧/
      : O.query === clarifications.side
        ? /入口的[左右]侧/
        : O.query === clarifications.shelf
          ? /取餐架/
          : O.query === clarifications.nearby
            ? /长椅|前台/
            : T.mode === "公共点自取"
              ? /入口/
              : null;
  return focus
    ? [...handoffSpots.filter((x) => focus.test(x)), ...handoffSpots.filter((x) => !focus.test(x))]
    : handoffSpots;
}
function finding() {
  if (!O.locating || O.by) return "";
  const past = (O.checks || [])
    .map((x) => `<div class="item"><small>${e(x.question)}</small><b>${e(x.answer)}</b></div>`)
    .join("");
  if (H) {
    if (O.hintAt || S.blocked) return past + "<p>放款已暂停，等对方核对。不会自动放款。</p>";
    const choices =
      T.mode == "当面交"
        ? ["已当面交给对方", "尚未完成当面交接"]
        : orderedSpots().concat("暂时不能确定，请先别放款");
    return (
      past +
      `<p class="note">${e(O.query || "对方还没找到，请核对原交接位置。")}</p><small>只核对约定处的情况，不能改交接地点。</small>` +
      opt("spot", "核对原先交接的位置", ["请选择", ...choices], "请选择") +
      primary("hint", "回复这次询问")
    );
  }
  let more = "";
  if (!S.blocked && O.hintAt && T.mode !== "当面交") {
    more =
      (O.checks || []).length >= 3
        ? "<p>已核对三轮。仍未找到时可要求退款或转人工，积分继续冻结。</p>"
        : `<div class="clarify"><fieldset id="askPoint"><legend>还没找到？再问一句</legend>${followChoices()
            .map(
              ([key, q], i) =>
                `<label><input type="radio" name="pointQuestion" value="${key}" ${i === 0 ? "checked" : ""}><span>${e(q)}</span></label>`,
            )
            .join(
              "",
            )}</fieldset>${btn("clarify", "再请对方核对")}<small>最多三轮，原始照片保留。只发送选中的问题，不延长协商时间。</small></div>`;
  }
  return (
    past +
    `<div role="status" class="note">${O.hintAt ? "接单人已回复 · " + e(O.spot) + "。" : "已发站内询问，正在等待对方核对。" + e(O.query || "")}无需先填退款金额。</div>` +
    more +
    primary("found", "已找到，签收并放款 " + money(O.held))
  );
}
function actions() {
  const lock = (T?.budget + Q?.fee) * 100;
  if (P == "preview")
    return (
      `<p>本次只授权预锁 ${money((T.budget + T.tip) * 100)}。没有人接或撤回则全退。成交前会再核对交接和最终费用。</p>` +
      row(primary("fund", "确认预锁并派单") + btn("cancel", "取消"))
    );
  if (P == "arbitration") return courtView();
  if (P == "talk")
    return (
      `<p class="busy">${isParcel() ? "我在核对驿站、跑腿费和到达时间。" : voice("我在替你问，先把忌口和价钱核对好。", "午饭小队出发！先谈清送达时间和价格。", "正在核对菜单、价格和时间。")} · A2A</p>` +
      btn("cancel", "停止询问")
    );
  if (P === "compare")
    return (
      `<p>只向豚豚问了价。没有通知同学本人，也没有锁积分。可在接单侧选一位，2 分钟后自动结束。</p>` +
      btn("cancel", "结束询价")
    );
  if (P == "offer")
    return H
      ? "<p>有空再接，婉拒不扣信用。成交以后才出发。争议可转人工值班席。</p>" +
          row(primary("yes", "接受这份提议") + btn("pass", "婉拒")) +
          roleTools()
      : `<p>两只豚豚已谈妥条件，等${S.other.name}本人回应。${S.direct || O.linked ? "已通知另一端，其他候选无需出发。" : "单机试用请在接单侧切换身份。" + (O.compareOnly ? "本次只问选中的人。" : "超时自动转问下一位。") + ""}</p>${roleTools()}${row(btn("next", "换一位", "flat") + btn("cancel", "撤回询问", "flat"))}`;
  if (P == "confirm")
    return H
      ? (O.solo
          ? "你已同意。请在本机扮演小禾确认，积分冻结后再出发。"
          : "你已同意这版，等小禾确认后再出发。") + roleTools()
      : disclosure() +
          `<div class="note">确认即同意${T.mode}和上述分级位置授权。${O.held ? "已预锁 " + money(O.held) + "，成交保留" : "本次锁定"} ${money(lock)}，${isParcel() ? "仅限跑腿费" : "凭小票退差"}。留证送达 ${S.limits?.fast ? 2 : 20} 分钟无异议自动结算。争议暂停放款，10 分钟未达成一致，由双方指定的裁决人或值班席人工处理。</div>${isParcel() || O.solo ? "" : `<label><input id="remember" type="checkbox" ${M.privacy === "严格" ? "" : "checked"}> 记住本次菜品、口味和食堂${T.public ? "" : "、楼栋"}（可在偏好清除）</label>`}` +
          row(
            primary("agree", (O.held ? "确认约定，保留 " : "确认约定并锁 ") + money(lock)) +
              btn("cancel", "不约了") +
              (O.solo ? "" : btn("next", "换一位")),
          );
  if (P == "paid")
    return (
      `<p>接单方收到 ${money(O.paid)}，已退 ${money(O.returned)}。</p>` +
      (O.revealed
        ? `<div class="tint">小禾给 ${O.stars.owner || "未评"} · 接单人给 ${O.stars.helper || "未评"} ${O.quarantine ? "本次隔离，不计星级" : ""}</div>`
        : O.stars[S.role]
          ? "你的评价已封存，双方评完或倒计时结束后揭晓。"
          : `<p>双盲评价 · 只影响少量信用，提交后不可改</p>` +
            row([1, 2, 3, 4, 5].map((x) => btn("star" + x, x + " 星")).join(""))) +
      roleTools() +
      row(btn("diary", "看日记与账本") + (!H && O.revealed ? btn("clear", "再来一单") : ""))
    );
  if (P == "void")
    return (
      `<p>${e(O.outcome || "约定结束")} · 接单人收到 ${money(O.paid)}，累计退回 ${money(O.returned)}</p>` +
      (!O.agreed ? `<div class="note">${e(O.log?.at(-1)?.text)}</div>` : "") +
      (!H ? btn("clear", "再来一单") : roleTools())
    );
  if (P == "replace")
    return (
      `<p>接单人建议换成 <b>${e(O.change.item)}</b>，预计 ${money(O.change.cost)}，原来的预算不变。没同意前不能买，超时全退。</p>` +
      row((H ? "" : primary("substitute", "同意换这道菜")) + btn("empty", "不换了，原路全退")) +
      roleTools()
    );
  if (P == "issue")
    return (
      finding() +
      `<p>${e(O.reason || "超时需核对")} · ${O.by ? "协商退 " + money(O.refund) : O.locating ? "可等回复或提出退款" : "请提出退款方案"}。协商期内不放款，改价不重置期限。到期转人工裁决，也可立即转交。</p>` +
      row(
        (O.by && O.by !== S.role ? primary("resolve", "同意此方案并结算") : "") +
          (O.by === S.role
            ? "等待对方回应"
            : O.bill || (isParcel() && O.photo)
              ? btn("refundForm", O.by ? "换个退款金额" : "提出退款方案")
              : "凭证不全只可全退"),
      ) +
      row(btn("escalate", "转交人工裁决", "warn")) +
      mediation() +
      roleTools()
    );
  if (H) {
    let go = {
      agreed: isParcel()
        ? primary("collect", "已取到模拟包裹") + btn("abort", "无法取件，取消并退款", "warn")
        : primary("bill", "已买到 · 交小票") +
          (canUseBackup() ? btn("useBackup", "按约换 " + T.backup + " · 交小票") : "") +
          btn("swap", canUseBackup() ? "换其他菜，先问对方" : "卖完了，问对方") +
          btn("empty", "缺货全退 · 不扣信用") +
          btn("abort", "个人原因取消 · 暂停接单 5 分钟", "warn"),
      bought: primary("near", "快到了"),
      near: primary("photo", "送达留证"),
      delivered: "等待签收或到期结算。",
    }[P];
    return row(go) + roleTools();
  }
  return (
    (P == "delivered"
      ? `<p>到期自动放款。如有问题，请在倒计时结束前提出。</p>` +
        row(primary("receive", "收到了，立即放款") + btn("locate", "没找到，先暂停放款", "warn"))
      : `<p>${e(O.log.at(-1).text)}</p>`) +
    roleTools() +
    row(
      P == "agreed"
        ? btn("abort", isParcel() ? "取件前取消，全退" : "还没买，取消并全退", "warn")
        : btn("refundForm", "有问题，暂停放款", "warn"),
    )
  );
}
function mediation() {
  if (!O.bill || S.blocked) return "";
  if (O.suggestion !== undefined)
    return `<div class="tint">调解人建议退 ${money(O.suggestion)}。仅供参考，原有方案没有改变。双方仍需提议、核对并接受。</div>`;
  const allowed = O.consents || [];
  return `<details class="item"><summary>请第三人帮忙调解 · 可选</summary><p>双方同意后，求助人可邀请一位信任的同学。仅分享餐费、担保金额、问题类别、是否留有送达记录及期限。无照片或位置。对方只可建议一次，不能动账，原倒计时继续。</p>${!allowed.includes(S.role) ? btn("consentReview", "同意分享以上摘要") : allowed.length < 2 ? "等待另一方同意" : H ? "由求助人邀请调解人" : btn("inviteAdvisor", "生成调解链接")}</details>`;
}
function gallery() {
  return ["bill", "photo"]
    .map((k, i) =>
      O[k]
        ? `<div class="clip item"><img alt="凭证" src="${O[k]}"><div>${i ? "送达留证" : "购买小票 " + money(O.cost)}　${btn("show" + k, "放大", "flat")}</div></div>`
        : "",
    )
    .join("");
}
function transaction() {
  const timer = O.due
    ? '<span class="clockTag"><span id="clockStage"></span> <b class="num" id="clock"></b></span>'
    : "";
  return card(
    line(
      `<h2>${P == "void" && O.ledger?.at(-1)?.[0]?.includes("缺货") ? e(Q?.item || T?.dish) + "缺货，已退 " + money(O.returned) : isParcel() && P == "bought" ? "已取件" : isParcel() && P == "agreed" ? "已约好 · 等待取件" : phase[P]}</h2>`,
      timer,
    ) +
      (O.solo
        ? '<div class="tint">接单体验 · 虚构求助，双角色。' +
          (P === "talk"
            ? "正在对照你的顺路条件，谈好后自动切到接单人。"
            : H
              ? "你现在是接单人。"
              : "你现在扮演求助人小禾。") +
          "</div>"
        : "") +
      (!H && O.solo && P === "agreed" ? row(primary("actAsPeer", "回到接单人 · 开始履约")) : "") +
      (!H && P === "offer" && !O.linked
        ? `<div class="quickRole">${primary("actAsPeer", "扮演" + S.other.name + " · 查看提议")}<small>本机 · 切换身份不会接单</small></div>`
        : "") +
      (!H && ["near", "delivered"].includes(P)
        ? `<div class="arrival" role="status">站内消息 · ${P === "near" ? "快到了，请留意约定地点" : T.mode === "当面交" ? "对方报告已当面交接，请核实" : "已送达，请查看放置参照和照片"}</div>`
        : "") +
      (O.solo && !H && P === "paid"
        ? row(primary("viewIncome", "回到接单人 · 查看到账 " + money(O.paid)))
        : "") +
      (["bought", "near"].includes(P)
        ? "<small>上方按约定送达时间计时。逾期仍未送达，担保将转入协商，不会直接放款。</small>"
        : "") +
      (P === "paid" && O.due ? "<small>积分已结清。倒计时仅用于双盲互评。</small>" : "") +
      (O.spot
        ? `<p class="arrival"><b>${O.hintAt ? "对方核对回复" : "放置参照"}</b>　${e(O.spot)}${O.hintAt ? "<small>以最新回复为准，原始照片保留作核对。</small>" : ""}</p>`
        : "") +
      (O.held ? `<span class="tag">担保中 ${money(O.held)}</span>` : "") +
      (O.warning
        ? `<p class="note">请核对小票 · 手填金额 ${money(O.cost)} 接近预算上限或高于预估。图片未经自动验真。${P === "delivered" ? "有误请及时暂停放款。" : ""}</p>`
        : "") +
      (O.ruling
        ? `<div class="note">人工裁决 · ${e(O.ruling.source || "双方指定")} · ${e(O.ruling.basis)}。本次返还 ${money(O.ruling.refund)}，接单人收到 ${money(O.ruling.paid)}。</div>`
        : "") +
      terms() +
      book(O) +
      gallery() +
      actions() +
      (!H && !O.solo && ["talk", "compare", "offer", "confirm", "preview"].includes(P)
        ? row(btn("revise", O.held ? "撤回退还预锁，修改原话" : "撤回并修改原话", "flat"))
        : ""),
  );
}
function ledger(o) {
  return (
    book(o) +
    ((o.ledger || [])
      .map(
        ([why, refund, paid, held]) =>
          `<div class="item"><b>${e(why)}</b><small>返还 ${money(refund)} · 放款 ${money(paid)} · 仍冻结 ${money(held)}</small></div>`,
      )
      .join("") || "<small>没有资金变化。</small>")
  );
}
function wire(o) {
  const w = o.wire || [],
    rs = o.receipts || [];
  if (!w.length) return eventProof(o);
  const open = new Set();
  for (const x of [...w, ...rs]) {
    const t = x.res.result.task;
    if (t.status.state === "TASK_STATE_INPUT_REQUIRED") open.add(t.id);
    else open.delete(t.id);
  }
  const header = `<p>模型往返 ${w.length} 次 · 结束回执 ${rs.length} 份 · ${open.size ? "尚缺 " + open.size + " 份回执" : "任务均已结束"}</p><small>各候选单独协商，共用订单上下文。结束回执只代表询价结束，双方仍要本人同意。</small>`;
  return (
    header +
    eventProof(o) +
    [...w, ...rs]
      .map((w, i) => {
        let a = w.res.result.task.status.message.parts[1].data;
        const task = w.res.result.task;
        const label =
          {
            closed: "协商结束回执",
            offer: "给出报价",
            recommend: "建议本人核对",
            pass: "条件不合",
            decline: "婉拒",
            counter: "还价",
          }[a.action] || a.action;
        return `<details class="item"><summary>${i + 1}　${names[w.sender]} → ${names[w.dest]}　${e(label)}</summary><p>${e(a.say)}</p><small>${a.model ? e(a.model.model) + " · " + a.model.elapsed + " ms · " + e(a.model.trace) : "协议回执 · 未调用模型"}<br>任务 ${e(task.id.slice(0, 8))} · ${task.status.state == "TASK_STATE_COMPLETED" ? "结束" : "等待下一条消息"}</small><pre>${e(JSON.stringify(w, null, 2))}</pre></details>`;
      })
      .join("")
  );
}
function rounds() {
  if (H || (!O.rounds && !O.cuts)) return "";
  const c = Object.entries(O.cuts || {})
    .map(([k, v]) => k + " " + v + " 人")
    .join(" · ");
  return card(
    `<h3>为什么问这些同学？</h3><small>同学发布的路线优先，同一组按合计分从高到低发给代理。每轮最多 3 人，没有本人接单才扩圈。</small>` +
      (O.rounds || [])
        .map(
          (items, k) =>
            `<div class="item"><b>第 ${k + 1} 轮</b>${items.map((a) => `<div class="pick"><span>${e(a.name)} · ${e(a.status)}<small>${a.live ? "同学发布 · " : ""}${a.same ? "同楼 · " : ""}${a.frequent ? "常来 · " : ""}绕路 ${a.detour} 分钟 · 信用 ${a.credit}</small>${routingBreakdown(a)}</span>${P == "offer" && S.peer === a.id ? "<small>当前</small>" : ""}</div>`).join("")}</div>`,
        )
        .join("") +
      `<small>本轮未打扰 · ${e(c || "没有额外排除")}。其他符合条件的同学留作候补。</small>`,
  );
}
let readingTone = "",
  readingOrder = "";
function persona() {
  return (tab === "diary" && readingOrder === O?.id ? readingTone : "") || O?.tone || M?.tone || "温柔";
}
function voice(warm, happy, short) {
  const tone = persona();
  return tone == "活泼" ? happy : tone == "直爽" ? short : warm;
}
function journal() {
  const tone = persona();
  let n = 0;
  const chapter = (title, body) => `<section><h3><span>0${++n}</span>${e(title)}</h3>${body}</section>`;
  const word = (s) => `<p>${e(s)}</p>`;
  if (!P)
    return word(
      voice(
        "还没出门呢，想吃什么就慢慢想。",
        "午饭小队待命！今天谁跟我搭个伴？",
        "暂无委托。先写明任务和时限。",
      ),
    );
  const pickup = isParcel();
  const asked = O.asked?.length || 0,
    turns = negotiations();
  let body = `<header class="entryHead"><img src="${window.topic ? '../mark.svg' : 'fin.svg'}" alt=""><div><b>${roleStyles[tone]} · ${tone}型</b>${word(voice("先歇一歇。刚才没让你挨个开口，我把经过都记在这里了。", pickup ? "取件小队碰头！来，翻翻这趟跑腿的现场记录。" : "午饭小队出勤簿！来，我给你讲讲这一单。", `询问 ${asked} 位。还价 ${turns} 次。${phase[P] || "暂无结果"}。`))}</div></header>`;
  const subject = T
    ? pickup
      ? `去${T.shop}取${T.dish}，无需垫付。`
      : `${T.shop}的${T.dish}，${T.avoid}。${T.backup == "不替换" ? "不擅自换菜。" : "缺货时可以换成" + T.backup + "。"}`
    : "";
  body += chapter(
    "拆开委托",
    word(
      subject +
        (T
          ? `${agreedTime()}，${T.mode}。快到、送达只发站内消息，不打电话。` +
            (H ? "" : `总额最多 ${T.budget + T.tip} 分。`)
          : O.question || "没有形成可执行的需求。"),
    ),
  );
  let talks = "";
  for (const [index, round] of (O.rounds || []).entries()) {
    talks += `<b>第 ${index + 1} 轮 · ${round.length} 位</b>`;
    for (const peer of round) {
      const actions = (O.wire || [])
        .filter((w) => w.dest === peer.id || w.sender === peer.id)
        .map((w) => w.res.result.task.status.message.parts[1].data);
      const entries = actions
        .map((a) => {
          if (a.action === "offer")
            return `报 ${a.fee} 分跑腿费、${a.eta} 分钟${a.use == "替代" ? "（改用预授权备选）" : ""}`;
          if (a.action === "counter") return `我还到 ${a.fee} 分、${a.eta} 分钟`;
          if (["decline", "pass"].includes(a.action))
            return (
              (a.action === "decline" ? "对方婉拒" : "我没推荐") +
              (a.say && !a.say.includes("隐私保护") ? "，原话「" + a.say + "」" : "")
            );
          return "";
        })
        .filter(Boolean);
      let status = peer.status;
      if (actions.some((a) => a.action === "decline") && status.startsWith("代理婉拒")) status = "未打扰本人";
      if (actions.some((a) => a.action === "pass") && status.includes("不推荐")) status = "未提交本人确认";
      talks += word(
        peer.name +
          "的豚豚 · " +
          [...entries, status]
            .filter(Boolean)
            .join("，")
            .replace(/[。！][，。]/g, "。") +
          "。",
      );
    }
  }
  const original = O.initialQuote || Q;
  const quote = original
    ? word(
        `${O.agreed ? "成交时的约定 · " : "当前提议 · "}${original.item} · ${pickup ? "不垫资" : "预计餐费 " + original.cost + " 分"} · 跑腿 ${original.fee} 分 · ${original.eta} 分钟。`,
      )
    : "";
  body += chapter(
    "询价和还价",
    (talks || word(H ? "只展示我方参与的提议。" : asked ? "正在等回复。" : "未向同学发出请求。")) + quote,
  );
  body += chapter(
    "谁做了决定",
    word(
      O.agreed
        ? voice(
            `两边都点了头，才按${T.mode}往下走。${T.mode == "当面交" ? "约定了当面交接。" : "不用专门约见面。"}`,
            `这单约好啦！双方都点了头，交接方式是${T.mode}。`,
            `双方本人已确认。交接方式为${T.mode}。`,
          )
        : P == "confirm"
          ? "接单人已同意，求助人还没确认。"
          : O.held
            ? "只预锁了额度，尚未成交。"
            : P == "no" || P == "void"
              ? "没约成，没有付款。"
              : "还没成交，模型不能替双方拍板。",
    ) +
      (O.change
        ? word(
            `原来想买${O.initialQuote?.item || T.dish}，窗口售罄，提议改为${O.change.item}。${Q.item == O.change.item ? "已征得同意。" : "没有擅自替换。"}`,
          )
        : "") +
      (S.requests || [])
        .filter((x) => x.status !== "pending")
        .map((x) => word("来信处理 · " + x.answer))
        .join(""),
  );
  const important = (O.log || []).filter(
    (l) =>
      /裁决|跳过|无法|售罄|替代|已买到|已取到|快到了|留证|暂停|退款|改为|退回|协商到期|调解人建议|双方同意协商结算|未回应|报告|到期|超时|核对交接|已找到|站内提醒/.test(
        l.text,
      ) && !l.text.includes("的豚豚 ·"),
  );
  body += chapter(
    "取送与交接",
    important.map((l) => word(l.text)).join("") ||
      word(P == "no" || P == "void" ? O.log.at(-1)?.text || "本次没有交付。" : "暂无取送记录。"),
  );
  let timing = "";
  if (O.delivered && O.agreed) timing = `从确认到报告送达用了 ${elapsedText()}。`;
  body += chapter(
    "最后一笔账",
    word(
      timing +
        (["paid", "void", "no"].includes(P)
          ? `${O.outcome || phase[P]}。实际付给接单人 ${money(O.paid || 0)}，返还 ${money(O.returned || 0)}。`
          : `仍在托管 ${money(O.held || 0)}，已返还 ${money(O.returned || 0)}。`),
    ) +
      (P === "paid"
        ? word(
            voice(
              "好了，账也对过了。谢谢今天顺路的那个人。",
              "收工！这趟顺路搭档，值得记上一笔。",
              "交接完成。明细可逐笔复核。",
            ),
          )
        : ""),
  );
  return body;
}
function elapsedText() {
  const span = Math.max(0, O.delivered - O.agreed);
  return span < 60
    ? "不到 1 分钟"
    : Math.floor(span / 60) + " 分钟" + (span % 60 ? " " + (span % 60) + " 秒" : "");
}
function diary() {
  return (
    card(
      `<h2>我的豚豚日记</h2>${!H && P ? `<small>按本单记录整理 · 原性格为${e(O.tone || M.tone)}。切换只改变讲述口吻。</small>${row(tones.map((t, i) => btn("readAs" + i, roleStyles[t], t == persona() ? "main" : "")).join(""))}` : ""}<div class="story tint" data-tone="${persona()}">${journal()}</div>` +
        (P
          ? row(primary("share", "预览匿名分享图") + btn("downloadArt", "一键下载图片")) +
            "<small>自绘江豚 · 仅用于本题演示，不作商用</small>"
          : "") +
        (O.wire?.length ? `<details><summary>逐条对照本单 A2A 原文</summary>${wire(O)}</details>` : "") +
        `<p><a href="diaries.html" target="_blank" rel="noopener">看三份日记与匿名分享图 ↗</a></p><h3 class="item">本单积分流水</h3>` +
        ledger(O) +
        gallery(),
    ) +
    timeline() +
    (!H && S.past.length
      ? card(
          "<h3>最近的互助</h3>" +
            S.past
              .map(
                (o) =>
                  `<details><summary>${e(o.dish)} · ${phase[o.phase]}${o.tone ? " · " + e(o.tone) : ""}</summary><p>${e(o.outcome || phase[o.phase])} · 实付 ${money(o.paid)}${o.returned != null ? " · 退回 " + money(o.returned) : ""}</p>${ledger(o)}${log(o)}${wire(o)}</details>`,
              )
              .join(""),
        )
      : "")
  );
}
let activeSearch;
async function showBoard() {
  const data = rideDetails();
  const rows = (await api("board", data)).board;
  activeSearch = data;
  const destination = data.site || data.building + " 栋楼下";
  const btns = rows
    .map(
      (r, i) => `<section class="requestSample">
  <small>${e(r.area)}　·　${e(r.mode)}　·　${clockLabel(r.minutes)} 前</small>
  <h3>${e(r.item)}${r.avoid === "无" ? "" : " · " + e(r.avoid)}</h3>
  <p>愿付跑腿费最多 ${r.tip} 分　${data.shop.includes("驿站") ? "不垫资" : "凭小票结算"}</p>
  ${r.eligible ? primary("volunteer" + i, "让我的豚豚谈这单") : "<small>已跳过 · " + e(r.reason) + "</small>"}</section>`,
    )
    .join("");
  pop(
    "顺路的模拟求助",
    `<p><b>${e(data.shop)} → ${e(destination)}</b><br>最快 ${data.minutes} 分钟到，最多等 ${data.wait} 分钟。你的底价只用于筛选和私下协商。</p><small>这是按路线提供的两份虚构需求。不会联系真人。选一单后才开始 A2A 协商，由你在同一房间分别扮演双方。</small>${btns}${btn("backRoute", "调整路线或使用邀请")}`,
  );
  modal.scrollTop = 0;
}
function restoreRoute() {
  const d = activeSearch;
  routeForm();
  if (d) {
    for (const [id, value] of Object.entries({
      fromShop: d.shop,
      toSite: d.site || "宿舍楼下",
      toDorm: d.building,
      waitMinutes: d.wait,
      byTime: d.minutes,
      myTip: d.minFee,
      rTone: d.tone,
    }))
      $(id).value = value;
    $("dormRow").hidden = !!d.site;
  }
}
function routeForm(join = false) {
  const cfg = M || { shop: places[0], building: 6 };
  pop(
    "我能顺路帮忙",
    `<p>${join ? "加入邀请人的房间，双方谈妥后由你决定是否接单。" : "没有链接？填好路线就能查看模拟求助。也可以邀请同学一起体验。"}只在房间内匹配，不会向全校广播。</p>` +
      `<div class="two">${opt("fromShop", "我在", [...places, "校园驿站", "东门驿站", "南门驿站", "西门驿站", "北门驿站"], cfg.shop)}${opt("toSite", "顺路到", ["宿舍楼下", "图书馆", "体育馆", "活动中心", "操场", "校医院", "音乐厅", ...Array.from("一二三四五六七八九", (s) => s + "教")], "宿舍楼下")}<div id="dormRow">${input("toDorm", "回几栋", cfg.building, "number")}</div>${input("waitMinutes", "还能等几分钟（1–15）", 5, "number")}${input("byTime", "最早几分钟到", 15, "number")}${input("myTip", "最低跑腿分", 3, "number")}${opt("rTone", "对外语气", tones, cfg.tone || "直爽")}</div><p>仅用虚构信息。到时未成交自动退出。私邀请会说明目的地，最低跑腿费不公开。</p>` +
      (join
        ? primary("publish", "发布到顺路池")
        : (!P && !S?.poolCount
            ? row(primary("board", "看看谁需要帮忙")) +
              "<small>仅限本机。带饭和取件都能谈，不会自动接单。</small>"
            : "") +
          row(btn("ride", "生成一对一邀请")) +
          `<details class="item"><summary>已有顺路池链接？加入多人匹配</summary>${input("roomUrl", "粘贴求助人的完整链接（必填）", "")}${btn("publish", "加入已有顺路池")}</details>`),
  );
}
document.addEventListener("change", (event) => {
  if (event.target.id == "toSite") $("dormRow").hidden = val("toSite") != "宿舍楼下";
});
function rideDetails() {
  const site = val("toSite");
  return {
    shop: val("fromShop"),
    site: site == "宿舍楼下" ? "" : site,
    building: site == "宿舍楼下" ? num("toDorm") : 6,
    wait: num("waitMinutes"),
    minutes: num("byTime"),
    minFee: num("myTip"),
    tone: val("rTone"),
  };
}
function render() {
  if (S.waiting) {
    if (window.topic) topicOffline();
    layOutRoom();
    $("identity").textContent = "接单人 · " + (S.profile?.name || "橘子");
    const a = S.ride;
    $("content").innerHTML = card(
      `<h2>${a.shop} → ${e(a.site || a.building + " 栋楼下")}</h2><p><span${S.expired ? "" : ' id="routeWait"'}>${S.expired ? "等候已结束" : "还可等候约 " + Math.max(1, Math.ceil((a.until - S.now) / 60)) + " 分钟"}</span> · 最早 ${a.earliest} 分钟到 · 跑腿至少 ${a.minFee} 分</p>` +
        (S.shared
          ? S.expired
            ? "已退出匹配。"
            : (S.closed ? "本单已有安排或已结束，不用出发。" : "已加入本房间顺路池，等待同学发单。") +
              btn("withdraw", "撤回路线")
          : S.closed
            ? "这次没有约成，不用出发。"
            : S.expired
              ? a.withdrawn
                ? "已按你的操作收回邀请，没有接单。"
                : "等候时间到了，路线已过期。"
              : S.claimed
                ? "同学已加入。只在符合条件、两只豚豚谈妥后才会出现邀请。"
                : "等对方扫码或打开邀请。" + btn("withdraw", "收回邀请")) +
        (!S.claimed && S.ticket && !S.expired
          ? `<img class="qr" src="${S.qr || ""}" alt="扫码加入"><input id="guestLink" readonly value="${e(location.origin + location.pathname + "#guest=" + S.ticket)}">${btn("copy", "复制链接")}`
          : ""),
    );
    $("aside").innerHTML = card(
      "双方各用自己的设备。不会把你的路线发到公共群。" + btn("fresh", "退出并另开体验"),
    );
    return;
  }
  if (!H && !P && !S.direct) $("identity").innerHTML = btn("helpNow", "我要帮忙 ↗");
  else $("identity").textContent = (H ? "接单人 · " : "求助人 · ") + S.profile.name;
  document.querySelectorAll("nav button").forEach((n) => n.classList.toggle("chosen", n.dataset.a === tab));
  $("content").innerHTML =
    tab == "wire"
      ? card(
          "<h2>两只豚豚的 A2A 实况</h2><a href=\'meal-cases.html\'>查看两次云端协商记录 →</a>" +
            (H
              ? "为了保护双方隐私，接单人只看自己的提议。"
              : `<p class="muted">仅展示本房间的真实请求与回执。模型给出建议，交易权限由服务端核验。</p>${O.parse ? `<small>整理需求 · ${e(O.parse.model)} · ${e(O.parse.trace)}</small>` : ""}${wire(O) || "<p>尚未收到协商报文。</p>"}`) +
            (!H ? btn("account", "账户与分录") : "") +
            btn("home", "回到互助单"),
        )
      : tab == "diary"
        ? diary()
        : !P || P == "no"
          ? compose()
          : transaction();
  if (tab == "home" && S.requests?.length) $("content").insertAdjacentHTML("afterbegin", requestLine());
  if (P && S.other && tab == "home") $("content").insertAdjacentHTML("beforeend", contact());
  $("aside").innerHTML =
    (S.other
      ? card(
          "<h3>这次的搭档</h3>" +
            score(S.other) +
            (fitInfo(O.fit) ? `<div class="tint">${fitInfo(O.fit)}</div>` : ""),
        )
      : "") +
    sideCard(
      "wallet",
      scoreNotice() +
        line("<b>可用积分</b>", '<span class="tag">虚拟账户</span>') +
        `<div class="price">${money(S.balance)}</div>` +
        score(S.profile) +
        breakdown(S.profile) +
        (H
          ? ""
          : `<small>单笔上限 ${S.limits.single} 模拟元 · 今天已结算 ${money(S.limits.used)} / ${S.limits.daily} 分</small>` +
            btn("risk", "一键扫描信用异常 · 逐单复算")),
    ) +
    (!H
      ? sideCard(
          "settingsBox",
          `<h3>我的豚豚</h3><div class="stack">${btn("prefs", M.privacy + "隐私 · 口味与默认位置") + btn("chat", "和豚豚聊聊") + btn("permissions", "来信、授权与屏蔽") + (tab != "home" ? btn("scene", "模拟校园 · 调整可接单状态") : "")}</div>`,
        )
      : "") +
    card(
      "<h3>这是谁的决定？</h3><a href='meal-cases.html'>看豚豚如何把 4 分还到 3 分 →</a><small>模型只谈条件。两个人分别确认一次才成交。默认成交才冻结。可选先锁额度，超时无人接自动退回。1 积分等于 1 模拟元，无真实支付。单机可扮演另一方，扫码接管后只能各自操作。</small>",
    );
  layOutRoom();
  if (isShowing) drawStage();
  if (window.topic) {renderTopic();if (typeof insightView==="function") insightView();}
  clock();
}

function preferences() {
  const list = [
    ["budget", "餐费上限（1–80）"],
    ["tip", "跑腿上限（0–15）"],
    ["minutes", "送达分钟（1–90）"],
    ["building", "默认楼栋（1–24）"],
    ["floor", "模拟楼层（1–9）"],
    ["single", "单笔上限（默认 50 模拟元）"],
    ["daily", "每日上限（1–500 模拟元）"],
  ];
  pop(
    "口味与授权",
    opt("privacy", "隐私预设", presets, M.privacy) +
      `<small>匹配时严格只露公共区，其余只露片区。严格不出楼层。常规签约后给楼层，熟人只找模拟好友。快到时才给公共取餐点。永不索取手机号。</small><div class="two">${opt("shop", "常去食堂", places, M.shop)}${input("avoid", "默认口味与忌口", M.avoid)}${list.map(([k, v]) => input(k, v, M[k] ?? S.limits[k], "number")).join("")}${opt("point", "公共取餐点", points, M.point)}${opt("mode", "交接方式", modes, M.mode)}${opt("tone", "对内性格", tones, M.tone)}</div><label><input id="fast" type="checkbox" ${M.fast ? "checked" : ""}> 快速结算 · 留证后 2 分钟放款（平时 20 分钟）</label><label><input type="checkbox" id="forget"> 清除记住的菜品（${e(M.dish || "暂无")}）</label>` +
      (active(P) ? "本单协商中，结束后才能改偏好。" : primary("settings", "保存偏好")),
  );
}
function scene() {
  pop(
    "此刻谁有空？",
    `<p>以下为模拟位置、课表和接单意愿，未接入真实学校数据。只找可达目标食堂或驿站、绕路不超过 6 分钟、无课且愿意接单的人。</p>` +
      profiles() +
      opt("who", "调整对象", ["全部同学", ...names.slice(1)], "全部同学") +
      `<label><input type="checkbox" checked id="free"> 此刻没课</label><label><input type="checkbox" checked id="willing"> 今天愿意接</label><label><input type="checkbox" id="soldOut"> 原菜售罄</label>` +
      input("minFee", "最少愿意接多少跑腿分", 3, "number") +
      `<small>已改动 ${Object.keys(S.scene).length} 位。下一次询问生效。</small>` +
      (active(P)
        ? "当前订单结束后可调整。"
        : row(primary("setScene", "应用模拟状态") + btn("resetScene", "恢复默认"))),
  );
}
function canUseBackup() {
  return !isParcel() && T.backup && T.backup !== "不替换" && T.backup !== Q?.item;
}
function evidence(bill, backup = false) {
  proof = "";
  const options = [...new Set([Q.item, T.backup].filter((x) => x && x != "不替换"))];
  const initial = backup && canUseBackup() ? T.backup : Q.item;
  const suggested = (item) => (item === Q.item ? Q.cost : T.menu?.backup || "");
  pop(
    bill ? "按小票核对" : "留一张送达凭证",
    (bill
      ? opt("item", "实际买到", options, initial) +
        input("cost", "小票实付（虚拟分）", suggested(initial), "number") +
        `<small>${backup ? "原约定已允许这道备选，无需再问。" : ""}请以模拟小票为准，餐费不可超过 ${T.budget} 分。更改品名后要重新核对。</small>`
      : T.mode === "当面交"
        ? ""
        : opt("spot", "放在哪里？只给求助人看原交接点内的参照", ["请选择", ...orderedSpots()], "请选择")) +
      `<p class="note">只用模拟图片。可选模拟凭证，或上传不含姓名、脸、电话、位置和支付码的虚构图片。对方可见，不交给模型。</p><input id="image" type="file" accept="image/jpeg,image/png"><p>${btn("sample", bill ? "生成模拟小票" : "生成模拟送达照片示意")}</p><img id="preview" alt=""><p>${primary(bill ? "buy" : "drop", bill ? "确认已买到并退差" : "提交送达证明")}</p><small>${bill ? "金额由接单人抄录，未核验商户。" : "提交后开始 " + (O.payout || 1200) / 60 + " 分钟无异议放款倒计时。"}</small>`,
  );
  if ($("spot"))
    $("spot").onchange = () => {
      if ($("preview").dataset.example) sample();
    };
  if (bill)
    for (const id of ["item", "cost"])
      $(id).oninput = () => {
        if (id === "item") $("cost").value = suggested(val("item"));
        if ($("preview").dataset.example) {
          proof = "";
          $("preview").removeAttribute("src");
        }
      };
  $("image").onchange = async () => {
    try {
      const f = $("image").files[0];
      if (!f || f.size > 8e6) throw Error();
      const im = await createImageBitmap(f),
        c = document.createElement("canvas"),
        scale = Math.min(1, 850 / Math.max(im.width, im.height));
      c.width = im.width * scale;
      c.height = im.height * scale;
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      im.close();
      proof = c.toDataURL("image/jpeg", 0.65);
      if (proof.length > 170000) throw Error();
      $("preview").src = proof;
      delete $("preview").dataset.example;
    } catch {
      proof = "";
      tip("请用更小的模拟图片。");
    }
  };
}
function sample() {
  if ($("spot") && val("spot") === "请选择") $("spot").value = isParcel() ? "约定处的前台" : "取餐架中层";
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 360;
  const g = c.getContext("2d");
  g.fillStyle = "#eff6ec";
  g.fillRect(0, 0, 640, 360);
  g.fillStyle = "#114846";
  const lines = $("cost")
    ? ["食堂小票  /  模拟", val("item"), "虚拟实扣 " + val("cost") + " 分", "仅供沙盒演示"]
    : ["送达记录  /  模拟", O.item, $("spot") ? val("spot") : T.mode, "示意凭证 · 非真实照片"];
  lines.forEach((t, i) => {
    g.font = i ? "27px sans-serif" : "bold 32px sans-serif";
    g.fillText(t, 42, 75 + i * 74, 555);
  });
  proof = c.toDataURL("image/jpeg", 0.78);
  $("preview").src = proof;
  $("preview").dataset.example = 1;
}
function breakdown(a) {
  return `<details><summary>信用分 ${a.score} · 查看怎么算</summary><small>${["准时", "低取消", "单量", "响应", "双评"].map((x, i) => x + " " + a.components[i] + " × " + [45, 25, 10, 10, 10][i] + "%").join(" ＋ ")}。加总后取最近整数。</small><a href="${window.topic?"/t02/rules.html":"rules.html"}">查看完整规则</a></details>`;
}
function risk() {
  return scanCredit();
}
function access(peer = 1) {
  const p = S.permissions[peer] || { building: true, limit: 4 };
  pop(
    "来信、授权与屏蔽",
    opt("peerSel", "同学", names.slice(1), names[peer]) +
      `<p>仅限本房间。按人设置不能放宽严格隐私。拒绝楼栋授权后，仅有公共地点订单可匹配该同学。</p>
 <label><input type="checkbox" id="showBuilding" ${p.building ? "checked" : ""}> 允许在成交后看交接楼栋</label>
 <label><input type="checkbox" id="showHobby" ${p.hobby ? "checked" : ""}> 可回答模拟爱好（读书）</label>` +
      `<label><input id="throttle" type="checkbox" ${p.throttle === false ? "" : "checked"}> 每分钟限频</label>` +
      input("quota", "每人每分钟上限（1–10 条）", p.limit, "number") +
      `<label><input id="guard" type="checkbox" ${p.guard === false ? "" : "checked"}> 拦截侮辱、骚扰敏感词</label><small>关闭增强保护后，每人每分钟最多 20 条。电话、房间号、课表和越权操作始终拦截。</small>` +
      (S.blocks.includes(String(peer))
        ? "已屏蔽，本房间不再匹配" +
          (S.unblockable?.includes(String(peer)) ? btn("unblock", "撤销我的拉黑") : "")
        : row(
            (active(P) ? "交易中仅可屏蔽" : primary("access", "保存此人权限")) +
              btn("warnBlock", "拉黑 / 举报", "warn"),
          )) +
      (!P && S.campus?.length && !S.blocks.includes(String(peer))
        ? window.topic?.id===12 ? row(btn("openMail","邀请这位同学来信")) : row(btn("sandboxPing", "模拟这位同学来信"))
        : "") +
      "<h3>近期来信 · 已滤除原话</h3>" +
      (S.notices
        .slice()
        .reverse()
        .map((x) => `<p>${names[x.peer]} · ${e(x.answer)}</p>`)
        .join("") || "暂无消息"),
  );
  $("peerSel").onchange = () => access($("peerSel").selectedIndex + 1);
}
let flagged;
function contact() {
  return card(
    S.blocked
      ? "已屏蔽。无法继续询问或查看交接位置。"
      : row(
          (H ? btn("askPeer", "询问求助人的豚豚") : !O.linked && Q ? btn("askPeer", "模拟对方来信") : "") +
            btn("warnBlock", "拉黑 / 举报", "warn"),
        ),
  );
}
async function share(download = false) {
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 1440;
  const g = c.getContext("2d");
  const tone = persona();
  const ink = { 温柔: "#175348", 直爽: "#1c3f65", 活泼: "#863c24" }[tone];
  const paper = { 温柔: "#d9f0df", 直爽: "#dceafb", 活泼: "#ffdeb3" }[tone];
  g.fillStyle = paper;
  g.fillRect(0, 0, 1080, 1440);
  function block(x, y, w, h, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  }
  function label(s, x, y, n, color = ink, bold = false) {
    g.fillStyle = color;
    g.font = (bold ? "bold " : "") + n + "px Microsoft YaHei, sans-serif";
    g.fillText(s, x, y, 880);
  }
  block(54, 54, 972, 1332, 55, "#fffdf6");
  label("豚豚日记    /    " + tone + " · " + roleStyles[tone], 108, 163, 37, ink, true);
  const stamp = O.log.at(-1)?.at || S.now;
  label(new Date(stamp * 1000).toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" }), 108, 231, 32);
  // Only menu nouns can enter a public poster. Never draw user text, names or locations.
  const dishes = [
    ...new Set(
      (O.item || T?.dish || "").match(
        /鸡腿饭|(?:番茄炒蛋|西红柿炒蛋|番茄鸡蛋|西红柿鸡蛋)(?:盖饭|饭)?|牛肉面|热干面|牛腩饭|排骨饭|青菜饭|炒饭|鸡肉饭|盖饭|米饭|可乐|咖啡|拿铁|奶茶|豆浆|酸奶|粥|面包|latte/gi,
      ) || [],
    ),
  ];
  label(
    isParcel() ? "顺路捎个小包裹" : dishes.slice(0, 3).join(" + ") || (T ? "今天的午餐" : "一件顺路小事"),
    105,
    371,
    84,
    ink,
    true,
  );
  block(105, 427, 870, 419, 42, paper);
  await drawFin(g, ink, paper, tone, isParcel());
  const turns = negotiations();
  const story = O.reason
    ? "有点小插曲，停下来把账算清。"
    : O.change
      ? "卖完了，停下来再商量。"
      : turns
        ? `替我还了 ${turns} 次价，坚持自己的预算。`
        : O.asked?.length
          ? `问过 ${O.asked.length} 位同学的豚豚。`
          : "有回应，就有故事。";
  label(story, 105, 959, 44, ink, true);
  label(
    P == "paid"
      ? voice(
          "谢谢，把这趟顺路留给了我。",
          isParcel() ? "取件小队，搭档成功！" : "午饭小队，今天也搭档成功！",
          "已交接。谢谢顺路帮忙。",
        )
      : P == "no" || P == "void"
        ? O.agreed
          ? "这一单有变化，已经妥善结账。"
          : isParcel()
            ? "今天没约成，下次再见。"
            : "今天没约成，下一顿再见。"
        : "故事还在路上。",
    105,
    1058,
    39,
  );
  if (O.delivered && O.agreed) label("从约定到送达 · " + elapsedText(), 105, 1154, 34);
  label("T02   /   校园顺路小事    ·    虚构互助", 105, 1285, 32, ink, true);
  label("自绘江豚    ·    仅用于本题演示，不作商用", 105, 1340, 26);
  if (window.topic) {
    const pixels=g.getImageData(0,0,c.width,c.height);
    const rgba=pixels.data;
    for(let i=0;i<rgba.length;i+=4){
      const gray=Math.round(.299*rgba[i]+.587*rgba[i+1]+.114*rgba[i+2]);
      rgba[i]=rgba[i+1]=rgba[i+2]=gray;
    }
    g.putImageData(pixels,0,0);
  }
  const url = c.toDataURL();
  if (download) {
    const link = document.createElement("a");
    link.href = url;
    link.download = "豚豚日记-" + roleStyles[tone] + ".png";
    link.click();
    return;
  }
  pop(
    "分享前先看看",
    `<img class="poster" alt="匿名日记预览" src="${url}"><p>只保留菜单中的菜名和匿名经历，不含同学、位置、凭证或金额。</p><a href="${url}" download="豚豚日记.png">保存 1080 × 1440 图片 ↓</a>`,
  );
}
function negotiations() {
  return (O.wire || []).filter((x) => x.res.result.task.status.message.parts[1].data.action == "counter")
    .length;
}
async function action(a) {
  if(typeof insightAction==="function" && ["activity","chooseMail","openMail","closeMail"].includes(a)) return insightAction(a);
  if (a === "actAsPeer" || a === "viewIncome") a = "switch";
  if (a.startsWith("recheck_")) {
    const key = a.slice(8);
    if (!$("askPoint") || !followChoices().some(([k]) => k === key)) return tip("请回到互助单核对。");
    $("askPoint").querySelector(`input[value="${key}"]`).checked = true;
    a = "clarify";
  }
  if (a == "close") {
    modal.close();
    modal.replaceChildren();
    return;
  }
  if (a == "fresh") {
    sessionStorage.removeItem(storage);
    location.replace((window.topic ? location.pathname : "meal.html") + "?" + (isShowing ? "show=1&" : "") + "new=" + Date.now());
    return;
  }
  if (seat) return courtAction(a);
  if (a == "publish") {
    const t = poolInvite || val("roomUrl").match(/#pool=([\w-]{40})$/)?.[1];
    if (!t) return tip("请先粘贴完整的顺路池链接。");
    const v = await api(a, rideDetails(), t);
    modal.close();
    poolInvite = "";
    sync(v);
    return;
  }
  if (a == "advise" && advisor) {
    if (!val("suggested")) return tip("请填写建议退款额");
    await api("advise", { refund: Math.round(num("suggested") * 100) }, advisor);
    $("content").innerHTML = card("建议已送达，资金由双方决定。");
    return;
  }
  if (!S) {
    if (a == "postRoute") routeForm(true);
    return;
  }
  if ($("ask")) pending = val("ask");
  if (["home", "wire", "diary"].includes(a)) {
    tab = a;
    render();
    return;
  }
  if (a == "auditAll") return auditList();
  if (a == "auditList") return auditList(auditFilter);
  if (a.startsWith("auditPeer")) return auditList(Number(a.slice(9)));
  if (a.startsWith("auditRow")) return auditDetail(Number(a.slice(8)));
  if (a == "account")
    return pop("本机虚拟账户", accountBody + (!H ? row(primary("statement", "查看本房间全部分录")) : ""));
  if (a == "statement") return roomStatement();
  if (a == "risk") return risk();
  if (a == "permissions") return access(S.peer || 1);
  if (a == "openGate") return showGate(true);
  if (a == "sandboxPing" || a == "askPeer") {
    contactPeer = a == "sandboxPing" ? $("peerSel").selectedIndex + 1 : S.peer;
    return pop(
      "豚豚代收来信",
      input("safeAsk", "只问虚构资料，原话不转发", "你好") +
        primary("ping", "问一问") +
        "<p id='answer' role='status'></p>",
    );
  }
  if (a == "warnBlock") {
    flagged = $("peerSel") ? $("peerSel").selectedIndex + 1 : S.peer;
    return pop(
      "停止联系",
      `<p>与${H ? "求助人" : names[flagged]}在本房间不再匹配。未买全退，已买进入限时协商。举报只记入此模拟房间。</p>` +
        row(btn("block", "确认拉黑", "warn") + btn("report", "举报并拉黑", "warn")),
    );
  }
  if (a == "prefs") return preferences();
  if (a == "scene") return scene();
  if (a.startsWith("readAs")) {
    readingTone = tones[Number(a.slice(6))];
    readingOrder = O.id;
    return render();
  }
  if (a == "share" || a == "downloadArt") return share(a == "downloadArt");
  if (a == "routeForm" || a === "helpNow") return routeForm();
  if (a === "board") return showBoard();
  if (a === "backRoute") return restoreRoute();
  if (a == "swap")
    return pop(
      "售罄了，换哪道？",
      input("sub", "具体替代菜名", "", "text") +
        input("subCost", "预计虚拟餐费", Q.cost, "number") +
        "<p>原忌口不变。得到回复前不能购买，超时无责全退。</p>" +
        primary("sold", "先问对方"),
    );
  if (a === "useBackup" && canUseBackup()) return evidence(true, true);
  if (a == "bill" || a == "photo") return evidence(a == "bill");
  if (a == "sample") return sample();
  if (a.startsWith("show")) return pop("凭证", `<img src="${O[a.slice(4)]}" alt="凭证">`);
  if (a == "chat" || a.startsWith("speakAs")) {
    const question = $("chattext")?.value || "";
    chatStyle = a == "chat" ? M.tone : tones[Number(a.slice(7))];
    const prev = chatHistory[chatStyle] || [];
    return pop(
      "和我的豚豚聊聊",
      row(tones.map((k, i) => btn("speakAs" + i, roleStyles[k], k === chatStyle ? "main" : "")).join("")) +
        `<p>试试用同一句话问三位。这里只切换聊天口吻，不会改订单。当前问题及该口吻最近两轮对话将交给 Qwen，只写虚构资料。</p>
      <textarea id="chattext" rows="2" maxlength="110" aria-label="对豚豚说">${e(question)}</textarea>${primary("sendChat", "发送")}
      <p id="reply" role="status">${e(prev.at(-1)?.answer || "")}</p>`,
    );
  }
  if (a == "refundForm")
    return pop(
      "协商退款",
      (!H
        ? opt(
            "reason",
            "遇到的问题",
            isParcel()
              ? ["破损", "漏件", "没收到", "金额有误", "其他"]
              : ["洒汤", "漏菜", "没收到", "金额有误", "其他"],
            O.reason,
          )
        : "") +
        input(
          "amount",
          `退还求助人多少分（冻结 ${money(O.held)}）`,
          (O.refund ?? Math.min(300, O.held)) / 100,
          "number",
        ) +
        `<p>双方同意后退回申请金额，其余给接单人。提出后暂停自动放款。</p>` +
        primary("refund", "送出方案并暂停放款"),
    );
  if (a == "copy") {
    await navigator.clipboard.writeText($("guestLink").value);
    tip("已复制邀请");
    return;
  }
  let b = {};
  if (a.startsWith("gateYes") || a.startsWith("gateNo")) {
    b = { request: a.replace(/^gate(Yes|No)/, ""), allow: a.startsWith("gateYes") };
    a = "decide";
  }
  if (a == "unblock") b.peer = $("peerSel").selectedIndex + 1;
  if (a === "restartDraft" && !H && P === "void") {
    const prev = O.ask;
    const data = await api("clear", {orderId:O.id, close:true});
    pending = prev;
    tab="home";
    writing=true;
    sync(data);
    $("ask")?.focus();
    return tip("原话已填回。请核对，再决定是否重新提交。");
  }
  if (a == "revise") {
    const raw = O.ask;
    const returned = await api("cancel", { orderId: O.id });
    sync(returned);
    const next = await api("clear", { orderId: O.id });
    pending = raw;
    sync(next);
    $("ask")?.focus();
    return tip("原询问已撤回。请直接修改，再发起协商。");
  }
  if (a.startsWith("pickOne")) {
    b.peer = Number(a.slice(7));
    a = "requestOne";
  }
  if (a == "access")
    b = {
      peer: $("peerSel").selectedIndex + 1,
      limit: num("quota"),
      throttle: $("throttle").checked,
      guard: $("guard").checked,
      building: $("showBuilding").checked,
      hobby: $("showHobby").checked,
    };
  if (["block", "report"].includes(a)) b.peer = flagged;
  if (a == "ping") {
    b.text = val("safeAsk");
    b.peer = contactPeer;
  }
  if (a.startsWith("focus")) {
    b.peer = Number(a.slice(5));
    a = "focus";
  }
  if (/^(lift|keep)/.test(a)) {
    b = { key: S.risks[Number(a.slice(4))].key, decision: a.startsWith("lift") ? "解除隔离" : "确认隔离" };
    a = "review";
  }
  if (/^volunteer[01]$/.test(a)) {
    b = { ...activeSearch, slot: Number(a.slice(-1)) };
    a = "volunteer";
  }
  if (a == "ride") b = rideDetails();
  if (a == "sold") b = { item: val("sub"), cost: Math.round(num("subCost") * 100) };
  if (a == "substitute") b = { item: O.change.item };
  if (a == "settings") {
    for (const k of ["avoid", "point", "tone", "shop", "privacy", "mode"]) b[k] = val(k);
    for (const k of ["minutes", "building", "floor", "budget", "tip", "single", "daily"]) b[k] = num(k);
    b.fast = $("fast").checked;
    b.forget = $("forget").checked;
  } else if (a == "setScene") {
    a = "scene";
    b = { id: $("who").selectedIndex, minFee: num("minFee") };
    for (const k of ["free", "willing", "soldOut"]) b[k] = $(k).checked;
  } else if (a == "talk" || a == "redo") {
    if (!pending) return tip("先写一句带饭或取件需求。");
    b.text = pending;
    b.reserve = $("reserve")?.checked;
    b.allowWait = $("allowWait")?.checked;
    b.quoteOnly = $("quoteOnly")?.checked;
  } else if (a == "fund") b = { lock: (T.budget + T.tip) * 100, version: O.id };
  else if (a == "agree")
    b = {
      version: O.id,
      lock: (T.budget + Q.fee) * 100,
      share: M.privacy,
      mode: T.mode,
      remember: $("remember")?.checked,
    };
  else if (a == "buy") b = { item: val("item"), cost: cents("cost"), image: proof };
  else if (a === "hint" || a === "drop") {
    if ($("spot") && val("spot") === "请选择") return tip("请选择交接参照。");
    if ($("spot")) b.spot = val("spot");
    if (a === "drop") b.image = proof;
  } else if (a === "clarify") b.question = $("askPoint").querySelector("input:checked").value;
  else if (a === "found") b.held = O.held;
  else if (a == "resolve") b.refund = O.refund;
  else if (a == "refund") {
    if (!val("amount")) return tip("请填写退款金额");
    a = H || O.by ? "counter" : "issue";
    b = { refund: cents("amount"), reason: H ? "" : val("reason") };
  } else if (a.startsWith("star")) {
    b.stars = Number(a.slice(4));
    b.orderId = O.id;
    b.asRole = S.role;
    a = "rate";
  } else if (a == "clear") b.close = true;
  else if (a == "sendChat") {
    a = "chat";
    b.text = val("chattext");
    if (!H && P === "issue" && O.locating && O.hintAt && !O.by && !S.blocked && $("askPoint")) {
      const key = /台阶|门[里内外口]|里边|外边|里面|外面/.test(b.text)
        ? "inside"
        : /左右|[左右][侧边]/.test(b.text)
          ? "side"
          : /架|哪一层/.test(b.text)
            ? "shelf"
            : /前台|椅|附近/.test(b.text)
              ? "nearby"
              : "";
      if (key) {
        $("reply").innerHTML = followChoices().some(([k]) => k === key)
          ? `<p>为保护隐私，只发下面这句，不会转发你的原话。</p><b>${e(clarifications[key])}</b>${row(primary("recheck_" + key, "请对方核对"))}`
          : "已经问过这项了。可以回互助单查看回复或换个角度询问。";
        return;
      }
    }
    if (
      !H &&
      O.delivered &&
      /放[到在哪儿里了]|没(?:有)?(?:找|看|拿|收)|找不|在哪|哪儿|哪里|取餐|交接点|摆在|怎么取/.test(b.text)
    ) {
      $("reply").innerHTML =
        `<b>按这单的记录</b>　${O.spot ? "对方登记的是" + e(O.spot) + "。" : T.mode === "当面交" ? "对方报告当面交接，请先核实。" : "对方没标出具体放置位置。"}${P === "delivered" ? "没找到可以直接问对方，同时暂停倒计时。" + row(btn("locate", "没找到，先暂停放款", "warn")) : P === "issue" ? "放款已暂停，可返回互助单核对。" : "请回互助单查看送达照片。"}`;
      return;
    }
    b.tone = chatStyle;
    b.history = chatHistory[chatStyle] || [];
  }
  if (a == "chat") {
    $("reply").textContent = "豚豚在想…";
  }
  b.orderId = O.id;
  const data = await api(a, b);
  if (a === "talk" && data.helperAction) {
    routeForm();
    return;
  }
  if (a == "pool") {
    const url = location.origin + location.pathname + "#pool=" + data.poolKey;
    return pop(
      "本房间顺路池",
      `<p>发单前把这个入口交给顺路同学。多人可加入，15 分钟有效，重新生成会替换旧入口。只在本房间内匹配。</p><img class="qr" alt="加入本房间" src="${data.qr}"><input readonly id="guestLink" value="${e(url)}">` +
        btn("copy", "复制链接"),
    );
  }
  if (a == "ping") {
    sync(data);
    if ($("answer")) $("answer").textContent = data.answer;
    if (!H && freshGates().some((r) => !readGates.has(r.id))) showGate(true);
    return;
  }
  if (a == "review") {
    sync(data);
    return risk();
  }
  if (a == "chat") {
    chatHistory[chatStyle] = [...b.history, { question: b.text, answer: data.answer }].slice(-2);
    if ($("reply"))
      $("reply").innerHTML = e(data.answer) + (data.helperAction ? row(primary("helpNow", "我要帮忙")) : "");
    return;
  }
  if (a == "clear" || a == "talk" || a == "redo") {
    pending = "";
    chatHistory = {};
  }
  modal.close();
  tab = "home";
  sync(data);
  if ((isShowing || window.topic) && ["pickOne","yes","near","talk","redo","star"].some(prefix=>a.startsWith(prefix))) window.scrollTo(0,0);
  if (a == "ride" || a == "volunteer") window.scrollTo(0, 0);
  if (a === "volunteer") activeSearch = null;
  if (a == "court") return courtPass(data);
  if (a == "inviteAdvisor") {
    const url = location.origin + location.pathname + "#mediate=" + data.advisor;
    return pop(
      "限一位调解人",
      `<p>只给双方信任的同学。重新生成会替换旧链接，到期失效。</p><input id="guestLink" readonly value="${e(url)}">` +
        btn("copy", "复制链接"),
    );
  }
  if (a == "ticket") {
    const url = location.origin + location.pathname + "#guest=" + data.ticket;
    pop(
      "交给接单同学",
      `<p>只给本单的接单人。一次有效，最晚 3 分钟失效，邀约结束后作废。接管后本机不能代操作。</p>${data.qr ? `<img class="qr" src="${data.qr}" alt="专属邀请码">` : ""}<input readonly id="guestLink" value="${e(url)}">${btn("copy", "复制链接")}`,
    );
  }
  if (["switch", "clear", "buy", "agree", "receive", "found", "collect", "drop"].includes(a))
    window.scrollTo(0, 0);
}
document.addEventListener("click", async (ev) => {
  const n = ev.target.closest("[data-a]");
  if (!n) return;
  if (locked) {
    tip("上一项正在处理，请稍候再点。");
    return;
  }
  const a = n.dataset.a;
  locked = true;
  n.disabled = true;
  const old = n.textContent;
  let waiting;
  if (window.topic && ["talk","redo","sendChat"].includes(a)) {
    const started = Date.now();
    const query = a==="sendChat" ? "正在等豚豚回复" : "正在核对需求";
    const message = a==="sendChat" ? $("reply") : $("feedback");
    if (message) message.textContent = "";
    waiting = setInterval(() => {
      const sec = Math.floor((Date.now()-started)/1000);
      if(n.isConnected)n.textContent = query+" · "+sec+" 秒";
      if(sec>=8&&message?.isConnected){
        message.textContent=a==="sendChat"?"仍在等模型回复，聊天不会改变委托。":"仍在等待模型解析，尚未开始本轮询价。原话已保留，请勿重复提交。";
      }
    }, 1000);
  }
  if ((isShowing || window.topic) && a === "switch") n.textContent = "正在切换…";
  if (["talk", "redo"].includes(a)) {
    n.textContent = "豚豚在整理…";
    $("feedback").textContent = "";
  }
  try {
    await action(a);
  } catch (ex) {
    if (a === "sendChat" && $("reply")) $("reply").textContent = "暂未回复。" + ex.message;
    else if (["talk","redo"].includes(a) && $("feedback")){
      $("feedback").textContent=ex.message;
      if(window.topic)n.dataset.retry="true";
    }else tip(ex.message);
  } finally {
    clearInterval(waiting);
    n.disabled = false;
    n.textContent = n.dataset.retry ? "核对后重试 ↗" : old;
    locked = false;
  }
});
async function boot() {
  const mail=location.hash.match(/^#letter=([\w-]{40})$/);
  if(window.topic?.id===12 && mail)return letterEntry(mail[1]);
  seat = location.hash.match(/^#court=([\w-]{40})$/)?.[1];
  if (seat) return courtStart();
  advisor = location.hash.match(/^#mediate=([\w-]{40})$/)?.[1];
  if (advisor) {
    history.replaceState(null, "", location.pathname);
    token = null;
    $("identity").textContent = "调解人 · 仅可建议";
    document.querySelector("nav").style.display = "none";
    let fact;
    try {
      fact = await api("facts", {}, advisor);
    } catch (err) {
      stop(err.message);
      return;
    }
    $("content").innerHTML = card(
      `<h2>受邀调解</h2><p>${e(fact.reason)} · ${fact.delivered ? "有送达记录" : "尚无送达记录"}</p><p>登记餐费 ${money(fact.cost)}，担保中 ${money(fact.held)}。请在 ${new Date(fact.due * 1000).toLocaleTimeString()} 前提出一次建议，不会直接结算。</p>` +
        input("suggested", "建议退给求助人的积分", "", "number") +
        primary("advise", "提交一次建议"),
    );
    return;
  }
  poolInvite = location.hash.match(/^#pool=([\w-]{40})$/)?.[1];
  if (poolInvite) {
    history.replaceState(null, "", location.pathname);
    $("content").innerHTML = card("<h2>同学邀请你报顺路</h2>" + btn("postRoute", "填写路线"));
    routeForm(true);
    return;
  }
  const m = location.hash.match(/^#guest=([\w-]{40})$/);
  if (m) history.replaceState(null, "", location.pathname);
  try {
    sync(await api(m ? "join" : token ? "state" : "new", {}, m ? m[1] : token));
  } catch (ex) {
    stop(ex.message);
  }
}
if (location.protocol === "file:") {
  $("identity").textContent="离线资料";
  document.querySelector("nav").hidden=true;
  document.querySelector("nav").style.display="none";
  document.querySelector("footer").style.display="none";
  $("content").innerHTML=card('<h2>查看这一单是怎么谈成的</h2><p>这里是本地资料。大模型协商需要连接线上服务，只有点开在线入口才会创建房间。</p><p><a href="https://projects.wuduoyi.cn/t02/">去线上发单或接单 ↗</a></p><p><a href="../docs/T02-逐题讲解.html">离线看六题讲解和测试原件</a></p>');
  $("aside").innerHTML=card('<h3>继续离线查看</h3><p><a href="diaries.html">三份豚豚日记</a></p><p><a href="protocol.html">A2A 协议</a></p><p><a href="guide.html">使用指南</a></p>');
} else {
  boot().then(async()=>{
    if(location.hash==="#activity" && typeof activity==="function" && S && !H && !modal.open){
      history.replaceState(null,"",location.pathname);
      try {await activity()} catch(error){tip(error.message)}
    }
  });
  setInterval(refresh,1700);
  setInterval(clock,500);
}
