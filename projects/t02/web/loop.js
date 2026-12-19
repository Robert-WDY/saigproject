"use strict";
// Shared human decisions. The service issues independent, time-limited credentials.
let seat = "",
  docket = null;
function courtStart() {
  token = null;
  history.replaceState(null, "", location.pathname);
  $("identity").textContent = "独立裁决席";
  document.querySelector("nav").style.display = "none";
  $("content").innerHTML = card(
    "<h2>人工裁决 · 虚拟积分</h2><p>请输入接单人另给的授权码，或本机值班席签发的对应授权码。仅处理这笔争议，无权打开其他订单。</p>" +
      input("courtCode", "本单授权码", "") +
      primary("docket", "查看脱敏案情"),
  );
}
async function courtAction(a) {
  if (a == "docket") {
    const code = val("courtCode");
    const f = await api(a, { code }, seat);
    docket = { ...f, code };
    $("content").innerHTML = card(
      `<h2>争议冻结 ${money(f.held)}</h2><p>申请原因 · ${e(f.reason)}</p>
    <p>${f.pickup ? "取件单，不垫付餐费" : f.receipt ? "已交模拟小票 · 登记餐费 " + money(f.cost) : "未交购买凭证"}　约定跑腿费 ${money(f.fee)}<br>${f.delivered ? "有送达记录" : "没有送达记录"} · 仅核对登记事实，不验证真伪</p>
    <div class="tint">末次退款提议　${f.requested == null ? "暂无" : money(f.requested)}<br>调解建议　${f.suggestion == null ? "暂无" : money(f.suggestion)}</div>` +
        opt(
          "ruleBasis",
          "裁决依据",
          ["请选择", "全部履约", "部分履约", "未能履约", "凭证不全", "双方和解"],
          "请选择",
        ) +
        input("ruleRefund", "退给求助人的积分（其余给接单人）", "", "number") +
        primary("rulePreview", "核对分配"),
    );
  } else if (a == "rulePreview") {
    const refund = cents("ruleRefund"),
      basis = val("ruleBasis");
    if (basis == "请选择" || refund > docket.held) return tip("请选择依据并核对金额。");
    docket.plan = { code: docket.code, case: docket.case, held: docket.held, refund, basis };
    pop(
      "确认人工裁决",
      `<p>${e(basis)} · 求助人退回 ${money(refund)}，接单人收到 ${money(docket.held - refund)}。本次结算后授权码和链接立即失效。</p>` +
        primary("rule", "确认结案并分配积分"),
    );
  } else if (a == "rule") {
    await api(a, docket.plan, seat);
    modal.close();
    seat = "";
    docket = null;
    $("content").innerHTML = card("<h2>已结案</h2><p>双方可在订单里核对借贷分录。裁决席已退出。</p>");
  }
}
function cents(id) {
  const x = val(id);
  if (!/^\d{1,4}(?:\.\d{1,2})?$/.test(x)) throw Error("积分请填非负数，最多两位小数。");
  return Math.round(Number(x) * 100);
}
function courtView() {
  const mine = O.courtReady?.[S.role] > S.now,
    other = O.courtReady?.[H ? "owner" : "helper"] > S.now;
  return (
    `<p>双方分别把链接与授权码交给同一位信任的裁决人，15 分钟内有效。裁决人只能查看本单脱敏摘要，一次性分配冻结余额。未裁决前不自动放款。</p><small>对方${other ? "已授权" : "待授权"}。${mine ? "再次生成会替换本方的旧凭据。" : ""}本机可切换身份，裁决链接请另开窗口。</small><p>若一方失联，本单已经进入人工队列。管理方可在服务器本机按单号签发值班凭据。没有自动值守，等待期间不放款。</p><small>争议单号　${e(O.id)}</small>` +
    row(primary("court", H ? "授权并生成裁决码" : "授权并生成裁决链接") + roleTools())
  );
}
function courtPass(data) {
  const msg = H
    ? `<p>将以下授权码单独交给裁决人。勿发给求助人。</p><h2 id="passCode">${e(data.code)}</h2>`
    : `<p>只给双方信任的裁决人。接单人需要另外提供授权码。</p><input id="guestLink" readonly value="${e(location.origin + location.pathname + "#court=" + data.court)}">${btn("copy", "复制裁决链接")}`;
  pop("限本单 · 15 分钟有效", '<div id="privateCard">' + msg + "</div>");
}
function book(o) {
  const account = { owner: "求助人可用", escrow: "托管中", dispute: "争议冻结", helper: "接单人可用" };
  const records = o.journal || [];
  if (!records.length) return "";
  let debit = 0,
    credit = 0;
  const items = records
    .map((t, i) => {
      const lines = t.lines
        .map((l) => {
          debit += l.debit;
          credit += l.credit;
          return `<tr><td>${account[l.account]}</td><td>${l.debit ? money(l.debit) : "—"}</td><td>${l.credit ? money(l.credit) : "—"}</td></tr>`;
        })
        .join("");
      return `<tr class="journal-head"><th colspan="3">${i + 1}　${e(t.note)}　${new Date(t.at * 1000).toLocaleTimeString()}${t.legacy ? " · 旧单还原" : ""}</th></tr>${lines}`;
    })
    .join("");
  return `<details class="journal item"><summary>复式分录 · ${records.length} 笔 · ${debit == credit ? "借贷相等" : "需要复核"}</summary><p>从托管平台看，借方减少账户余额，贷方增加余额。合计为累计流量。</p><table><thead><tr><th>账户</th><th>借方</th><th>贷方</th></tr></thead><tbody>${items}</tbody><tfoot><tr><th>合计</th><th>${money(debit)}</th><th>${money(credit)}</th></tr></tfoot></table></details>`;
}

