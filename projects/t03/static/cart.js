import {
  A,
  $,
  e,
  ico,
  channel,
  button,
  chip,
  iconBtn,
  area,
  select,
  field,
  numField,
  cashField,
  check,
  hint,
  tabs,
  empty,
  row,
  on,
  sheet,
  sheetOpen,
  close,
  toast,
  confirmSheet,
  find,
  val,
  yuan,
  cents,
  ticketStatus,
  stampsFor,
  script,
} from './ui.js';
import { totals, orderSheet } from './orders.js';

const local = {
  key: '',
  basket: {},
  mode: '',
  seat: '',
  note: '',
  ticket: 0,
  spent: 0,
  pointOn: false,
  code: '',
  amount: '',
  verified: null,
};
const key = () => [A.shop, A.role, A.channel, A.params.demo || '', A.data.user?.id || ''].join('.');
export function cart() {
  const current = key();
  if (current !== local.key) {
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem('cart.' + current));
    } catch {}
    Object.assign(
      local,
      {
        key: current,
        basket: {},
        mode: A.role !== 'guest' ? '当面收款' : '堂食',
        seat: A.params.seat || '',
        scannedSeat: '',
        diners: 1,
        parent: null,
        payment: '微信支付',
        note: '',
        ticket: 0,
        lostTicket: false,
        spent: 0,
        pointOn: false,
        code: '',
        amount: '',
        verified: null,
      },
      saved || {},
    );
  }
  if (A.role === 'guest' && A.channel === 'web' && A.params.seat && local.scannedSeat !== A.params.seat) {
    if (local.seat !== A.params.seat) local.parent = null;
    if (local.seat !== A.params.seat) local.diners = 1;
    local.scannedSeat = local.seat = A.params.seat;
    local.mode = '堂食';
    save();
  }
  return local;
}
function save() {
  if (A.role === 'guest') sessionStorage.setItem('cart.' + local.key, JSON.stringify(local));
}
export function startMeal(mode, count = 1, seat = '') {
  const c = cart();
  if (c.mode !== mode || (seat && seat !== c.seat)) c.parent = null;
  c.mode = mode;
  c.diners = count;
  c.seat = mode === '堂食' ? A.params.seat || seat || c.seat || '' : '';
  save();
  A.nav('menu');
}
export const lack = (d) => !d || d.archived || d.sold || d.stock === 0;
export function quantity(d) {
  const n = cart().basket[d.id]?.qty || 0;
  const max = d.stock < 0 ? 99 : Math.min(99, d.stock);
  const inactive = lack(d);
  return `<div class="qty" data-qty="${d.id}">${n ? iconBtn('减少' + d.name, 'decrease', 'minus', d.id, 'round') + '<b>' + n + '</b>' : ''}${inactive ? chip('售罄', n ? 'bad' : 'muted') : button('', 'increase', d.id, 'square round plus', 'plus', n >= max, `aria-label="增加${e(d.name)}"`)}</div>`;
}
export function summary() {
  const c = cart();
  let n = 0,
    gross = 0,
    changed = false,
    invalid = false;
  const list = Object.entries(c.basket).map(([id, entry]) => {
    const d = find('menu', id);
    const stale = entry.ver !== d?.ver;
    const unavailable = lack(d) || (d.stock >= 0 && entry.qty > d.stock);
    if (stale) changed = true;
    if (unavailable) invalid = true;
    n += entry.qty;
    gross += (d?.price || 0) * entry.qty;
    return { d, entry, id, stale, unavailable };
  });
  return { list, n, gross, changed, invalid };
}
export function cartBar() {
  if (!$('cartBar')) return;
  const { gross, n, invalid, changed } = summary();
  $('cartBar').hidden = !n && A.page !== 'menu';
  $('cartBar').innerHTML = n
    ? `<button data-do="checkout" class="cart-open">
    <span class="cart-count">${ico('shopping-bag', 22)}<b>${n}</b></span>
    <span class="grow"><strong>${yuan(gross)}</strong><small>${invalid ? '请调整售罄菜品' : changed ? '菜品有更新，请核对' : '已选 ' + n + ' 份'}</small></span>
    <span class="cart-next">去结算 ${ico('arrow-right', 17)}</span></button>`
    : `<button disabled class="cart-open no-selection"><span class="cart-count">${ico('shopping-bag', 24)}</span><span class="grow">未选购商品</span><span class="cart-next">去结算</span></button>`;
}
function capture() {
  if (!$('cartForm')) return;
  const c = cart();
  if ($('payMethod')) c.payment = val('payMethod');
  if ($('billNote')) c.note = $('billNote').value;
  if ($('seat')) c.seat = val('seat');
  if ($('diners')) c.diners = Number(val('diners'));
  if ($('billCode')) c.code = val('billCode').replace(/\s/g, '');
  if ($('billGross')) c.amount = val('billGross');
  if ($('ticketSelect')) c.ticket = Number(val('ticketSelect'));
  if ($('usePoints')) c.pointOn = $('usePoints').checked;
  save();
}
function change(id, delta) {
  capture();
  const c = cart(),
    d = find('menu', id);
  const old = c.basket[id]?.qty || 0;
  if (delta > 0 && (lack(d) || (d.stock >= 0 && old >= d.stock))) throw Error('库存不足，先换一道菜吧');
  if (old + delta < 1) delete c.basket[id];
  else
    c.basket[id] = {
      id: Number(id),
      qty: old + delta,
      rice: Math.min(old + delta, c.basket[id]?.rice || 0),
      ver: d.ver,
      name: d.name,
      price: d.price,
    };
  save();
  if ($('cartForm')) showCart();
  if (A.role === 'guest') A.render();
}
on('increase', (id) => change(id, 1));
on('decrease', (id) => change(id, -1));
on('remove-line', (id) => change(id, -100));
on('mode', (mode) => {
  capture();
  if (cart().mode !== mode) {
    cart().parent = null;
    cart().mode = mode;
    cart().seat = mode === '堂食' ? A.params.seat || '' : '';
  }
  save();
  showCart();
});
on('checkout', () => showCart());
on('cashier', () => {
  capture();
  cart();
  if (!local.code && !local.amount && !Object.keys(local.basket).length) local.mode = '当面收款';
  showCart();
});
on('counter-order', () => {
  cart().mode = '打包';
  showCart();
});
on('empty-cart', () => {
  Object.assign(cart(), {
    basket: {},
    parent: null,
    code: '',
    verified: null,
    amount: '',
    ticket: 0,
    lostTicket: false,
    pointOn: false,
    spent: 0,
    note: '',
  });
  save();
  close();
  A.render();
  toast('已清空本次选择');
});

