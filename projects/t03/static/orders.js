import {
  A,
  $,
  e,
  ico,
  channel,
  button,
  chip,
  check,
  area,
  select,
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
  serial,
  since,
  elapsed,
  destination,
  itemsText,
  stamp,
  stampText,
  earnsStamp,
  states,
  day,
} from './ui.js';

const active = ['new', 'cooking', 'ready'];
const next = { new: 'cooking', cooking: 'ready', ready: 'done' };
export const label = (o) =>
  o.state === 'ready'
    ? o.mode === '外送'
      ? '配送中'
      : o.mode === '堂食'
        ? '待上桌'
        : '待取餐'
    : states[o.state];
export const actionText = (o) =>
  ({
    new: '接单制作',
    cooking: o.mode === '外送' ? '交给骑手' : '出餐',
    ready: o.mode === '外送' ? '已送达' : o.mode === '堂食' ? '已上桌' : '已取餐',
  })[o.state];
export const activeOrders = () => A.data.orders.filter((o) => active.includes(o.state)).reverse();
const badge = (o) => chip(label(o), o.state);
const stepBtn = (o) =>
  button(actionText(o), 'step', o.id, (o.state === 'new' ? 'primary' : 'green') + ' step', 'check');
const pendingHelp = (o) => o.problem && !o.handled;
export const recovering = (o) => active.includes(o.remedy?.state);
export const remedyState = {
  new: '后厨待接',
  cooking: '处理中',
  ready: '已备好',
  done: '已交付',
  cancelled: '已撤销',
};
const progressBtn = (o) =>
  button(
    { new: '接补单', cooking: '已备好', ready: '补单已交付' }[o.remedy.state],
    'remedy-step',
    o.id,
    'green compact',
    'check',
  );
export const canRemedy = (o) =>
  o &&
  A.role === 'owner' &&
  o.state === 'done' &&
  o.mode !== '当面收款' &&
  (!o.remedy || o.remedy.state === 'cancelled');
export function remedyInfo(o) {
  const task = o.remedy;
  if (!task) return '';
  return hint(
    task.kind + ' · ' + itemsText(task) + ' · ' + remedyState[task.state] + '，无需另付。',
    task.state === 'done' ? 'ok' : 'warm',
    'cooking-pot',
  );
}
export function remedyQueue() {
  const orders = A.data.orders
    .filter(recovering)
    .sort((a, b) => a.remedy.created.localeCompare(b.remedy.created));
  return orders.length
    ? `<section class="panel remedies">
    <h2>优先补单 · ${orders.length} 单</h2>
    ${orders
      .map(
        (o) => `<div class="list-row" data-remedy="${o.id}"><div class="grow">
     <strong>${e(o.remedy.kind)} · ${e(itemsText(o.remedy))}</strong>
     <p>${stamp(o.created)} 原单 ${serial(o)} · ${e(destination(o))}</p>
     ${o.note ? `<p>原备注 · ${e(o.note)}</p>` : ''}<small>${remedyState[o.remedy.state]} · 无需收款</small></div>
     <div class="right">${progressBtn(o)}${button('原单', 'order', o.id, 'flat compact')}</div></div>`,
      )
      .join('')}
    </section>`
    : '';
}
function stepAction(o) {
  if (active.includes(o.state)) return stepBtn(o);
  return button('查看详情', 'order', o.id, '', 'chevron-right');
}
export function orderCard(o) {
  const overdue = elapsed(o.created) > A.data.info.wait && o.state !== 'ready';
  return `<article class="order-card ${o.state}" data-order="${o.id}">
    <div class="row"><button class="order-no" data-do="order" data-id="${o.id}">${serial(o)}${ico('chevron-right', 16)}</button>${badge(o)}</div>
    <div class="source">${channel(o.channel)}<span>${e(destination(o))}</span><span class="ago ${overdue ? 'red' : ''}" data-since="${o.created}">${since(o.created)}</span></div>
    <div class="food-lines">${o.items.map((i) => row(e(i.name), '<strong>× ' + i.qty + '</strong>')).join('')}</div>
    ${o.prep_ver && active.includes(o.state) ? chip('已修改 · 核对餐品与备注', 'bad') : ''}
    ${o.note ? `<div class="order-note">${ico('pin', 15)}${e(o.note)}</div>` : ''}
    ${pendingHelp(o) ? button('顾客求助', 'order', o.id, 'danger flat', 'bell-ring') : ''}
    <footer>${o.state === 'new' ? button('换菜', 'swap', o.id, 'soft compact') : ''}${button('详情', 'order', o.id, 'flat')}${stepAction(o)}</footer></article>`;
}
let filter = 'active',
  term = '';
