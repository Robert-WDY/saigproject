import {
  A,
  e,
  button,
  chip,
  hint,
  channel,
  channels,
  titleRow,
  row,
  area,
  select,
  on,
  sheet,
  close,
  toast,
  val,
  yuan,
  day,
  stamp,
  find,
  elapsed,
} from './ui.js';
export const weekAgo = (n) => new Date(Date.parse(day()) - n * 86400000).toISOString().slice(0, 10);
const total = (list, key) => list.reduce((n, x) => n + x[key], 0);
const change = (x, y) =>
  y > 0 ? (((x - y) * 100) / y >= 0 ? '+' : '') + (((x - y) * 100) / y).toFixed(1) + '%' : '无可比基数';
export function trend(period) {
  const list = A.data.daily.slice(0, period.length === 1 ? 7 : period.length).reverse();
  const max = Math.max(1, ...list.flatMap((d) => [Math.abs(d.meals), d.prior || 0]));
  const n = period.length,
    now = total(period, 'meals'),
    last = total(period, 'prior'),
    prev = A.data.daily.slice(n, n * 2);
  const legend = period.every((d) => d.prior !== null)
    ? '去年同期 ' + yuan(last) + ' · 同比 ' + change(now, last)
    : '同期记录不全，暂不计算同比';
  const base =
    prev.length === n
      ? '上期 ' + yuan(total(prev, 'meals')) + ' · 环比 ' + change(now, total(prev, 'meals'))
      : '';
  const methods = {};
  for (const l of A.data.ledger.filter((l) => l.oid && l.created >= period.at(-1).day)) {
    const key = find('orders', l.oid)?.payment || '其他';
    methods[key] = (methods[key] || 0) + l.amount;
  }
  return `<section class="panel stack">${titleRow((n === 1 ? '营业日报' : n === 7 ? '营业周报' : '近 30 天') + ' · 餐费净收', chip(list.some((x) => x.example) ? '含模拟同期' : '按账本'), '截至当前 · 今日未收市')}
 <strong>${legend}</strong><p>${base}</p>
 <div class="sales-legend">■ 本期　<span>■ 去年同日</span>　${n === 1 ? '近 7 天走势' : ''}</div>
 ${button('解读收支趋势', 'report-model', n, 'soft')}<div class="trend" role="img" aria-label="按日对比餐费净收">${list
   .map(
     (d) => `<div title="${d.day} · ${yuan(d.meals)} / ${d.prior === null ? '无数据' : yuan(d.prior)}">
 <div class="bars"><i style="height:${(Math.abs(d.meals) * 100) / max}%;${d.meals < 0 ? 'background:#ba3923' : ''}"></i><i style="height:${((d.prior || 0) * 100) / max}%"></i></div><small>${d.day.slice(n === 30 ? 8 : 5)}</small></div>`,
   )
   .join('')}</div>
 <p>${Object.entries(methods)
   .map(([name, m]) => e(name) + ' ' + yuan(m))
   .join('　')}</p>
 <p>进货 ${yuan(total(period, 'expense') - total(period, 'overhead'))} · 房租人工等 ${yuan(total(period, 'overhead'))} · 餐费减当期进货 ${yuan(now - total(period, 'expense') + total(period, 'overhead'))}</p>
 <small>按收款日统计，餐费含线下补收，支付方式仅统计有订单的收退款。灰柱为去年同日，红柱表示净退款。进货与实际耗用存在时间差。</small></section>`;
}

import { analysis } from './model.js';
export function qqLabel() {
  const info = A.data.info;
  if (!info.qq_bound) return 'QQ 未绑定';
  if (!info.alerts.includes('QQ')) return 'QQ 提醒已关';
  return info.relay ? 'QQ 已连接' : 'QQ 离线';
}
function qqTip() {
  const info = A.data.info;
  if (!info.qq_bound) return '当前体验店只在网页提醒。请从已绑定的店主入口打开，其他体验店不会给你发 QQ。';
  if (!info.relay)
    return '请在店主电脑上打开「陶仙居双手机与QQ提醒」，确认大肥鱼已登录。恢复后会补发未处理差评。';
  return '选择 QQ 后，大肥鱼会私信店主。5 分钟未回再催一次，删除或回复后停止。微信为模拟。';
}
export function reviewTools() {
  const list = A.data.reviews.filter((r) => r.kind === 'bad' && r.created >= weekAgo(6));
  return `<div class="actions">${button(qqLabel(), 'inbox', '', 'green', 'bell-ring')}${button('周分析 · ' + list.length + ' 条差评', 'week-review', '', 'soft', 'clipboard-list')}</div>`;
}

