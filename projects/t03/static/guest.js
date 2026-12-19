import {
  A,
  $,
  e,
  ico,
  channel,
  channels,
  button,
  chip,
  field,
  select,
  confirmSheet,
  hint,
  tabs,
  empty,
  titleRow,
  row,
  on,
  sheet,
  close,
  find,
  val,
  yuan,
  price,
  serial,
  stamp,
  stampText,
  earnsStamp,
  pic,
  destination,
  itemsText,
} from './ui.js';
import { path, storeKey } from './net.js';
import { account } from './accounts.js';
import { offers, available, ticketsCount, wallet, offer } from './deals.js';
import { cart, cartBar, quantity, summary, lack, startMeal } from './cart.js';
import { label, remedyInfo, changeSummary } from './orders.js';

import { platformBar, dishes, shopHead, storePage, community, social } from './market.js';
import { assistantLink, expiryBanner } from './assistant.js';
export { cartBar };
let category = '全部',
  query = '',
  orderFilter = 'all';
function header() {
  const fromOwner = window.parent === window && localStorage.getItem(storeKey('owner', A.shop));
  const outside = social() || A.channel !== 'web';
  if (!outside && !A.params.phone && !fromOwner) return '';
  return `<header class="guest-top"><div class="guest-row"><small>${e(A.data.user.name)} · ${outside ? '模拟工作台' : '门店小程序'}</small><div class="actions">${button(outside ? '回小程序' : '模拟工作台', 'channel', outside ? 'web' : 'mt', 'compact soft')}${fromOwner ? `<a class="btn flat compact" href="${path('owner', A.shop, 'today')}">店主</a>` : ''}</div></div>${outside ? platformBar() : ''}</header>`;
}
export function guestNav() {
  const n = A.data.orders.filter((o) => !['done', 'refunded'].includes(o.state)).length;
  return `<nav class="guest-nav" aria-label="顾客功能">${[
    [A.channel === 'web' ? 'home' : 'landing', '首页', 'house'],
    ['menu', '点单', 'utensils'],

    ['orders', '订单', 'receipt-text', n],
    ['wallet', '券包', 'wallet', ticketsCount()],
    ['account', '我的', 'circle-user-round'],
  ]
    .map(
      ([id, name, icon, count]) =>
        `<button data-do="${id === 'wallet' ? 'wallet' : id === 'menu' && !cart().seat && cart().mode === '堂食' ? 'choose-table' : 'goto'}" data-id="${id}" aria-current="${A.page === id ? 'page' : 'false'}">${ico(icon, 22)}<span>${name}</span>${count ? `<i>${count}</i>` : ''}</button>`,
    )
    .join('')}</nav>`;
}
function block() {
  const n = A.data.orders.find((o) => !['done', 'refunded'].includes(o.state));
  const status = n
    ? `<button class="guest-pending" data-do="order" data-id="${n.id}">${ico('clock-3')}<strong>${serial(n)}</strong>${label(n)} · ${e(destination(n))}${ico('chevron-right', 16)}</button>`
    : '';
  return `${!A.online ? '<div id="guestNetwork" class="reconnecting"><span class="connection down" data-connection>重连中</span></div>' : ''}${A.data.info.paused ? hint('店里暂时停接新单，券和订单仍保留。', 'warm') : ''}${status}`;
}