function filtered(kitchen, custom) {
  const f = custom || filter;
  let values = A.data.orders.filter(
    (o) =>
      (f === 'all' ||
        (f === 'active' ? active.includes(o.state) : f === 'help' ? pendingHelp(o) : o.state === f)) &&
      (!term ||
        [serial(o), destination(o), o.note, itemsText(o), o.ticket_code || ''].join(' ').includes(term)),
  );
  if (kitchen && f === 'done') values = values.filter((o) => o.finished?.startsWith(day()));
  if (!['all', 'done', 'refunded'].includes(f)) values.reverse();
  return values;
}
function historyRow(o) {
  return `<button class="list-row order-history" data-do="order" data-id="${o.id}">
    <div class="list-icon">${ico(o.mode === '外送' ? 'bike' : o.mode === '堂食' ? 'utensils' : 'shopping-bag', 21)}</div>
    <div class="grow"><div class="source"><strong>${serial(o)}</strong>${channel(o.channel)}${e(destination(o))}${changeSummary(o)}${pendingHelp(o) ? chip('需求助', 'bad') : ''}</div>
    <p>${e(itemsText(o))}</p><small>${stamp(o.created)}${o.sample ? ' · 示例单' : ''}</small></div>
    <div class="right">${badge(o)}${o.paid != null ? `<b>${yuan(o.paid)}</b>` : ''}</div>${ico('chevron-right', 16)}</button>`;
}
function orderList(kitchen) {
  const list = filtered(kitchen);
  if (!list.length)
    return empty(
      term ? '没有匹配的餐单' : '这里没有待处理的餐单',
      term ? '试试取餐号或菜名' : '收到订单会自动显示',
      'cooking-pot',
    );
  if (['done', 'all', 'refunded'].includes(filter))
    return `<section class="panel nopad">${list.map(historyRow).join('')}</section>`;
  return `<div class="order-grid">${list.map(orderCard).join('')}</div>`;
}
export function ordersPage(kitchen = false) {
  const counts = active.map((key) => A.data.orders.filter((o) => o.state === key).length);
  const filters = {
    active: '进行中 ' + activeOrders().length,
    new: '待接单 ' + counts[0],
    cooking: '制作中 ' + counts[1],
    ready: '待交付 ' + counts[2],
  };
  if (!kitchen)
    Object.assign(filters, { help: '顾客求助 ' + A.data.orders.filter(pendingHelp).length, all: '近 30 天' });
  else filters.done = '今日完成';
  if (!Object.hasOwn(filters, filter)) filter = 'active';
  return `<div class="section-stack">
    ${kitchen ? row('<b>今日供应</b>', button('沽清 / 恢复', 'supply', '', 'soft')) : ''}
    ${A.data.info.kitchen_note || !kitchen || A.data.kitchen_notes?.length ? `<div class="kitchen-board">${A.data.info.kitchen_note ? hint('置顶 · ' + A.data.info.kitchen_note, 'warm', 'pin') : '<small>暂无置顶提醒</small>'}<div class="actions">${!kitchen ? button('写提醒', 'kitchen-note', '', 'green compact', 'pin') : ''}${button('提醒历史', 'pin-history', '', 'soft compact')}</div></div>` : ''}
    ${remedyQueue()}
    <div class="tools">${tabs(filters, filter, 'orders-tab', 'scroll')}
    <label class="search">${ico('search', 17)}<input id="orderSearch" aria-label="查餐单" placeholder="取餐号、桌号或菜名" value="${e(term)}"></label></div>
    <div id="orderList">${orderList(kitchen)}</div></div>`;
}
export function pinHistory(owner) {
  const notes = A.data.kitchen_notes || [];
  return notes.length
    ? `<div class="pin-list">${notes.map((n, i) => `<div class="divider"><div class="row"><small>${e(n.source)}${n.created ? ' · ' + stamp(n.created) : ''}</small>${!i && n.content ? chip('当前置顶', 'good') : owner && n.content ? button('再用这句', 'reuse-note', n.id, 'flat compact') : ''}</div><p>${e(n.content || '已撤下置顶提醒')}</p></div>`).join('')}</div>`
    : empty('还没发过提醒', '店主发送后会留在这里', 'pin');
}
on('pin-history', () => {
  sheet('后厨提醒 · 最近 50 条', `<div id="noteHistory">${pinHistory(false)}</div>`);
  A.syncSheet = () => {
    $('noteHistory').innerHTML = pinHistory(false);
  };
});
on('orders-tab', (id) => {
  filter = id;
  A.render();
});
on('show-orders', (id) => {
  filter = id;
  term = '';
  A.nav('orders');
});
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'orderSearch') {
    term = ev.target.value.trim();
    $('orderList').innerHTML = orderList(A.role === 'kitchen');
  }
});
export function totals(o) {
  return `<div class="total-rows">${row('商品合计', yuan(o.gross))}
    ${o.off ? row('用券抵扣' + (o.voucher ? ' · ' + e(o.voucher) : ''), '− ' + yuan(o.off), 'red') : ''}
    ${o.waived ? row('店主免补差额', '− ' + yuan(o.waived), 'red') : ''}
    ${o.spent ? row(o.spent + ' 积分抵扣', '− ' + yuan(o.spent * 10), 'red') : ''}
    ${row(o.state === 'refunded' ? (o.changes?.some((c) => c.kind === '退菜') ? '最后一次退款' : '已退金额') : o.state ? (A.role === 'guest' ? '实付金额' : '实收金额') : '还需支付', yuan(o.paid), 'total-line')}
    ${o.earned && o.state !== 'refunded' ? `<small class="muted">${o.state === 'done' ? '已获得' : '完成后可得'} ${o.earned} 积分</small>` : ''}</div>`;
}
export function changeSummary(o) {
  const changes = o.changes || [];
  if (!changes.length) return '';
  return chip(
    changes.some((c) => c.kind === '退菜') ? (o.state === 'refunded' ? '分次退清' : '部分退款') : '已换菜',
    'warm',
  );
}
function ticketOutcome(id) {
  const t = A.data.tickets?.find((t) => t.id === id);
  if (!t) return '原券已退回券包。';
  const status = t.refunded
    ? '购券款已退回。'
    : t.used_by
      ? '此后已再次核销。'
      : t.expires < day()
        ? '原券已过期。'
        : '可用至 ' + t.expires + '。';
  return (
    '已返还「' +
    t.name +
    '」 · ' +
    status +
    (t.cost && !t.used_by && !t.refunded ? '可继续保留或按购券原价 ' + yuan(t.cost) + ' 单独退券。' : '')
  );
}
function returnedTicketButton(id) {
  const t = A.role === 'guest' && A.data.tickets.find((t) => t.id === id);
  return t?.cost && !t.used_by && !t.refunded
    ? button('退购券款 ' + yuan(t.cost), 'return-ticket', t.id, 'soft compact')
    : '';
}
function changeLog(o) {
  if (!o.changes?.length) return '';
  const sum = o.changes.reduce((n, c) => n + (c.cash || 0), 0) + (o.state === 'refunded' ? o.paid : 0);
  return `<section class="divider stack">${row('<b>订单变更</b>', sum ? '累计退餐款 ' + yuan(sum) : '')}${o.changes
    .map((c) => {
      const msg =
        c.kind === '换菜'
          ? itemsText(c) + ' → ' + c.replacement + '，价格不变。' + (c.kept_ticket ? '原券继续抵扣。' : '')
          : itemsText(c) +
            ' · 退餐款 ' +
            yuan(c.cash) +
            '。' +
            (c.points ? '退回 ' + c.points + ' 积分。' : '') +
            (c.revoke ? '收回 ' + c.revoke + ' 奖励积分。' : '') +
            (c.release ? ticketOutcome(c.ticket) : c.ticket ? '退菜时仍符合原券条件，保留抵扣。' : '') +
            (c.concession ? '店主免补 ' + yuan(c.concession) + '。' : '') +
            '原因 · ' +
            c.reason;
      return (
        '<div><small>' +
        stamp(c.at) +
        ' · ' +
        c.kind +
        '</small><p>' +
        e(msg) +
        '</p>' +
        (c.release ? returnedTicketButton(c.ticket) : '') +
        '</div>'
      );
    })
    .join('')}</section>`;
}
export function orderSheet(id, fromReview = null) {
  const o = find('orders', id);
  if (!o) {
    toast('餐单已更新，请查看最新记录');
    return;
  }
  const guest = A.role === 'guest',
    owner = A.role === 'owner',
    kitchen = A.role === 'kitchen';
  const review = !guest && A.data.reviews?.find((r) => r.oid === o.id);
  let actions = '';
  if (!guest && active.includes(o.state)) actions += stepBtn(o);
  if ((owner || kitchen) && o.state === 'new') actions += button('换菜', 'swap', id, 'soft');
  if ((owner || guest || kitchen) && o.state === 'new')
    actions += button(
      o.mode === '堂食' ? '改桌号或备注' : o.mode === '外送' ? '改送达点或备注' : '改备注',
      'amend',
      id,
      '',
      'pencil',
    );
  if ((owner && o.state !== 'refunded' && !recovering(o)) || (guest && o.state === 'new')) {
    if (owner && o.items.reduce((n, i) => n + i.qty, 0) > 1)
      actions += button('退商品', 'refund-items', id, 'soft danger');
    actions += button(guest ? '取消并退款' : '整单退款', 'refund', id, 'flat danger');
  }
  if (canRemedy(o)) actions += button('补送或重做', 'arrange', id, 'green', 'cooking-pot');
  if ((owner || kitchen) && recovering(o)) actions += progressBtn(o);
  if (owner && recovering(o)) actions += button('撤销补单', 'remedy-cancel', id, 'flat danger');
  if (owner && pendingHelp(o) && !recovering(o)) actions += button('处理求助', 'resolve-help', id, 'accent');
  if (guest && !o.problem && o.state !== 'refunded')
    actions += button('需要帮助', 'help', id, '', 'life-buoy');
  if (guest && ['done', 'refunded'].includes(o.state) && o.items[0].id)
    actions += button('再来一单', 'reorder', id, '', 'rotate-ccw');
  const inProgress = active.includes(o.state);
  const endStep = o.mode === '外送' ? '送达' : '交付';
  const steps = `<ol class="steps">${['已下单', '制作中', o.mode === '外送' ? '配送中' : '已出餐', endStep].map((n, i) => `<li class="${o.state === 'done' || active.indexOf(o.state) >= i ? 'passed' : ''}">${n}</li>`).join('')}</ol>`;
  sheet(
    '订单 ' + serial(o),
    `<div id="orderDetail" data-state="${o.state}" data-id="${o.id}">
    ${row(`<div class="source">${channel(o.channel)}${e(destination(o))}</div>`, badge(o))}
    <p class="muted">${stamp(o.created)}${o.sample ? ' · 示例订单' : ''}${o.mode === '外送' ? ' · 模拟配送' : ''}</p>
    ${o.state === 'refunded' ? hint('已按原路模拟退款。' + o.refund_reason + (o.ticket ? ' ' + ticketOutcome(o.ticket) : ''), 'warm', 'rotate-ccw') + (o.ticket ? returnedTicketButton(o.ticket) : '') : o.mode !== '当面收款' ? steps : ''}
    ${guest && inProgress ? hint(o.state === 'ready' ? (o.mode === '堂食' ? '餐已做好，请在座位稍候' : o.mode === '外送' ? '由模拟骑手配送中，请留意订单进度' : '请向店员出示取餐号 ' + serial(o)) : '预计制作约 ' + A.data.info.wait + ' 分钟，进度自动更新。', '', 'clock-3') : ''}
    <div class="food-lines">${o.items.map((i) => row(e(i.name) + ' × ' + i.qty, kitchen ? '' : yuan(i.price * i.qty))).join('')}</div>
    ${o.note ? hint('备注 · ' + o.note, 'warm', 'pin') : ''}${kitchen ? '' : chip(e(o.payment || '模拟支付')) + totals(o)}
    ${o.ticket_cost && o.state !== 'refunded' ? hint('购券 ' + yuan(o.ticket_cost) + ' ＋ 本单补款 ' + yuan(o.paid) + '，合计 ' + yuan(o.ticket_cost + o.paid) + '。购券时已付款，本单只收差价。', '', 'ticket-percent') : ''}
    ${o.ticket_code ? `<p class="muted">已用券尾号 ${e(o.ticket_code)}</p>` : ''}
    ${
      (guest || (owner && o.guest)) && stampText(o)
        ? `<p class="stamp-note">${stampText(o)}${
            o.state !== 'refunded' && o.items.some((i) => !earnsStamp(i))
              ? ' · 不计章 ' +
                e(
                  o.items
                    .filter((i) => !earnsStamp(i))
                    .map((i) => i.name)
                    .join('、'),
                )
              : ''
          }</p>`
        : ''
    }
    ${changeLog(o)}${remedyInfo(o)}
    ${o.problem ? hint('求助 · ' + o.problem, 'warm', 'life-buoy') : ''}
    ${o.handled && o.state !== 'refunded' ? hint('处理结果 · ' + o.handled, 'ok', 'circle-check') : ''}
    ${review ? `<section class="inset"><strong>${guest ? '我的评价' : '顾客评价'} · ${review.stars} 星</strong><p>${e(review.text)}</p>${review.reply ? `<p class="merchant-reply">店主回复 · ${e(review.reply)}</p>` : '<small>等待店主回复</small>'}${owner && !fromReview ? button('查看评价', 'review', review.id, 'flat') : ''}</section>` : ''}
    </div>`,
    fromReview ? button('返回处理评价', 'review', fromReview, 'primary', 'chevron-left') : actions,
    { cleanup: () => (A.syncSheet = null) },
  );
  A.syncSheet = () => {
    if (fromReview && !find('reviews', fromReview)) {
      close();
      toast('顾客已删除评价');
      return;
    }
    if ($('orderDetail') && find('orders', id)) orderSheet(id, fromReview);
  };
}
on('order', (id) => orderSheet(id));
on('step', async (id, b) => {
  const o = find('orders', id);
  if (!o) return;
  if (b.textContent.trim() !== actionText(o)) throw Error('这单已由同事处理，请核对当前进度');
  const act = next[o.state];
  const fromSheet = sheetOpen();
  await A.op('step', { id: o.id, state: o.state, action: act, prep_ver: o.prep_ver });
  if (fromSheet && $('orderDetail')?.dataset.id === String(id)) close();
  toast(serial(o) + ' ' + label({ ...o, state: act }));
});
on('amend', (id) => {
  const o = find('orders', id);
  if (!o || o.state !== 'new') throw Error('后厨已接单，有变化请联系店主');
  const place =
    o.mode === '堂食'
      ? select(
          '现在的桌号',
          'newSeat',
          Object.fromEntries(A.data.info.tables.map((i) => [i, i + ' 号桌'])),
          o.seat,
        )
      : o.mode === '外送'
        ? select(
            '模拟送达点',
            'newSeat',
            { 写字楼前台: '写字楼前台', 小区取餐柜: '小区取餐柜', 校园东门: '校园东门' },
            o.seat,
          )
        : '';
  confirmSheet(
    '修改用餐信息',
    `<p>${serial(o)} · ${e(itemsText(o))}</p>${place}
    ${area('给后厨的备注', 'newNote', o.note, 100, '比如少辣、葱花另放')}
    ${hint('接单前可修改，金额和用券不变。请勿填写联系方式。')}`,
    '同步给后厨',
    async () => {
      await A.op('step', {
        id: o.id,
        state: o.state,
        action: 'amend',
        prep_ver: o.prep_ver,
        seat: place ? val('newSeat') : '',
        note: val('newNote'),
      });
      if (o.mode === '堂食' && A.role === 'guest' && A.params.seat === o.seat) {
        A.params.seat = val('newSeat');
        history.replaceState(null, '', A.url(A.role, A.page, A.params, A.channel));
      }
      orderSheet(id);
      toast('已同步给后厨，未重复收款');
    },
    () => orderSheet(id),
  );
});
on('refund-items', (id) => chooseReturns(find('orders', id)));
function chooseReturns(o, previous = [], reason = '餐品售罄，顾客同意退菜') {
  const id = o.id;
  const fields = o.items
    .map((i, index) =>
      select(
        i.name + ' · ' + yuan(i.price) + ' × ' + i.qty,
        'refund-line-' + index,
        Object.fromEntries(
          Array.from({ length: i.qty + 1 }, (_, n) => [n, n ? '退 ' + n + ' 份' : '保留全部']),
        ),
        previous[index] || 0,
      ),
    )
    .join('');
  sheet(
    '退商品 · ' + serial(o),
    `<div class="stack">${hint('只退选中的份数。整单取消请直接选整单退款。')}<div class="fields">${fields}</div>${area('退菜原因', 'reason', reason, 90)}</div>`,
    button('整单退款', 'refund', id, 'flat danger') + button('核对退款', 'check-return', '', 'primary'),
  );
  const input = $('reason');
  on('check-return', async () => {
    const qty = o.items.map((_, i) => Number(val('refund-line-' + i))),
      reason = val('reason');
    if (!reason) throw Error('请填写退菜原因');
    const data = { id, state: o.state, prep_ver: o.prep_ver, qty };
    const q = await A.op('return-quote', data);
    if (!input.isConnected) return;
    const ticket = q.release
      ? '剩余商品未满 ' +
        yuan(q.minimum) +
        '，原券整张返还，原有效期不变。' +
        (o.ticket_cost ? '购券款 ' + yuan(o.ticket_cost) + ' 可由顾客单独申请退回。' : '')
      : o.ticket
        ? '剩余商品仍满 ' + yuan(q.minimum) + '，原券继续抵扣 ' + yuan(q.off) + '，不重复退券。'
        : '';
    confirmSheet(
      '核对退菜 · ' + serial(o),
      `<div class="stack return-summary">
     <b>${e(itemsText(q))}</b><p>${e(reason)}</p>
     ${row('保留商品', e(itemsText({ items: q.kept })))}${row('剩余原价', yuan(q.gross))}
     ${ticket ? hint(ticket, 'warm', 'ticket-percent') : ''}
     ${q.points ? row('退回抵扣积分', q.points) : ''}${q.revoke ? row('收回奖励积分', q.revoke) : ''}
     ${row('本单剩余实收', yuan(q.paid))}${row('<b>本次退餐款</b>', '<b>' + yuan(q.cash) + '</b>')}
     <small>${o.state === 'new' ? '未制作，退回可售份数，已沽清的菜保持停售。' : '请通知后厨。已开始制作，不回补库存和食材。完成单同步调整集章。'}</small>
     ${q.concession ? hint('返券后还差 ' + yuan(q.concession) + '。不会向顾客扣款。若不同意免补，请返回选整单退款，再重新点单。', 'warm') + check('店主同意免补 ' + yuan(q.concession), 'waive') : ''}
     </div>`,
      '确认模拟退菜',
      async () => {
        const waive = !!$('waive')?.checked;
        if (q.concession && !waive) throw Error('请确认免补差额，或返回整单退款');
        await A.op('step', { ...data, action: 'refund-items', reason, checked: q, waive });
        orderSheet(id);
        toast('已退餐款 ' + yuan(q.cash) + (q.release ? '，原券已返还' : '，餐单已更新'));
      },
      () => chooseReturns(o, qty, reason),
      'danger solid',
    );
  });
}
on('refund', (id) => {
  const o = find('orders', id);
  const desc = `${o.off ? '原券整张退回券包，保留原有效期。' + (o.ticket_cost ? '本次只退本单补款，购券款 ' + yuan(o.ticket_cost) + ' 可由顾客另行申请退回。' : '') : ''}${o.spent ? '退回 ' + o.spent + ' 积分。' : ''}${o.earned && o.state === 'done' ? '收回 ' + o.earned + ' 个奖励积分，余额不足会在后续消费中抵回。' : ''}${o.state === 'new' ? '未开做，恢复菜品库存。' : '已出餐或制作中，食材不自动补回。'}`;
  confirmSheet(
    '确认退款 ' + yuan(o.paid),
    `<p>${serial(o)} · ${e(itemsText(o))}</p>${hint(desc, 'warm')}${area('退款原因', 'reason', A.role === 'guest' ? '临时有变，不需要了' : '', 90, '请说明退款原因')}`,
    '确认模拟退款',
    async () => {
      await A.op('step', {
        id: o.id,
        action: 'refund',
        state: o.state,
        prep_ver: o.prep_ver,
        reason: val('reason'),
      });
      close();
      toast('已模拟退款，账本与权益已同步');
    },
    () => orderSheet(id),
    'danger solid',
  );
});
for (const [key, title, placeholder] of [
  ['help', '请店主帮忙', '比如少装一杯绿豆汤，想请店里核对'],
  ['resolve-help', '告诉顾客处理结果', '说明门店已采取的处理方式'],
]) {
  on(key, (id) => {
    const o = find('orders', id);
    sheet(
      title,
      `<p>${serial(o)} · ${e(itemsText(o))}</p>${o.problem ? hint(o.problem, 'warm') : ''}${area('内容', 'reason', '', 120, placeholder)}<p class="muted">请勿填写姓名或联系方式。</p>`,
      button('确认提交', 'submit-help', '', 'primary'),
    );
    on('submit-help', async () => {
      await A.op('step', {
        id: o.id,
        action: key === 'help' ? 'help' : 'resolve',
        state: o.state,
        reason: val('reason'),
      });
      close();
      toast('已提交，对方可在订单里看到');
    });
  });
}