on('week-review', () =>
  analysis('七天评价聚类', 'weekly', {}, (r) =>
    r.groups
      .map(
        (g) => `<div class="inset stack"><b>${e(g.topic)} · ${g.ids.length} 次</b>
<p>${e(g.step)}</p><div class="actions">${g.ids.map((id) => button((channels[find('reviews', id)?.channel] || '') + ' #' + id, 'review', id, 'flat compact')).join('')}${button('置顶给后厨', 'pin-week', g.step, 'soft')}</div></div>`,
      )
      .join(''),
  ),
);
on('pin-week', async (tip) => {
  await A.op('settings', { ver: A.data.info.settings_ver, kitchen_note: tip, weekly: true });
  close();
  toast('已更新后厨提醒');
});
function inbox() {
  const list = A.data.reviews.filter((r) => r.inbox && r.kind === 'bad' && !r.reply);
  sheet(
    '店主消息 · ' + qqLabel(),
    `<div class="stack">
 ${select('新差评同时送到', 'alertMethod', { '微信、QQ': '微信（模拟）和 QQ', 微信: '微信（模拟）', QQ: 'QQ', '': '仅店主页面' }, A.data.info.alerts)}
 <div id="qq-state">${hint(qqTip())}</div>
  <div class="actions">${button('保存设置', 'alert-settings', '', 'green') + button(A.ringing() ? '关闭响铃' : '开启响铃', 'notify', '', 'soft')}</div>
 <div id="inbox-items">${inboxRows(list)}</div></div>`,
    '',
    { cleanup: () => (A.syncSheet = null) },
  );
  A.syncSheet = () => {
    const state = document.getElementById('qq-state');
    if (state) state.innerHTML = hint(qqTip());
    const node = document.getElementById('inbox-items');
    if (node)
      node.innerHTML = inboxRows(A.data.reviews.filter((r) => r.inbox && r.kind === 'bad' && !r.reply));
  };
}
export function qqReceipt(r) {
  const info = A.data.info;
  if (r.reply || r.kind !== 'bad' || !r.inbox?.includes('QQ')) return '';
  if (info.qq_sent?.includes(r.id)) return 'QQ 已发出';
  if (!info.qq_bound) return '仅网页提醒';
  if (!info.alerts.includes('QQ')) return 'QQ 提醒已关';
  return info.relay ? 'QQ 待发送' : 'QQ 离线待发';
}
const inboxRows = (list) =>
  list
    .map(
      (r) =>
        `<div class="divider stack">${row('<strong>' + e(qqReceipt(r) || '站内提醒') + ' · ' + channels[r.channel] + '</strong>', chip(elapsed(r.created) >= 5 ? '催办 · ' + elapsed(r.created) + ' 分钟' : '未回复', 'bad'))}<p>${e(r.text)}</p>${button('去回复', 'review', r.id, 'soft')}</div>`,
    )
    .join('') || '暂时没有待回复消息';
on('inbox', inbox);
on('alert-settings', async () => {
  await A.op('settings', { alerts: val('alertMethod'), ver: A.data.info.settings_ver });
  close();
  toast('提醒设置已更新');
});
function wall() {
  const list = [...A.data.feed]
    .filter((r) => r.channel === A.channel)
    .sort((a, b) => b.created.localeCompare(a.created));
  sheet(
    channels[A.channel] + ' · 模拟评价区',
    `<div class="stack">${hint('展示平台示例和你自己的订单评价。实际订单可在「订单」里评价。')}
 ${A.data.info.sample ? button('模拟一条平台评价', 'fake-review', '', 'green') : ''}
 <div id="wall-list">${list.map((r) => `<div class="divider">${channel(r.channel)} ${r.stars} 星 · ${stamp(r.created)}<p>${e(r.text)}</p>${r.reply ? '<p class="merchant-reply">商家回复 · ' + e(r.reply) + '</p>' : '等待回复'}</div>`).join('')}</div></div>`,
    '',
    { cleanup: () => (A.syncSheet = null) },
  );
  A.syncSheet = () => {
    if (document.getElementById('wall-list')) wall();
  };
}
on('platform-reviews', wall);
on('fake-review', () => {
  const choices = () =>
    A.data.orders.filter((o) => o.state === 'done' && !A.data.reviews.some((r) => r.oid === o.id));
  sheet(
    '模拟' + channels[A.channel] + '评价',
    `<div class="stack">${select('星级', 'fake-stars', { 1: '1 星', 2: '2 星', 3: '3 星', 4: '4 星', 5: '5 星' }, 2)}
    ${select('关联已完成餐单（可选）', 'fake-order', { '': '不指定订单' })}
    ${area('仅限模拟内容', 'fake-text', '面条坨了，筷子都挑不开。', 160)}</div>`,
    button('发布模拟评价', 'send-fake', '', 'primary'),
    { cleanup: () => (A.syncSheet = null) },
  );
  A.syncSheet = () => {
    const box = document.getElementById('fake-order');
    if (!box) return;
    const previous = box.value;
    box.replaceChildren(
      new Option('不指定订单', ''),
      ...choices().map((o) => new Option('#' + o.serial + ' ' + o.items[0].name, String(o.id))),
    );
    if (choices().some((o) => String(o.id) === previous)) box.value = previous;
  };
  A.syncSheet();
});
on('send-fake', async () => {
  await A.op('simulate', {
    oid: +val('fake-order') || null,
    channel: A.channel,
    stars: Number(val('fake-stars')),
    text: val('fake-text'),
  });
  close();
});