function dealStripe() {
  return available().length
    ? `<button class="promo-strip" data-do="wallet"><span>${ico('ticket-percent', 21)}${ticketsCount()} 张券可用</span><b>去券包 ›</b></button>`
    : '';
}
function dishCard(d) {
  const out = lack(d),
    few = !out && d.stock >= 0 && d.stock <= 8;
  return `<article class="dish-card ${out ? 'unavailable' : ''}" data-item="${d.id}">
   <button class="dish-thumb" data-do="dish" data-id="${d.id}" aria-label="查看${e(d.name)}详情">${pic(d)}</button>
   <div class="grow"><button class="dish-name" data-do="dish" data-id="${d.id}">${e(d.name)}</button>
    <div class="dish-stats">${d.featured && !out ? chip('推荐', 'warm') : ''}月售 ${d.volume}${earnsStamp(d) ? ' · 可集章' : ''}</div>
    <div class="ingredients">${e(d.details || d.taste)}${few ? chip('仅剩 ' + d.stock + ' 份', 'warm') : ''}</div>
    <div class="row">${price(d.price)}${quantity(d)}</div>
   </div></article>`;
}
const featuredDishes = () => A.data.menu.filter((d) => d.featured && !lack(d));
let jumped;
export function resetBrowse() {
  jumped = null;
  category = '全部';
  query = '';
}
function menuItems() {
  const groups = new Map();
  for (const d of A.data.menu) {
    if (
      query &&
      ![d.name, d.variant ? d.name.slice(0, -1) + '粉' : '', d.details, d.taste, d.category]
        .join(' ')
        .includes(query)
    )
      continue;
    if (!groups.has(d.category)) groups.set(d.category, []);
    groups.get(d.category).push(d);
  }
  const picks = featuredDishes();
  const head = (id, text) => `<h3 class="dish-heading" data-section="${e(id)}">${e(text)}</h3>`;
  const rec =
    !query && picks.length
      ? head('推荐', '店长推荐') +
        `<div class="best-sellers" data-scroll="picks">${picks.map((d) => `<article><button data-do="dish" data-id="${d.id}">${pic(d)}<b>${e(d.name)}</b></button>${row(price(d.price), button('', 'increase', d.id, 'square round plus', 'plus', (cart().basket[d.id]?.qty || 0) >= (d.stock < 0 ? 99 : Math.min(99, d.stock)), `aria-label="加一份${e(d.name)}"`))}</article>`).join('')}</div>`
      : '';
  return (
    rec +
    ([...groups].map(([k, items]) => head(k, k) + items.map(dishCard).join('')).join('') ||
      empty('没找到这道菜', '可以换个关键词，或者问问店里推荐什么', 'soup'))
  );
}
function categoryList() {
  const ids = [...(featuredDishes().length ? ['推荐'] : []), ...new Set(A.data.menu.map((d) => d.category))];
  if (!ids.includes(category)) category = ids[0];
  return ids
    .map((k) =>
      button(k === '推荐' ? '店长推荐' : k, 'category', k, k === category && !query ? 'active' : ''),
    )
    .join('');
}
let pendingScroll = false;
function trackCategory() {
  pendingScroll = false;
  const list = $('dishList');
  if (!list || query) return;
  const headers = [...list.querySelectorAll('.dish-heading')];
  const threshold = parseFloat(getComputedStyle(document.querySelector('.browse .categories')).top) + 15;
  if (jumped?.y !== scrollY) jumped = null;
  const current =
    headers.find((el) => el.dataset.section === jumped?.id) ||
    (window.scrollY > 0 && innerHeight + scrollY >= document.documentElement.scrollHeight - 3
      ? headers.at(-1)
      : headers.filter((h) => h.getBoundingClientRect().top <= threshold).at(-1)) ||
    headers[0];
  if (!current) return;
  category = current.dataset.section;
  for (const el of document.querySelectorAll('.browse [data-do=category]')) {
    const active = el.dataset.id === category;
    el.classList.toggle('active', active);
    if (active) {
      const box = el.parentNode;
      if (el.offsetTop < box.scrollTop) box.scrollTop = el.offsetTop;
      else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight)
        box.scrollTop = el.offsetTop + el.offsetHeight - box.clientHeight;
    }
  }
}
window.addEventListener(
  'scroll',
  () => {
    if (!pendingScroll && $('dishList')) {
      pendingScroll = true;
      requestAnimationFrame(trackCategory);
    }
  },
  { passive: true },
);
let tableState = null,
  expanded = false,
  lastSeat = '';
