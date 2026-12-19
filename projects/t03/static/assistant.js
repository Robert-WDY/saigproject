/** Conversational ordering stays read-only until a customer chooses a plan.
 * The cashier revalidates stock, coupons and totals before changing the basket. */
import {
  A,
  $,
  e,
  ico,
  button,
  iconBtn,
  on,
  sheet,
  close,
  fail,
  pic,
  price,
  yuan,
  find,
  ticketStatus,
  channels,
  day,
  val,
  toast,
} from './ui.js';
import { cart, lack, summary, mealContext, previewMeal, showCart, setTicket } from './cart.js';
import { stopAudio } from './book.js';

const own = () =>
  A.data.tickets
    .filter((t) => ticketStatus(t) === '可使用')
    .sort((a, b) => a.expires.localeCompare(b.expires));
const when = (left) => (left === 0 ? '今天' : left === 1 ? '明天' : left + ' 天后');
const lead = (days) => (days < 0 ? '已关闭' : days === 0 ? '到期当天' : '提前 ' + days + ' 天');
const dueText = (x) =>
  x.expires === day() ? '今天到期' : x.expires.slice(5).replace('-', ' 月 ') + ' 日到期';
export function assistantLink(combo = false) {
  return `<button class="invite-diner" data-do="ask" data-id="${combo ? 'combo' : ''}">
   <span class="diner-seal">${ico('chef-hat', 25)}</span><span><strong>${combo ? '按人数和预算搭一餐' : 'AI 点餐助手'}</strong><small>${combo ? '说说想吃什么，看看能用哪些券' : '帮你搭配、点菜、挑优惠券'}</small></span>
   <b>${combo ? '去搭配' : '问一问'} ${ico('chevron-right', 15)}</b></button>`;
}
export function expiryBanner() {
  const r = A.data.expiry;
  if (!r?.show || !r.due?.length || A.channel !== 'web') return '';
  const first = r.due[0],
    n = r.due.filter((t) => t.left === first.left).length;
  return `<div class="expiry-note"><button data-do="expiry-list">${ico('bell-ring', 17)}<span>${n === 1 ? e(first.name) : n + ' 张券'}<b>${when(first.left)}到期</b></span>${ico('chevron-right', 16)}</button>${iconBtn('今天不再提醒', 'mute-today', 'x', '', 'flat')}</div>`;
}
export function expiryTools() {
  const r = A.data.expiry;
  return r
    ? `<div class="expiry-tools">${button('到期提醒 · ' + lead(r.days), 'expiry-options', '', 'flat compact', r.days < 0 ? 'bell-off' : 'bell') + button('帮我用券', 'ask', 'coupons', 'soft compact')}</div>${expiryBanner()}`
    : '';
}
function couponRow(t) {
  return `<div class="own-coupon"><div><strong>${e(t.name)}</strong><small>${(t.bundle?.length > 2 ? '指定套餐' : '满 ' + yuan(t.minimum) + ' 抵 ' + yuan(t.face)) + ' · ' + dueText(t)}</small></div>${button('使用', 'meal-ticket', t.id, 'compact soft')}</div>`;
}
function expiryList() {
  const list = A.data.expiry?.due.map((v) => find('tickets', v.id)).filter(Boolean) || [];
  sheet(
    '快到期的券',
    `<div class="diner-wallet">${list.map(couponRow).join('') || '暂时没有快到期的券'}</div>`,
    button('提醒设置', 'expiry-options') + button('帮我搭餐', 'ask', 'expiry', 'green'),
  );
}
function settings() {
  const r = A.data.expiry;
  sheet(
    '券到期提醒',
    `<div class="reminder-options"><p>在门店首页、菜单和券包里提醒我。已用或已退的券不再提醒。</p>
    ${[7, 3, 1, 0, -1].map((n) => `<label><input type="radio" name="lead" value="${n}" ${n === r.days ? 'checked' : ''}>${n === -1 ? '关闭提醒' : lead(n)}</label>`).join('')}
    <small>只在小程序内提醒，不会更改会员福利通知。</small></div>`,
    button('取消', 'close') + button('保存', 'save-lead', '', 'green'),
  );
}
on('expiry-options', settings);
on('expiry-list', expiryList);
on('save-lead', async () => {
  const picked = document.querySelector('input[name=lead]:checked');
  const days = Number(picked.value);
  await A.op('expiry', { action: 'set', days });
  if (!picked.isConnected) return;
  close();
  toast('到期提醒 · ' + lead(days));
});
on('mute-today', async () => {
  await A.op('expiry', { action: 'dismiss', revision: A.data.expiry.revision });
  toast('今天不再提醒，可在券包修改');
});
on('meal-ticket', (id) => {
  const t = find('tickets', id);
  if (!t || ticketStatus(t) !== '可使用') throw Error('这张券刚有变化，请再看一下券包。');
  setTicket(id);
});
on('meal-wallet', () => {
  close();
  A.nav('wallet');
});
on('see-deals', () => {
  close();
  A.nav('offers');
});

