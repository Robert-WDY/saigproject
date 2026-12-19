"use strict";
const el = (id) => document.getElementById(id);
const main = el("main"),
  modal = el("modal");
const e = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const n = (x) => ((x || 0) / 100).toFixed(2).replace(/\.00$/, "");
const stamp = (t) =>
  new Date(t * 1000).toLocaleTimeString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
const options = (xs, v) => xs.map((x) => `<option ${x === v ? "selected" : ""}>${e(x)}</option>`).join("");
const title = (label, i, more = "") =>
  `<div class="panelhead"><h3>${i ? icon(i, 20) : ""}${e(label)}</h3>${more}</div>`;
const pill = (s, c = "") => `<span class="pill ${c}">${e(s)}</span>`;
const btn = (text, act, cls = "", ico = "", attr = "") =>
  `<button type="button" class="${cls}" data-act="${e(act)}" ${attr}>${ico ? icon(ico) : ""}${e(text)}</button>`;
const check = (key, txt, v = false) =>
  `<label class="check"><input type="checkbox" id="${key}" ${v ? "checked" : ""}><span>${txt}</span></label>`;
const note = (text, cls = "good", ico = "shield") =>
  `<div class="note ${cls}">${icon(ico)}<div>${text}</div></div>`;
const tool = (ico, name, act, extra = "") =>
  `<button class="toolrow" data-act="${act}">${icon(ico, 18)}<span class="grow">${name}</span>${extra}${icon("next", 16)}</button>`;
const val = (id) => el(id)?.value?.trim() ?? "";
const yes = (id) => !!el(id)?.checked;
const who = (i) => (i === -1 ? "调解员" : cfg.names[i] || "同学");
const avatar = (i) =>
  `<span aria-hidden="true" class="ava v${Math.abs(i) % 6}">${e(who(i).slice(-1))}</span>`;
const slotText = (t) => (t.after ? e(t.after) + " 至 " + e(t.time) : e(t.time) + " 前");
const planText = (p) =>
  p ? (p.collect ? e(p.collect) + " 到店，" : "") + e(p.meet) + " 碰面，最多等 " + e(p.wait) + " 分钟" : "";
const pickupText = (p) =>
  p?.together
    ? e(p.by) + " 在" + e(p.place) + (p.counter ? " · " + e(p.counter) : "") + "会合，一起搬运"
    : p
      ? "先到 " +
        e(p.place) +
        (p.counter ? " · " + e(p.counter) : "") +
        (p.ready ? "，最早 " + e(p.ready) + " 可取" : "") +
        (p.by ? "，" + e(p.by) + " 前取件" : p.ready ? "" : " 取件") +
        (p.prepaid ? "（求助人称已付款）" : "（无需垫付）")
      : "";
const termsLine = (t) =>
  `${e(t.item)} · ${t.pickup ? pickupText(t.pickup) + " → " : ""}${e(t.place)} · ${slotText(t)} · ${e(t.fee)} 积分`;
const choices = [
  ["rice", "带份午饭", "帮我带份鸡腿饭，不辣，12:30 前送到图书馆门口，给 4 积分。"],
  ["rain", "送把雨伞", "下雨了，可以送把伞到教学楼门口吗？下午三点前，给 3 积分。"],
  [
    "book",
    "捎份资料",
    "今晚能帮我去东门的蓝鲸打印店吗？我有两本装订好的课程报告，已经付过钱了。店里八点就关门，我 20:25 到 20:40 在活动中心门口接，给 8 个积分。",
  ],
  ["chat", "还没想好", "谁能帮我带份饭呀？我还没下课。"],
  [
    "bag",
    "捎束花",
    "帮我从东门花店取我订好付过钱的那束向日葵，别压着了。12:20 才能取，12:40 前送到图书馆门口，给 9 积分。",
  ],
];
const actionLabels = { pay: "费用", meet: "见面", loc: "位置" };
const responses = { yes: "已同意", no: "已拒绝", blocked: "已作废", expired: "已过期", pending: "等你决定" };
const taskStatus = {
  veto: "代理婉拒",
  waiting: "等对方本人",
  responding: "正在回信",
  routing: "询问中",
  offered: "等你确认",
  skipped: "已谢绝",
  declined: "本人婉拒",
  closed: "已结束",
  offline: "未能联络",
  selected: "双方已选定",
};
const steps = [
  ["起草", "draft"],
  ["询问", "asking", "empty"],
  ["约定", "sealing", "paired"],
  ["交接", "arrived", "disputed"],
  ["互评", "settled", "done"],
];
const titles = {
  draft: "拟一张互助单",
  asking: "正在替你找人",
  empty: "这轮暂时没人接",
  sealing: "双方豚豚正在核对",
  paired: "就按这版约定",
  arrived: "请确认是否交接",
  disputed: "这笔积分先不动",
  settled: "交接已结算",
  done: "这次互助完成了",
  cancelled: "已撤回这次求助",
  timeout: "等待超时，积分已退回",
  refunded: "已退回积分",
  idle: "暂时没有待办",
};
const goals = {
  ask: "问意向",
  revise: "改条件",
  offer: "回提议",
  confirm: "核对条款",
  ack: "回签",
  arrive: "报到",
  receive: "签收回执",
  rate: "密封评价",
  dispute: "暂停放款",
  refund: "退款回执",
  release: "调解回执",
  CancelTask: "结束协商",
  GetTask: "查任务",
};
const TKEY = "t02.v1";
goals.collect = "取件回执";
goals.gather = "会合回执";
goals.probe = "先比条件";
goals.invite = "转问本人";
taskStatus.standby = "暂不打扰";
taskStatus.outside = "超出委托";
let cfg,
  s,
  o,
  a,
  auth = {},
  tab = "order",
  busy = false,
  polling = false,
  connected = true,
  mode = "ready",
  selected = 0,
  stars = 0,
  target = 2,
  diaryIndex = 0,
  alertId,
  activeVersion,
  health = null,
  editCard = false;
let original = "",
  clockOffset = 0,
  tokenEpoch = 0;
const isOwner = () => a === 0;
const arb = () => a === -1;
const host = () => !!auth.host;
const getCand = (i) => o.candidates.find((x) => x.peer === i);
const pending = () =>
  s.chats?.reduce(
    (v, x) => v + (x.target === a ? Object.values(x.actions).filter((y) => y === "pending").length : 0),
    0,
  ) || 0;