import { infer } from './model.js';
export function addSelection(items, remark = '') {
  const c = cart(),
    basket = structuredClone(c.basket);
  for (const { id, qty, ver, rice = 0 } of items) {
    const d = find('menu', id),
      old = basket[id],
      n = (old?.qty || 0) + qty;
    if (lack(d) || ver !== d.ver || (old && old.ver !== ver) || n > 99 || (d.stock >= 0 && d.stock < n))
      throw Error('价格或库存有变化，请重新选菜');
    basket[id] = { id, qty: n, ver, rice: (old?.rice || 0) + rice, name: d.name, price: d.price };
  }
  const note = [c.note, remark].filter(Boolean).join('，');
  if (note.length > 100) throw Error('备注超过100字，请精简');
  Object.assign(c, { basket, note });
  save();
  A.render();
  showCart();
}
on('pick-meal', (raw) => addSelection(JSON.parse(raw)));
on('add-rice', (id) => {
  const d = find('menu', id);
  addSelection([{ id: d.id, ver: d.ver, qty: 1, rice: 1 }]);
});
document.addEventListener('change', (ev) => {
  const id = ev.target.dataset.rice;
  if (id) {
    capture();
    cart().basket[id].rice = +ev.target.value;
    save();
  }
});

on('reorder', (id) => {
  const o = find('orders', id);
  function load() {
    const c = cart();
    c.basket = {};
    c.note = o.note;
    c.parent = null;
    let missing = false;
    for (const i of o.items) {
      const d = find('menu', i.id);
      if (!lack(d)) {
        const prior = c.basket[d.id],
          need = (prior?.qty || 0) + i.qty,
          count = d.stock < 0 ? need : Math.min(need, d.stock);
        c.basket[d.id] = {
          id: d.id,
          qty: count,
          rice: d.variant ? Math.min(count, (prior?.rice || 0) + (i.rice ? i.qty : 0)) : 0,
          ver: d.ver,
          name: d.name,
          price: d.price,
        };
        if ((d.stock !== -1 && need > d.stock) || (!d.variant && i.rice)) missing = true;
      } else missing = true;
    }
    save();
    A.render();
    showCart();
    if (missing) toast('售罄项目已移除，份数按当前库存调整');
  }
  if (summary().n)
    confirmSheet('替换已选菜品？', '<p>用这笔订单重新选菜，按现在的价格结算。</p>', '替换', load);
  else load();
});
function contents(t) {
  return JSON.parse(t?.bundle || '[]');
}
function missingItems(t) {
  return contents(t)
    .map((r) => ({ ...r, qty: r.qty - (cart().basket[r.id]?.qty || 0), ver: find('menu', r.id)?.ver }))
    .filter((r) => r.qty > 0);
}
function addPack(t) {
  const missing = missingItems(t);
  if (contents(t).some((x) => lack(find('menu', x.id)) || find('menu', x.id).name !== x.name))
    throw Error('套餐有菜品售罄或变更，券仍保留，可退券');
  if (cart().mode === '当面收款') cart().mode = '堂食';
  if (missing.length) addSelection(missing);
  else showCart();
}
export function setTicket(id) {
  const c = cart();
  c.ticket = Number(id);
  c.lostTicket = false;
  save();
  const t = find('tickets', id);
  if (contents(t).length) {
    try {
      return addPack(t);
    } catch (err) {
      c.ticket = 0;
      save();
      throw err;
    }
  }
  if (summary().n) showCart();
  else {
    if (sheetOpen()) close();
    A.nav('menu');
    toast('已选好券，结算时自动带上');
  }
}
function budget() {
  const c = cart(),
    owner = A.role !== 'guest',
    u = A.data.user;
  const gross = c.mode === '当面收款' ? cents(c.amount) || 0 : summary().gross;
  const t = owner
    ? c.verified
    : A.data.tickets.find((t) => t.id === c.ticket && ticketStatus(t) === '可使用');
  const off = contents(t).length
    ? missingItems(t).length || c.mode === '当面收款'
      ? 0
      : contents(t).reduce((sum, x) => sum + x.qty * (find('menu', x.id)?.price || 0), 0)
    : t && gross >= t.minimum
      ? t.face
      : 0;
  c.spent = !owner && c.pointOn ? Math.min(Math.max(0, u.points), Math.floor((gross - off) / 10)) : 0;
  const paid = gross - off - c.spent * 10;
  return { gross, off, spent: c.spent, paid, earned: u?.joined ? Math.floor(paid / 100) : 0, t };
}
function budgetHTML() {
  const b = budget(),
    c = cart();
  return `${c.lostTicket ? hint('刚选的券已使用、过期或退款，原优惠已移除。请另选一张，或核对下方新金额。', 'warm', 'ticket-percent') + button('确认不再使用原券', 'ack-ticket', '', 'soft') : ''}
    ${b.t && !b.off ? (contents(b.t).length ? button('补齐团购餐品', 'add-pack', '', 'green') : hint('再选 ' + yuan(b.t.minimum - b.gross) + ' 可用「' + b.t.name + '」', 'warm', 'ticket-percent')) : ''}
    ${totals(b)}${c.mode === '当面收款' ? '<small class="muted">确认后只记收款，不发给后厨。</small>' : ''}`;
}
function updateBill() {
  capture();
  const offer = document.querySelector('#couponControls .at-checkout');
  if (offer) offer.hidden = !!(cart().ticket || cart().pointOn || cart().lostTicket);
  const suggested = document.querySelector('#couponControls [data-do="best-ticket"]');
  if (suggested) suggested.hidden = !!cart().ticket;
  if ($('budget')) $('budget').innerHTML = budgetHTML();
}
document.addEventListener('input', (ev) => {
  if (!ev.target.closest('#cartForm')) return;
  if (ev.target.id === 'billCode') {
    local.verified = null;
    $('verification').innerHTML = '';
  }
  updateBill();
});
document.addEventListener('change', (ev) => {
  if (ev.target.id === 'ticketSelect') cart().lostTicket = false;
  if (ev.target.closest('#cartForm')) updateBill();
});
function saleLines(info) {
  return info.list
    .map(
      ({ id, d, entry, stale, unavailable }) => `<div class="cart-item">
    <div class="grow"><strong>${e(d?.name || entry.name)}</strong><div class="muted">${d ? yuan(d.price) + ' / 份' : '已下架'}
    ${unavailable ? chip('库存不足', 'bad') : stale ? chip('已更新 · 原价 ' + yuan(entry.price), 'warm') : ''}</div>${d?.variant ? `<details class="optional-rice" ${entry.rice ? 'open' : ''}><summary>换粉</summary><select aria-label="${e(d.name)}面粉规格" data-rice="${id}">${Array.from({ length: entry.qty + 1 }, (_, n) => '<option value="' + n + '" ' + (n === (entry.rice || 0) ? 'selected' : '') + '>' + [entry.qty - n ? entry.qty - n + ' 碗面' : '', n ? n + ' 碗粉' : ''].filter(Boolean).join(' + ') + '</option>').join('')}</select></details>` : ''}</div>
    ${d ? quantity(d) : ''}${iconBtn('删除' + entry.name, 'remove-line', 'trash-2', id, 'flat')}</div>`,
    )
    .join('');
}
function verification(t) {
  return t
    ? `<div class="inset voucher-ok">${row(chip('查验通过 · 尚未扣券', 'good'), channel(t.channel))}
    <h3>${e(t.name)}</h3><p>${
      contents(t).length
        ? contents(t)
            .map((x) => e(x.name) + ' × ' + x.qty)
            .join('、')
        : '满 ' + yuan(t.minimum) + ' 抵 ' + yuan(t.face)
    } · 至 ${t.expires}</p>${cart().mode === '当面收款' ? button('选桌上菜并核销', 'mode', '堂食', 'green') : ''}</div>`
    : '';
}
function instantOffer(c, info, best) {
  if (c.ticket || c.lostTicket || info.invalid || !info.n || A.data.info.paused || c.pointOn) return '';
  const saving = (d) => d.face - d.cost;
  const d = A.data.deals
    .filter(
      (d) =>
        d.active &&
        d.channels.split(',').includes(A.channel) &&
        d.issued < d.quota &&
        d.mine < d.per &&
        !contents(d).length &&
        d.minimum <= info.gross &&
        saving(d) > (best?.face || 0),
    )
    .sort((a, b) => saving(b) - saving(a) || a.cost - b.cost)[0];
  if (!d) return '';
  return `<div class="at-checkout"><div class="grow">
    <strong>${e(d.name)} · 可省 ${yuan(saving(d))}</strong>
    <small>${d.cost ? yuan(d.cost) + ' 买券，' : '免费领券，'}抵 ${yuan(d.face)}。${d.cost ? '含购券共付' : '用券后付'} ${yuan(info.gross - saving(d))}</small>
    </div>${button(d.cost ? '看优惠' : '领取', 'checkout-offer', d.id, 'soft compact')}</div>`;
}
on('checkout-offer', (id) => {
  capture();
  const d = find('deals', id),
    info = summary();
  if (!d || info.invalid || d.minimum > info.gross) throw Error('优惠有变动，请重新确认');
  const selected = {
    gross: info.gross,
    basket: info.list.map(({ d, entry }) => ({
      id: d.id,
      qty: entry.qty,
      rice: d.variant ? entry.rice || 0 : 0,
      ver: d.ver,
    })),
  };
  const rest = info.gross - d.face;
  confirmSheet(
    d.cost ? '先买券，再确认餐单' : '领券并带回结账',
    `<div class="stack">
    <h3>${e(d.name)}</h3><p>满 ${yuan(d.minimum)} 抵 ${yuan(d.face)} · 领券当日起 ${d.days} 天有效</p>
    <div class="total-rows">${row('当前餐品', yuan(info.gross))}
    ${row('这一步只付券款', yuan(d.cost))}${row('稍后确认餐单再付', yuan(rest))}
    ${row('两笔合计', yuan(d.cost + rest), 'total-line')}</div>
    ${hint('此步仅将券放入你的券包，尚未下单。三端通用，未使用的付费券可退。', 'warm')}
  </div>`,
    d.cost ? '模拟购券 ' + yuan(d.cost) : '确认领券',
    async () => {
      const ticket = await A.op('buy', { id: d.id, ver: d.ver, channel: A.channel, cart: selected });
      setTicket(ticket.id);
      toast('已带入新券，核对餐单后再支付');
    },
    showCart,
  );
});
function couponControls(c, info) {
  const u = A.data.user;
  const available = A.data.tickets.filter((t) => ticketStatus(t) === '可使用');
  if (c.ticket && !available.some((t) => t.id === c.ticket)) {
    c.ticket = 0;
    c.lostTicket = true;
    save();
  }
  const best = available
    .filter((t) => !contents(t).length && t.minimum <= info.gross)
    .sort((a, b) => b.face - a.face || a.expires.localeCompare(b.expires))[0];
  let coupons = select(
    '用券 · 每单一张',
    'ticketSelect',
    Object.fromEntries([
      ['0', '本次不用券'],
      ...available.map((t) => [
        t.id,
        t.name + (contents(t).length ? ' · 指定套餐' : ' · 满 ' + yuan(t.minimum) + ' 抵 ' + yuan(t.face)),
      ]),
    ]),
    c.ticket,
  );
  if (best && !c.ticket)
    coupons += button(
      '用可抵 ' + yuan(best.face) + ' 的券',
      'best-ticket',
      best.id,
      'flat red',
      'ticket-percent',
    );
  if (A.channel === 'web' && info.n && !info.changed && !info.invalid)
    coupons += button(
      '帮我选券 · 比一比到手价',
      'compare-savings',
      '',
      'soft meal-compare',
      'ticket-percent',
    );
  coupons += instantOffer(c, info, best);
  if (u.joined)
    coupons += check('使用积分 · ' + u.points + ' 分，10 分抵 1 元', 'usePoints', c.pointOn, u.points < 1);
  return coupons;
}
export function showCart() {
  const c = cart(),
    owner = A.role !== 'guest',
    info = summary();
  const modes = owner ? ['当面收款', '堂食', '打包'] : ['堂食', '打包'];
  const manual = c.mode === '当面收款';
  const content = `<div id="cartForm" class="stack">
    ${c.parent ? row(chip('加菜 · 原单 #' + find('orders', c.parent)?.serial + ' · 单独付款', 'warm'), button('改为新单', 'unlink-order', '', 'flat')) : ''}
    ${tabs(Object.fromEntries(modes.map((m) => [m, m === '当面收款' ? '只收款' : m])), c.mode, 'mode', 'fill')}
    ${c.mode === '堂食' ? '<div class="fields">' + select('桌号', 'seat', Object.fromEntries([['', '请选择桌号'], ...A.data.info.tables.map((n) => [n, n + ' 号桌'])]), c.seat) + numField('就餐人数', 'diners', c.diners || 1) + '</div>' : ''}
    ${c.verified && !manual ? hint(c.verified.name + ' · 选好餐品并确认收款后核销', 'ok') : ''}
    ${
      manual
        ? cashField('本单原价（元）', 'billGross', c.amount, '输入用券前的金额')
        : `${owner ? `<div class="counter-menu">${A.data.menu.map((d) => `<button type="button" class="btn" data-do="increase" data-id="${d.id}" ${lack(d) ? 'disabled' : ''}>${e(d.name)} · ${lack(d) ? '售罄' : yuan(d.price)}</button>`).join('')}</div>` : ''}
      <div id="selectedLines">${saleLines(info) || empty('还未选菜', '请先选择餐品', 'shopping-basket')}</div>
      <div class="actions">${['宽面', '细面', '煮软', '偏硬', '不要辣', '免葱', '免蒜', '汤面分装', '酱分装'].map((t) => button(t, 'taste', t, 'compact soft')).join('')}</div>
      ${area('给后厨的备注（选填）', 'billNote', c.note, 100, '如酱分装、不放葱')}`
    }
    ${
      owner
        ? `<section class="verify-zone"><div class="code-row">${field('到店券码（可选）', 'billCode', c.code, 'text', 'inputmode="numeric" maxlength="16" autocomplete="off"', '扫券或报后 4 位') + iconBtn('扫一扫', 'scan', 'scan-line') + button('验券', 'verify', '', 'green')}</div>
      <div id="verification">${verification(c.verified)}</div></section>`
        : `<div class="stack" id="couponControls">${couponControls(c, info)}</div>`
    }
    ${select('模拟支付方式', 'payMethod', { 微信支付: '微信支付', 支付宝: '支付宝', 银行卡: '银行卡', ...(owner ? { 现金: '现金' } : {}) }, c.payment)}
    <div id="budget">${budgetHTML()}</div>
    <div id="cartNotice"></div></div>`;
  sheet(
    owner ? '收银与验券' : '确认餐单',
    content,
    button('清空', 'empty-cart', '', 'flat') + button('核对金额', 'check-bill', '', 'primary', 'arrow-right'),
    { cleanup: () => (A.syncSheet = null) },
  );
  A.syncSheet = (prior) => {
    if (!$('cartForm')) return;
    capture();
    const latest = summary();
    if (
      !owner &&
      (!prior ||
        prior.at.slice(0, 10) !== A.data.at.slice(0, 10) ||
        JSON.stringify(prior.tickets) !== JSON.stringify(A.data.tickets) ||
        prior.user.points !== A.data.user.points ||
        prior.user.joined !== A.data.user.joined ||
        latest.changed ||
        prior.info.paused !== A.data.info.paused ||
        JSON.stringify(prior.deals) !== JSON.stringify(A.data.deals))
    ) {
      $('couponControls').innerHTML = couponControls(c, latest);
    }
    $('selectedLines') && ($('selectedLines').innerHTML = saleLines(latest));
    if (latest.invalid || latest.changed)
      $('cartNotice').innerHTML = hint('菜单有更新，请重新核对菜品和金额。', 'warm');
    updateBill();
  };
}
on('best-ticket', (id) => {
  $('ticketSelect').value = id;
  cart().lostTicket = false;
  updateBill();
});
on('ack-ticket', () => {
  cart().lostTicket = false;
  updateBill();
});
on('add-pack', () => {
  capture();
  addPack(budget().t);
});
on('verify', async () => {
  capture();
  const code = local.code;
  const t = await A.op('verify', { code });
  if ($('verification') && local.code === code) {
    local.verified = t;
    if (contents(t).length) return addPack(t);
    $('verification').innerHTML = verification(t);
    updateBill();
  }
});
on('check-bill', async () => {
  capture();
  const c = cart(),
    info = summary(),
    owner = A.role !== 'guest';
  if (c.mode === '堂食' && !A.data.info.tables.includes(+c.seat)) throw Error('请先选择桌号');
  if (c.lostTicket) throw Error('原券已失效，请先选其他券，或确认不再使用原券');
  if (owner && c.code && !c.verified) throw Error('请先点“验券”，核对券名与使用门槛');
  if (c.mode !== '当面收款' && info.invalid) throw Error('有菜品已售罄或库存不足，请调整份数或移除');
  const payload = {
    mode: c.mode,
    diners: c.mode === '堂食' ? c.diners : 0,
    payment: c.payment,
    parent: c.parent || null,
    seat: c.seat,
    note: c.mode === '当面收款' ? '' : c.note,
    channel: A.channel,
    basket: info.list.map(({ d, entry }) => ({
      id: d.id,
      qty: entry.qty,
      rice: d.variant ? entry.rice || 0 : 0,
      ver: d.ver,
    })),
    code: c.code,
    amount: cents(c.amount),
    spent: c.spent,
    ticket: c.ticket || null,
  };
  const q = await A.op('quote', payload);
  const action = owner
    ? q.ticket
      ? q.mode === '堂食'
        ? '核销并送至 ' + q.seat + ' 桌'
        : '确认收款并核销'
      : '确认收款'
    : '模拟支付 ' + yuan(q.paid);
  confirmSheet(
    owner ? '最后核对' : '核对并支付',
    `${info.changed ? hint('菜单发生过更新，已按下列最新价格计算。', 'warm') : ''}
    <p>${e(q.payment)} · ${q.parent_no ? '加菜 #' + q.parent_no + ' · ' : ''}${e(q.mode)} ${e(q.seat)} ${q.mode === '堂食' ? '桌 · ' + q.diners + ' 人' : ''}</p>
    <div class="food-lines">${q.items.map((i) => row(e(i.name) + ' × ' + i.qty, yuan(i.price * i.qty))).join('')}</div>
    ${q.note ? hint(q.note, 'warm', 'pin') : ''}${q.ticket ? hint((c.verified?.name || find('tickets', q.ticket)?.name) + ' · 确认后核销', '', 'ticket-check') : ''}
    ${totals(q)}${!owner ? hint(stampsFor(q.items) ? '交付后可集 ' + stampsFor(q.items) + ' 章 · 当前 ' + A.data.user.stamps + ' / ' + A.data.rules.goal + (A.data.user.stamps + stampsFor(q.items) >= A.data.rules.goal ? '，达标后现金券自动入包' : '') : '本单餐品不参与集章') : ''}${!owner && stampsFor(q.items) && !A.data.user.cver && !A.data.user.auto_notice ? '<small>集章后自动接收站内福利，可在「我的」随时关闭。</small>' : ''}<p class="muted">${q.mode === '当面收款' ? '无需出餐。' : '确认后发送到后厨。'}</p>`,
    action,
    async () => {
      const result = await A.op('place', { ...payload, checked: q });
      Object.assign(c, {
        basket: {},
        parent: null,
        code: '',
        verified: null,
        amount: '',
        note: '',
        ticket: 0,
        spent: 0,
        pointOn: false,
      });
      save();
      close();
      A.render();
      if (!owner) A.nav('orders');
      else orderSheet(result.id);
      toast(
        q.ticket
          ? '已核销 · 收款 ' + yuan(q.paid)
          : '已收款 · 取餐号 #' + String(result.serial).padStart(3, '0'),
      );
    },
    showCart,
  );
});
on('scan', async () => {
  capture();
  if (!navigator.mediaDevices?.getUserMedia) throw Error('当前浏览器无法开启相机，请直接输入 8 位券码');
  await script('jsQR.js');
  let stream,
    ended = false;
  sheet(
    '扫描顾客券码',
    '<video id="camera" muted playsinline autoplay></video><p>将顾客券包中的二维码置于画面中。</p>',
    button('改用手输', 'checkout'),
    {
      cleanup: () => {
        ended = true;
        stream?.getTracks().forEach((t) => t.stop());
      },
    },
  );
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
    if (ended) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    const v = $('camera'),
      canvas = document.createElement('canvas'),
      ctx = canvas.getContext('2d', { willReadFrequently: true });
    v.srcObject = stream;
    await v.play();
    function scan() {
      if (ended) return;
      if (v.readyState >= 2) {
        canvas.width = 500;
        canvas.height = Math.round((500 * v.videoHeight) / v.videoWidth);
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        const im = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const raw = window.jsQR(im.data, im.width, im.height)?.data;
        if (/^\d{8}$/.test(raw)) {
          cart().code = raw;
          local.verified = null;
          showCart();
          document.querySelector('[data-do="verify"]').click();
          return;
        }
      }
      setTimeout(scan, 160);
    }
    scan();
  } catch {
    if (!ended) {
      showCart();
      throw Error('相机不可用，可以手动输入 8 位券码');
    }
  }
});