const drafts = new Map();
// A closed panel can resume an unmodified quote in this tab. Never reuse a quote after a sale.
const lastPreview = new Map();
const fingerprint = (ctx) => JSON.stringify([ctx.rev, ctx.source, ctx.baseline, A.data.orders[0]?.id || 0]);
let active = null;
const here = (ctx) => !!ctx && ctx === active && ctx.node?.isConnected && ctx.guest === cart().key;
function basketText(ctx) {
  const c = cart(),
    { n, gross } = summary();
  const plan = ctx?.latest?.plans?.length && !ctx.restored ? ctx.latest : null;
  const mode = plan?.service || c.mode;
  const count = plan?.diners || c.diners || 1;
  return (
    (mode === '打包' ? '打包' : (c.seat ? c.seat + ' 号桌 · ' : '') + count + ' 人堂食') +
    (n ? '　购物车 ' + n + ' 份 · ' + yuan(gross) : plan ? '　待确认' : '　还没选菜')
  );
}
function starters(ctx) {
  const hasCart = !!ctx.source.basket.length;
  const people = Math.max(ctx.source.diners, 1);
  const short = [
    ['soup', '一人 15 元以内', '我一个人，15 元以内帮我搭一碗面和一杯喝的。'],
    ['utensils', '两人怎么搭', '我们两个人，每人一碗，合计三十元以内，推荐两种不同的搭配。'],
    [
      'ticket-percent',
      hasCart ? '这单怎么省' : '有券可用吗',
      hasCart ? '这单选哪张券最划算？新买的券也算上成本。' : '我有哪些能用的券，有可以免费领的吗？',
    ],
    ['clock-3', '哪张券快到期', '看看我自己的券，哪张最先过期？'],
  ];
  if (people > 2)
    short[1] = ['chef-hat', people + ' 人搭配', '我们 ' + people + ' 个人，每人一碗，帮忙搭配两种方案。'];
  if (!hasCart && own().length)
    short[2] = [
      'ticket-percent',
      '用手里的券搭餐',
      '帮我用手里还没过期、最早到期的券，按它的条件搭一顿，尽量少补钱。',
    ];
  if (ctx.from === 'combo') short.reverse();
  if (ctx.from === 'expiry' || ctx.from === 'coupons')
    short.sort(
      (a, b) =>
        Number(['ticket-percent', 'clock-3'].includes(b[0])) -
        Number(['ticket-percent', 'clock-3'].includes(a[0])),
    );
  return short;
}
function intro(ctx) {
  const c = cart();
  const dish = A.data.menu.filter((i) => !lack(i) && i.featured).slice(0, 2);
  const headline =
    ctx.from === 'coupons' || ctx.from === 'expiry'
      ? '手里的券，怎么用划算？'
      : ctx.source.basket.length
        ? '这单还想加点什么？'
        : '今天想怎么吃？';
  return `<div class="diner-intro"><div class="meal-hello"><div><h3>${headline}</h3>
    <p>${ctx.source.basket.length ? '可以换菜、加一份，或算算选哪张券。' : '告诉我人数、预算和忌口，或直接报菜名。'}</p></div>
   <div class="photo-pair" aria-hidden="true">${dish.map((x) => pic(x, 'hello-food')).join('')}</div></div>
   <div class="quick-meals">${starters(ctx)
     .map(([i, n, q]) => button(n, 'ask-example', q, 'flat', i))
     .join('')}</div>
   ${
     ctx.source.basket.length
       ? `<div class="current-tray"><strong>已经选了</strong>${Object.values(c.basket)
           .map((d) => `<p>${e(d.name)} × ${d.qty}</p>`)
           .join(
             '',
           )}${c.note ? `<p>备注　${e(c.note)}</p>` : ''}${button('核算这单可用的优惠', 'compare-savings', '', 'soft', 'ticket-percent')}</div>`
       : ''
   }
  </div>`;
}

