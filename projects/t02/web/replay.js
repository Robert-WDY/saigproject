"use strict";
(() => {
  const steps = [
    [
      "先比条件",
      3,
      4,
      0,
      "三只豚豚回复，暂时无人被提醒",
      "橘子的豚豚婉拒，阿栗的豚豚建议 6 分，小竹的豚豚可以按 4 分问。报文里只有卡片，没有小禾的询价上限、同学的私人日程或拒绝原因。",
      "小禾已同意发卡并冻结 4 分。三位候选人暂时都没接单。",
    ],
    [
      "只问一人",
      4,
      4,
      0,
      "先问 4 分的小竹",
      "求助方的豚豚按价格和匹配顺序选出小竹。第 4 条沿用第 3 条的任务号。对方复核自己的规则后，才把任务交给本人。",
      "小竹可以拒绝，无需向小禾解释。阿栗仍是候补。",
    ],
    [
      "有人婉拒",
      6,
      4,
      0,
      "小竹拒绝了，轮到阿栗",
      "第 5 条结束小竹的任务。第 6 条沿用阿栗的询问任务，按 6 分转问。此时没有人同意调整担保金额。",
      "6 分在委托范围内，豚豚可以继续谈。加冻 2 分要再问小禾。",
    ],
    [
      "重新约定",
      10,
      4,
      0,
      "从 12:23 改到 12:25",
      "阿栗先同意 12:23 前、6 分。小禾再改到 12:25，旧提议随即取消。阿栗重新确认，新旧两条 offer 的报价号不同。",
      "阿栗已确认新提议，小禾仍可拒绝。旧同意不能套用到新时间。",
    ],
    [
      "两边回签",
      12,
      6,
      0,
      "两人确认同一版，补冻 2 分",
      "小禾确认 12:25 前在图书馆门口交接，愿付 6 分。两端分别检查第 10 条的报价号和完整条件，再完成 confirm 和 ack。",
      "双方都点头了。至此只约定了交接，阿栗还没有拿到积分。",
    ],
    [
      "到达待收",
      13,
      6,
      0,
      "阿栗到了，仍然没有收到积分",
      "阿栗本人报到。第 13 条通知已送达，状态是 COMPLETED。看上方担保账户，仍冻着 6 分。",
      "小禾拿到饭后才签收。如果交接有问题，任何一方都可以申请人工调解。",
    ],
    [
      "签收互评",
      16,
      0,
      6,
      "小禾签收，6 分才到阿栗手里",
      "小禾确认收货并授权放款。第 14 条是签收通知，随后两人分别评价。后两条消息均未给对方提前透露星数。",
      "双评提交后才计星。互助信用用于下一次排序，日记只记录已发生的事。",
    ],
  ];
  const labels = ["小禾", "橘子", "阿栗", "小竹"];
  const actions = {
    probe: "先比条件",
    invite: "转问本人",
    CancelTask: "结束这次协商",
    offer: "本人提议",
    revise: "改约",
    confirm: "核对约定",
    ack: "回签约定",
    arrive: "报到",
    receive: "签收通知",
    rate: "密封评价",
  };
  const $ = (id) => document.getElementById(id);
  const data = window.T02_RECORDING;
  const make = (el, tag, text) => {
    const x = document.createElement(tag);
    if (text !== undefined) x.textContent = text;
    el.appendChild(x);
    return x;
  };
  let index = 0;
  function show(i) {
    index = i;
    const [, end, held, paid, heading, detail, decision] = steps[i];
    const begin = i ? steps[i - 1][1] : 0;
    [...$("steps").children].forEach((el, n) => el.setAttribute("aria-pressed", String(i === n)));
    $("heading").textContent = heading;
    $("detail").textContent = detail;
    $("decision").textContent = decision;
    $("free").textContent = 100 - held - paid;
    $("held").textContent = held;
    $("paid").textContent = 100 + paid;
    $("counter").textContent = i + 1 + " / " + steps.length;
    $("previous").disabled = i === 0;
    $("next").textContent = i === steps.length - 1 ? "从头看 ↺" : "下一步 →";
    $("receipts").replaceChildren();
    for (const w of data.wire.slice(begin, end)) {
      const task = w.res.result.task || w.res.result;
      const row = make($("receipts"), "details");
      const summary = make(row, "summary");
      const label = make(summary, "span");
      make(
        label,
        "b",
        String(w.n).padStart(2, "0") +
          "　" +
          labels[w.sender] +
          " → " +
          labels[w.dest] +
          " · " +
          actions[w.purpose],
      );
      make(
        label,
        "small",
        w.purpose + "  ·  " + task.status.state.replace("TASK_STATE_", "") + "  ·  " + task.id.slice(0, 8),
      );
      make(summary, "i", "＋").setAttribute("aria-hidden", "true");
      make(row, "p", "请求　·　" + w.req.method);
      make(row, "pre", JSON.stringify(w.req, null, 2));
      make(row, "p", "回执　·　" + w.ms + " ms");
      make(row, "pre", JSON.stringify(w.res, null, 2));
    }
  }
  function go(i) {
    if (i < 0 || i >= steps.length) return;
    if (location.hash === "#step-" + (i + 1)) return;
    location.hash = "step-" + (i + 1);
  }
  function route() {
    const m = location.hash.match(/^#step-([1-7])$/);
    show(m ? Number(m[1]) - 1 : 0);
  }
  steps.forEach(([name], i) => {
    const b = make($("steps"), "button");
    make(b, "span", String(i + 1).padStart(2, "0"));
    make(b, "b", name);
    b.setAttribute("aria-label", "第 " + (i + 1) + " 步，" + name);
    b.onclick = () => go(i);
  });
  $("context").textContent = "同一订单 · contextId " + data.id;
  $("download").href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  $("previous").onclick = () => go(index - 1);
  $("next").onclick = () => go((index + 1) % steps.length);
  window.addEventListener("hashchange", route);
  route();
})();