function paintTable() {
  const node = $('table-mates');
  if (!node) return;
  const state = tableState?.seat === String(cart().seat) ? tableState : null;
  const live = state?.people > 1;
  const selected =
    state?.selecting.map(([id, n]) => [find('menu', id)?.name, n]).filter(([name]) => name) || [];
  const lines = (xs) => xs.map(([name, n]) => e(name) + ' × ' + n).join('、');
  const open = node.querySelector('details')?.open ?? expanded;
  node.innerHTML = `<details ${open ? 'open' : ''}><summary><strong>${live ? state.people + ' 人同桌点餐' : '同桌一起点'}</strong>　${selected.length ? '同桌正在选 ' + lines(selected) : state?.ordered.length ? '本桌已点 ' + state.ordered.reduce((n, [, v]) => n + v, 0) + ' 份' : '扫同一桌码，各自付款'}</summary>
 ${state?.ordered.length ? '<div>已下单待上桌　' + lines(state.ordered) + '</div>' : ''}
 <small>同桌可看菜品和份数。各自加菜、用券和集章。</small></details>`;
  node.firstChild.ontoggle = (ev) => {
    if (ev.target.isConnected) expanded = ev.target.open;
  };
}
A.tableUpdate = (table) => {
  tableState = table;
  paintTable();
};
export function syncTable() {
  const c = cart(),
    seat =
      A.channel === 'web' && c.mode === '堂食' && ['orders', 'menu'].includes(A.page) && c.seat
        ? String(c.seat)
        : '';
  if (lastSeat !== seat) {
    tableState = null;
    expanded = false;
    lastSeat = seat;
  }
  A.reportTable(seat, seat ? Object.values(c.basket).map((i) => [+i.id, i.qty]) : []);
  paintTable();
}
function menu() {
  const s = summary();
  const usual = A.data.orders.find(
    (o) => o.state === 'done' && o.items[0]?.id && !o.sample && o.channel === A.channel,
  );
  return `<div class="menu-view">
   ${block()}${A.channel === 'web' ? nativeHeader() : shopHead()}${!s.n && usual ? row('<strong>' + e(usual.items[0].name) + (usual.items.length > 1 ? ' 等' : '') + '</strong>', button('照上次点', 'reorder', usual.id, 'green'), 'usual') : dealStripe()}
   ${cart().mode === '堂食' && cart().seat ? '<div id="table-mates" aria-live="polite"></div>' : ''}
   ${expiryBanner()}
   ${cart().parent ? row(chip(cart().seat + ' 桌加菜 · 单独结账', 'warm'), button('改为新单', 'unlink-order', '', 'flat')) : ''}<div class="menu-line"><div class="actions quick-actions">${button('说一句', 'dictate', '', 'green compact', 'mic') + button('点餐助手', 'ask', '', 'compact help-order')}</div>
   
   <div class="menu-tools"><label class="search">${ico('search', 17)}<input id="dishSearch" aria-label="搜索菜名或配料" placeholder="搜菜名或口味" value="${e(query)}"></label>
   </div></div>
   <div class="browse"><div class="categories" data-scroll="categories">${categoryList()}</div>
   <div>${s.invalid || s.changed ? hint('已选餐品有变化，请在结算前确认库存和最新价格。', 'warm', 'circle-alert') : ''}
   <div class="dish-list" id="dishList">${menuItems()}</div></div></div>
   </div>`;
}
function coupons() {
  const featured = Number(A.params.d);
  const list = offers().sort((a, b) => Number(b.id === featured) - Number(a.id === featured));
  return `<div class="section-stack">${titleRow('到店优惠', '', A.channel === 'web' ? '购买后自动存入券包' : '在' + channels[A.channel] + '买券，自动存入本手机的小程序')}
    ${featured ? hint(list.find((d) => d.id === featured) ? '海报中的券排在前面，请按店内当前售价和条款核对。' : '原活动已下架或不在此端发售，已购券仍保留。', 'warm') : ''}
    ${list.map(offer).join('') || empty('暂无在售优惠', '可以切换店铺入口查看其他发售渠道', 'ticket-percent')}
</div>`;
}
function guestOrders() {
  const list = A.data.orders;
  const channelOrders = list.filter((o) => o.channel === A.channel);
  const visible = orderFilter === 'here' ? channelOrders : list;
  return `<div class="section-stack">${titleRow('我的订单')}${cart().mode === '堂食' && cart().seat ? '<div id="table-mates"></div>' : ''}
    ${channelOrders.length === list.length ? '' : tabs({ all: '全部 ' + list.length, here: channels[A.channel] + ' ' + channelOrders.length }, orderFilter, 'guest-filter')}
    ${
      visible
        .map((o) => {
          return `<article class="panel guest-order">
       ${row(`<div class="source">${channel(o.channel)}<strong>${serial(o)}</strong>${changeSummary(o)}${o.sample ? chip('示例单') : ''}</div>`, chip(label(o), o.state))}
       <p class="muted">${stamp(o.created)} · ${e(destination(o))} · ${e(o.payment)}</p>
       ${row(e(itemsText(o)), '<strong>' + yuan(o.paid + ((o.state !== 'refunded' && o.ticket_cost) || 0)) + '</strong>', 'bold-food')}
       ${o.ticket_cost && o.state !== 'refunded' ? `<p class="muted">含购券 ${yuan(o.ticket_cost)} · 本单补款 ${yuan(o.paid)}</p>` : ''}
       ${!o.sample ? `<small class="stamp-note">${stampText(o)}</small>` : ''}${remedyInfo(o)}
       ${o.problem ? hint(o.handled ? '店主处理 · ' + o.handled : '求助已送达，待店主处理', 'warm', 'life-buoy') : ''}
       <div class="actions end">${button('查看订单', 'order', o.id)}
       ${o.mode === '堂食' && o.state !== 'refunded' && o.created.slice(0, 10) === A.data.at.slice(0, 10) ? button('本桌加菜', 'add-course', o.id, 'green') : ''}
       ${o.items[0].id && ['done', 'refunded'].includes(o.state) ? button('再来一单', 'reorder', o.id, 'soft') : ''}</div>
      </article>`;
        })
        .join('') ||
      empty(
        '暂时没有订单',
        '下单后可在这里查看进度或求助',
        'receipt-text',
        button('去点单', 'goto', 'menu', 'primary'),
      )
    }</div>`;
}