function detail(x) {
  const points = x.spent ? ' · 用 ' + x.spent + ' 积分' : '';
  if (x.kind === 'none') return '按餐单结算' + points;
  const condition = x.bundle ? '指定套餐' : '满 ' + yuan(x.minimum) + ' 抵 ' + yuan(x.off);
  if (x.kind === 'ticket') return channels[x.channel] + '已领 · ' + dueText(x) + ' · ' + condition + points;
  return (x.cost ? '买券 ' + yuan(x.cost) : '免费领') + ' · ' + condition + points;
}
function actionName(x) {
  return x.kind === 'deal'
    ? x.cost
      ? '查看购券与结算'
      : '领券并核对餐单'
    : x.kind === 'ticket'
      ? '用这张券'
      : '核对餐单';
}
function payable(x) {
  if (!x.cost) return x.kind === 'deal' ? '领券后付' : x.kind === 'ticket' ? '用券后付' : '餐单应付';
  return x.kind === 'ticket' ? '本次补款' : '本次共付';
}
function moneyLine(x) {
  if (!x.cost) return x.off ? '可抵 ' + yuan(x.off) + (x.spent ? ' · 已计积分抵扣' : '') : '';
  if (x.kind === 'ticket') return '券已付 ' + yuan(x.cost) + ' · 含券共 ' + yuan(x.total);
  return '购券 ' + yuan(x.cost) + ' ＋ 补款 ' + yuan(x.due);
}
function platter(plan) {
  return `<div class="meal-items">${plan.items
    .map((item) => {
      const d = find('menu', item.id);
      const variant = item.rice ? (item.qty === item.rice ? '全换粉' : item.rice + ' 份换粉') : '';
      return `<div class="meal-food">${d ? pic(d, 'food-thumb') : ''}<span>
      <b class="meal-item-name">${e(item.name)}</b>${variant ? `<small>${variant}</small>` : ''}
      </span><small>× ${item.qty}</small><span>${yuan(item.price * item.qty)}</span></div>`;
    })
    .join('')}</div>${plan.note ? `<p class="meal-note">给后厨　${e(plan.note)}</p>` : ''}`;
}
function optionRows(plan, i, picked) {
  const choices = plan.choices;
  const blocked = plan.blocked;
  if (choices.length < 2 && !blocked.length) return '';
  return `<details class="other-deals" ${active.direct ? 'open' : ''}><summary>${active.direct ? '比较到手价' : '比较用券方案'} · ${choices.length} 种</summary>
   <fieldset><legend>选一种结算方式</legend>${choices
     .map(
       (x, j) =>
         `<label class="choice-row"><input type="radio" name="pick-${i}" value="${j}" data-plan="${i}" ${j === picked ? 'checked' : ''}>
    <span><b>${e(x.name)}</b>${choices.length > 1 && !j && x.pay < choices.at(-1).pay ? '<em>本次最低</em>' : ''}<small>${e(detail(x))}</small>${x.cost ? `<small>${e(moneyLine(x))}</small>` : ''}</span><strong>${yuan(x.pay)}</strong></label>`,
     )
     .join('')}</fieldset>
   ${blocked.map((x) => `<p class="blocked-offer">${e(x.name)} · ${e(x.reason)}</p>`).join('')}
   </details>`;
}
function quoteHTML(plan, x, i) {
  return `<div class="choice-quote">
    <div class="meal-discount"><div><b>${ico('ticket-percent', 16)} ${e(x.name)}</b>
     <small>${e(detail(x))}</small></div><span>原价 ${yuan(plan.gross)}</span></div>
    <div class="meal-total"><div>${payable(x)} ${price(x.pay)}
    ${moneyLine(x) ? `<small>${e(moneyLine(x))}</small>` : ''}</div>
    ${button(actionName(x), 'use-meal', i, 'green')}</div>
  </div>`;
}
function planHTML(ctx, plan, i) {
  const index = ctx.picks[i] || 0;
  const choice = plan.choices[index];
  return `<article class="meal-option" data-index="${i}"><h4>${ctx.latest.plans.length > 1 ? `<span>${i + 1}</span>` : ''}${e(plan.title)}</h4>
    ${plan.why && (ctx.latest.plans.length > 1 || plan.why !== ctx.latest.answer) ? `<p class="meal-reason">${e(plan.why)}</p>` : ''}
    ${platter(plan)}
    ${optionRows(plan, i, index)}
    ${quoteHTML(plan, choice, i)}
  </article>`;
}
function resultHTML(ctx) {
  const r = ctx.latest;
  const vouchers = ['wallet', 'expiry'].includes(r.intent) || (r.intent === 'basket' && !r.plans.length);
  const t = own();
  const marks = [
    r.service,
    r.diners ? r.diners + ' 人' : '',
    r.budget ? '整单预算 ' + yuan(r.budget) : '',
    r.use === 'none' ? '不用券' : r.use === 'free' ? '不买付费券' : r.use === 'owned' ? '只看手里的券' : '',
  ].filter(Boolean);
  return `<div id="answer" data-intent="${r.intent}">
   ${r.answer ? formatReply(r.answer) : ''}${menuList(r)}
   ${marks.length ? `<small class="meal-limits">${e(marks.join('　·　'))}</small>` : ''}
   ${
     vouchers
       ? `<div class="diner-wallet">${t.slice(0, 3).map(couponRow).join('')}<div class="actions">
       ${button('去券包', 'meal-wallet', '', 'soft') + button('看可领的券', 'see-deals', '', 'flat compact')}
       ${r.intent === 'expiry' ? button('提醒设置', 'expiry-options', '', 'flat compact', 'bell') : ''}
     </div></div>`
       : ''
   }
   <div id="meal-stale" role="status" hidden></div>
   ${r.plans.length ? `<div class="meal-options">${r.plans.map((x, i) => planHTML(ctx, x, i)).join('')}</div>` : ''}
   </div>`;
}
function formatReply(answer) {
  const lines = answer
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  return (
    '<div class="assistant-says">' +
    lines.map((l) => '<p>' + e(l.replace(/^[-*•]\s+/, '• ').replace(/\*\*/g, '')) + '</p>').join('') +
    '</div>'
  );
}
function menuList(r, history = false) {
  const groups = new Map();
  for (const d of r.listing || []) {
    if (!groups.has(d.category)) groups.set(d.category, []);
    groups.get(d.category).push(d);
  }
  return [...groups]
    .map(
      ([category, items]) =>
        `<section class="answer-list"><h4>${e(category)} <small>${items.length} 款</small></h4><ul>${items
          .map((d) => {
            const current = find('menu', d.id),
              valid = !lack(current) && current.ver === d.ver;
            return `<li><span>${e(d.name)}${d.variant ? '<small>可换粉</small>' : ''}</span><b>${yuan(d.price)}</b>${history ? '' : valid ? button('选它', 'choose-listed', d.id, 'compact soft', '', false, 'aria-label="点 ' + e(d.name) + '"') : '<small>已变动</small>'}</li>`;
          })
          .join('')}</ul></section>`,
    )
    .join('');
}
on('choose-listed', (id) => {
  const item = active?.latest?.listing?.find((d) => d.id === Number(id));
  const live = find('menu', id);
  if (!item || lack(live) || item.ver !== live.ver) throw Error('菜品刚有更新，请重新查看菜单。');
  return askQuestion((summary().n ? '在购物车里加一份' : '来一份') + item.name);
});
function historyHTML(rows) {
  return rows
    .map(
      (r) => `<article class="earlier-meals">
    <div class="guest-question">${e(r.q)}</div>${formatReply(r.answer)}${menuList(r, true)}
    ${r.plans
      .map(
        (
          p,
          i,
        ) => `<section class="previous-plan"><b>${r.plans.length > 1 ? i + 1 + ' · ' : ''}${e(p.title)}</b>
       ${p.why ? '<p>' + e(p.why) + '</p>' : ''}
       <ul>${p.items.map((x) => `<li>${e(x.name)} × ${x.qty}${x.rice ? '（换粉 ' + x.rice + ' 份）' : ''}</li>`).join('')}</ul>
       ${p.note ? '<p>备注　' + e(p.note) + '</p>' : ''}
       <small>当时试算　${e(p.choices[0].name)} · ${yuan(p.choices[0].pay)}</small>
    </section>`,
      )
      .join('')}
  </article>`,
    )
    .join('');
}
function render(ctx, restore = false) {
  $('sheet').classList.toggle('just-started', !ctx.latest && !ctx.direct);
  ctx.restored = restore;
  const r = ctx.latest;
  $('chat-stream').innerHTML =
    (ctx.direct ? '' : historyHTML(ctx.turns.slice(0, -1))) +
    (r
      ? `<section id="latest-turn">${r.q ? `<div class="guest-question">${e(r.q)}</div>` : ''}
      ${resultHTML(ctx)}</section>`
      : intro(ctx));
  if (!ctx.direct) {
    $('clear-talk').hidden = !ctx.turns.length;
    $('chat-shortcuts').hidden = !r || !!r.plans.length;
    $('speech').placeholder = r?.plans.length ? '继续改，如第二套换粉、免葱' : '比如两碗鱼籽面，一碗换粉';
    $('chat-shortcuts').innerHTML = starters(ctx)
      .map(([i, n, q]) => button(n, 'ask-example', q, 'compact flat'))
      .join('');
  }
  if (restore && r?.plans.length) markChanged(ctx, '上次的方案还在，选餐前请按当前餐单重新核算。');
  $('chat-stream').scrollTop = 0;
  if (r && !ctx.direct) $('chat-stream').scrollTop = Math.max(0, $('latest-turn').offsetTop - 10);
  sync(ctx);
}