on('arrange', (id) => {
  const o = find('orders', id);
  if (!canRemedy(o)) throw Error('这张餐单已处理，请查看原单');
  const choices = o.items
    .map((i) =>
      select(
        i.name + ' · 原单 ' + i.qty + ' 份',
        'pick-' + i.id + (i.rice ? '-rice' : ''),
        Object.fromEntries(Array.from({ length: i.qty + 1 }, (_, n) => [n, n ? n + ' 份' : '不用补'])),
        0,
      ),
    )
    .join('');
  sheet(
    '按原单补送或重做',
    `<div class="stack">
    <p>${serial(o)} · ${e(destination(o))} · ${stamp(o.created)}</p>
    ${select('处理方式', 'remedyKind', { 补送漏装: '补送漏装 · 已备好，未装袋', 重新制作: '重新制作 · 另做一份' }, '补送漏装')}
    <div class="fields">${choices}</div>
    ${hint('补送使用原单已备好的餐品。重做会另扣可售份数，接单时再扣食材。两种都不再收费或发积分。')}
    ${hint('请先和顾客核对位置与数量，确认后会告知顾客并发送到后厨。每笔原单可完成一次补单。', 'warm')}
  </div>`,
    button('返回原单', 'order', o.id) + button('确认发给后厨', 'send-remedy', '', 'primary'),
  );
  on('send-remedy', async () => {
    const items = o.items
      .map((i) => ({ id: i.id, rice: !!i.rice, qty: Number(val('pick-' + i.id + (i.rice ? '-rice' : ''))) }))
      .filter((i) => i.qty > 0);
    if (!items.length) throw Error('请至少选一道需要补送或重做的菜');
    await A.op('remedy', { action: 'create', kind: val('remedyKind'), oid: o.id, items });
    orderSheet(id);
    toast('后厨已收到补单，顾客可在原单看进度');
  });
});
on('remedy-step', async (id, b) => {
  const o = find('orders', id);
  if (!o || !recovering(o)) throw Error('补单已经处理，请核对最新进度');
  const t = o.remedy;
  if (b.textContent.trim() !== { new: '接补单', cooking: '已备好', ready: '补单已交付' }[t.state])
    throw Error('补单刚被同事处理，请查看最新进度');
  const fromSheet = sheetOpen();
  await A.op('remedy', { id: t.id, state: t.state, action: next[t.state] });
  if (fromSheet && $('orderDetail')?.dataset.id === String(id)) close();
  toast(serial(o) + ' 补单' + remedyState[next[t.state]]);
});
on('remedy-cancel', (id) => {
  const o = find('orders', id),
    t = o.remedy;
  const message =
    t.kind === '重新制作'
      ? t.state === 'new'
        ? '未开始重做，将恢复预留的可售份数。'
        : '已经开始制作，食材和可售份数不会回补。'
      : '原餐单库存不变。';
  confirmSheet(
    '确认撤销补单？',
    `<p>${serial(o)} · ${e(itemsText(t))}</p>${hint(message + '请先和顾客、后厨确认。', 'warm')}`,
    '确认撤销',
    async () => {
      await A.op('remedy', { id: t.id, state: t.state, action: 'cancelled' });
      orderSheet(id);
    },
    () => orderSheet(id),
    'danger solid',
  );
});