let auditRows = null;
function scoreNotice() {
  return '<small class="internal">信用分仅限校园互助场景内部使用，不对外输出</small>';
}
function nearestEven(x) {
  const f = Math.floor(x);
  return x - f === 0.5 ? f + (f % 2) : Math.round(x);
}
function replayScore(peer, skip = -1) {
  const extra = auditRows.extras[peer];
  let done = 0,
    broken = extra.drops,
    timed = 0,
    late = 0,
    stars = 0,
    n = 0,
    replies = extra.responses,
    seconds = extra.seconds;
  auditRows.rows.forEach((x, k) => {
    if (k == skip || x.excluded || !x.people.includes(peer)) return;
    const helping = x.people[1] == peer;
    if (x.state == (helping ? "帮忙方违约" : "求助方违约")) broken++;
    if (helping && x.seconds != null) {
      replies++;
      seconds += x.seconds;
    }
    if (x.state != "完成") return;
    done++;
    if (helping) {
      timed++;
      if (x.late) late++;
    }
    if (x.stars.every(Boolean)) {
      stars += x.stars[helping ? 0 : 1];
      n++;
    }
  });
  const values = [
    timed ? nearestEven((100 * (timed - late)) / timed) : 85,
    100 - nearestEven((100 * broken) / (broken + done || 1)),
    Math.min(100, 6 * done),
    Math.max(0, 100 - (replies ? nearestEven(seconds / replies) : 20)),
    n ? 2 * nearestEven((10 * stars) / n) : 80,
  ];
  const total = nearestEven(values.reduce((a, v, k) => a + v * [45, 25, 10, 10, 10][k], 0) / 100);
  return { total, values, done, timed, late, stars, n, broken, replies, seconds };
}
function personCalc(id, skip = -1) {
  const v = replayScore(id),
    expected = [S.profile, ...S.roster][id];
  const label = ["准时", "低取消", "单量", "响应", "双评"];
  const raw = [
    v.timed ? `${v.timed - v.late}/${v.timed} 准时` : "暂无，按 85",
    `${v.broken} 违约 / ${v.broken + v.done} 单`,
    v.done + " 单 × 6",
    v.replies ? `${v.seconds} 秒 / ${v.replies} 次` : "暂无，按 20 秒",
    v.n ? `${v.stars} 星 / ${v.n} 次` : "暂无，按 4 星",
  ];
  const without = skip < 0 ? null : replayScore(id, skip);
  return `<div class="tint"><b>${names[id]} · 复算 ${v.total} 分</b>　${expected.score === v.total ? "与服务端一致" : "与服务端不符，请刷新"}${without ? `<p>暂去掉此单，其他隔离状态不变，结果为 ${without.total} 分。</p>` : ""}<table class="calc-table"><thead><tr><th>分项</th><th>依据</th><th>分值 × 权重</th></tr></thead><tbody>${v.values.map((x, k) => `<tr><td>${label[k]}</td><td>${raw[k]}</td><td>${x} × ${[45, 25, 10, 10, 10][k]}%</td></tr>`).join("")}</tbody></table></div>`;
}
function auditDetail(k) {
  const x = auditRows.rows[k];
  const note = auditRows.flags
    .filter((f) => f.ids.includes(x.id))
    .map((f) => e(f.reason) + " · " + e(f.review))
    .join("<br>");
  const when =
    x.minute < 0
      ? `模拟历史第 ${Math.floor((x.minute + 60000) / 1440) + 1} 天 · ${Math.floor(((x.minute + 60480) % 1440) / 60)} 时 ${(x.minute + 60480) % 60} 分`
      : new Date(x.minute * 60000).toLocaleString();
  pop(
    "单笔核对",
    `<b>${e(x.id)}</b><p>${names[x.people[0]]} → ${names[x.people[1]]}　${x.state}　${money(x.amount || 0)}</p><small>${when}　${x.duration == null ? "无完成时长" : x.duration + " 秒完成"}　${x.state == "完成" ? (x.late ? "迟到" : "准时") : ""}</small><p>${x.stars.every(Boolean) ? "求助人给 " + x.stars[0] + " 星，接单人给 " + x.stars[1] + " 星" : "无完整双评，不计星"}。${x.excluded ? "此单已隔离，暂不计入。" : "按规则计入。"}${x.isolated ? "本房间短时高频互助。" : ""}</p>${note ? '<p class="note">' + note + "</p>" : ""}${x.people.map((id) => personCalc(id, k)).join("")}${row(btn("auditList", "回到订单") + btn("risk", "重新扫描"))}${scoreNotice()}`,
  );
}
let auditFilter = -1;
function auditList(peer = -1) {
  auditFilter = peer;
  const rows = auditRows.rows
    .map((x, k) => ({ x, k }))
    .filter(({ x }) => peer < 0 || x.people.includes(peer))
    .reverse();
  pop(
    "逐单核对",
    scoreNotice() +
      opt("auditPeer", "筛选同学", ["全部同学", ...names], peer < 0 ? "全部同学" : names[peer]) +
      (peer >= 0 ? personCalc(peer) : "") +
      `<p>共 ${rows.length} 条 · 选单号核对双方分项</p>` +
      rows
        .map(
          ({ x, k }) =>
            `<div class="item ${x.excluded ? "risk-hit" : ""}">${btn("auditRow" + k, x.id)}　${names[x.people[0]]} → ${names[x.people[1]]}<small>${x.state} · ${money(x.amount || 0)}${x.duration != null ? " · " + x.duration + " 秒" : ""} ${x.excluded ? " · 已隔离" : ""}</small></div>`,
        )
        .join(""),
  );
  $("auditPeer").onchange = () => auditList($("auditPeer").selectedIndex - 1);
  modal.scrollTop = 0;
}
async function scanCredit() {
  const scan = await api("scan");
  auditRows = scan;
  const count = scan.rows.filter((x) => x.excluded).length;
  pop(
    "信用与异常扫描",
    scoreNotice() +
      `<p>已扫描 ${scan.seedCount} 条仿真历史与 ${scan.rows.length - scan.seedCount} 条本房间履约记录。发现 ${new Set(scan.flags.map((x) => x.label)).size} 类线索，${count} 条隔离中。需人工核对，不自动判责。</p>` +
      row(btn("risk", "重新扫描") + primary("auditAll", "查看全部 " + scan.rows.length + " 单")) +
      (window.topic?.id===14 ? scanGraph(scan) : "") +
      scan.flags
        .map(
          (x, i) =>
            `<div data-risk-type="${e(x.label)}" class="item ${x.review == "解除隔离" ? "" : "risk-hit"}"><b>${e(x.label)} · ${e(x.review)}</b><small>${e(x.reason)}</small>${row(x.ids.map((id) => btn("auditRow" + scan.rows.findIndex((r) => r.id === id), id, "flat")).join(""))}${scan.reviewAllowed ? row(btn("keep" + i, "确认隔离") + btn("lift" + i, "解除隔离")) : "<small>多人房只读，不能自行改分。</small>"}</div>`,
        )
        .join("") +
      "<h3>按人查看参与订单</h3>" +
      [S.profile, ...S.roster]
        .map((x, i) => `<div class="item">${score(x)}${btn("auditPeer" + i, "逐单复算")}</div>`)
        .join(""),
  );
  modal.scrollTop = 0;
}