function limitsKey(source) {
  return JSON.stringify([
    day(),
    A.data.info.paused,
    source.points ? A.data.user.points : 0,
    A.data.tickets.map((t) => [t.id, t.ver, t.expires, t.used_by, t.refunded]),
    A.data.deals.map((d) => [d.id, d.ver, d.active, d.issued >= d.quota, d.mine]),
  ]);
}
function changed(ctx) {
  if (A.data.info.paused) return '门店暂时停止接单。';
  if (ctx.baseline !== limitsKey(ctx.source)) return '可用优惠或积分刚有变化，请重新算价。';
  if (JSON.stringify(ctx.source) !== JSON.stringify(mealContext())) return '当前餐单有变化，请先核对。';
  for (const p of ctx.latest?.plans || []) {
    for (const item of p.items) {
      const d = find('menu', item.id);
      if (lack(d)) return item.name + '刚刚售罄或下架，请换道菜。';
      if (d.ver !== item.ver || d.price !== item.price || (d.stock >= 0 && d.stock < item.qty))
        return item.name + '刚有更新，请重新核对。';
    }
  }
  return '';
}
function markChanged(ctx, message) {
  const box = $('meal-stale');
  if (!box) return;
  box.hidden = false;
  box.innerHTML = `<span>${e(message)}</span>${button(ctx.direct ? '重新比价' : '重新推荐', 'meal-retry', '', 'flat compact')}`;
  for (const b of ctx.node.querySelectorAll('[data-do=use-meal],[data-do=approve-meal]')) b.disabled = true;
}
function sync(ctx) {
  if (!here(ctx)) return;
  $('current-meal').textContent = basketText(ctx);
  if (ctx.busy || ctx.sending) return;
  const message = changed(ctx);
  if (ctx.latest?.intent === 'expiry' || ctx.latest?.intent === 'wallet') {
    const view = $('answer')?.querySelector('.diner-wallet');
    if (view && message) markChanged(ctx, message);
  }
  if (message && ctx.latest?.plans.length) markChanged(ctx, message);
  if (!ctx.latest && !ctx.direct && !$('chat-stream').querySelector('.review-meal'))
    $('chat-stream').innerHTML = intro(ctx);
}
function compose(ctx) {
  return `<div id="chat-compose">
    <div id="chat-shortcuts" hidden></div>
    <div id="voice-status" role="status"></div>
    <div class="type-meal">${A.data.voice ? button('', 'record', '', 'square flat', 'mic', false, 'id="record" aria-label="语音输入"') : ''}
    <textarea id="speech" rows="1" aria-label="告诉点餐助手" autocomplete="off" enterkeyhint="send" maxlength="240" placeholder="${ctx.from === 'combo' ? '几位，准备花多少钱？' : '比如两碗鱼籽面，一碗换粉'}" disabled>${e(drafts.get(ctx.guest) || '')}</textarea>${button('发送', 'ask-go', '', 'green', '', true)}</div>
    <small class="chat-hint">${ico('badge-info', 13)} 过敏请先向店员核实 · 核对餐单后再付款</small>
  </div>`;
}
function resizeComposer() {
  const field = $('speech');
  if (!field || !$('chat-compose')) return;
  field.style.height = 'auto';
  field.style.height = Math.max(44, Math.min(field.scrollHeight + 2, 100)) + 'px';
  field.style.overflowY = field.scrollHeight > 100 ? 'auto' : 'hidden';
}
function pending(ctx, onNow) {
  ctx.busy = onNow;
  for (const b of ctx.node.querySelectorAll(
    '[data-do=use-meal],[data-do=approve-meal],[data-do=ask-go],[data-do=ask-example],[data-do=record],[data-do=clear-talk],[data-do=meal-retry],input[type=radio],#speech',
  )) {
    b.disabled = onNow;
  }
  if (!onNow && $('meal-stale') && !$('meal-stale').hidden) {
    for (const b of ctx.node.querySelectorAll('[data-do=use-meal],[data-do=approve-meal]')) b.disabled = true;
  }
}
function composerReady(ctx) {
  const field = $('speech');
  field.oninput = () => {
    if (!here(ctx)) return;
    if (field.value) drafts.set(ctx.guest, field.value);
    else drafts.delete(ctx.guest);
    resizeComposer();
  };
  field.onkeydown = (ev) => {
    if (ev.key === 'Enter' && !ev.isComposing && !ev.shiftKey && ev.keyCode !== 229) {
      ev.preventDefault();
      ctx.node.querySelector('[data-do=ask-go]').click();
    }
  };
  resizeComposer();
}
async function loadHistory(ctx) {
  const result = await A.op('assistant', { action: 'history' });
  if (!here(ctx)) return;
  ctx.rev = result.revision;
  ctx.turns = result.turns;
  ctx.latest = ctx.turns.at(-1);
  render(ctx, lastPreview.get(ctx.guest) !== fingerprint(ctx));
}
function openFrame(from, direct = false) {
  const source = mealContext(),
    back = !!$('cartForm') || direct;
  const ctx = {
    from,
    direct,
    source,
    guest: cart().key,
    baseline: limitsKey(source),
    turns: [],
    picks: [],
    rev: 0,
    busy: true,
  };
  sheet(
    direct ? '这单怎么用券' : 'AI 点餐助手',
    `<div class="tray-info"><span id="current-meal">${e(basketText())}</span>
    ${back ? button('返回餐单', 'meal-back', '', 'flat compact') : ''}
    ${direct ? '' : button('清空对话', 'clear-talk', '', 'flat compact', '', false, 'id="clear-talk" hidden')}</div>
    <div id="chat-stream" tabindex="0" role="region" aria-label="${direct ? '可用优惠' : '点餐对话'}"><div class="meal-wait" role="status">${direct ? '正在核对券包和餐单…' : '正在查看菜单和券包…'}</div></div>
    <span class="sr-only" id="meal-status" role="status"></span>`,
    direct ? '' : compose(ctx),
    {
      wide: true,
      cleanup: () => {
        if (active === ctx) active = null;
        stopAudio();
        ctx.unwatch?.();
      },
      beforeClose: () => !ctx.sending,
    },
  );
  $('sheet').classList.add('meal-dialog');
  if (direct) $('sheet').classList.add('compare-only');
  ctx.node = $('sheet').querySelector('#dialogBody');
  active = ctx;
  A.syncSheet = () => sync(ctx);
  if (!direct) {
    composerReady(ctx);
    const vv = window.visualViewport;
    if (vv) {
      const adapt = () => {
        if (!here(ctx)) return;
        $('sheet').style.setProperty('--meal-window', Math.floor(vv.height) + 'px');
        $('sheet').style.setProperty(
          '--meal-offset',
          Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) + 'px',
        );
      };
      adapt();
      vv.addEventListener('resize', adapt);
      vv.addEventListener('scroll', adapt);
      ctx.unwatch = () => {
        vv.removeEventListener('resize', adapt);
        vv.removeEventListener('scroll', adapt);
        $('sheet').style.removeProperty('--meal-window');
        $('sheet').style.removeProperty('--meal-offset');
      };
    }
  }
  return ctx;
}
async function start(from) {
  const ctx = openFrame(from);
  try {
    await loadHistory(ctx);
  } catch (err) {
    if (here(ctx)) {
      render(ctx);
      fail(err.message);
    }
  } finally {
    if (here(ctx)) {
      pending(ctx, false);
      resizeComposer();
    }
  }
}
async function askQuestion(text) {
  const ctx = active;
  if (!here(ctx) || ctx.busy || ctx.direct) return;
  if ($('record')?.disabled || $('record')?.classList.contains('danger'))
    throw Error('请结束录音，等文字出现再发送。');
  if (!text) {
    $('speech').focus();
    throw Error('请先说说你想吃什么');
  }
  const field = $('speech');
  $('sheet').classList.remove('just-started');
  $('chat-compose').parentElement.hidden = false;
  const fromDraft = field.value.trim() === text;
  ctx.source = mealContext();
  ctx.baseline = limitsKey(ctx.source);
  pending(ctx, true);
  $('voice-status').textContent = '';
  const prev = $('chat-stream').innerHTML;
  $('chat-stream').innerHTML =
    `${historyHTML(ctx.turns)}<div class="guest-question">${e(text)}</div><div class="meal-wait" role="status">${ico('soup', 22)} 正在对照菜单和券包…</div>`;
  $('chat-stream').scrollTop = $('chat-stream').scrollHeight;
  try {
    const r = await A.op('assistant', { ...ctx.source, text, revision: ctx.rev });
    if (!here(ctx)) return;
    if (fromDraft) {
      field.value = '';
      field.oninput();
    }
    ctx.rev = r.revision;
    ctx.turns = [...ctx.turns, r];
    ctx.latest = r;
    lastPreview.set(ctx.guest, fingerprint(ctx));
    ctx.picks = [];
    render(ctx);
    $('meal-status').textContent =
      r.answer + ' ' + (r.plans.length ? '有 ' + r.plans.length + ' 个方案可核对' : '');
  } catch (err) {
    if (!here(ctx)) return;
    $('chat-stream').innerHTML = prev;
    if (!field.value.trim()) {
      field.value = text;
      field.oninput();
    }
    if (err.status === 409) await loadHistory(ctx).catch(() => {});
    if (here(ctx)) fail(err.message);
  } finally {
    if (here(ctx)) {
      pending(ctx, false);
      sync(ctx);
    }
  }
}
async function compare() {
  const ctx = openFrame('compare', true);
  try {
    const s = ctx.source;
    const result = await A.op('savings', { basket: s.basket, points: s.points });
    if (!here(ctx)) return;
    const plan = {
      ...result,
      change: 'keep',
      title: '当前餐单',
      note: s.note,
      items: Object.values(cart().basket),
    };
    ctx.latest = { intent: 'basket', plans: [plan] };
    render(ctx);
  } catch (err) {
    if (here(ctx)) {
      $('chat-stream').innerHTML = button('重试', 'compare-savings', '', 'soft');
      fail(err.message);
    }
  } finally {
    if (here(ctx)) {
      pending(ctx, false);
      sync(ctx);
    }
  }
}
on('ask', start);
on('ask-go', () => askQuestion(val('speech')));
on('ask-example', askQuestion);
on('compare-savings', compare);
on('meal-back', showCart);
on('meal-retry', () => (active?.direct ? compare() : askQuestion(active?.latest?.q)));