on('add-course', (id) => {
  const o = find('orders', id);
  if (A.channel !== 'web') {
    A.channel = 'web';
  }
  Object.assign(cart(), {
    mode: '堂食',
    seat: o.seat,
    diners: o.diners || 1,
    scannedSeat: A.params.seat || '',
    parent: o.id,
  });
  save();
  close();
  A.nav('menu', {}, 'web');
  toast(o.seat + ' 桌加菜 · 只结算新选的菜');
});
on('unlink-order', () => {
  cart().parent = null;
  save();
  if ($('cartForm')) showCart();
  A.render();
});
on('taste', (t) => {
  const input = $('billNote');
  const arr = input.value.split('，').filter(Boolean);
  const group = [
    ['宽面', '细面'],
    ['煮软', '偏硬'],
  ].find((a) => a.includes(t)) || [t];
  const next = [...arr.filter((x) => !group.includes(x)), ...(arr.includes(t) ? [] : [t])].join('，');
  if (next.length > 100) throw Error('备注超过 100 个字');
  input.value = next;
  capture();
});

export async function spokenOrder(raw) {
  const field = $('speech');
  const r = await infer('order', { text: raw, channel: A.channel }, $('speechStatus'));
  if (!field?.isConnected || raw !== val('speech')) return;
  if (!r.items.length) throw Error(r.text || '请确认菜名和份数');
  addSelection(r.items, r.text);
}