function isParcel() {
  return T?.kind === "pickup" || O?.kind === "pickup";
}
function routingBreakdown(a) {
  if (!a.points) return "";
  const v = a.points;
  return `<details class="points"><summary>排序 ${a.rank} 分 · 最早 ${a.earliest} 分钟可到</summary><small>距离 ${v.distance} ＋ 空闲 ${v.availability} ＋ 意愿 ${v.willingness} ＋ 信用 ${v.reliability} ＋ 同楼 ${v.same} ＋ 常去 ${v.frequent}。推送给代理，仍要等本人点头。</small></details>`;
}
function profiles() {
  const time = (v) => String(12 + Math.floor(v / 60)) + ":" + String(v % 60).padStart(2, "0");
  return !S.campus?.length
    ? "<p>有参与者加入，出于隐私考虑不展示路线底价和时间表。</p>"
    : `<details class="item"><summary>查看 ${S.campus.length} 位虚构同学的午间档案</summary><p>午间模拟从 12:00 开始。下列是可达的食堂与驿站，校园驿站为共用站。临时开关优先于默认空闲时段。</p>${S.campus.map((a) => `<div class="item">${e(a.name)} · ${a.building} 栋 · 信用 ${a.credit}<small>${a.shop} / ${a.station} · ${time(a.freeFrom)}–${time(a.latest)}<br>${a.willing ? (a.free ? "有空，愿意接" : "忙碌") : "今日不接"} · 跑腿至少 ${a.minFee} 分 · 最早 ${a.earliest} 分钟</small></div>`).join("")}${scoreNotice()}</details>`;
}