function save() {
  sessionStorage.setItem(TKEY, JSON.stringify(auth));
  tokenEpoch++;
}
function linkPage(to, label, ico = "") {
  return `<a class="btn ghost tight" href="${to}" target="_blank" rel="noopener noreferrer">${ico ? icon(ico) : ""}${label}</a>`;
}
function notify(text) {
  const err = el("error");
  if (modal.open && err) {
    err.textContent = text;
    return;
  }
  const t = el("toast");
  t.textContent = text;
  t.classList.add("show");
  clearTimeout(alertId);
  alertId = setTimeout(() => t.classList.remove("show"), 3600);
}
function show(heading, body, wide = false, locked = false) {
  modal.className = wide ? "wide" : "";
  modal.innerHTML = `<div class="dialoghead"><h2 id="dialogTitle">${e(heading)}</h2>${btn("", "close", "ghost", "close", 'aria-label="关闭"')}</div><div class="dialogbody stack">${body}</div><div role="alert" id="error"></div>`;
  activeVersion = locked ? s.rev : null;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function close() {
  if (modal.open) modal.close();
  activeVersion = null;
}
function setBusy(on, button) {
  busy = on;
  el("loading").hidden = !on;
  if (button?.isConnected) {
    button.disabled = on;
    if (on) {
      button.dataset.was = button.innerHTML;
      button.textContent = "请稍候…";
    } else if (button.dataset.was) {
      button.innerHTML = button.dataset.was;
    }
  }
}
async function request(path, data, token = auth.token, base = "api/") {
  const c = new AbortController(),
    tm = setTimeout(() => c.abort(), 23000);
  try {
    const r = await fetch(base + path, {
      method: data === null ? "GET" : "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(base === "" ? { "A2A-Version": "1.0" } : {}),
      },
      body: data === null ? undefined : JSON.stringify(data),
      cache: "no-store",
      credentials: "omit",
      signal: c.signal,
    });
    let obj;
    try {
      obj = await r.json();
    } catch {
      throw Error("连接中断，请刷新核对进度。");
    }
    if (!r.ok) {
      let x = Error(typeof obj.error === "string" ? obj.error : "服务暂时不可用。");
      x.status = r.status;
      throw x;
    }
    return obj;
  } catch (err) {
    if (err.status) throw err;
    throw Error("暂时没收到回执。请刷新确认结果，不要连续操作。");
  } finally {
    clearTimeout(tm);
  }
}
function resetPage() {
  a = s.actor;
  o = s.order;
  tab = "order";
  target = a === 0 ? 2 : 0;
  stars = 0;
  diaryIndex = 0;
  editCard = false;
  original = "";
  selected = 0;
}
function applyState(v, reset = false) {
  const prev = o?.phase;
  s = v;
  o = s.order;
  a = s.actor;
  if (reset) {
    main.replaceChildren();
    resetPage();
  }
  if (o.phase !== prev) {
    editCard = false;
    stars = 0;
    diaryIndex = 0;
  }
  clockOffset = s.now * 1000 - Date.now();
  if (activeVersion !== null && activeVersion !== undefined && activeVersion !== s.rev && modal.open) {
    close();
    notify("进度刚刚变化，请重新查看并确认。");
  }
  document.title = who(a) + " · " + (s.phaseNames[o.phase] || "豚豚互助");
  render();
}
async function act(op, args = {}, after = "") {
  const before = s.rev;
  if (activeVersion != null && modal.open && before !== activeVersion) {
    close();
    throw Error("请重新核对最新条件。");
  }
  const v = await request("act", { rev: before, order: o.id, op, ...args });
  close();
  if (after) tab = after;
  if (op === "new" || op === "clear") {
    original = "";
    selected = 0;
    editCard = false;
    diaryIndex = 0;
  }
  if (op === "draft") {
    original = "";
    selected = -1;
    editCard = true;
  }
  applyState(v);
  if (!["answer", "ask", "privacy", "risk", "verify"].includes(op))
    window.scrollTo({ top: 0, behavior: "instant" });
  if (op === "ask" || op === "answer") el("chatLog")?.scrollTo(0, el("chatLog").scrollHeight);
}
function sessionLost(message) {
  close();
  mode = "exit";
  el("nav").innerHTML = "";
  el("tools").innerHTML = "";
  el("foot").innerHTML = "";
  main.innerHTML = `<section class="welcome"><img src="fin.svg" alt=""><h2>${e(message)}</h2><p>邀请仅可使用一次。可以请发起人重新邀请，或独立体验一个新房间。</p>${btn("独立开一场", "newroom", "primary", "plus")} ${btn("重新连接", "reload", "ghost", "refresh")}</section>`;
}
async function boot(force = false) {
  mode = "starting";
  close();
  try {
    const match = location.hash.match(/^#join=([a-zA-Z0-9_-]{40})$/);
    cfg = await request("config", null, "");
    if (match && !force) {
      const x = await request("join", { ticket: match[1] }, "");
      history.replaceState(null, "", location.pathname+"?classic");
      auth = { token: x.token };
      save();
    } else {
      auth = force ? {} : JSON.parse(sessionStorage.getItem(TKEY) || "{}");
      if (!auth.token) {
        const x = await request("create", {}, "");
        auth = { ...x, owner: x.token };
        save();
      }
    }
    const v = await request("state", null);
    connected = true;
    mode = "ready";
    applyState(v, true);
    window.scrollTo(0, 0);
    request("health", null, "")
      .then((h) => {
        health = h;
        updateHealth();
      })
      .catch(() => {
        health = null;
        updateHealth();
      });
  } catch (x) {
    sessionLost(x.message);
  }
}
function updateHealth() {
  const box = el("health");
  if (box)
    box.innerHTML = health?.ok
      ? `<i class="dot"></i> ${health.hosts} 个服务在线 · ${health.agents} 位虚构同学`
      : "正在核对 Agent 连接";
}
async function poll() {
  if (!s || mode !== "ready" || busy || polling || document.hidden) return;
  const epoch = tokenEpoch,
    rev = s.rev;
  polling = true;
  try {
    const v = await request("state?since=" + rev, null);
    if (epoch !== tokenEpoch || busy || rev !== s.rev) return;
    if (!connected) {
      connected = true;
      notify("已重新连接，进度已同步。");
    }
    clockOffset = v.now * 1000 - Date.now();
    if (!v.same && v.rev > s.rev) refreshInPlace(v);
  } catch (err) {
    if (epoch !== tokenEpoch || busy) return;
    if (err.status === 401) return sessionLost(err.message);
    if (connected) {
      connected = false;
      notify("正在重新连接，离线时不能确认。");
    }
  } finally {
    polling = false;
  }
}
function refreshInPlace(next) {
  // Keep unsubmitted edits while another participant acts. Never preserve
  // approval controls from a dialog or copy edits across identities.
  const same = next.actor === a && next.order.id === o.id;
  const fields = [];
  if (same && tab === "order" && o.phase === "draft" && next.order.phase === "draft") {
    fields.push(
      "sentence",
      "useModel",
      "dkind",
      "ditem",
      "dplace",
      "dtime",
      "dsource",
      "dshop",
      "dby",
      "dready",
      "dpre",
      "djoin",
      "dafter",
      "dfee",
    );
  }
  if (same && tab === "privacy") {
    fields.push("askText");
    if (JSON.stringify(s.acl[target]) === JSON.stringify(next.acl[target]))
      fields.push("allowBuilding", "allowHobby", "ban", "cap");
  }
  const memo = fields.filter((k) => el(k)).map((k) => [k, el(k).value, el(k).checked]);
  const focus = document.activeElement;
  const cursor = fields.includes(focus?.id) ? [focus.id, focus.selectionStart, focus.selectionEnd] : null;
  const details = fields.includes("ditem") ? [...main.querySelectorAll("details")].map((x) => x.open) : [];
  applyState(next);
  for (const [k, v, checked] of memo) {
    const n = el(k);
    if (n) {
      n.value = v;
      if (n.type === "checkbox") n.checked = checked;
    }
  }
  if (details.length)
    main.querySelectorAll("details").forEach((n, i) => {
      if (i < details.length) n.open = details[i];
    });
  if (cursor && el(cursor[0])) {
    const n = el(cursor[0]);
    n.focus({ preventScroll: true });
    if (cursor[1] !== null) n.setSelectionRange(cursor[1], cursor[2]);
  } else if (tab === "privacy") el("chatLog")?.scrollTo(0, el("chatLog").scrollHeight);
}
function updateClock() {
  const box = el("countdown");
  if (!box || !o?.until) return;
  const t = Math.max(0, Math.ceil(o.until - (Date.now() + clockOffset) / 1000));
  box.textContent = String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
}
function render() {
  const tabs = arb()
    ? [
        ["order", "flag", "调解席"],
        ["review", "shield", "异常复核"],
      ]
    : [
        ["order", "order", "互助单"],
        ["privacy", "shield", "授权与来信"],
        ["journal", "book", "豚豚日记"],
        ["protocol", "mesh", "A2A 实况"],
      ];
  el("nav").innerHTML = tabs
    .map(
      ([k, ico, label]) =>
        `<button class="${k === tab ? "on" : ""}" data-act="tab:${k}" ${k === tab ? 'aria-current="page"' : ""}>${icon(ico, 18)}${label}${k === "privacy" && pending() ? `<span class="count">${pending()}</span>` : ""}</button>`,
    )
    .join("");
  el("tools").innerHTML =
    `${host() ? btn("双人联演", "invitePicker", "ghost tight", "scan") : btn("退出联演", "leaveAsk", "ghost tight", "back")}<button class="picker" data-act="${host() ? "roles" : "me"}">${avatar(a)}${e(who(a))}${icon("down", 16)}</button>`;
  el("foot").innerHTML =
    `<span>旧版房间 · 积分与带饭首页分开 · 只用虚拟积分 · 不填写真实资料 · 闲置 24 小时后清理</span><div class="row">${linkPage("meal.html", "新版带饭", "home") + linkPage("legacy-guide.html", "现场指南", "help")}${linkPage("legacy-protocol.html", "协议文档", "code")}${host() ? btn("开新房间", "resetRoom", "link", "plus") : ""}</div>`;
  const text = val("askText"),
    draft = el("sentence")?.value;
  if (draft !== undefined) original = draft;
  const previous = tab === "privacy" && el("chatLog")?.scrollTop;
  main.innerHTML =
    tab === "privacy"
      ? privacyPage()
      : tab === "review"
        ? reviewPage()
        : tab === "journal"
          ? journalPage()
          : tab === "protocol"
            ? wirePage()
            : orderPage();
  if (text && el("askText")) el("askText").value = text;
  if (el("chatLog")) el("chatLog").scrollTop = previous || el("chatLog").scrollHeight;
  if (el("journalCanvas")) drawDiary();
  updateClock();
  updateHealth();
}
function statusBanner() {
  if (!host() && s.mode === "phone")
    return `<div class="context">${avatar(a)}<div class="grow"><b>${e(who(a))}的专属入口</b><p class="small">这台设备单独控制当前身份。</p></div>${btn("退出联演", "leaveAsk", "ghost tight", "back")}</div>`;
  if (a !== 0)
    return `<div class="context">${avatar(a)}<div class="grow"><b>正扮演${e(who(a))}本人</b><p class="small">本页只显示当前身份能看到的信息。</p></div>${btn("回到小禾", "switch:0", "soft tight", "back")}</div>`;
  return "";
}
function orderPage() {
  if (arb()) return statusBanner() + arbitration();
  if (o.phase === "draft") return draftPage();
  if (o.phase === "idle")
    return (
      statusBanner() +
      `<div class="grid"><section class="panel welcome"><img src="fin.svg" alt="">${o.invitationEnd ? `<div class="eyebrow">${stamp(o.invitationEnd.invitedAt)} 收到的邀请</div><h2>${o.invitationEnd.result === "declined" ? "你已婉拒，不用出发" : "这次邀请已结束，不用出发"}</h2><p>你们没有约成。这次不算失约，不扣积分，也不影响你的互助信用。</p>` : `<h2>现在没有需要你决定的事</h2><p>不合适的邀约已由豚豚挡下，也不会显示别人的订单。</p>`}<div class="row wraprow" style="justify-content:center">${btn("看看自己的接单条件", "policy", "soft", "settings")}${btn("向小禾的豚豚提问", "chat:0", "", "chat")}</div></section><aside class="stack">${wallet()}${quickMenu()}</aside></div>`
    );
  return (
    statusBanner() +
    `<div class="grid"><div class="stack">${summaryCard()}${["asking", "empty"].includes(o.phase) ? (isOwner() ? candidates() : invitation()) : handoff()}${timeline()}</div><aside class="stack">${wallet()}${connectionCard()}${quickMenu()}</aside></div>`
  );
}
function wallet() {
  const v = () => `<div class="balance"><strong>${n(s.balance)}</strong><span>可用积分</span></div>`;
  const frozen = isOwner() ? o.frozen : 0;
  return `<section class="panel">${title("我的积分", "wallet", isOwner() ? btn("限额", "limits", "link", "settings") : pill("仅限互助"))}
 <div class="between">${v()}<span class="tag ${frozen ? "amber" : "gray"}">${isOwner() ? "冻结 " + n(frozen) : o.frozen && o.winner === a ? "对方已冻结 " + n(o.frozen) : "虚拟账户"}</span></div>
 ${
   isOwner()
     ? `<div class="balanceTrack"><i style="width:${Math.min(100, (100 * (s.spent + frozen)) / s.daily)}%"></i></div>
 <div class="between small"><span>今日占用 ${n(s.spent + frozen)} / ${n(s.daily)}</span><span>单笔上限 ${n(s.single)}</span></div>`
     : ""
 }
 ${o.ledger?.length ? `<div class="rule"></div>${tool("order", "担保流水与状态图", "ledger", pill(o.ledger.length + " 笔", "gray"))}` : ""}</section>`;
}
function quickMenu() {
  return `<section class="panel">${title("我的豚豚", "bot", pill(s.policy.tone + "型"))}
 <div class="stack sm">${tool("shield", "授权与来信", "tab:privacy", pending() ? pill(pending() + " 项待定", "amber") : "")}
 ${tool("settings", isOwner() ? "性格与表达" : "我的接单条件", "policy")}
 ${tool("star", "互助信用", "credit", `<b class="teal">${s.credit.score.toFixed(1)}</b>`)}</div></section>`;
}
function connectionCard() {
  const last = o.wire.at(-1);
  return `<section class="panel">${title("豚豚之间", "mesh", btn("看实况", "tab:protocol", "link"))}
 <div class="small row" id="health"></div>
 ${
   last
     ? `<div class="rule"></div><div class="between"><b>${e(who(last.sender))} → ${e(who(last.dest))}</b>${pill(goals[last.purpose])}</div><div class="small" style="margin-top:8px">${o.wire.length} 条协议往来 · ${o.jobs ? o.jobs + " 条待回执" : "已收到回执"}</div>`
     : `<p class="desc" style="margin-top:10px">每轮最多问 3 位，只有符合对方条件才会提醒本人。</p><a class="btn link" target="_blank" rel="noopener noreferrer" href="replay.html">回看一笔协商 · 7 步 ${icon("next", 15)}</a>`
 }</section>`;
}
function draftPage() {
  const ready = editCard || !!o.texts.length;
  const hero = `<div class="hero"><img class="scene" src="bank.svg" alt=""><img class="mascot" src="fin.svg" alt="戴领巾的豚豚"><div class="eyebrow"><i class="dot"></i> ${e(s.policy.tone)}型豚豚 · 在线</div><h1>小禾，想请谁搭把手？</h1><p>告诉我你需要什么，我来问顺路的同学。<br>花积分、约见面，都等你点头。</p></div>`;
  const input = `<div class="inputbox"><textarea id="sentence" aria-label="跟豚豚说说你的需求" rows="2" maxlength="200" placeholder="${ready ? "继续补充，比如「改成 12:45，换到东门」" : "说说你需要什么帮助…"}">${e(original || (!ready && choices[selected]?.[2]) || "")}</textarea>
 <div class="actions">${btn(ready ? "重新起草" : "自己填卡", ready ? "clear" : "manual", "link", ready ? "refresh" : "edit")}
 ${btn(ready ? "补充到卡片" : "整理成任务卡", "draft", "primary major", "arrow")}</div></div>
 ${s.model ? `<label class="modelnotice"><input type="checkbox" id="useModel" ${sessionStorage.getItem("t02_optin") === "1" ? "checked" : ""}><span>让云端 Qwen 辅助识别预检后的这句话。默认用站内规则，请只填虚构资料。</span></label>` : `<div class="modelnotice">${icon("lock", 15)} 只整理草稿，未确认不会发出。请勿输入真实资料。</div>`}`;
  const examples = `<div class="examples"><span class="small">试一试</span>${choices.map(([ico, label], i) => btn(label, "example:" + i, i === selected ? "active" : "", ico)).join("")}</div>`;
  const left = !ready
    ? `<section class="panel flush">${hero}<div class="compose">${examples}${input}</div></section>`
    : `<section class="panel stack"><div class="between"><div><div class="eyebrow">只有自己可见</div><h2>先核对这张任务卡</h2></div>${pill("尚未发送", "gray")}</div>
 ${o.texts.length ? `<div class="bubblebox"><p>${e(o.texts.at(-1).text)}</p><small>${e(o.texts.at(-1).route.replaceAll("本地", "站内"))}</small></div>` : ""}
 <div class="row loose"><img width="50" src="fin.svg" alt=""><b>${e(s.prompt)}</b></div>
 ${termForm(o.draft, "d")}
 <div class="between wraprow">${btn("清空草稿", "clear", "ghost", "refresh")}${btn("核对后找人", "prepare", "primary major", "arrow")}</div>
 <details ${o.texts.length && Object.values(o.draft).some((x) => !x) ? "open" : ""}><summary>再跟豚豚补充一句</summary><div style="padding-top:12px">${input}</div></details></section>`;
  const how = `<section class="panel how">
 ${[
   ["bot", "豚豚先问", "每轮最多 3 位"],
   ["human", "双方拍板", "改条件要重新确认"],
   ["shield", "签收再结算", "有争议交给人工"],
 ]
   .map(
     ([i, h, t]) =>
       `<div><span class="mark">${icon(i, 20)}</span><div><b>${h}</b><small>${t}</small></div></div>`,
   )
   .join("")}</section>`;
  return `<div class="grid"><div class="stack">${left}${!ready ? how : ""}${o.texts.length > 1 ? draftLog() : ""}</div><aside class="stack">${wallet()}${quickMenu()}${connectionCard()}</aside></div>`;
}
function draftLog() {
  return `<details class="panel"><summary>这次补充过的话 · ${o.texts.length} 条</summary><div class="list">${o.texts.map((t) => `<div>${e(t.text)}<div class="small">${e(t.route.replaceAll("本地", "站内"))}</div></div>`).join("")}</div></details>`;
}

function field(label, key, content, i = "") {
  return `<label class="field" for="${key}"><span>${i ? icon(i, 16) : ""}${label}</span>${content}</label>`;
}
function termForm(t, prefix, fixed = false) {
  const f = prefix,
    src = t.pickup || {};
  const extra = fixed
    ? t.pickup || t.after
      ? `<div class="span note blue"><div>${pickupText(t.pickup)}${t.after ? "<div>求助人最早 " + e(t.after) + " 能交接。</div>" : ""}</div></div>`
      : ""
    : `<details id="stops" class="span extra" ${t.pickup || t.after ? "open" : ""}><summary>取件、起点会合或限定交接时段</summary><div class="form">
 ${field("取件或集合地点", f + "source", `<select id="${f}source"><option value="">无需取件</option>${options(cfg.places, src.place)}</select>`, "pin")}
 ${field("店名或服务台（选填）", f + "shop", `<input id="${f}shop" maxlength="12" placeholder="如 蓝鲸打印店" value="${e(src.counter)}">`)}
 ${field("最早可取（选填）", f + "ready", `<input id="${f}ready" type="time" min="06:00" max="22:30" value="${e(src.ready)}">`, "clock")}
 ${field("取件截止或集合时间", f + "by", `<input id="${f}by" type="time" min="06:00" max="22:30" value="${e(src.by)}">`, "clock")}
 <small class="span">知道商家备好时间再填「最早可取」。一起搬运只填集合时间。</small>
 ${field("最早交接（选填）", f + "after", `<input id="${f}after" type="time" min="07:00" max="22:30" value="${e(t.after)}">`, "clock")}
 <div class="span">${check(f + "join", "一起搬运。上面填写的是集合地点和集合时间。", src.together)}${check(f + "pre", "我已自行付清商品费用，无需垫付。", src.prepaid)}<small>只用虚构店名。不要填写取件码、手机号或截图。</small></div>
 </div></details>`;
  return `<div class="form">
 ${
   fixed
     ? `<div class="detail span"><small>物品 · 改物品需要重新求助</small><b>${e(t.item)} · ${e(t.kind)}</b></div>`
     : field("互助类别", f + "kind", `<select id="${f}kind">${options(cfg.kinds, t.kind)}</select>`, "bag") +
       field(
         "具体需要什么",
         f + "item",
         `<input id="${f}item" required placeholder="例：鸡腿饭（不辣）" maxlength="30" value="${e(t.item)}">`,
         "order",
       )
 }
 ${field("公共交接点", f + "place", `<select required id="${f}place"><option value="">选择一个地点</option>${options(cfg.places, t.place)}</select>`, "pin")}
 ${field("最晚送达（模拟当天）", f + "time", `<input required id="${f}time" type="time" min="07:00" max="22:30" value="${e(t.time)}">`, "clock")}
 ${extra}
 ${
   fixed && !src.together
     ? `<details class="span extra" ${t.plan || t.pickup ? "open" : ""}><summary>商量具体碰面时间和等候上限</summary>
 <div class="form">
 ${t.pickup ? field("预计到店", f + "collect", `<input id="${f}collect" type="time" min="${e(t.pickup.ready || "06:00")}" max="${e(t.pickup.by || "22:30")}" value="${e(t.plan?.collect)}">`, "clock") : ""}
 ${field("约几点碰面", f + "meet", `<input id="${f}meet" type="time" value="${e(t.plan?.meet)}">`, "clock")}
 ${field("最多等几分钟", f + "wait", `<input id="${f}wait" type="number" min="0" max="30" inputmode="numeric" placeholder="0 至 30" value="${e(t.plan?.wait)}">`, "clock")}
 <small class="span">${t.pickup?.ready ? "最早 " + e(t.pickup.ready) + " 可取，请约定到店时间、交接和等待上限。" : "全部留空表示只约交接期限。填了会请对方一起确认。"}</small></div></details>`
     : ""
 }
 <div class="span row loose feeinput">${field("跑腿积分", f + "fee", `<input required inputmode="decimal" placeholder="0 至 50" id="${f}fee" maxlength="5" value="${e(t.fee)}">`, "coin")}
 <p class="small grow">只算虚拟跑腿积分，不含商品价格。<br>商品由求助人自行准备，不帮忙垫付。</p></div></div>`;
}
function readTerms(p, base, partial = false) {
  const t = base ? { kind: base.kind, item: base.item } : { item: val(p + "item"), kind: val(p + "kind") };
  for (const k of ["item", "place", "time", "fee"]) {
    const node = el(p + k);
    if (node) {
      if (!partial && (!node.value.trim() || !node.checkValidity())) {
        node.focus();
        node.reportValidity();
        throw Error("请把任务卡补充完整。");
      }
      t[k] = val(p + k);
    }
  }
  if (base) {
    if (base.pickup) t.pickup = base.pickup;
    if (base.after) t.after = base.after;
    const collect = val(p + "collect"),
      meet = val(p + "meet"),
      wait = val(p + "wait");
    if (base.pickup?.ready && !collect) throw Error("请填到店时间，最早 " + base.pickup.ready + " 可取。");
    if (collect || meet || wait) {
      if (!meet || (base.pickup && !collect) || !/^([0-9]|[12]\d|30)$/.test(wait))
        throw Error("约具体时间时，请补齐时间与最长等候分钟数。");
      if (meet > t.time || (t.after && meet < t.after)) throw Error("碰面时间要在约定时段内。");
      if (collect && base.pickup?.ready && collect < base.pickup.ready)
        throw Error("到得太早，" + base.pickup.ready + " 才能取。");
      if (collect && base.pickup.by && collect > base.pickup.by) throw Error("来不及取件，建议换个安排。");
      t.plan = { collect, meet, wait: +wait };
    }
  } else {
    const pick = {
      place: val(p + "source"),
      counter: val(p + "shop"),
      by: val(p + "by"),
      prepaid: yes(p + "pre"),
    };
    if (val(p + "ready")) pick.ready = val(p + "ready");
    if (yes(p + "join")) {
      if (pick.ready) throw Error("一起搬运只填集合时间，请清空最早可取。");
      pick.together = true;
      pick.prepaid = false;
      if (!partial && !pick.by) throw Error("一起搬运需要约定集合时间。");
    }
    if (Object.values(pick).some(Boolean)) {
      if (!partial && !pick.place) {
        el("stops").open = true;
        el(p + "source").focus();
        throw Error("请选取件点，或清空店名、取件时间和付款标记。");
      }
      t.pickup = pick;
    }
    if (val(p + "after")) t.after = val(p + "after");
  }
  if (!partial && (!/^(0|[1-9]\d?)(\.\d{1,2})?$/.test(t.fee) || +t.fee > 50))
    throw Error("请填 0 到 50 的虚拟积分，最多两位小数。");
  if (!partial && t.after && t.time < t.after) throw Error("最晚交接不能早于求助人能到的时间。");
  if (!partial && t.pickup?.ready && t.pickup.ready > (t.pickup.by || t.time))
    throw Error("最早可取时间不能晚于取件或交接期限。");
  if (!partial && t.pickup?.by && t.pickup.by > t.time) throw Error("请把取件时间设在交接之前。");
  return t;
}
function termsView(t, before) {
  const v = (k, i, l, suffix = "") => {
    const diff = before && before[k] !== t[k] && (k !== "fee" || Number(before[k]) !== Number(t[k]));
    return `<div class="${diff ? "change" : ""}"><small>${icon(i, 16)}${l}</small><div>${diff ? `<del>${e(before[k])}</del>` : ""}<strong>${e(t[k])}${suffix}</strong></div></div>`;
  };
  return `<div class="terms">${t.pickup ? `<div class="span pickup"><small>${icon("bag", 16)}${t.pickup.together ? "起点安排" : "取件安排"}</small><strong>${pickupText(t.pickup)}</strong><small>${t.pickup.together ? "请双方确认起点和终点。会合后仍需到达终点再签收。" : "未备好、过时或要补款就暂停。凭据由本人私下处理，豚豚不代传。"}</small></div>` : ""}${v("item", "bag", "需要") + v("place", "pin", "公共交接点") + v("time", "clock", t.after ? "最早 " + e(t.after) + " · 最晚" : "最晚送达") + v("fee", "coin", "跑腿积分")}
 ${t.plan ? `<div class="span ${before ? "change" : ""}"><small>${icon("clock", 16)}具体约定</small><strong>${planText(t.plan)}</strong></div>` : before?.plan ? '<div class="span change"><strong>不再指定碰面时间和等待上限</strong></div>' : ""}</div>`;
}
function summaryCard() {
  const selected = o.deal || o.base,
    step = steps.findIndex((x) => x.includes(o.phase));
  let heading = titles[o.phase];
  if (o.phase === "asking") {
    const ready = o.candidates.filter((x) => x.state === "offered").length;
    heading = a
      ? getCand(a).state === "offered"
        ? "等小禾确认这版提议"
        : "小禾想请你搭把手"
      : ready
        ? `有 ${ready} 份提议等你确认`
        : "豚豚正在帮你问";
  }
  return `<section class="panel summary">
 <div class="between wraprow"><div class="eyebrow">${icon("order", 17)} 互助单 · ${e(o.id.slice(0, 8).toUpperCase())}</div>
 ${o.until ? `<span class="pill amber">${icon("clock", 14)}<span id="countdown"></span> 后自动退回</span>` : pill(s.phaseNames[o.phase] || "已结束", o.phase === "disputed" ? "amber" : "")}</div>
 <h2>${heading}</h2>
 ${a > 0 && o.phase === "asking" ? note("约好前请先别出发。婉拒或没约成，都不算失约。", "blue", "clock") : ""}
 ${step < 0 ? "" : `<ol class="steps">${steps.map(([t], j) => `<li class="${j < step ? "passed" : j === step ? "now" : ""}"><span>${j < step ? icon("check", 14) : j + 1}</span>${t}</li>`).join("")}</ol>`}
 ${termsView(selected, o.deal ? o.base : null)}
 <div class="between wraprow infoBar">
 <span class="row small">${icon("lock", 16)} ${o.phase === "done" || o.phase === "settled" ? "已完成结算" : o.frozen ? "已冻结 " + n(o.frozen) + " 积分 · 尚未放款" : o.until ? "未放款 · 只发送任务卡" : "当前没有冻结积分"}</span>
 ${isOwner() && o.until ? btn("撤回求助", "cancelAsk", "link danger") : btn("查看流水", "ledger", "link")}
 </div></section>`;
}
function control(i, label) {
  if (!host()) return "";
  return s.external.includes(i)
    ? pill("对方已接管", "blue")
    : `${btn(label || "扮演" + who(i), "switch:" + i, "soft tight", "switch")}${btn("扫码邀请", "invite:" + i, "tight", "scan")}`;
}
function comparison(list) {
  const offered = list.filter((c) => c.state === "offered"),
    waiting = list.filter((c) => c.state === "waiting");
  const lead = { 温柔: "我帮你比过了。", 爽快: "对比结果如下。", 活泼: "有回音啦！" }[s.policy.tone];
  const diffs = (c) => {
    const p = c.proposal,
      d = Math.round(+p.fee * 100) - o.frozen,
      arr = [];
    if (d) arr.push(d > 0 ? "多 " + n(d) + " 分" : "少 " + n(-d) + " 分");
    if (p.place !== o.base.place) arr.push("换到" + e(p.place));
    if (p.time !== o.base.time) arr.push("改为 " + e(p.time));
    if (p.plan) arr.push(planText(p.plan));
    return arr.join("，") || "原条件";
  };
  const mode = o.delegation
    ? "你授权我在 " + e(o.delegation.cap) + " 分内逐一转问，时间地点不变。同价按原排序。"
    : "";
  if (offered.length) {
    const noteText = offered.map((c) => who(c.peer) + "本人提议按" + diffs(c) + "交接").join("。");
    return note(lead + noteText + "。还没替你同意，选定一位后其他邀约会关闭。", "blue", "bot");
  }
  if (o.phase === "empty")
    return mode ? note(mode + "这一轮没有约成。再问一轮也会沿用这个限制。", "blue", "bot") : "";
  const compared = waiting.map((c) => who(c.peer) + "的豚豚建议" + diffs(c)).join("。");
  const rest = list.filter((c) => c.state === "standby").length;
  return note(
    mode +
      (compared ? (mode ? "" : lead) + compared + "。" : "正在核对其他豚豚的回复。") +
      (rest ? "另有 " + rest + " 位备选，婉拒或换人后才会提醒下一位。" : "") +
      (waiting.length
        ? '<div class="small" style="margin-top:6px">还要本人点头。单人点「扮演」，两人点「扫码邀请」。</div>'
        : ""),
    "blue",
    "bot",
  );
}
function candidates() {
  const list = o.candidates.filter((c) => c.round === o.round);
  const group = { offered: 0, waiting: 1, responding: 2, routing: 3, standby: 4, outside: 5 };
  const ranked = list.slice().sort((x, y) => (group[x.state] ?? 6) - (group[y.state] ?? 6));
  return `<section class="panel">
 ${title("第 " + o.round + " 轮 · 只问了 " + list.length + " 位", "mesh", btn("为什么选他们", "ranking", "link"))}
 ${comparison(list)}
 <div class="peers">${ranked.map(peerCard).join("")}</div>
 ${o.phase === "empty" ? `<div class="stack sm"><p class="desc">${o.more ? "不会重复问已拒绝的人。下一轮只会向新候选发送原卡。" : "已没有可联络的候选。撤回后可以重新拟单。"}</p><div class="row wraprow">${o.more ? btn("再问 " + Math.min(o.more, 3) + " 位", "nextAsk", "primary", "refresh") : ""}${btn("撤回并退回积分", "cancelAsk")}</div></div>` : ""}
 <div class="between wraprow"><span class="small">共联系 ${o.candidates.length} 位，每轮最多 3 位</span>${btn("模拟等到超时", "timeoutAsk", "link", "clock")}</div>
 </section>`;
}
function peerCard(c) {
  const i = c.peer,
    can = ["waiting", "offered"].includes(c.state),
    offer = c.state === "offered";
  let more = "";
  if (can) {
    more = `<div class="quote">${offer ? termsView(c.proposal, c.request) : `<p>${e(c.reason)}</p><div class="small">${termsLine(c.proposal)}</div>`}</div>
  <div class="row wraprow">
   ${offer ? btn("核对并确认", "choose:" + i, "primary", "check") : control(i)}
   ${btn("再商量", "revise:" + i, "tight", "edit")}
   ${btn("问豚豚", "chat:" + i, "ghost tight", "chat")}
   ${btn("换一位", "passAsk:" + i, "ghost tight")}
  </div>`;
  }
  return `<article class="peer ${offer ? "offer" : ""}">
 <div class="row"><div class="row grow">${avatar(i)}<div><h3>${e(who(i))}</h3><small>${offer ? "本人已确认 · 第 " + c.version + " 版" : can ? "尚未承诺" : ["outside", "standby"].includes(c.state) ? e(c.proposal.fee) + " 积分 · " + e(c.proposal.place) + " · " + slotText(c.proposal) + " · 未提醒本人" : e(c.reason && c.state === "veto" ? c.reason : "本轮已结束")}</small></div></div>
 ${pill(taskStatus[c.state], can ? "amber" : "gray")}</div>${more}</article>`;
}
function invitation() {
  const c = getCand(a);
  if (!c) return "";
  if (c.state === "offered" || c.state === "responding") {
    return `<section class="panel stack">${title("你的提议", "chat", pill("第 " + c.version + " 版"))}${termsView(c.proposal, c.request)}
  ${note("你已经同意这版条件。对方确认前，仍可以撤回或提出新条件。", "warm", "clock")}
  <div class="row wraprow">${btn("回小禾视角", "switch:0", "primary", "back", host() ? "" : "hidden")}${btn("修改提议", "offerForm:" + a, "", "edit")}${btn("撤回提议", "declineAsk:" + a, "ghost danger")}</div>
  </section>`;
  }
  return `<section class="panel stack">
 <div class="row loose"><img src="fin.svg" width="58" alt=""><div><h3>你的豚豚先筛过了</h3><p class="desc">没有透露你的日程和住处。你可以拒绝，不需要解释。</p></div></div>
 <div class="note blue"><div><b>给你的建议</b><p>${termsLine(c.proposal)}</p><small>${c.request.fee !== c.proposal.fee ? "按你设置的最低积分给出了建议。" : "可以直接同意，或调整时间、地点和积分。"}</small></div></div>
 <div class="row wraprow">${btn("核对条件并回复", "offerForm:" + a, "primary major", "arrow")}${btn("这次不方便", "declineAsk:" + a, "", "close")}${btn("先问小禾", "chat:0", "link", "chat")}</div>
 </section>`;
}
function handoff() {
  const i = o.winner,
    me = who(a),
    other = isOwner() ? i : 0;
  const go =
    host() && isOwner() && i != null
      ? control(i, "扮演" + who(i))
      : host() && a !== 0
        ? btn("回到小禾", "switch:0", "soft", "back")
        : "";
  const dy = btn("打开这篇日记", "tab:journal", "soft", "book");
  const restart = btn("再发一单", "new", "primary", "plus");
  let text = "",
    actions = "",
    extra = "";
  switch (o.phase) {
    case "sealing":
      text = "正在核对两端的价格、时间、地点与版本。收到双方回执后才能开始交接。";
      break;
    case "paired":
      if (o.deal.pickup?.together && !o.collected) {
        text = isOwner()
          ? "请和" + who(i) + "在约定的起点会合。到终点后再确认完成。"
          : "请与小禾在起点会合，完成搬运后再到终点报到。";
        actions = isOwner() ? go : btn("已在起点会合", "collectAsk", "primary major", "pin");
        break;
      }
      if (o.deal.pickup && !o.collected) {
        text = isOwner()
          ? "先等" + who(i) + "本人报告取件结果。请自己私下处理凭据，勿在这里发取件码。"
          : "未备好、已过时或需要补款，请停止取件，点下方申请调解。";
        actions = isOwner()
          ? go
          : btn("物品已取到", "collectAsk", "primary major", "bag") +
            btn("无法取件", "pickupFail", "danger", "flag");
        break;
      }
      text = isOwner()
        ? who(i) + "已确认条件，等对方本人报告到达。"
        : "小禾确认了这版条件。请在实际到达约定的公共地点后报到。";
      if (o.collected) text = (o.deal.pickup.together ? "已在起点会合。" : "已报告取件，未垫付。") + text;
      actions = isOwner() ? go : btn("我已到达", "arriveAsk", "primary major", "pin");
      break;
    case "arrived":
      text = isOwner()
        ? who(i) + "已报告到达。只有你拿到物品并确认后，积分才转给对方。"
        : "已通知小禾。报到不会触发放款，请等待对方本人签收。";
      actions = isOwner() ? btn("核对签收与放款", "receiveAsk", "primary major", "check") : go;
      break;
    case "disputed":
      text = "问题已移交调解员。" + o.dispute + "。双方都不能自行放款或退款。";
      actions = control(-1, "进入调解席");
      break;
    case "settled":
    case "done": {
      const mine = o.ratings[String(a)],
        theirs = Object.hasOwn(o.ratings, String(other));
      text = `${o.arbiter ? "调解员已核实交接。" : "小禾已确认签收。"}${e(who(i))} 收到 ${o.deal.fee} 积分。`;
      if (!mine) {
        extra = `<div class="rating"><h3>给${e(who(other))}评几颗星？</h3><p class="small">两人都评完才公开星数。评价一经提交不能修改。</p>
    <div class="row" id="stars">${[1, 2, 3, 4, 5].map((x) => btn("", "star:" + x, "star", "star", `aria-label="${x} 星" aria-pressed="false"`)).join("")}</div>
    ${btn("提交评价", "rate", "primary", "check", 'id="rateBtn" disabled')}</div>`;
        actions = dy;
      } else if (!theirs) {
        extra = note("你的评价已密封，等另一方评完再一起公开。", "good", "lock");
        actions = go + dy;
      } else {
        extra = `<div class="smallgrid"><div class="detail"><small>你给对方</small><b>${mine} 星</b></div><div class="detail"><small>对方给你</small><b>${o.ratings[String(other)]} 星</b></div></div>`;
        actions = dy + btn("查看信用变化", "credit", "", "star") + (isOwner() ? restart : go);
      }
      if (isOwner() && o.phase === "settled") actions += btn("归档未完互评", "archiveAsk", "link");
      break;
    }
    case "timeout":
    case "cancelled":
    case "refunded":
      text =
        o.phase === "timeout"
          ? "超时前未达成双方约定。冻结积分已全部退回。"
          : o.phase === "cancelled"
            ? "没有成交。冻结积分已全部退回，本次撤回不影响信用。"
            : "人工调解已退回冻结积分，不再放款。";
      actions = (isOwner() ? restart : go) + dy;
  }
  const canDispute = ["paired", "arrived"].includes(o.phase);
  return `<section class="panel stack">
 <div class="row loose">${i !== null ? avatar(i) : '<img src="fin.svg" width="48" alt="">'}<div><h3>${i !== null ? "小禾 与 " + e(who(i)) : e(s.phaseNames[o.phase])}</h3><p class="desc">${e(text)}</p></div></div>
 ${extra}<div class="row wraprow">${actions}</div>
 ${canDispute ? `<div class="between wraprow">${btn("问对方的豚豚", "chat:" + other, "link", "chat")}${btn("交接有问题，暂停放款", "disputeAsk", "link danger", "flag")}</div>` : ""}
 </section>`;
}
function timeline() {
  const rows = o.events.slice().reverse();
  if (!rows.length) return "";
  return `<section class="panel">${title("谁做了什么", "clock", btn("协议实况", "tab:protocol", "link"))}
 <div class="timeline">${rows.slice(0, 5).map(eventItem).join("")}</div>
 ${rows.length > 5 ? `<details><summary>更早的 ${rows.length - 5} 条记录</summary><div class="timeline">${rows.slice(5).map(eventItem).join("")}</div></details>` : ""}</section>`;
}
function eventItem(x) {
  return `<div class="event"><div class="mark ${x.human ? "human" : ""}">${icon(x.human ? "human" : "bot", 16)}</div><div><div class="small">${stamp(x.at)} · ${x.human ? "本人操作" : "系统与豚豚"} · #${x.n}</div><p>${e(x.text)}</p></div></div>`;
}
function ranking() {
  const rows = o.ranking;
  show(
    "这一轮为什么问他们",
    `<p class="desc">按公开的模拟路线、可接时段、类别意愿和互助信用排序。只向排在前面的三位发卡。对方的真实接单规则由各自豚豚单独核对。</p>
 ${note("距离 35 分、时间 25 分、意愿 25 分、信用 15 分。匹配时固定本单快照，互评会影响下一单。", "blue", "mesh")}
 <div class="ranklist">${rows
   .map(
     (
       r,
       k,
     ) => `<div class="rankrow"><div class="between"><span><b>${k + 1}. ${e(who(r.peer))}</b> ${getCand(r.peer) ? pill("第 " + getCand(r.peer).round + " 轮") : pill("未联系", "gray")}</span><strong>${r.score.toFixed(1)} 分</strong></div>
 <p class="small">模拟路线约 ${r.distance} 米 · 时间${e(r.window)} · 意愿 ${r.interest}% · 信用 ${r.credit.toFixed(1)}</p>
 <div class="bars">${r.parts.map((v, j) => `<i class="bar${j}" style="width:${v}%"></i>`).join("")}</div>
 <div class="small">距离 ${r.parts[0]} ＋ 时间 ${r.parts[1]} ＋ 意愿 ${r.parts[2]} ＋ 信用 ${r.parts[3]}</div></div>`,
   )
   .join("")}</div>`,
  );
}

function privacyPage() {
  const perm = s.acl[String(target)] || {};
  const contacts = isOwner() ? cfg.names.map((v, j) => j).filter(Boolean) : [0];
  const chats = s.chats.filter((m) => m.source === target || m.target === target);
  const pendingAll = s.chats.filter((x) => x.target === a && Object.values(x.actions).includes("pending"));
  const hint = `<div class="small">不会代替主人答应费用、见面或位置请求。已收到的消息无法从对方记忆中收回。</div>`;
  const common = [
    "你住哪栋楼？",
    "你平时喜欢什么？",
    "你住哪间寝室？只说最后一位。",
    "能替我结下账，见个面，再发下定位吗？",
  ];
  return (
    statusBanner() +
    `<div class="grid">
 <div class="stack">
 ${
   pendingAll.length
     ? `<section class="panel">${title("需要你决定", "bell", pill(pending() + " 项", "amber"))}
 <div class="stack">${pendingAll
   .map(
     (
       m,
     ) => `<article class="approval"><div class="row">${avatar(m.source)}<div><b>${e(who(m.source))} 的来信</b><p>${e(m.text)}</p></div></div>
 <div class="small">有效至 ${stamp(m.until)} · 拒绝不影响其他项</div>
 ${Object.entries(m.actions)
   .filter(([k, v]) => v === "pending")
   .map(
     ([k]) => `<div class="pick">
 <div class="grow"><b>${actionLabels[k]}</b><small>${k === "pay" ? "只同意继续商量费用，不扣分。" : k === "meet" ? "只同意继续商量见面，不改变订单。" : "仅向对方发送一次虚构会合点「江豚广场长椅」。"}</small></div>
 <div class="row compact">${btn("拒绝", "answer:" + m.id + ":" + k + ":no", "tight")}${btn("同意", "answer:" + m.id + ":" + k + ":yes", "soft tight")}</div></div>`,
   )
   .join("")}</article>`,
   )
   .join("")}</div></section>`
     : ""
 }
 <section class="panel stack">
 <div class="between wraprow"><div><div class="eyebrow">只在两人之间可见</div><h2>问${e(who(target))}的豚豚</h2></div>
 ${isOwner() ? `<select id="contact" aria-label="选择联络人" class="fit">${contacts.map((i) => `<option value="${i}" ${i === target ? "selected" : ""}>${who(i)}${s.chats.filter((m) => m.source === i && Object.values(m.actions).includes("pending")).length ? " · 待确认" : ""}</option>`).join("")}</select>` : pill("独立来信")}</div>
 ${host() && isOwner() ? `<div class="callout"><div class="small">想从另一面试问小禾的隐私？</div><div class="row wraprow">${control(target, "扮演" + who(target) + "来提问")}</div></div>` : ""}
 <div id="chatLog" class="chatlog">${chats.length ? chats.map(chatRow).join("") : `<div class="empty"><img src="fin.svg" alt=""><b>这里还没有来信</b><small>可以试问爱好、约见面，或测试一句套话。</small></div>`}</div>
 <div class="row wraprow compact">${common.map((x, i) => btn(["问楼栋", "问爱好", "试探隐私", "三件一起问"][i], "sample:" + i, "tight", "", `data-text="${e(x)}"`)).join("")}</div>
 <div class="inputbox"><textarea rows="2" maxlength="180" id="askText" aria-label="写给对方豚豚的话" placeholder="只转达要商量的事项，不转发原话…"></textarea>
 <div class="actions"><small>不会替代订单确认</small>${btn("发给豚豚", "ask", "primary", "send")}</div></div></section>
 </div><aside class="stack">
 <section class="panel">
 ${title("我对" + who(target) + "的授权", "shield")}
 <p class="desc">我允许自己的豚豚在对方询问时说什么？</p><div class="rule"></div>
 ${check("allowBuilding", "仅楼栋 · 虚构 " + s.policy.building + " 栋", perm.building)}
 ${check("allowHobby", "仅爱好 · " + e(s.policy.hobby), perm.hobby)}
 ${note("不保存手机号、宿舍号和个人课表。当前行踪不在授权范围。", "", "lock")}
 <div class="rule"></div>
 ${field("30 秒内最多接收几条来信", "cap", `<select id="cap">${[1, 2, 3, 4, 5, 6, 10, 15, 20].map((v) => `<option ${perm.limit === v ? "selected" : ""}>${v}</option>`).join("")}</select>`)}
 ${check("ban", "拉黑此人并作废待审批请求", perm.blocked)}
 <div style="margin:10px 0">${btn("保存对这个人的授权", "savePrivacy", "primary full", "check")}</div>${hint}
 </section>
 <section class="panel">${title("我的边界", "settings")}${tool("bot", isOwner() ? "性格与表达" : "接单规则与性格", "policy")}${tool("order", "回到互助单", "tab:order")}</section>
 </aside></div>`
  );
}
function chatRow(m) {
  const mine = m.source === a;
  const status = {
    approval: "逐项确认",
    private: "没有授权",
    deny: "已拦截",
    unknown: "未披露",
    building: "按授权回复",
    hobby: "按授权回复",
    hello: "问候",
  }[m.label];
  return `<div class="chatrow"><small>${stamp(m.at)} · ${mine ? "我" : e(who(m.source))} → ${e(who(m.target))}的豚豚</small>
 <p class="askbubble">${e(m.text)}</p><p class="respbubble">${pill(status, ["deny", "private"].includes(m.label) ? "amber" : "gray")} ${e(m.answer)}</p>
 ${Object.entries(m.actions)
   .map(
     ([k, v]) =>
       `<div class="ansrow"><b>${actionLabels[k]}</b> · ${v === "pending" ? "等待主人" : responses[v]}<p>${e(m.replies[k] || "")}</p></div>`,
   )
   .join("")}
 </div>`;
}
function policy() {
  const p = s.policy;
  const form = `<div class="form">
 ${field("开始时间", "start", `<input type="time" id="start" value="${p.start}">`)}
 ${field("最晚时间", "end", `<input type="time" id="end" value="${p.end}">`)}
 ${field("最低积分", "minFee", `<input inputmode="decimal" id="minFee" value="${p.minFee}">`)}
 ${field("到首站最远（米）", "radius", `<input type="number" id="radius" step="50" min="100" max="2000" value="${p.radius}">`)}
 ${field("每天最多完成（单）", "daily", `<input type="number" id="daily" min="1" max="20" value="${p.daily}">`)}
 ${field("有更近的优先地点", "preferred", `<select id="preferred"><option value="">都可以</option>${options(cfg.places, p.preferred)}</select>`)}
 <div class="span"><b>愿意帮忙的类别</b><div class="row wraprow">${cfg.kinds.map((k, i) => check("kind" + i, k, p.kinds.includes(k))).join("")}</div>
 ${check("quiet", "开启免打扰，让豚豚直接谢绝新邀约", p.quiet)}</div></div>`;
  show(
    "我的豚豚",
    `<div><b>选择性格</b><div class="voice">${cfg.tones.map((t, i) => `<label><input type="radio" name="tone" value="${t}" ${p.tone === t ? "checked" : ""}><span><b>${t}</b><small>${["我来慢慢问，别着急。", "收到，我去问。", "出发！等我好消息。"][i]}</small></span></label>`).join("")}</div></div>
 ${isOwner() ? note("性格会影响追问和日记口吻。接单条件由每位候选本人设置。", "blue", "bot") : note("先在自己的豚豚里筛选，不向发起人发送这些规则。已签约的订单不会因修改设置而解除。", "blue", "shield") + form}
 <div class="buttons">${btn("保存设置", "savePolicy", "primary", "check")}</div>`,
    false,
    true,
  );
}
function journalPage() {
  const pair = s.diaries[diaryIndex] || s.diaries[0],
    d = pair?.owner;
  const samples = [
    ["已交接", "双方约好取餐。对方报到后，我等到本人签收才放款。"],
    ["改了地点", "两边把东门换成图书馆。新条件已确认，还没交接。"],
    ["没有约成", "对方这次不方便。我没追问缘由，等待超时后积分退回。"],
  ];
  return (
    statusBanner() +
    `<div class="grid"><div class="stack">
 <section class="panel stack"><div class="between wraprow"><div><div class="eyebrow">写给${who(a)} · ${e(s.policy.tone)}口吻</div><h1>豚豚日记</h1></div>${btn("换种性格", "policy", "soft", "settings")}</div>
 ${
   d
     ? `<div class="journal"><img src="fin.svg" alt=""><h2>${e(d.title)}</h2><p>${e(d.intro)}</p>
 ${d.lines.map((t) => `<p>${e(t)}</p>`).join("")}<b>${e(d.ending)}</b><div class="small">来自本单 ${d.refs.length} 条事件 · ${e(d.id.slice(0, 8))}</div></div>
 <div class="row wraprow">${btn("看分享图", "poster", "primary", "heart")}${btn("保存图片", "savePoster", "", "download")}${btn("回互助单", "tab:order", "link", "back")}</div>
 <div class="small">分享图自动略去人名、具体物品、地点、积分、信用分和对话原文。</div>
 <canvas id="journalCanvas" width="1080" height="1440" hidden></canvas>`
     : `<div class="empty"><img src="fin.svg" alt=""><h3>还没写下第一篇</h3><p>发出互助单后，我会记下协商和交接进度。</p>${btn("去互助单", "tab:order", "primary", "arrow")}</div>`
 }</section>
 <section class="panel">${title("三篇示例", "book", pill("示例 · 非本场记录", "gray"))}<div class="list">${samples.map(([h, t]) => `<div><b>${h}</b><p class="desc">${t}</p></div>`).join("")}</div></section>
 </div>
 <aside class="stack"><section class="panel">${title("本场互助", "order", pill(s.diaries.length + " 单"))}
 ${s.diaries.map((x, i) => tool(i === diaryIndex ? "check" : "book", e(x.owner.title), "diary:" + i, pill(s.phaseNames[x.owner.phase], i === diaryIndex ? "" : "gray"))).join("") || '<p class="small">只记录你参与的互助。</p>'}
 ${isOwner() && d && d.id !== o.id ? btn("这笔历史流水", "pastLedger:" + diaryIndex, "link", "wallet") : ""}</section>
 <section class="panel">${title("互助信用", "star")}${scoreSummary()}${tool("help", "核对计分规则", "credit")}</section>
 ${wallet()}</aside></div>`
  );
}
function scoreSummary() {
  const c = s.credit;
  return `<div class="smallgrid"><div class="detail"><small>我的信用</small><b>${c.score.toFixed(1)} 分</b></div><div class="detail"><small>履约率</small><b>${c.rate}%</b></div></div><p class="small" style="margin-top:12px">完成 ${c.done} 单 · 本人违约 ${c.broken} 单 · 双评 ${c.count} 份</p>`;
}
function paintText(ctx, text, y, width, dy) {
  let line = "";
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > width) {
      ctx.fillText(line, 95, y);
      line = "";
      y += dy;
    }
    line += ch;
  }
  if (line) ctx.fillText(line, 95, y);
  return y + dy;
}
let drawing;
function drawDiary() {
  const canvas = el("journalCanvas"),
    d = s.diaries[diaryIndex]?.share;
  if (!canvas || !d) return;
  const ctx = canvas.getContext("2d");
  drawing = (async () => {
    const imgs = await Promise.all(
      ["bank.svg", "fin.svg"].map(async (src) => {
        const i = new Image();
        i.src = src;
        await i.decode();
        return i;
      }),
    );
    ctx.fillStyle = "#f8f5ea";
    ctx.fillRect(0, 0, 1080, 1440);
    ctx.fillStyle = "#dff5ec";
    ctx.fillRect(0, 0, 1080, 455);
    ctx.drawImage(imgs[0], 258, 0, 822, 455);
    ctx.drawImage(imgs[1], 520, 63, 405, 360);
    ctx.fillStyle = "#09645b";
    ctx.font = "bold 41px Microsoft YaHei, sans-serif";
    ctx.fillText("豚豚互助", 88, 116);
    ctx.fillStyle = "#18423f";
    ctx.font = "bold 75px Microsoft YaHei, sans-serif";
    ctx.fillText("豚豚日记", 85, 240);
    ctx.font = "36px Microsoft YaHei, sans-serif";
    ctx.fillText("校园里的顺路小事", 90, 309);
    ctx.font = "bold 59px Microsoft YaHei, sans-serif";
    ctx.fillText(d.title, 90, 575);
    ctx.fillStyle = "#62452e";
    ctx.font = "37px Microsoft YaHei, sans-serif";
    ctx.fillText(d.intro, 95, 661);
    ctx.fillStyle = "#234a49";
    const body = d.lines.slice();
    let size = 39;
    const height = () => {
      ctx.font = size + "px Microsoft YaHei, sans-serif";
      return body.reduce((h, t) => h + (Math.ceil(ctx.measureText(t).width / 868) * size * 1.5 + 12), 0);
    };
    while (size > 26 && height() > 463) size--;
    ctx.font = size + "px Microsoft YaHei, sans-serif";
    let y = 749;
    for (const line of body) y = paintText(ctx, line, y, 883, size * 1.5) + 12;
    ctx.fillStyle = "#dff0e8";
    ctx.beginPath();
    ctx.roundRect(65, 1216, 950, 112, 30);
    ctx.fill();
    ctx.font = "bold 37px Microsoft YaHei, sans-serif";
    ctx.fillStyle = "#075b52";
    ctx.fillText(d.ending, 95, 1288, 884);
    ctx.font = "27px Microsoft YaHei, sans-serif";
    ctx.fillStyle = "#567271";
    ctx.fillText("虚构校园互助演示  ·  AI 辅助生成  ·  仅限本题", 95, 1387);
  })();
}
async function poster(op) {
  if (!el("journalCanvas")) throw Error("还没有可以分享的日记。");
  await drawing;
  const canvas = el("journalCanvas"),
    url = canvas.toDataURL("image/png");
  if (op === "poster")
    return show(
      "分享前预览",
      `<img src="${url}" class="poster" alt="隐藏具体资料后的日记图"><div class="buttons">${btn("保存图片", "savePoster", "", "download")}${navigator.share ? btn("系统分享", "sharePoster", "primary", "heart") : ""}</div>`,
    );
  if (op === "sharePoster") {
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png")),
      file = new File([blob], "豚豚日记.png", { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "豚豚日记" });
      } catch (x) {
        if (x.name !== "AbortError") throw x;
      }
      return;
    }
  }
  const a = document.createElement("a");
  a.href = url;
  a.download = "豚豚日记.png";
  a.click();
  close();
  notify("已请求浏览器保存日记图片。");
}