/** The assistant may plan, but the till remains the only way to place the order. */
export function mealContext() {
  capture();
  const c = cart();
  return {
    basket: Object.values(c.basket).map(({ id, qty, rice, ver }) => ({ id, qty, rice: rice || 0, ver })),
    mode: c.mode,
    diners: c.diners || 1,
    note: c.note,
    points: !!c.pointOn,
    ticket: c.ticket || 0,
  };
}
export function previewMeal(plan, ticket, service, diners) {
  const c = cart(),
    basket = {};
  const mode = service || c.mode;
  if (A.role !== 'guest' || A.channel !== 'web' || A.data.info.paused) throw Error('请回到门店核对接单状态');
  for (const item of plan.items) {
    const d = find('menu', item.id);
    if (lack(d) || d.ver !== item.ver || item.price !== d.price || (d.stock >= 0 && d.stock < item.qty))
      throw Error(item.name + '刚有更新，请重新核对。');
    basket[item.id] = { ...item };
  }
  if (ticket && (!find('tickets', ticket) || ticketStatus(find('tickets', ticket)) !== '可使用'))
    throw Error('这张券状态有变，请到券包核对。');
  if (mode !== c.mode) c.parent = null;
  Object.assign(c, {
    basket,
    ticket,
    lostTicket: false,
    mode,
    seat: mode === '打包' ? '' : c.seat || A.params.seat || '',
    diners: diners || c.diners || 1,
    note: plan.note,
  });
  save();
  A.render();
  showCart();
}