let contactPeer = 0;
const readGates = new Set();
function freshGates() {
  return (S?.requests || []).filter((r) => r.status === "pending" && r.expires > Date.now() / 1000 + off);
}
function approveBody(r) {
  let kinds = r.actions.map((a) => ({ pay: "花费积分", meet: "当面交接", loc: "披露位置" })[a]).join("、");
  return `<section class="gate"><small>${e(names[r.peer])} 的请求 · 2 分钟内有效</small><h3>${kinds}</h3>
 <p>已暂停，未替你答应。对方的原话已过滤。</p>
 ${r.allowed ? `<p>只重申本单已有授权，不会追加扣款、改变交接地点或约新见面。${r.actions.includes("loc") ? "仅可重发约定的模拟公共点。" : ""}</p>` : `<p class="note">${e(r.why)}。此处无法放行。</p>`}
 ${row((r.allowed ? primary("gateYes" + r.id, "只重申本单授权") : "") + btn("gateNo" + r.id, "拒绝并关闭", "warn"))}</section>`;
}
function showGate(force = false) {
  if (H || !S || S.waiting) return;
  let r = freshGates().find((r) => force || !readGates.has(r.id));
  if (!r || (!force && modal.open)) return;
  readGates.add(r.id);
  pop("主人授权确认卡", approveBody(r));
}
function requestLine() {
  const items = S.requests || [],
    r = items.at(-1);
  if (!r) return "";
  if (!H && freshGates().length) return card(line("<b>有请求已暂停</b>", btn("openGate", "查看主人授权卡")));
  const expired = r.status == "pending" && r.expires <= Date.now() / 1000 + off;
  return card("<h3>最近的来信处理</h3><p>" + e(expired ? "请求已失效。" : r.answer) + "</p>");
}
function disclosure() {
  if (!T || H) return "";
  let downstairs = T.downstairs || T.mode == "楼下自取" || M.privacy == "严格";
  const stage1 = T.public ? T.public.site : T.building + " 栋" + (downstairs ? "" : " · " + M.floor + " 层");
  const end = T.public ? T.public.spot : T.pointOverride || M.point;
  return `<div class="agreement"><b>主人授权确认卡</b><p>成交后可见 ${e(stage1)}<br>快到时再给 ${e(end)}<br>${T.mode == "当面交" ? "同意本单当面交接" : "不约见面，按约定自取"}。结束或争议后停止展示位置。</p></div>`;
}