function review(ctx, body) {
  $('chat-stream').innerHTML = `<div class="review-meal">${body}</div>`;
  $('chat-stream').scrollTop = 0;
  if ($('chat-compose')) $('chat-compose').parentElement.hidden = true;
  $('clear-talk')?.setAttribute('hidden', '');
  $('chat-stream').focus();
}
function backToPlan() {
  if (!here(active)) return;
  if ($('chat-compose')) $('chat-compose').parentElement.hidden = false;
  render(active, active.restored);
}
on('resume-talk', backToPlan);
on('clear-talk', () => {
  if (!here(active) || active.busy) return;
  if ($('record')?.classList.contains('danger')) throw Error('请先结束录音');
  review(
    active,
    `<h3>清空今天的点餐对话？</h3><p>已选的菜、券和订单都会保留。</p>
    <div class="actions">${button('取消', 'resume-talk') + button('清空', 'confirm-clear', '', 'primary')}</div>`,
  );
});
on('confirm-clear', async () => {
  const ctx = active;
  const res = await A.op('assistant', { action: 'clear' });
  if (!here(ctx)) return;
  ctx.rev = res.revision;
  ctx.turns = [];
  lastPreview.delete(ctx.guest);
  ctx.picks = [];
  ctx.latest = null;
  $('speech').value = '';
  $('speech').oninput();
  backToPlan();
});
document.addEventListener('change', (ev) => {
  const box = ev.target;
  if (!box.matches('.other-deals input[type=radio]') || !here(active)) return;
  const i = Number(box.dataset.plan),
    j = Number(box.value);
  const plan = active.latest.plans[i];
  active.picks[i] = j;
  const card = box.closest('.meal-option');
  card.querySelector('.choice-quote').outerHTML = quoteHTML(plan, plan.choices[j], i);
  if (!$('meal-stale').hidden) card.querySelector('[data-do=use-meal]').disabled = true;
  $('meal-status').textContent = '已选择' + plan.choices[j].name + '，本次需付' + yuan(plan.choices[j].pay);
});
function picked(ctx, i) {
  const plan = ctx.latest.plans[i];
  return [plan, plan.choices[ctx.picks[i] || 0]];
}
function reviewOrUse(id) {
  const ctx = active;
  if (!here(ctx) || ctx.busy) return;
  const message = changed(ctx);
  if (message) {
    markChanged(ctx, message);
    return;
  }
  const [plan, x] = picked(ctx, id);
  const current = ctx.source;
  const replaces = plan.change === 'replace' && current.basket.length;
  const switchTicket = current.ticket && (x.kind !== 'ticket' || x.id !== current.ticket);
  const unlink = cart().parent && ctx.latest.service && ctx.latest.service !== current.mode;
  if (!replaces && x.kind !== 'deal' && !switchTicket && !unlink) return adopt(id);
  const verb = x.kind !== 'deal' ? '采用并核对餐单' : x.cost ? '确认购券 ' + yuan(x.cost) : '确认免费领取';
  const notice = [
    replaces ? '这份搭配会替换购物车里的 ' + summary().n + ' 份餐品和备注。' : '',
    switchTicket ? '上次选的券会留在券包。' : '',
    unlink ? '更换用餐方式后，这笔将作为新单。' : '',
  ].join('');
  review(
    ctx,
    `<h3>${x.kind === 'deal' ? (x.cost ? '先买券，再核对餐单' : '领券后核对餐单') : '确认这份新餐单'}</h3>
    ${notice ? `<p class="meal-note">${e(notice)}</p>` : ''}
    ${platter(plan)}<div class="confirm-voucher"><strong>${e(x.name)}</strong><span>${e(detail(x))}</span>
     ${x.kind === 'deal' ? `<span>领取后至 ${e(x.expires)} 可用</span>` : ''}
     <b>${moneyLine(x) ? e(moneyLine(x)) + '　' : ''}${payable(x)} ${yuan(x.pay)}</b></div>
     ${x.kind === 'deal' ? `<p>${x.cost ? '本次只模拟支付券款 ' + yuan(x.cost) + '。' : '此步只领券。'}券会存入券包，确认餐单后才会发到后厨。</p>` : ''}
     <div id="meal-stale" role="status" hidden></div>
     <div class="actions">${button('返回修改', 'resume-talk') + button(verb, 'approve-meal', id, 'green')}</div>`,
  );
}
async function adopt(id) {
  const ctx = active;
  if (!here(ctx) || ctx.busy || ctx.sending) return;
  const [plan, x] = picked(ctx, id);
  ctx.sending = true;
  pending(ctx, true);
  try {
    const before = { basket: plan.items, points: ctx.source.points };
    const check = await A.op('savings', before);
    if (!here(ctx)) return;
    const updated = check.choices.find((c) => c.kind === x.kind && c.id === x.id);
    const message = changed(ctx);
    if (
      message ||
      plan.gross !== check.gross ||
      !updated ||
      Object.keys(updated).some((k) => updated[k] !== x[k])
    ) {
      markChanged(ctx, message || '优惠刚刚有变化，请重新核算。');
      return;
    }
    let ticket = x.id;
    if (x.kind === 'deal') {
      const res = await A.op('buy', {
        id: x.id,
        ver: x.ver,
        channel: 'web',
        cart: { ...before, gross: plan.gross, selected: x },
      });
      if (!here(ctx)) return;
      ticket = res.id;
    }
    previewMeal(plan, ticket, ctx.latest.service, ctx.latest.diners);
  } catch (err) {
    if (!here(ctx)) return;
    if (err.status === 409) markChanged(ctx, err.message);
    else fail(err.message);
  } finally {
    ctx.sending = false;
    if (here(ctx)) pending(ctx, false);
  }
}
on('use-meal', reviewOrUse);
on('approve-meal', adopt);