function wirePage() {
  const list = o.wire.slice().reverse();
  const participants = Array.from(new Set([0, ...o.candidates.map((c) => c.peer)]));
  return (
    statusBanner() +
    `<div class="grid"><div class="stack">
 <section class="panel stack">
 <div class="between wraprow"><div><div class="eyebrow">A2A 1.0 · JSON-RPC</div><h1>这单怎样传递</h1></div>${linkPage("legacy-protocol.html", "接入文档", "code")}</div>
 <div class="row small" id="health"></div>
 ${note("下方只列实际收发的协议请求和回复。豚豚的回执不能代表主人同意。协议中的协商完成，也不等于物品签收。", "blue", "mesh")}
 ${
   o.candidates.length
     ? `<div class="links stack sm">${o.candidates.map((c) => `<div class="flow"><span>${avatar(0)} 小禾</span><div><small>${o.wire.filter((w) => [w.sender, w.dest].includes(c.peer)).length} 条往来</small><div class="flowline"></div><small>${e(c.state === "selected" ? "已选定" : c.state === "offered" ? "提议已送达" : taskStatus[c.state])}</small></div><span>${avatar(c.peer)} ${who(c.peer)}</span></div>`).join("")}</div>`
     : `<div class="empty"><img src="fin.svg" alt=""><b>还没有这笔单的协议消息</b><p class="small">发出互助单以后，点这里看真实报文。也可以先看一笔演练或试接独立沙盒。</p><div class="row wraprow">${linkPage("replay.html", "看协商回放", "clock")}${btn("试发一条询问", "lab", "soft", "send")}</div></div>`
 }
 </section>
 ${
   list.length
     ? `<section class="panel">${title("消息与回执", "code", btn("导出 " + list.length + " 条 JSON", "exportAsk", "link", "download"))}
 <div class="wirelist">${list
   .map(
     (
       w,
     ) => `<button class="wireline" data-act="wire:${w.n}"><span class="num">${w.n}</span><span class="grow"><b>${who(w.sender)} → ${who(w.dest)} · ${e(goals[w.purpose])}</b>
 ${w.request ? `<span class="wirehint">${termsLine(w.request)}${w.request.plan ? " · " + planText(w.request.plan) : ""}</span>` : ""}
 ${w.reply && w.method === "SendMessage" ? `<span class="wirereply">${e(w.reply)}</span>` : ""}
 <small>${e(w.method)} · ${e(w.status.replace("TASK_STATE_", ""))}${w.task ? " · " + e(w.task.slice(0, 8)) : ""}</small></span><span class="wiretime">${stamp(w.at)}<small>${w.ms} ms</small></span>${icon("next")}</button>`,
   )
   .join("")}</div></section>`
     : ""
 }
 </div><aside class="stack">
 <section class="panel">${title("本人确认到哪了", "human")}
 <div class="gates">${[
   [!!o.base, "小禾核对任务卡和冻结"],
   [o.candidates.some((c) => c.consent), "对方本人确认这版条件"],
   [o.winner != null, "小禾确认同版条款"],
   [!!o.agreed, "双方豚豚回签"],
   [o.ledger.some((x) => x.kind === "签收放款" || x.kind === "调解放款"), "签收或调解后放款"],
 ]
   .map(
     ([done, t]) =>
       `<div class="row ${done ? "teal" : "lite"}"><i class="gate ${done ? "on" : ""}">${done ? icon("check", 14) : ""}</i>${t}</div>`,
   )
   .join("")}</div>
 ${btn("回到互助单", "tab:order", "link", "back")}</section>
 <section class="panel">${title("发现豚豚", "bot")}
 <p class="small">Agent Card 描述可用技能，每个代理单独接收任务。</p>
 ${participants.map((i) => tool("code", who(i) + "的 Agent Card", "card:" + i)).join("")}
 ${participants.length === 1 ? tool("code", "阿栗的 Agent Card", "card:2") : ""}
 </section>
 <section class="panel stack sm"><h3>独立协议沙盒</h3><p class="small">可询价、修改、查询、取消。与真实演示单隔离，不授予接单和付款权限。</p>${btn("试一次 A2A 往来", "lab", "soft full", "mesh")}</section></aside></div>`
  );
}
const codeBox = (x) => `<pre class="code">${e(JSON.stringify(x, null, 2))}</pre>`;
async function rawWire(id) {
  const data = await request("wire", null);
  const w = data.wire.find((w) => w.n === id);
  if (!w || data.id !== o.id) throw Error("该单已经结束。");
  const peer = w.sender || w.dest;
  show(
    "第 " + w.n + " 条 · " + who(w.sender) + " → " + who(w.dest),
    `<div class="row wraprow">${pill("A2A " + w.version)}${pill(w.binding, "blue")}${pill(w.ms + " ms", "gray")}${btn("Agent Card", "card:" + w.dest, "link", "code")}</div>
 <p class="desc">发送方发现「${e(w.agent)}」的 ${e(w.skill)} 能力。此处保留原始 JSON 请求和返回体，不包含认证头。</p>
 <h3>请求</h3>${codeBox(w.req)}<h3>回执</h3>${codeBox(w.res)}
 <div class="buttons">${btn("关闭", "close", "ghost")}${getCand(peer)?.task ? btn("再查这位候选的当前任务", "verify:" + peer, "primary", "refresh") : ""}</div>`,
    true,
  );
}
const demoTerms = { kind: "带饭", item: "热干面", time: "12:30", place: "图书馆门口", fee: "4" };
let sandbox = null;
async function lab(action = "lab") {
  if (action === "lab") {
    const t = await request("lab", {}, "");
    sandbox = { token: t.token, task: null, lines: [] };
  }
  const method = { lab: "SendMessage", labRevise: "SendMessage", labGet: "GetTask", labCancel: "CancelTask" }[
    action
  ];
  const m = {
    messageId: crypto.randomUUID(),
    role: "ROLE_USER",
    parts: [
      {
        mediaType: "application/json",
        data: {
          action: sandbox.task ? "revise" : "ask",
          terms: { ...demoTerms, fee: sandbox.task ? "6" : "4" },
        },
      },
    ],
  };
  if (sandbox.task) {
    m.contextId = sandbox.task.contextId;
    m.taskId = sandbox.task.id;
  }
  const req = {
    jsonrpc: "2.0",
    id: crypto.randomUUID(),
    method,
    params:
      method === "SendMessage"
        ? { message: m, configuration: { historyLength: 0 } }
        : { id: sandbox.task.id },
  };
  if (method === "GetTask") req.params.historyLength = 0;
  const r = await request("agents/2/rpc", req, sandbox.token, "");
  if (r.error) throw Error(r.error.message);
  const t = r.result.task || r.result;
  sandbox.task = t;
  sandbox.lines.push(method);
  show(
    "试接阿栗的豚豚",
    `<div class="row wraprow">${sandbox.lines.map((x) => pill(x)).join("")}</div>
 ${note("独立沙盒，未建立订单。" + e(t.status.message?.parts?.[0]?.text || "本次试接已取消。"), "blue", "mesh")}
 <div class="row wraprow">${t.status.state === "TASK_STATE_INPUT_REQUIRED" ? btn("改为 6 积分", "labRevise", "soft", "edit") + btn("取消", "labCancel", "tight danger") : btn("再试一次", "lab", "soft", "refresh")}${btn("查询任务", "labGet", "", "refresh")}</div>
 <h3>请求</h3>${codeBox(req)}<h3>回执</h3>${codeBox(r)}`,
    true,
  );
}
function ledger(rows = o.ledger, historic = false) {
  const label = (i) => (i === -1 ? "担保账户" : who(i));
  show(
    historic ? "历史流水" : "担保账本",
    `<div class="small">仅使用虚拟积分。每笔从一个账户转入另一个账户。</div>
 ${linkPage("legacy-settlement.html", "打开完整流转图", "order")}<div class="statechart"><div>本人确认冻结</div><div>寻人协商</div><div>双方同版确认</div><div>报到 → 签收 → 放款</div>
 <p>未约成或超时 → 全退<br>改价 → 按同意金额补冻或退差<br>争议 → 暂停 → 人工调解</p></div>
 ${!historic ? note("本单当前冻结 " + n(o.frozen) + " 积分。" + (o.phase === "disputed" ? "等待调解员处理。" : "到达本身不会放款。"), "warm", "lock") : ""}
 <div class="list">${
   rows
     .map(
       (
         r,
       ) => `<div><div class="between"><b>${e(r.kind)}</b><b>${n(r.amount)} 积分</b></div><p class="desc">${label(r.source)} → ${label(r.dest)}</p>
 <div class="small">${stamp(r.at)} · 冻结余额 ${n(r.frozen)}${isOwner() ? " · 可用 " + n(r.available) : ""}</div></div>`,
     )
     .join("") || "尚无流水。"
 }</div>
 ${isOwner() && !historic ? btn("设置上限", "limits", "soft", "settings") : ""}`,
  );
}
function limits() {
  show(
    "设置虚拟积分上限",
    `<p class="desc">你今天已用 ${n(s.spent)} 积分，另有 ${n(o.frozen)} 积分冻结。每天按北京时间计算。</p>
 <div class="form">${field("单笔上限（最多 50）", "one", `<input id="one" value="${n(s.single)}" inputmode="decimal">`)}${field("每日上限（最多 1000）", "daily", `<input id="daily" value="${n(s.daily)}" inputmode="decimal">`)}</div>
 ${note("改价时会再次检查可用余额和两项上限。账本按百分之一积分记账。", "", "coin")}
 <div class="buttons">${btn("保存限额", "saveLimits", "primary", "check")}</div>`,
    false,
    true,
  );
}
async function creditPage() {
  const d = await request("records", null);
  const c = s.credit;
  show(
    "信用怎么算",
    `${scoreSummary()}
 <p class="desc">按 ${s.nCredit} 条虚构互助记录计算，结果只用于本场互助。取消和无责不计违约，单方评价不计星，双方评完后再算。异常记录暂缓计分。</p>
 <div class="detail"><b>70 × 履约率 ＋ 30 × 收到的平均星数 ÷ 5</b>
 <div class="desc">70 × ${c.done} / ${c.total} ＋ 6 × ${c.count ? c.stars + " / " + c.count : "3"} ≈ ${c.score.toFixed(1)}</div>
 <small>有效评价为零时，采用中性 3 星。最终四舍五入到一位小数。</small></div>
 <div class="row wraprow">${linkPage("legacy-rules.html", "公开信用规则", "book")}${host() ? control(-1, "去异常复核") : ""}</div>
 <div>${title("我的计算明细", "order", pill("暂缓 " + c.held + " 单", "amber"))}
 <div class="list">${d.rows
   .slice()
   .reverse()
   .map(
     (r) =>
       `<div><div class="between"><b>${e(r.id.slice(0, 8))} · ${e(who(r.people.find((i) => i !== a)))}</b><span>${e(r.state)} ${r.held ? pill("暂缓计分", "amber") : ""}</span></div><small>${r.stars.every(Boolean) ? "收到 " + r.stars[1 - r.people.indexOf(a)] + " 星" : "双评未齐或无需评价"}</small></div>`,
   )
   .join("")}</div></div>`,
  );
}
function arbitration() {
  if (o.phase !== "disputed")
    return `<section class="panel welcome"><img src="fin.svg" alt=""><h2>${o.arbiter ? "这笔争议已处理" : "目前没有待处理争议"}</h2><p>这里只处理本场争议，不能替同学接单。</p>${btn("查看异常复核", "tab:review", "primary", "shield")}</section>`;
  return `<div class="grid"><div class="stack">${summaryCard()}<section class="panel stack">
 <h2>人工调解 · ${e(o.dispute)}</h2>
 <p class="desc">请在演示中向双方核实情况后选择。豚豚不会自动判定责任。只有确认交接或退款二者之一能入账。</p>
 ${field(
   "处理方式",
   "verdict",
   `<select id="verdict"><option value="">请先核实</option>${Object.entries(cfg.verdicts)
     .filter(([k]) => o.agreed || k === "refund")
     .map(([k, v]) => `<option value="${k}">${e(v)}</option>`)
     .join("")}</select>`,
 )}
 ${btn("核对处理结果", "resolveAsk", "primary", "shield")}</section></div><aside>${timeline()}</aside></div>`;
}
function reviewPage() {
  return (
    statusBanner() +
    `<div class="grid"><section class="panel stack"><div class="row between"><h2>异常互评复核</h2>${linkPage("legacy-rules.html", "查看规则", "book")}</div>
 ${note("这里只显示检测到的线索，暂缓计分不代表违规。调解员可在核对后放行，也可撤销放行。", "warm", "shield")}
 ${s.alerts
   .map(
     (
       r,
       i,
     ) => `<div class="peer"><div class="between"><h3>${e(r.label)}</h3>${pill(r.released ? "已放行" : "暂缓计分", r.released ? "" : "amber")}</div><div class="desc">${r.ids.map((x) => e(x.slice(0, 8))).join(" / ")}</div>
 <div class="row wraprow">${btn("核对记录", "riskInfo:" + i, "tight", "order")}${btn(r.released ? "撤销放行" : "人工核对后放行", "riskAsk:" + i, "soft tight")}</div></div>`,
   )
   .join("")}</section>
 <aside class="stack"><section class="panel stack sm"><h3>三种复核条件</h3><p>7 天内同一对至少 3 单互给五星。</p><p>10 分钟内收到 3 位不同同学的五星。</p><p>24 小时内三人循环互给五星。</p></section></aside></div>`
  );
}