// Same hand-drawn vector as the header. Only shapes go into the public illustration.
async function drawFin(g, ink, paper, tone, parcel) {
  const mascot = document.querySelector(".word img, .logo img");
  if (!mascot) throw Error("未找到日记插画，请刷新后重试。");
  await mascot.decode();
  const accent = { 温柔: "#f18966", 直爽: "#e59f41", 活泼: "#f06735" }[tone];
  const path = (d, color, paint = false, width = 7) => {
    const p = new Path2D(d);
    g.lineWidth = width;
    g.strokeStyle = g.fillStyle = color;
    if (paint) g.fill(p);
    else g.stroke(p);
  };
  const oval = (x, y, r, k, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y, r, k, 0, 0, Math.PI * 2);
    g.fill();
  };
  g.save();
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.roundRect(105, 427, 870, 419, 42);
  g.clip();
  oval(456, 646, 173, 173, "#ffffff85");
  path("M80 762 Q235 674 398 730 T719 740 T990 709 L990 850 H80 Z", "#ffffff83", true);
  path("M80 806 Q235 716 398 783 T719 786 T990 753 L990 850 H80 Z", "#fffdf5", true);
  for (const [x, y, k] of [
    [212, 615, 18],
    [304, 521, 12],
    [868, 536, 15],
    [850, 757, 10],
  ]) {
    g.save();
    g.translate(x, y);
    g.scale(k / 20, k / 20);
    path("M0 -25 Q3 -3 22 0 Q3 3 0 25 Q-3 3 -22 0 Q-3 -3 0 -25Z", accent, true);
    g.restore();
  }
  oval(481, 793, 149, 14, paper);
  oval(745, 788, 82, 11, paper);
  g.drawImage(mascot, 290, 461, 393, 347);
  if (parcel) {
    path("M668 635 L763 606 L848 639 L843 741 L754 772 L668 736Z", "#f4bf76", true);
    path(
      "M668 635 L763 606 L848 639 L843 741 L754 772 L668 736Z M668 635 L755 671 L848 639 M755 671 L754 772",
      ink,
    );
    path("M716 623 L799 656 L798 692", "#fff6da", false, 18);
  } else {
    path("M783 681 L891 582 M803 695 L928 617", ink, false, 8);
    oval(742, 686, 115, 24, "#fffdf5");
    oval(742, 676, 94, 36, "#fffdf5");
    path("M724 663 L751 658 M766 673 L779 666 M696 679 L709 677", accent, false, 8);
    path("M626 683 Q645 788 742 774 Q835 782 858 683 Q749 708 626 683Z", ink, true);
    path("M660 713 Q686 750 719 750", "#fffcdf", false, 8);
    for (const x of [690, 742, 794]) {
      g.save();
      g.translate(x, 614);
      path("M0 0 C-22 -27 30 -39 0 -65", ink, false, 6);
      g.restore();
    }
  }
  g.restore();
}