export function guest() {
  const ext = A.channel !== 'web' || social();
  let content;
  if (social()) content = community();
  else if (ext)
    content =
      A.page === 'ratings'
        ? storePage()
        : shopHead() + (A.page === 'wallet' ? wallet() : A.page === 'dishes' ? dishes() : coupons());
  else
    content = (
      {
        orders: guestOrders,
        wallet,
        offers: coupons,
        account,
        menu,
        home: shopHome,
        welcome,
        business: storePage,
        combos: storePage,
      }[A.page] || shopHome
    )();
  if (!ext && A.page === 'welcome')
    return `<div class="guest-app mall door"><main id="main">${content}</main></div>`;
  return `<div class="guest-app mall" data-screen="${e(A.page)}">${header()}<main id="main" tabindex="-1">${content}</main>${ext ? '' : '<div id="cartBar" hidden></div>' + guestNav()}</div>`;
}
on('remove-review', (id) =>
  confirmSheet('删除评价？', hint('商家端和本平台将同时移除这条评价及回复。'), '确认删除', async () => {
    await A.op('delete-review', { id: +id });
    close();
  }),
);
on('zoom-dish', (id) => {
  const d = find('menu', id);
  if (d)
    sheet(
      d.name,
      `<div class="zoom-scroll"><button data-do="magnify">${pic(d, 'large-dish')}</button></div><small>点图缩放 · ${e(d.details)}</small>`,
      button('关闭', 'close'),
      { wide: true },
    );
});
on('magnify', (_, b) => b.classList.toggle('enlarged'));
on('channel', (id) => {
  category = '全部';
  query = '';
  if (id === 'web' && A.channel !== 'web' && A.page === 'wallet') {
    A.nav('wallet', {}, 'web');
    return;
  }
  if (['xhs', 'dp'].includes(id)) A.nav(id, {}, 'web');
  else A.nav(id === 'web' ? 'home' : 'landing', {}, id);
});