function supply() {
  const rows = () =>
    A.data.supply
      .map((d) =>
        row(
          '<b>' + e(d.name) + '</b>',
          button(
            d.stock === 0 ? '库存为零' : d.sold ? '恢复供应' : '沽清',
            'toggle-stock',
            d.id + ':' + d.ver,
            d.sold ? 'green' : 'soft',
            '',
            d.stock === 0,
          ),
          'divider',
        ),
      )
      .join('');
  sheet('今日供应', '<div id="supplies">' + rows() + '</div>', '', { cleanup: () => (A.syncSheet = null) });
  A.syncSheet = () => {
    if ($('supplies')) $('supplies').innerHTML = rows();
  };
}
on('supply', supply);
on('toggle-stock', async (key) => {
  const [id, ver] = key.split(':').map(Number),
    d = find('supply', id);
  if (!d || ver !== d.ver) throw Error('供应状态已变化');
  await A.op('menu', { id, ver, action: d.sold ? 'resume' : 'sold' });
  toast('已同步小程序和平台');
});
on('swap', (id) => {
  const order = find('orders', id);
  if (order?.state !== 'new') throw Error('订单已变化');
  sheet(
    '换菜 · ' + serial(order),
    hint('请先与顾客确认。等价替换整行，保留备注和原券抵扣，不再收费。价格不同由店主退菜或退单后重下。') +
      order.items
        .map((item, index) => {
          const options = A.data.supply || A.data.menu;
          const d = options.find((d) => d.id === item.id);
          const choices = d
            ? options.filter(
                (m) =>
                  !order.items.some((i) => i.id === m.id) &&
                  m.price === (item.price ?? d.price) &&
                  !m.sold &&
                  (m.stock === -1 || m.stock >= item.qty) &&
                  (!item.name.endsWith('粉') || m.variant),
              )
            : [];
          return `<section class="divider stack"><b>${e(item.name)} × ${item.qty}</b><div class="actions">${choices.map((m) => button('换成' + m.name, 'choose-replacement', [index, m.id, m.ver].join(':'), 'soft')).join('') || '暂无等价餐品'}</div></section>`;
        })
        .join(''),
    button('返回餐单', 'order', id),
  );
  on('choose-replacement', (key) => {
    const [index, dish, ver] = key.split(':').map(Number);
    confirmSheet(
      '顾客同意换菜？',
      hint(
        order.items[index].name +
          ' → ' +
          find(A.data.supply ? 'supply' : 'menu', dish).name +
          ' × ' +
          order.items[index].qty +
          '，实收金额不变。' +
          (order.ticket ? '原券继续抵扣。' : ''),
      ),
      '确认换菜',
      async () => {
        await A.op('swap', { id: +id, index, dish, ver, prep_ver: order.prep_ver });
        close();
        toast('已同步餐单与库存');
      },
      () => orderSheet(id),
    );
  });
});