function opTitle(v) {
  if (v.type === "ProgressEvent")
    return {
      near: "快到了",
      purchased: "已买到",
      collected: "已取件",
      delivered: "送达留证",
      locate: "暂未找到 · 暂停放款",
      hint: "接单人核对回复",
      found: "本人已找到",
      sealedReview: "密封提交评价",
    }[v.stage];
  if (v.action === "escrow")
    return {
      lock: "担保冻结",
      adjust: "立即退差",
      dispute: "争议冻结",
      release: "放款",
      refund: "原路全退",
      split: "部分退款",
    }[v.kind];
  if (v.action === "accept") return v.scope === "contract" ? "本人核准成交" : "本人接受提议";
  return (
    {
      offer: "报价",
      counter: "还价",
      reject: "本人拒绝",
      pass: "不推荐",
      decline: "婉拒",
      closed: "询价结束",
      recommend: "建议主人核对",
    }[v.action] || v.action
  );
}
function factText(x) {
  if (x.action === "escrow")
    return `托管 ${money(x.held)} · 退还 ${money(x.returned)} · 放款 ${money(x.paid)}`;
  if (x.action === "accept")
    return x.scope === "contract" ? "已核对金额、交接与位置范围。" : "等求助人最后确认，尚未成交。";
  if (x.action === "reject") return "未授权本次成交。";
  return x.stage === "sealedReview" ? "保留评价内容，到期或双方都评后才揭晓。" : "本人提交了进度。";
}
function eventProof(o) {
  if (!o.events?.length) return "";
  const byId = new Map((o.notifications || []).map((x) => [x.req.id, x]));
  return (
    `<h3 class="item">主人决定、担保与履约</h3><small>仅发送事后回执。没有费用或审批写权限。</small>` +
    o.events
      .map((v, i) => {
        let w = byId.get(v.eventId);
        return `<details class="item"><summary>${i + 1}　${opTitle(v)} · ${w ? "收到回执" : o.retryAt === 0 ? "回执缺失" : "等待回执"}</summary><p>${e(factText(v))}</p><small>${v.type}　${w ? "SendMessage · " + w.ms + " ms" : "不影响账本"}</small><pre>${e(JSON.stringify(w || v, null, 2))}</pre></details>`;
      })
      .join("")
  );
}
function shortTime(at) {
  return at ? new Date(at * 1000).toLocaleTimeString("zh-CN", { hour12: false }) : "";
}
function traceRow(x, who, text, kind, tail = "") {
  return `<div class="traceRow ${kind}"><div class="stamp"><small>${e(shortTime(x.at))}</small><b>${e(opTitle(x))}</b></div><div><b>${e(who)}</b><p>${e(text)}</p>${tail ? "<small>" + e(tail) + "</small>" : ""}</div></div>`;
}
function liveLog() {
  const rows = O.stream || [];
  let html = "";
  for (const x of [...(O.events || O.progressFeed || [])].reverse()) {
    const acknowledged = (O.notifications || []).some((w) => w.req.id === x.eventId);
    html += traceRow(
      x,
      x.actor === "ledger" ? "虚拟积分账本" : x.actor === "helper" ? names[x.peer] + "本人" : "小禾本人",
      factText(x),
      x.actor === "ledger" ? "cash" : "human",
      !H ? x.type + " · " + (acknowledged ? "已收到回执" : O.retryAt === 0 ? "回执缺失" : "待回执") : "",
    );
  }
  for (const x of [...rows].reverse()) {
    if (x.action === "closed") continue;
    const detail = x.fee != null ? `${x.fee} 分 · ${x.eta} 分钟。` : "";
    html += traceRow(
      x,
      names[x.dest] + "的豚豚 → " + names[x.sender],
      detail + x.say,
      "agent",
      `第 ${x.round} 轮 · Task ${x.task.slice(0, 8)} · ${Math.round(x.ms)} ms`,
    );
  }
  const count = rows.length + (O.notifications?.length || 0);
  return (
    `<div class="line"><h3>协议消息流</h3><small>${count} 次往返${P === "talk" ? " · 协商中" : ""}</small></div>` +
    (html
      ? `<div class="traceList" tabindex="0" aria-label="按时间倒序的消息">${html}</div>`
      : `<p class="muted">${P === "talk" ? "本轮已发询价，等候首份代理回复。" : P === "preview" ? "等待预锁授权，还未发出消息。" : "暂无协商消息。"}</p>`)
  );
}
function homeMap() {
  const active = (S.campus || []).filter((a) => a.free && a.willing);
  return (
    card(
      `<div class="line"><h3>本房间的顺路池</h3><span class="tag">午间</span></div>` +
        (S.direct
          ? "<p>一对一邀请，只问发布这条路线的同学。</p>"
          : active.length
            ? `<p>模拟午间有 <b>${active.length}</b> 位同学有空且愿意。还需核对目的地、时间和跑腿费。</p><div class="places">${places.map((name) => `<div><b>${active.filter((x) => x.shop === name).length}</b><small>${name}</small></div>`).join("")}</div><small>也可去校园或东、南、西、北门驿站。档案是虚构的，未接入实时定位或课表。</small>`
            : `<p>本房间有 ${S.poolCount || 0} 条参与者路线。只向符合条件的同学询价。</p>`) +
        btn("scene", "查看模拟同学与接单条件", "flat"),
    ) +
    card(
      `<h3>等你发出第一条请求</h3><p class="muted">发单后，这里会显示双方豚豚每一次报价、还价和拒绝的理由。每轮至多问 3 位。</p><div class="bridge"><span>我的豚豚</span><b>⇄</b><span>对方豚豚</span></div><small>A2A 1.0 · JSON-RPC · Qwen<br>点开报文可以核对每次协商的原文。</small><a href="protocol.html">查看协议与可运行示例 ↗</a>`,
    )
  );
}
function sideTitle(n, txt, sub) {
  return `<div class="sideTitle"><span>${n}</span><b>${e(txt)}</b><small>${e(sub)}</small></div>`;
}
function rolePanel() {
  if (H)
    return card(
      `<h3>小禾的委托</h3><p>${e(O.item || T?.dish || "等待需求")}</p><p>当前可见范围<br><b>${e(S.address)}</b></p><small>只显示本单授权给你的内容，默认不展示对方的设置和其他同学的提议。</small>`,
    );
  if (P === "compare") return card(compareOffers());
  if (!S.other || !Q || P === "no")
    return card(
      `<div class="peerIntro"><img src="${window.topic ? '../mark.svg' : 'fin.svg'}" alt=""><h3>${P === "talk" ? "各自在核对条件" : "我也能帮个忙"}</h3></div><p>${P === "talk" ? "同学的豚豚会核对时间、跑腿费和能否供应，条件合适才请本人决定。" : "正好路过食堂或驿站？填好路线看模拟求助。不用群聊或邀请链接，能接再答应。"}</p>` +
        (!P && !S.direct ? row(primary("routeForm", "我能顺路帮忙") + btn("pool", "邀请同学报路线")) : "") +
        `<small>本机可切换双方身份。邀请接单人加入后，只能各自操作。</small>`,
    );
  const allowed = !O.linked;
  const status =
    P === "offer"
      ? "待本人决定"
      : P === "confirm"
        ? "已同意，等发单人确认"
        : ["paid", "void"].includes(P)
          ? "本次结束"
          : "履约进度同步中";
  return card(
    `<div class="peerIntro"><img src="${window.topic ? '../mark.svg' : 'fin.svg'}" alt=""><div><h3>${e(S.other.name)}的豚豚</h3><small>${status}</small></div></div><p><b>${e(O.item || Q.item)}</b> · ${Q.fee} 分跑腿费<br>${e(T.mode)} · ${O.cost ? "小票 " + money(O.cost) : "预计 " + Q.eta + " 分钟"}</p>` +
      (allowed ? "<small>本机，切换身份后由你扮演接单人。</small>" : "") +
      roleTools(true) +
      `<small>这里只展示对方允许共享的提议。</small>` +
      (P === "offer" && O.options?.length > 1 ? compareOffers() : ""),
  );
}
let accountBody = "";
function layOutRoom() {
  const main = document.querySelector("main"),
    center = $("relay");
  const home = S && !S.waiting && tab === "home";
  main.classList.toggle("three", !!home);
  main.classList.toggle("actingHelper", !!home && H);
  center.hidden = !home;
  $("tools").hidden = !home;
  $("tools").replaceChildren();
  if (!home) {
    center.replaceChildren();
    return;
  }
  let left = $("content"),
    right = $("aside");
  const ttlReq = sideTitle("01", "发单同学的豚豚", H ? "对方" : "我 · 小禾");
  const ttlPeer = sideTitle("03", "接单同学的豚豚", H ? "我 · " + S.profile.name : "接单侧");
  const moneyCard = right.querySelector(".wallet");
  const prefs = right.querySelector(".settingsBox");
  accountBody = moneyCard?.innerHTML || "";
  const tools = $("tools");
  tools.innerHTML =
    btn("account", "账户 " + money(S.balance) + " · 明细") +
    (!H
      ? btn("prefs", M.privacy + "隐私 · 偏好与限额") +
        btn("permissions", "来信与授权") +
        btn("risk", "一键扫描信用异常") +
        btn("chat", "和豚豚聊聊")
      : "");
  moneyCard?.remove();
  prefs?.remove();
  left.insertAdjacentHTML("afterbegin", H ? ttlPeer : ttlReq);
  right.insertAdjacentHTML("afterbegin", (H ? ttlReq : ttlPeer) + rolePanel());
  center.innerHTML =
    sideTitle("02", "A2A 协商实况", P === "talk" ? "正在询价" : P ? "实时同步" : "等待发单") +
    (!P
      ? homeMap()
      : card(
          (!H && O.retryAt === 0 && O.attempts >= 5
            ? `<p class="note">回执缺失，不能据此判断对方是否收到。账目和订单状态以本机账本为准。</p>` +
              btn("retryEvents", "只重发通知")
            : "") +
            (O.parse
              ? `<small class="parse">需求已整理 · ${e(O.parse.model)} · ${e(O.parse.trace)}</small>`
              : "") +
            `<div id="liveFeed" aria-live="polite">${liveLog()}</div>` +
            (!H
              ? row(btn("wire", "原始报文与回执", "flat") + btn("scene", "模拟校园", "flat"))
              : "<small>只展示当前代理参与的协商。</small>"),
        ) +
        (!H ? rounds() : "") +
        timeline());
}