on('category', (id) => {
  if (query) {
    query = '';
    $('dishSearch').value = '';
    $('dishList').innerHTML = menuItems();
  }
  const header = [...document.querySelectorAll('.dish-heading')].find((el) => el.dataset.section === id);
  if (header)
    window.scrollTo(
      0,
      scrollY + header.getBoundingClientRect().top - parseFloat(getComputedStyle(header).scrollMarginTop),
    );
  jumped = { y: scrollY, id };
  trackCategory();
});
on('guest-filter', (id) => {
  orderFilter = id;
  A.render();
});
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'dishSearch') {
    jumped = null;
    query = val('dishSearch');
    $('dishList').innerHTML = menuItems();
    for (const b of document.querySelectorAll('.browse [data-do=category]')) b.classList.remove('active');
    trackCategory();
  }
});
on('dish', (id) => {
  const d = find('menu', id);
  sheet(
    d.name,
    `<div class="dish-detail"><button class="zoom-open" data-do="zoom-dish" data-id="${id}">${pic(d)}<span>放大查看</span></button>
    <p>${chip(d.category)} ${chip(d.taste)} ${d.stock >= 0 ? '剩余 ' + d.stock + ' 份' : ''}</p>
    <p>${e(d.details || '配料可向店员确认')}</p>${price(d.price)}
    <small class="muted">有食物过敏或特殊饮食需求，请下单前向店员核实。</small></div>`,

    button(lack(d) ? '售罄' : '加入本单', 'add-from-modal', id, 'primary', 'plus', !!lack(d)),
  );
});
on('add-from-modal', (id) => {
  if (lack(find('menu', id))) throw Error('这道菜刚刚售罄，请换一道');
  close();
  category = '全部';
  query = '';
  A.render();
  document.querySelector('.dish-card [data-do="increase"][data-id="' + Number(id) + '"]')?.click();
});

let party = 1,
  dining = '堂食',
  chosen = '';