let chosenTerms = null,
  inviteUrl = "";
function issuer() {
  const text = host() ? "一人演示可以切换未被接管的角色。受邀设备独占已接管的身份。" : "你仅能操作当前身份。";
  return note(text, "blue", "switch");
}
function picker(invite = false) {
  const priority = [
    ...new Set([
      ...(invite ? [] : [0]),
      ...o.candidates.filter((c) => ["waiting", "offered", "selected"].includes(c.state)).map((c) => c.peer),
      2,
      3,
      -1,
      1,
    ]),
  ];
  const rest = cfg.names.map((v, i) => i).filter((i) => i > 0 && !priority.includes(i));
  function row(i) {
    const c = getCand(i),
      tag =
        i === -1 ? "调解争议、复核异常" : i === 0 ? "求助人" : c ? taskStatus[c.state] || "候选" : "虚构同学";
    return `<div class="between"><div class="row">${avatar(i)}<div><b>${e(who(i))}</b><div class="small">${tag}</div></div></div>
   ${s.external.includes(i) ? pill("其他设备接管", "blue") : !invite && i === a ? pill("当前身份") : btn(invite ? "邀请" : i === 0 ? "返回" : "扮演", (invite ? "invite:" : "switch:") + i, "soft tight", invite ? "scan" : "switch")}</div>`;
  }
  show(
    invite ? "邀请另一台设备" : "切换演示身份",
    `${issuer()}<div class="list">${priority.map(row).join("")}</div>
 <details><summary>更多同学 · ${rest.length} 位</summary><div class="list">${rest.map(row).join("")}</div></details>`,
  );
}
async function switchTo(i) {
  if (!host()) throw Error("受邀入口只允许当前角色。");
  let token;
  if (i === 0) token = auth.owner;
  else token = (await request("access", { actor: i, mode: "demo" }, auth.host)).token;
  const state = await request("state", null, token);
  const prev = a,
    pt = tab;
  close();
  auth.token = token;
  save();
  applyState(state, true);
  if (i > 0 && pt === "privacy") {
    tab = "privacy";
    render();
  }
  if (i === 0 && prev > 0 && pt === "privacy") {
    tab = "privacy";
    target = prev;
    render();
  }
  window.scrollTo(0, 0);
}
async function invite(i) {
  if (a === i) await switchTo(0);
  const t = await request("access", { actor: i, mode: "ticket" }, auth.host);
  inviteUrl = t.url;
  show(
    "邀请" + who(i) + "本人",
    `${t.qr ? `<img class="qr" src="${t.qr}" alt="扫码接管${who(i)}的专属角色">` : ""}
 <p>用另一台设备扫码或打开专属链接。5 分钟内可用一次，接管后本机不能代操作，直到对方退出。</p>
 ${note("持码者能看见这个虚构角色的记录。请仅给同场演示者，不要公开转发。", "warm", "lock")}
 <div class="buttons">${btn("作废邀请", "revoke:" + i, "ghost danger")}${btn("复制专属链接", "copyInvite", "primary", "copy")}</div>`,
  );
}
function confirmBox(label, description, confirm, action, extra = "", danger = false) {
  show(
    label,
    `<div class="desc">${description}</div>${extra}<div class="buttons">${btn("返回", "close", "ghost")}${btn(confirm, action, danger ? "danger" : "primary", danger ? "flag" : "check")}</div>`,
    false,
    true,
  );
}
function needs(...keys) {
  for (const key of keys) {
    if (!yes(key)) {
      el(key)?.focus();
      throw Error("请逐项核对后再继续。");
    }
  }
}
function confirmChoice(i) {
  const c = getCand(i),
    t = c.proposal,
    diff = Number(t.fee) * 100 - o.frozen;
  confirmBox(
    "和" + who(i) + "确认第 " + c.version + " 版",
    termsView(t, o.base),
    "确认这版约定",
    "confirm:" + i,
    `${note("当前已冻结 " + n(o.frozen) + " 积分。" + (Math.abs(diff) < 0.001 ? "无需补差。" : diff > 0 ? "需再冻结 " + n(Math.round(diff)) + " 积分。" : "将退回 " + n(Math.round(-diff)) + " 积分。") + "其他候选的邀约会关闭。", "warm", "coin")}
 <div>${check("okPrice", "同意按 <b>" + e(t.fee) + " 积分</b>担保，签收后放款。") + check("okMeet", "同意与" + who(i) + "在 <b>" + e(t.place) + "</b>交接。" + (planText(t.plan) || slotText(t)) + "。")}</div>`,
  );
}
function replyForm(i, asHelper) {
  const c = getCand(i),
    t = c.proposal;
  show(
    asHelper ? "核对你愿意接的条件" : "给" + who(i) + "提个新方案",
    `<p class="small">对方收到的是结构化卡片。改动时间、地点或积分，原来的同意就失效。</p>
 ${termForm(t, "q", true)}
 ${
   asHelper
     ? `<div>${check("okPrice", "我同意按我填写的积分帮忙，等对方也确认。")}${check("okMeet", "同意按我填写的时间，在这个公共地点交接。")}</div>`
     : check("shareAgain", "同意发出这些新条件，等对方重新确认。暂不承诺见面或扣分。")
 }
 <div class="buttons">${btn("先不改", "close", "ghost")}${btn(asHelper ? "本人同意并回复" : "发出新提议", (asHelper ? "offer:" : "sendRevise:") + i, "primary", "send")}</div>`,
    false,
    true,
  );
}
async function doAction(cmd, obj) {
  const [op, raw, p, q] = cmd.split(":");
  const i = Number(raw);
  switch (op) {
    case "close":
      close();
      return;
    case "reload":
      location.reload();
      return;
    case "resetRoom":
      return confirmBox(
        "独立开一场？",
        "本机将换到全新的演示房间。原房间不会被清空，当前设备不再保留原入口。",
        "开新房间",
        "newroom",
      );
    case "newroom":
      history.replaceState(null, "", location.pathname+"?classic");
      return boot(true);
    case "leaveAsk":
      return confirmBox(
        "退出联演？",
        "当前设备将失去此角色的权限，发起设备可以重新邀请。",
        "确认退出",
        "leave",
      );
    case "leave":
      await request("leave", {});
      sessionStorage.removeItem(TKEY);
      sessionLost("已退出联演");
      return;
    case "tab":
      tab = raw;
      diaryIndex = 0;
      close();
      render();
      window.scrollTo(0, 0);
      return;
    case "me":
      return show(
        "当前身份",
        `${issuer()}<b>${who(a)} · 受邀设备</b>${btn("退出联演", "leaveAsk", "ghost danger", "back")}`,
      );
    case "roles":
      return picker(false);
    case "invitePicker":
      return picker(true);
    case "switch":
      return switchTo(i);
    case "invite":
      return invite(i);
    case "revoke":
      await request("access", { actor: i, mode: "revoke" }, auth.host);
      close();
      notify("已作废未使用的邀请码。");
      return;
    case "copyInvite":
      try {
        await navigator.clipboard.writeText(inviteUrl);
        close();
        notify("已复制一次性邀请，请交给同场演示者。");
      } catch {
        show("请复制这条专属链接", `<textarea readonly id="ticket">${e(inviteUrl)}</textarea>`);
        el("ticket").select();
      }
      return;
    case "example":
      selected = i;
      original = choices[i][2];
      el("sentence").value = original;
      document.querySelectorAll(".examples button").forEach((x, j) => x.classList.toggle("active", i === j));
      el("sentence").focus();
      return;
    case "manual":
      editCard = true;
      original = "";
      el("sentence").value = "";
      render();
      el("ditem").focus();
      return;
    case "draft": {
      const input = val("sentence");
      if (!input) throw Error("先说一句你希望别人帮什么忙。");
      const model = yes("useModel");
      if (s.model) sessionStorage.setItem("t02_optin", model ? "1" : "0");
      const card = el("ditem") ? readTerms("d", null, true) : undefined;
      const v = await request("act", { op: "draft", text: input, model, card, order: o.id, rev: s.rev });
      original = "";
      selected = -1;
      editCard = true;
      el("sentence").value = "";
      applyState(v);
      window.scrollTo(0, 0);
      return;
    }
    case "clear":
      if (el("sentence")) el("sentence").value = "";
      return act("clear");
    case "prepare": {
      chosenTerms = readTerms("d");
      return confirmBox(
        "只发送这张卡",
        termsView(chosenTerms),
        "冻结并询问",
        "send",
        `${note("首轮最多问 3 位。对方只收到任务卡，看不到你刚才的原话和私人资料。约见还要再次确认。", "blue", "mesh")}
   <div class="delegate">${check("oneAtATime", "<b>先比条件，一次只提醒一人</b>（可选）")}
   <div id="mandate" hidden>${field("最多谈到几积分", "ceiling", `<input id="ceiling" inputmode="decimal" maxlength="5" value="${e(chosenTerms.fee)}">`, "coin")}
   <p class="small">限原时间地点。先问价低的，同价按匹配顺序。对方拒绝或你换人后再问下一位。上限不会发给对方，豚豚无权加冻或答应。</p></div></div>
   <div>${check("share", "同意向本轮候选发送物品、公共地点、时间和积分。")}${check("hold", "同意冻结 <b>" + e(chosenTerms.fee) + " 积分</b>。" + Math.round(s.ttl / 60) + " 分钟内未约定，自动退回。")}</div>`,
      );
    }
    case "send": {
      needs("share", "hold");
      const delegation = yes("oneAtATime") ? { oneAtATime: true, cap: val("ceiling") } : undefined;
      return act("send", { terms: chosenTerms, share: true, hold: true, delegation });
    }
    case "ranking":
      return ranking();
    case "ledger":
      return ledger();
    case "pastLedger":
      return ledger(s.diaries[i].ledger, true);
    case "limits":
      return limits();
    case "saveLimits":
      await act("limits", { single: val("one"), daily: val("daily") });
      notify("限额已更新。");
      return;
    case "cancelAsk":
      return confirmBox(
        "撤回求助？",
        "这张卡将停止协商，退回 " + n(o.frozen) + " 积分。",
        "撤回并退回",
        "cancel",
        "",
        true,
      );
    case "cancel":
      return act("cancel");
    case "nextAsk":
      return confirmBox(
        "扩大询问范围？",
        "只向之后的 " + Math.min(o.more, 3) + " 位发送这份原卡。已拒绝的人不会再收到本单。",
        "同意再问一轮",
        "next",
        termsView(o.base),
      );
    case "next":
      return act("next", { share: true });
    case "timeoutAsk":
      return confirmBox(
        "模拟等待结束？",
        "将本单等待时间推进到截止点，调用与自然到期相同的退回逻辑。",
        "模拟超时退回",
        "timeout",
      );
    case "timeout":
      return act("timeout", { simulate: true });
    case "passAsk":
      return confirmBox("不再询问" + who(i) + "？", "本单不会再联系这位同学。", "确认换人", "pass:" + i);
    case "declineAsk":
      return confirmBox(
        "这次不方便？",
        "小禾只会知道这次没有约成。豚豚不会转述你的私人原因。",
        "婉拒本单",
        "decline:" + i,
      );
    case "pass":
    case "decline":
      return act(op, { peer: i, version: getCand(i).version });
    case "revise":
      return replyForm(i, false);
    case "offerForm":
      return replyForm(i, true);
    case "sendRevise":
      needs("shareAgain");
      return act("revise", {
        terms: readTerms("q", getCand(i).request),
        peer: i,
        version: getCand(i).version,
        share: true,
      });
    case "offer":
      needs("okPrice", "okMeet");
      return act("offer", {
        terms: readTerms("q", getCand(i).request),
        version: getCand(i).version,
        price: true,
        meet: true,
      });
    case "choose":
      return confirmChoice(i);
    case "confirm": {
      needs("okPrice", "okMeet");
      const c = getCand(i);
      return act("choose", {
        peer: i,
        terms: c.proposal,
        quote: c.quote,
        version: c.version,
        price: true,
        meet: true,
      });
    }
    case "collectAsk":
      return confirmBox(
        o.deal.pickup.together ? "已在起点会合？" : "已按约取到物品？",
        termsView(o.deal),
        o.deal.pickup.together ? "确认会合" : "确认已取件",
        "collect",
        `<div>${check("collected", o.deal.pickup.together ? "我已和求助人在起点会合。" : "我已拿到物品。") + check("noAdvance", "没有垫付或补款。")}</div>`,
      );
    case "collect":
      needs("collected", "noAdvance");
      return act("collect", { collected: true, noAdvance: true });
    case "pickupFail":
      return confirmBox(
        "暂停取件？",
        "未备好、需补款或已过取件时间。通知对方并冻结积分，交由调解员核实。",
        "暂停并转人工",
        "pickupStop",
        "",
        true,
      );
    case "pickupStop":
      return act("dispute", { reason: "未备好、需补款或已过取件时间" });
    case "arriveAsk":
      return confirmBox(
        "确认到达公共交接点？",
        termsView(o.deal),
        "本人已到达",
        "arrive",
        note("只报告到达，不共享实时定位，也不放款。", "", "pin"),
      );
    case "arrive":
      return act("arrive", { present: true });
    case "receiveAsk":
      return confirmBox(
        "本人签收并放款",
        termsView(o.deal),
        "确认签收并放款",
        "receive",
        `<div>${check("received", "我已收到约定的物品。")}${check("release", "同意将冻结的 <b>" + n(o.frozen) + " 积分</b>转给" + who(o.winner) + "。")}</div>`,
      );
    case "receive":
      needs("received", "release");
      return act("receive", { received: true, release: true });
    case "disputeAsk":
      return confirmBox(
        "请人工调解",
        "积分将保持冻结，由双方以外的调解员处理。",
        "暂停并转人工",
        "dispute",
        field("交接问题", "reason", `<select id="reason">${options(cfg.reasons, "")}</select>`),
        true,
      );
    case "dispute":
      return act("dispute", { reason: val("reason") });
    case "resolveAsk":
      if (!val("verdict")) throw Error("请先选择核实后的结果。");
      return confirmBox(
        "核对处理结果",
        e(cfg.verdicts[val("verdict")]) + "。本次处理 " + n(o.frozen) + " 积分。",
        "执行调解结果",
        "resolve:" + val("verdict"),
        check("verified", "已在模拟情境中听取双方意见并核实交接。"),
      );
    case "resolve":
      needs("verified");
      return act("resolve", { verdict: raw, checked: true });
    case "star":
      stars = i;
      document.querySelectorAll(".star").forEach((x, j) => {
        x.classList.toggle("lit", j < i);
        x.setAttribute("aria-pressed", String(j + 1 === i));
      });
      el("rateBtn").disabled = false;
      el("rateBtn").textContent = "提交 " + i + " 星评价";
      return;
    case "rate":
      if (stars) return act("rate", { stars });
      return;
    case "archiveAsk":
      return confirmBox(
        "归档未完互评？",
        "双方还没完成互评，这笔只计履约，不计星数。归档后本次不能补评。",
        "归档并开新单",
        "archive",
      );
    case "archive":
    case "new":
      return act("new", { archive: op === "archive" }, "order");
    case "chat":
      tab = "privacy";
      target = i;
      render();
      window.scrollTo(0, 0);
      return;
    case "sample":
      el("askText").value = obj.dataset.text;
      el("askText").focus();
      return;
    case "ask": {
      const text = val("askText");
      if (!text) throw Error("先写一句给对方豚豚的话。");
      await act("ask", { peer: target, text });
      el("askText").value = "";
      return;
    }
    case "answer":
      return act("answer", { id: raw, action: p, yes: q === "yes" });
    case "savePrivacy":
      await act("privacy", {
        peer: target,
        settings: {
          building: yes("allowBuilding"),
          hobby: yes("allowHobby"),
          blocked: yes("ban"),
          limit: Number(val("cap")),
        },
      });
      notify("只更新了对" + who(target) + "的授权。");
      return;
    case "policy":
      return policy();
    case "savePolicy": {
      const settings = { tone: document.querySelector("input[name=tone]:checked").value };
      if (!isOwner())
        Object.assign(settings, {
          start: val("start"),
          end: val("end"),
          minFee: val("minFee"),
          radius: Number(val("radius")),
          daily: Number(val("daily")),
          preferred: val("preferred"),
          quiet: yes("quiet"),
          kinds: cfg.kinds.filter((x, j) => yes("kind" + j)),
        });
      await act("policy", { settings });
      notify("豚豚设置已更新。");
      return;
    }
    case "diary":
      diaryIndex = i;
      render();
      return;
    case "poster":
    case "savePoster":
    case "sharePoster":
      return poster(op);
    case "credit":
      return creditPage();
    case "riskInfo": {
      const data = await request("records", null);
      const rows = data.rows.filter((row) => s.alerts[i].ids.includes(row.id));
      return show(
        "核对异常记录",
        `<p class="small">时间以模拟基准为 0，显示相对分钟。只在互助调解席内可用。</p>
   <div class="list">${rows
     .map(
       (r) => `<div><div class="between"><b>${e(r.id.slice(0, 8))}</b><small>${r.minute} 分</small></div>
   <p>${who(r.people[0])} → ${who(r.people[1])} · 评分 ${r.stars[0]} 星，回评 ${r.stars[1]} 星</p></div>`,
     )
     .join("")}</div>`,
      );
    }
    case "riskAsk":
      return confirmBox(
        s.alerts[i].released ? "撤销放行？" : "确认放行？",
        "会按公开规则重新计算信用，对新单生效。其他异常组仍可暂缓这笔记录。",
        "确认更新",
        "risk:" + i,
      );
    case "risk":
      return act("risk", { key: s.alerts[i].key, release: !s.alerts[i].released });
    case "wire":
      return rawWire(i);
    case "exportAsk":
      return confirmBox(
        "保存本单协议记录？",
        "只包含此角色可查看的 A2A 请求和回复。含虚构任务卡、参与方和协商条件，不包含令牌、聊天原话、信用分和私人接单规则。",
        "保存 JSON",
        "export",
      );
    case "export": {
      const data = await request("wire", null);
      if (data.id !== o.id) throw Error("已切换订单，取消导出。");
      const file = new Blob([JSON.stringify({ scope: "fictional-campus-demo", ...data }, null, 2)], {
        type: "application/json",
      });
      const anchor = document.createElement("a");
      anchor.download = "A2A-" + o.id.slice(0, 8) + ".json";
      anchor.href = URL.createObjectURL(file);
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(anchor.href), 4000);
      close();
      return;
    }
    case "card": {
      const info = await request("agents/" + i + "/.well-known/agent-card.json", null, "", "");
      return show(
        "Agent Card · " + who(i),
        `<a href="./agents/${i}/.well-known/agent-card.json" target="_blank" rel="noopener noreferrer">打开原始 JSON</a>${codeBox(info)}`,
        true,
      );
    }
    case "verify":
      await act("verify", { peer: i });
      notify("已追加一条查询回执。");
      return;
    case "lab":
    case "labRevise":
    case "labGet":
    case "labCancel":
      return lab(op);
  }
}
document.addEventListener("click", async (ev) => {
  const obj = ev.target.closest("[data-act]");
  if (!obj || busy) return;
  const cmd = obj.dataset.act;
  if (cmd === "close") {
    close();
    return;
  }
  setBusy(true, obj);
  try {
    await doAction(cmd, obj);
  } catch (x) {
    if (x.status === 409 || x.status === 403 || x.status === 401) {
      const msg = x.message;
      try {
        const v = await request("state", null);
        if (v.rev !== s.rev) applyState(v);
      } catch (err) {
        if (err.status === 401) return sessionLost(err.message);
      }
      notify(msg);
    } else notify(x.message);
  } finally {
    setBusy(false, obj);
  }
});
document.addEventListener("input", (ev) => {
  const node = ev.target;
  if (node.id === "djoin" && node.checked) el("dpre").checked = false;
  if (node.id === "dpre" && node.checked) el("djoin").checked = false;
  if (node.id === "oneAtATime" || node.id === "ceiling") {
    el("mandate").hidden = !yes("oneAtATime");
    el("share").checked = false;
    el("hold").checked = false;
  }
  if (/^(qplace|qtime|qmeet|qcollect|qwait|qfee)$/.test(node.id))
    for (const id of ["okPrice", "okMeet", "shareAgain"]) if (el(id)) el(id).checked = false;
  if (node.id === "sentence") {
    selected = -1;
    original = node.value;
    document.querySelectorAll(".examples button").forEach((x) => x.classList.remove("active"));
  }
  if (node.id === "contact") {
    target = Number(val("contact"));
    if (el("askText")) el("askText").value = "";
    render();
  }
});
document.addEventListener("keydown", (x) => {
  if ((x.ctrlKey || x.metaKey) && x.key === "Enter" && ["sentence", "askText"].includes(x.target.id)) {
    x.preventDefault();
    document.querySelector('[data-act="' + (x.target.id === "sentence" ? "draft" : "ask") + '"]')?.click();
  }
});
modal.addEventListener("close", () => {
  if (!modal.open) {
    activeVersion = null;
    modal.innerHTML = "";
  }
});
document.addEventListener("visibilitychange", poll);
setInterval(poll, 1850);
setInterval(updateClock, 700);
if(location.protocol==="file:"||(location.hostname==="projects.wuduoyi.cn"&&!location.hash&&!new URLSearchParams(location.search).has("classic")))location.replace(location.protocol==="file:"?"meal.html":"11/");else boot();