function compareOffers() {
  const choices = O.options || [];
  if (!choices.length) return "";
  const only = P === "compare";
  const list = choices
    .map((x) => {
      const selected = x.id === S.peer;
      const label = only
        ? primary("pickOne" + x.id, "只请这位接单")
        : selected
          ? "<span class='tag'>当前提议</span>"
          : O.taken
            ? ""
            : btn("focus" + x.id, "切换到这份");
      return `<div class="item"><div class="line"><b>${e(x.name)} · ${x.eta} 分钟</b>${label}</div>
    <small>${e(x.item)} · 跑腿 ${x.fee} 分 · 预计共 ${x.cost + x.fee} 分${x.live ? " · 参与者发布" : ""}</small></div>`;
    })
    .join("");
  return `<h3>可行报价 · ${choices.length} 份</h3><small>同学发布的路线优先，${O.priceFirst ? "再选总估价低的，同价时选更快的" : "再选更快的，同速时选总估价低的"}。${only ? "只通知你指定的一人。" : "切换只改变当前展示和所选身份，实际参与者仍可先接单。"}</small>${list}`;
}
document.addEventListener("change", (event) => {
  const target = event.target;
  if (["quoteOnly", "reserve"].includes(target.id) && target.checked)
    $(target.id === "quoteOnly" ? "reserve" : "quoteOnly").checked = false;
});

async function roomStatement() {
  const s = await api("statement");
  pop(
    "本房间全部分录",
    `<div class="tint"><b>${s.balanced ? "余额与托管流水一致" : "历史分录未完全覆盖余额，请逐单核对"}</b>
 <p>初始 ${money(s.initial)} − 已放 ${money(s.paid)} − 仍托管 ${money(s.held)} = 可用 ${money(s.balance)}</p><small>已退回 ${money(s.returned)}，包含小票退差和退款。已计入可用余额，不重复相加。</small></div>
 <p>共 ${s.orders.length} 笔有资金变化的订单。单击任意记录核对。详细日记保留最近六单，单独账目保留到本房间过期。</p>` +
      s.orders
        .map(
          (r) =>
            `<div class="item"><b>${e(r.id.slice(0, 8))} · ${e(phase[r.phase])}</b><small>退回 ${money(r.returned)} · 放款 ${money(r.paid)} · 托管 ${money(r.held)}</small>${book(r)}</div>`,
        )
        .join(""),
  );
}