document.addEventListener('change', (ev) => {
  if (ev.target.id === 'tableChoice') chosen = val('tableChoice');
});
on('choose-table', () => {
  dining = '堂食';
  chosen = '';
  A.nav('welcome');
});
on('dining', (id) => {
  dining = id;
  A.render();
});
function welcome() {
  return `<section class="welcome"><button class="back-home" data-do="goto" data-id="home" aria-label="回到门店首页">${ico('house', 22)}</button>
 <div class="welcome-heading"><img src="static/brand.svg" alt=""><p>欢迎光临</p><h1>陶仙居鱼籽炸酱面</h1><small>武汉 · 06:00 — 13:00</small></div>
 <div class="party-box">${tabs({ 堂食: '到店吃', 打包: '打包带走' }, dining, 'dining', 'fill')}
 ${
   dining === '堂食'
     ? `${!A.params.seat ? select('桌号', 'tableChoice', Object.fromEntries([['', '请选择桌号'], ...A.data.info.tables.map((i) => [i, i + ' 号桌'])]), chosen) : ''}${row('<b>请选择就餐人数</b>', A.params.seat ? '<b>' + e(A.params.seat) + ' 号桌</b>' : '到店堂食')}
 <div class="party-grid">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => `<button data-do="party-size" data-id="${i}" aria-pressed="${party === i}">${i === 10 ? '其他' : i}</button>`).join('')}</div>
 ${party === 10 ? field('就餐人数', 'customParty', '10', 'number', 'min="1" max="99"') : ''}
 `
     : '<p>打包带走，无需选桌</p>'
 }
 ${button('开始点餐', 'begin-meal', '', 'primary')}</div></section>`;
}
on('party-size', (id) => {
  party = +id;
  A.render();
});
on('begin-meal', () => {
  if (dining === '打包') return startMeal('打包');
  const seat = A.params.seat || val('tableChoice');
  if (!A.data.info.tables.includes(+seat)) throw Error('请先选择桌号');
  const n = party === 10 ? +val('customParty') : party;
  if (!Number.isInteger(n) || n < 1 || n > 99) throw Error('请填写 1 至 99 人');
  startMeal('堂食', n, seat);
});
on('service-mode', (mode) => {
  if (mode === '堂食') {
    dining = mode;
    chosen = '';
    party = Math.min(cart().diners || 1, 10);
    A.nav('welcome');
  } else startMeal(mode);
});
function nativeHeader() {
  const c = cart();
  return `<div class="native-head"><div class="native-modes">${['堂食', '打包'].map((mode) => `<button data-do="service-mode" data-id="${mode}" aria-pressed="${c.mode === mode}">${mode === '堂食' ? '堂食' : '打包'}</button>`).join('')}</div>
 <button class="native-loc" data-do="goto" data-id="business">${ico('map-pin', 16)}陶仙居 ${ico('chevron-right', 15)}</button>
 <button data-do="large" class="native-font">${A.large ? '标准字' : '大字'}</button></div>
 <div class="native-status"><button data-do="service-mode" data-id="${c.mode}">${c.mode === '堂食' ? (c.seat ? e(c.seat) + ' 号桌 · ' : '') + (c.diners || 1) + ' 人就餐' : '打包带走'} ${ico('chevron-down', 14)}</button><small>${A.data.info.paused ? '暂停接单' : '约 ' + A.data.info.wait + ' 分钟出餐'}</small>${button('套餐', 'goto', 'combos', 'flat compact')}</div>
 ${A.data.info.notice ? '<div class="daily-notice">' + e(A.data.info.notice) + '</div>' : ''}`;
}
function shopHome() {
  const d = A.data.menu.find((i) => i.featured && !lack(i)) || A.data.menu.find((i) => !lack(i));
  const recent = A.data.orders.find(
    (o) => o.state === 'done' && o.channel === 'web' && !o.sample && o.items[0]?.id,
  );
  const u = A.data.user;
  return `<section class="store-front">
 <button class="store-cover" data-do="service-mode" data-id="堂食">${d ? pic(d, 'cover-photo') : ''}<div class="store-mark"><img src="static/brand.svg" alt="">陶仙居 <small>武汉 · 过早</small></div>
 <h1>${d ? e(d.name) : '陶仙居'}</h1><b>${d ? yuan(d.price) + ' ' + e(d.details.split(' · ')[0].slice(0, 7)) : ''}</b>
 <span>06:00 — 13:00</span></button>
 <div class="front-body">
 <button class="guest-strip" data-do="goto" data-id="account"><strong>${e(u.name)} · 已集 ${u.stamps} 章</strong><span>${u.joined ? '街坊会员' : '去看集章卡'} ${ico('chevron-right', 15)}</span></button>
 <div class="front-links">
 ${[
   ['堂食', '到店吃', '选桌点单', 'soup'],
   ['打包', '打包', '到店带走', 'shopping-bag'],
   ['combos', '过早套餐', '看看搭配', 'utensils'],
 ]
   .map(
     ([id, n, t, icon], i) =>
       `<button data-do="${i === 2 ? 'goto' : 'service-mode'}" data-id="${id}"><span>${ico(icon, 35)}</span><b>${n}</b><small>${t}</small></button>`,
   )
   .join('')}
 </div>
 ${assistantLink()}${expiryBanner()}
 <div class="front-tools">${[
   ['business', '门店信息', 'store'],
   ['wallet', '我的券包', 'wallet'],
   ['account', '我的集章', 'gift'],
   ['orders', '我的订单', 'receipt-text'],
 ]
   .map(([id, n, i]) => button(n, id === 'wallet' ? 'wallet' : 'goto', id, 'flat', i))
   .join('')}</div>
 ${block()}
 ${recent ? row(e(recent.items[0].name), button('再来一单', 'reorder', recent.id, 'soft'), 'usual') : ''}
 <h3>店长推荐</h3><div class="trays">${A.data.menu
   .filter((d) => d.featured && !lack(d))
   .map(
     (d) =>
       `<div><button data-do="home-dish" data-id="${d.id}">${pic(d)}<strong>${e(d.name)}</strong>${price(d.price)}</button></div>`,
   )
   .join('')}</div>
</div></section>`;
}

on('home-dish', (id) => {
  category = '全部';
  query = '';
  A.nav('menu', { focus: id });
});
