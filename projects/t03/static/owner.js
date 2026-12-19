import {
  A,
  $,
  e,
  ico,
  button,
  chip,
  iconBtn,
  area,
  field,
  select,
  check,
  hint,
  empty,
  titleRow,
  row,
  on,
  sheet,
  close,
  toast,
  confirmSheet,
  find,
  val,
  day,
  yuan,
  serial,
  destination,
  stamp,
  earnsStamp,
  artUrl,
  qr,
  copy,
  link,
  price,
  cashField,
  numField,
  int,
  cents,
  amount,
  pic,
} from './ui.js';
import { path, storeKey, newShop, enterGuest } from './net.js';
import { activeOrders, ordersPage, orderCard, remedyQueue, pinHistory } from './orders.js';
import { reviewsPage } from './reviews.js';
import { qqLabel, weekAgo } from './shift.js';

import { dealsPage } from './deals.js';
import { memberPage } from './accounts.js';
import { books, stockPage } from './book.js';
import { mediaPage } from './media.js';
import { lack } from './cart.js';

const navigation = {
  today: ['今日门店', 'house'],
  orders: ['订单出餐', 'receipt-text'],
  reviews: ['顾客评价', 'messages-square'],
  deals: ['优惠券', 'ticket-percent'],
  menu: ['菜单管理', 'utensils'],
  members: ['会员回访', 'users-round'],
  book: ['收支账本', 'notebook-pen'],
  stock: ['备料采购', 'boxes'],
  media: ['海报图文', 'image'],
  links: ['门店入口', 'qr-code'],
};
const mobileIds = ['today', 'orders', 'reviews', 'deals'];
const navGroups = [
  ['当班', ['today', 'orders', 'reviews']],
  ['经营', ['deals', 'menu', 'members', 'media']],
  ['收工', ['book', 'stock']],
];
const brand = () =>
  `<div class="brand"><img src="static/brand.svg" alt=""><div><strong>陶仙居</strong><small>${A.role === 'kitchen' ? '后厨出餐屏' : '店主工作台'}</small></div></div>`;
function badgeFor(id) {
  if (id === 'reviews') return A.data.reviews.filter((r) => !r.reply && r.kind === 'bad').length;
  if (id === 'orders')
    return A.data.orders.filter((o) => o.state === 'new' || o.remedy?.state === 'new').length;
  return 0;
}
function navBtn(id) {
  const [name, icon] = navigation[id];
  const n = badgeFor(id);
  return `<a class="nav-item" href="${path('owner', A.shop, id)}" aria-current="${A.page === id ? 'page' : 'false'}">${ico(icon, 20)}<span>${name}</span>${n ? `<b>${n}</b>` : ''}</a>`;
}
function side() {
  return `<aside class="sidebar">${brand()}<nav aria-label="店主管理">
    ${navGroups.map(([name, ids]) => `<div class="nav-group"><small>${name}</small>${ids.map(navBtn).join('')}</div>`).join('')}
    </nav><div class="sidebar-end">${window.parent === window ? link('同屏体验', 'try.html#' + A.shop, 'flat', 'monitor-smartphone') : ''}${navBtn('links')}<div class="shop-status"><span class="connection ${A.online ? '' : 'down'}" data-connection>${A.online ? '实时同步' : '重连中'}</span> · 模拟门店</div></div></aside>`;
}
function bottom() {
  return `<nav class="bottom" aria-label="门店常用功能">${mobileIds.map(navBtn).join('')}
  <button class="nav-item" data-do="more" aria-current="${!mobileIds.includes(A.page) ? 'page' : 'false'}">${ico('menu', 21)}<span>更多</span></button></nav>`;
}
export function showMore() {
  sheet(
    '更多门店功能',
    `<div class="quick-grid">${Object.keys(navigation)
      .filter((k) => !mobileIds.includes(k))
      .map(navBtn)
      .join('')}
   ${button('店铺设置', 'settings', '', '', 'settings') + button('切换字号', 'large', '', '', 'a-large-small') + button('体验各端', 'entrances', '', '', 'monitor-smartphone')}</div>`,
  );
}
const controls = () => `<div class="actions top-controls">
  <button type="button" data-do="notify" class="btn flat ${A.ringing() ? 'green-text' : ''}" aria-pressed="${A.ringing()}" aria-label="声音与桌面提醒" title="${A.ringing() ? '关闭铃声与桌面提醒' : '打开铃声与桌面提醒'}">
    ${ico(A.ringing() ? 'bell-ring' : 'bell-off')}<span class="desktop-control">${A.ringing() ? '提醒已开' : window.AudioContext || window.webkitAudioContext ? '打开铃声' : '桌面提醒'}</span>
  </button>
  ${
    A.role === 'owner'
      ? button('体验各端', 'entrances', '', 'outline desktop-control', 'monitor-smartphone') +
        button('收银验券', 'cashier', '', 'primary', 'scan-line')
      : button(A.large ? '标准字' : '大字', 'large', '', '', 'a-large-small')
  }</div>`;
export function renderTop() {
  return `<div class="top-row"><div class="title-unit">
    <p class="eyebrow">${day().slice(5, 7)} 月 ${day().slice(8)} 日 · 星期${'日一二三四五六'[new Date(day() + 'T12:00:00').getDay()]} · ${A.data.info.publicDemo ? '仅用模拟数据' : A.data.info.sample ? '模拟营业' : '独立门店 · 模拟支付'}</p>
    <h1>${navigation[A.page]?.[0] || '今日门店'}</h1></div>${controls()}</div>`;
}
function salesChart() {
  const info = A.data;
  const bars = info.daily.slice(0, 7).reverse();
  const max = Math.max(1, ...bars.map((b) => b.meals + b.prepaid));
  return `<section class="panel chart-panel">${titleRow('近七天收款', button('查账', 'goto', 'book', 'flat compact', 'chevron-right'), '餐费与售券款合计，已扣退款')}
    <div class="bars">${bars.map((b, i) => `<div class="bar-day ${i === 6 ? 'current' : ''}"><small>${yuan(b.meals + b.prepaid)}</small><span style="height:${Math.max(3, ((b.meals + b.prepaid) * 96) / max)}px"></span><small>${i === 6 ? '今天' : b.day.slice(5).replace('-', '/')}</small></div>`).join('')}</div>
    </section>`;
}
function task(title, desc, action, id, icon, accent = '') {
  return `<button class="task-row" data-do="${action}" data-id="${id}"><span class="task-icon ${accent}">${ico(icon, 20)}</span><span class="grow"><strong>${e(title)}</strong><small>${e(desc)}</small></span>${ico('chevron-right', 18)}</button>`;
}
function today() {
  const { info, daily, prep, menu, orders, wallet, reviews, people } = A.data;
  const active = activeOrders(),
    unresolved = orders.filter((o) => o.problem && !o.handled).length;
  const low = menu.filter((d) => d.stock >= 0 && d.stock <= 8 && !d.sold);
  const extra = active.slice(3).filter((o) => o.state === 'new');
  const latest = extra.at(-1);
  const redeemed = orders.filter(
    (o) => o.ticket && o.created.startsWith(day()) && o.state !== 'refunded',
  ).length;
  const stats = [
    [
      '今日收款',
      yuan(daily[0].meals + daily[0].prepaid),
      '含售券净额 ' + yuan(daily[0].prepaid),
      'banknote',
      'book',
    ],
    ['今日订单', daily[0].orders + ' 单', active.length + ' 单进行中', 'receipt-text', 'orders'],
    ['已核销', redeemed + ' 张', '今日发券 ' + wallet.issuedToday + ' 张', 'ticket-check', 'deals'],
    ['明日备面', prep.target + ' 碗', '预计采购 ' + yuan(prep.budget), 'cooking-pot', 'stock'],
  ];
  const bad = reviews.filter((r) => r.kind === 'bad' && r.reply && !r.resolved).length;
  return `<div class="section-stack">
    <div class="shift-row"><button class="shop-toggle" data-do="settings"><i class="dot ${info.paused ? 'off' : ''}"></i>${info.paused ? '暂停接单' : '营业中'}<span>预计 ${info.wait} 分钟出餐</span>${ico('settings-2', 16)}</button>
    <div class="actions">${button('体验各端', 'entrances', '', 'flat mobile-only', 'monitor-smartphone') + button('柜台点餐', 'counter-order', '', 'flat desktop-only', 'plus') + button('记一笔', 'manual', '', 'flat desktop-only', 'mic')}</div></div>
    <div class="stats">${stats.map(([label, value, desc, icon, target]) => `<button data-do="goto" data-id="${target}"><span>${ico(icon, 18)}${label}</span><strong>${e(value)}</strong><small>${e(desc)}</small></button>`).join('')}</div>
    ${badgeFor('reviews') ? task(badgeFor('reviews') + ' 条差评待回复', qqLabel() + ' · 去处理', 'goto', 'reviews', 'bell-ring', 'coral') : ''}
    ${remedyQueue()}
    ${A.data.interactions
      ?.slice(0, 1)
      .map(
        (a) =>
          `<button class="like-ticker" data-do="media-tab" data-id="report">${ico('heart', 17)} <span>${e(a.name)} 在${e(a.platform)}赞了「${e(a.title)}」</span> ${ico('chevron-right', 16)}</button>`,
      )
      .join('')} 
    <section class="pending-section">${titleRow('进行中 ' + active.length + ' 单', button('全部订单', 'show-orders', 'active', 'flat compact', 'chevron-right'))}
      ${latest ? `<div class="queue-note">${task('最新待接 ' + serial(latest) + ' · ' + destination(latest), latest.items.map((i) => i.name + ' × ' + i.qty).join('、') + (extra.length > 1 ? ' · 另有 ' + (extra.length - 1) + ' 单待接' : ''), 'order', latest.id, 'bell-ring', 'coral')}</div>` : ''}
      <div class="order-grid">${active.slice(0, 3).map(orderCard).join('') || empty('后厨目前没有待做餐单', '有新单会直接出现在这里', 'chef-hat', button('打开点单页', 'entrances', '', 'soft'))}</div>
    </section>
    <div class="two-up">
      <section class="panel">${titleRow('当班要看', button('后厨提醒', 'kitchen-note', '', 'flat compact', 'pin'))}
       ${unresolved ? task(unresolved + ' 笔顾客求助', '从原单核对情况', 'show-orders', 'help', 'life-buoy', 'coral') : ''}
       ${bad ? task(bad + ' 条回复仍需跟进', '记录处理结果', 'goto', 'reviews', 'messages-square', 'coral') : ''}
       ${low.length ? task(low.length + ' 道菜快卖完了', low.map((i) => i.name + '剩' + i.stock + '份').join('、'), 'goto', 'menu', 'boxes', 'gold') : ''}
       ${task((people.filter((p) => p.suggest).length || '暂无') + ' 位可回访熟客', '只推荐已授权且适合回访的顾客', 'goto', 'members', 'users-round')}
       ${task('核对备料清单', prep.supplies.filter((i) => i.buy > 0).length + ' 种食材建议补货', 'goto', 'stock', 'clipboard-list')}
      </section>${salesChart()}</div>
    <div class="fine">本店为独立模拟环境。付款和平台操作均为模拟。${info.sample ? '当前含示例记录。' : ''}</div></div>`;
}
export function owner() {
  const page = (
    {
      today,
      orders: () => ordersPage(),
      menu: menuPage,
      reviews: reviewsPage,
      deals: dealsPage,
      members: memberPage,
      book: books,
      stock: stockPage,
      media: mediaPage,
      links: linkPage,
    }[A.page] || today
  )();
  return `${side()}<div class="work"><header class="head">${renderTop()}<div id="attention"></div></header>
    <main id="main" tabindex="-1">${page}</main></div>${bottom()}`;
}
export function kitchen() {
  const hasOwner = window.parent === window && !!localStorage.getItem(storeKey('owner', A.shop));
  return `<div class="kitchen"><header class="kitchen-top">${brand()}
    <div class="actions"><span class="connection ${A.online ? '' : 'down'}" data-connection>${A.online ? '实时同步' : '重连中'}</span>
    ${controls()}${hasOwner ? link('店主端', path('owner', A.shop, 'today'), 'desktop-only', 'arrow-up-right', false) : ''}</div></header>
    <main id="main" tabindex="-1"><div class="top-row"><h1>待出餐 ${activeOrders().length} 单</h1><span class="muted">${day()} · 模拟门店</span></div>${ordersPage(true)}</main></div>`;
}
function menuPage() {
  return `<div class="section-stack"><div class="tools">${hint('改价和售罄会同步到顾客的点单页与购物车。已下单保留原价。')}
  <div class="actions">${button('分类管理', 'sections', '', 'soft') + button('补齐实拍菜单', 'catalog', '', 'soft')}${button('加一道菜', 'dish-edit', '', 'primary', 'plus')}</div></div>
  <section class="panel menu-panel">${
    A.data.menu
      .map(
        (d) => `<article class="dish-row">
     <button data-do="zoom-dish" data-id="${d.id}" aria-label="查看大图">${pic(d, 'mini-img')}</button><div class="grow"><h3>${e(d.name)} ${lack(d) ? chip('售罄', 'bad') : ''}</h3>
     <small>${d.featured ? '店主推荐 · ' : ''}${earnsStamp(d) ? '集章 · ' : ''}近30天售 ${d.volume} · ${e(d.category)} · ${e(d.taste)} · ${d.stock < 0 ? '不限量' : '剩 ' + d.stock + ' 份'}</small></div>
     ${price(d.price)}
     <div class="actions">${button(d.featured ? '取消推荐' : '设为推荐', 'feature-dish', d.id, d.featured ? 'soft red compact' : 'soft compact') + button(earnsStamp(d) ? '取消集章' : '参与集章', 'stamp-dish', d.id, earnsStamp(d) ? 'soft compact' : 'compact') + button(d.stock === 0 ? '补库存' : d.sold ? '恢复' : '售罄', d.stock === 0 ? 'dish-edit' : 'toggle-dish', d.id, 'soft') + button('编辑', 'dish-edit', d.id, '', 'square-pen')}</div>
   </article>`,
      )
      .join('') || empty('还没有菜品', '上架后即可开单', 'soup')
  }</section></div>`;
}
on('feature-dish', async (id) => {
  const d = find('menu', id);
  await A.op('menu', { action: 'feature', id: d.id, ver: d.ver, featured: !d.featured });
  toast(d.featured ? '已取消推荐' : lack(d) ? '恢复供应后将在推荐区显示' : '已加入店长推荐');
});
on('toggle-dish', async (id) => {
  const d = find('menu', id);
  await A.op('menu', { action: d.sold ? 'resume' : 'sold', id: d.id, ver: d.ver });
  toast('三端供应状态已同步');
});
on('stamp-dish', async (id) => {
  const d = find('menu', id);
  await A.op('menu', { action: 'stamp', id: d.id, ver: d.ver, collectible: !earnsStamp(d) });
  toast(d.name + (earnsStamp(d) ? ' · 新订单不再集章' : ' · 新订单每份一章'));
});
const sections = () => [...new Set(A.data.menu.map((d) => d.category))];
function manageSections() {
  const labels = sections(),
    items = A.data.menu.map((d) => ({ ...d }));
  sheet(
    '分类管理',
    `<div class="stack"><small>修改名称会同步到三端，不改变配方和集章。新增分类时，在添加或编辑菜品里选「新建分类」。空分类自动收起。</small>
    ${labels.map((label, i) => `<div class="section-rename">${field(items.filter((d) => d.category === label).length + ' 道菜', 'section' + i, label, 'text', 'maxlength="12"')}${button('保存改名', 'rename-section', i, 'soft compact')}</div>`).join('') || '先添加一道菜，就能创建分类。'}</div>`,
    button('完成', 'close', '', 'primary'),
  );
  on('rename-section', async (id) => {
    const from = labels[id],
      category = val('section' + id);
    if (category === from) throw Error('请先输入新的分类名');
    const versions = items.filter((d) => d.category === from).map((d) => [d.id, d.ver]);
    await A.op('menu', { action: 'rename', from, category, versions });
    labels[id] = category;
    for (const d of items)
      if (d.category === from) {
        d.category = category;
        d.ver++;
      }
    $('section' + id).value = category;
    toast('已同步 ' + versions.length + ' 道菜的分类');
  });
}
on('sections', manageSections);
async function compressMenuPhoto(file) {
  if (file.size > 12 * 1024 * 1024) throw Error('照片超过 12 MB，请选择小一点的照片');
  // WebKit may leave File.type empty. Only accept the supported signatures and a successful decode.
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  let type;
  if (header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) type = 'image/jpeg';
  else if ([137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => header[i] === n)) type = 'image/png';
  else if (
    String.fromCharCode(...header.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...header.slice(8, 12)) === 'WEBP'
  )
    type = 'image/webp';
  else throw Error('无法识别照片格式，请选择 JPG、PNG 或 WebP 照片');
  const url = URL.createObjectURL(file.type === type ? file : file.slice(0, file.size, type)),
    photo = new Image();
  try {
    photo.src = url;
    try {
      await photo.decode();
    } catch {
      throw Error('照片无法读取，请换一张');
    }
    const scale = Math.min(1, 1000 / Math.max(photo.naturalWidth, photo.naturalHeight)),
      canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(photo.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(photo.naturalHeight * scale));
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.88, 0.78, 0.65, 0.52]) {
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length <= 940000 && data.startsWith('data:image/jpeg;')) return data;
    }
    throw Error('压缩后图片仍过大，请换一张');
  } finally {
    URL.revokeObjectURL(url);
  }
}
on('dish-edit', (id) => {
  const labels = sections();
  const d = find('menu', id) || {
    name: '',
    price: 0,
    stock: 20,
    details: '',
    category: labels.includes('面食') ? '面食' : labels[0] || '',
    taste: '',
  };
  sheet(
    id ? '编辑菜品' : '添加菜品',
    `<div class="stack">
    <small>最多 120 项，菜名 26 字、分类 12 字、配料 110 字。门店价目表会自动换行、分页。</small>
    ${field('菜品名称', 'dishName', d.name, 'text', 'maxlength="26"')}
    <div class="fields">${cashField('单价（元）', 'dishPrice', d.price ? amount(d.price) : '') + numField('剩余份数，-1 为不限', 'dishStock', d.stock)}</div>
    <div class="fields">${select('分类', 'dishCategory', Object.fromEntries(labels.map((k) => [k, k]).concat([['', '＋ 新建分类']])), d.category) + field('口味', 'dishTaste', d.taste, 'text', 'maxlength="18"')}</div>
    <div id="newSection" ${d.category ? 'hidden' : ''}>${field('新分类名称', 'sectionName', '', 'text', 'maxlength="12"', '最多 12 字')}</div>
    ${field('规格与配料', 'ingredients', d.details, 'text', 'maxlength="110"')}
    ${check('店主推荐', 'featured', !!d.featured)} ${check('面 / 粉同价可选（菜名以面结尾）', 'variant', !!d.variant)}
    ${select('集章', 'dishStamp', { auto: '自动 · 面食和米粉每份一章，分类改名不影响', yes: '参与 · 每份一章', no: '不参与' }, d.collectible == null ? 'auto' : d.collectible ? 'yes' : 'no')}
    ${check('暂停售卖', 'soldOut', !!d.sold)}
    ${select('菜品示意图', 'dishArt', Object.fromEntries([['', d.id ? '保留当前图片' : '通用示意图'], ...A.data.menu.filter((i) => i.sku).map((i) => [i.sku, i.name])]), '')}
    <div class="dish-upload"><img id="dishPreview" alt="菜图预览" src="${artUrl(d.art || 'plain')}"><div>
    <label class="field"><span>上传菜品图片</span><input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" id="dishPic"></label>
    <small id="photoState" role="status">JPG、PNG 或 WebP，最大 12 MB。自动压缩并去除定位，请只用可公开的菜图。</small>
    <div id="clearPic" hidden>${button('撤销上传', 'clear-photo', '', 'soft compact')}</div></div></div></div>`,
    (id ? button('移出菜单', 'archive-dish', id, 'flat danger', 'trash-2') : '') +
      button('保存并同步', 'save-dish', '', 'primary'),
  );
  $('dishCategory').onchange = () => {
    $('newSection').hidden = !!val('dishCategory');
  };
  let image = '',
    generation = 0;
  const input = $('dishPic'),
    preview = $('dishPreview'),
    status = $('photoState'),
    help = status.textContent,
    save = document.querySelector('[data-do="save-dish"]');
  function resetPhoto() {
    generation++;
    image = '';
    input.value = '';
    status.textContent = help;
    save.disabled = false;
    preview.src = artUrl(val('dishArt') || d.art || 'plain');
    $('clearPic').hidden = true;
  }
  on('clear-photo', resetPhoto);
  $('dishArt').onchange = resetPhoto;
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) {
      resetPhoto();
      return;
    }
    const version = ++generation;
    status.textContent = '处理照片中…';
    save.disabled = true;
    image = '';
    try {
      const result = await compressMenuPhoto(file);
      if (version !== generation || !input.isConnected) return;
      image = result;
      preview.src = result;
      status.textContent = '已压缩，保存后同步三端。';
      $('clearPic').hidden = false;
    } catch (err) {
      if (version !== generation || !input.isConnected) return;
      resetPhoto();
      status.textContent = err.message;
    } finally {
      if (version === generation) save.disabled = false;
    }
  };
  on('save-dish', async () => {
    await A.op('menu', {
      id: d.id,
      ver: d.ver,
      originalStock: d.stock,
      name: val('dishName'),
      art: val('dishArt'),
      price: cents(val('dishPrice')),
      category: val('dishCategory') || val('sectionName'),
      sectionMode: val('dishCategory') ? 'existing' : 'new',
      stock: int(val('dishStock')),
      taste: val('dishTaste'),
      details: val('ingredients'),
      featured: $('featured').checked,
      collectible: val('dishStamp') === 'auto' ? null : val('dishStamp') === 'yes',
      variant: $('variant').checked,
      sold: $('soldOut').checked,
      image,
    });
    close();
    toast('已同步门店、美团和饿了么菜单');
  });
});
on('archive-dish', (id) => {
  const d = find('menu', id);
  confirmSheet(
    '移出菜单？',
    hint(d.name + ' 将在三个渠道消失，已下单和账单保持不变。暂时缺货可以改用售罄。', 'warm'),
    '确认移出',
    async () => {
      await A.op('menu', { id: d.id, ver: d.ver, action: 'archive' });
      close();
      toast('已从菜单移出');
    },
    null,
    'danger solid',
  );
});
on('settings', () => {
  const info = A.data.info;
  sheet(
    '店铺设置',
    `<div class="stack">${check('暂停顾客下单，保留现有订单', 'paused', !!info.paused)}
    ${numField('预计出餐时间（分钟）', 'wait', info.wait) + area('顾客看到的公告', 'noticeText', info.notice, 100)}
   ${hint('后厨仍可完成手上的单，柜台可继续收银。')}</div>`,
    button('保存设置', 'save-settings', '', 'primary'),
  );
  on('save-settings', async () => {
    await A.op('settings', {
      ver: info.settings_ver,
      paused: $('paused').checked,
      wait: int(val('wait')),
      notice: val('noticeText'),
    });
    close();
    toast('营业状态已同步');
  });
});
on('kitchen-note', () => {
  const info = A.data.info;
  const groups = new Map();
  for (const r of A.data.reviews) {
    if (r.created < weekAgo(6) || r.kind === 'good' || !r.topic || ['待分析', '待人工核对'].includes(r.topic))
      continue;
    const stat = groups.get(r.topic) || { topic: r.topic, n: 0 };
    stat.n++;
    if (!stat.tip && r.advice) stat.tip = r.advice;
    groups.set(r.topic, stat);
  }
  const tags = [...groups.values()].sort((a, b) => b.n - a.n).slice(0, 8);
  sheet(
    '给当班后厨留一句话',
    `<div class="stack">${info.kitchen_note ? hint('当前置顶 · ' + info.kitchen_note, 'warm', 'pin') : hint('后厨暂无置顶提醒')}
     <small>出餐屏一次置顶一条，新提醒会替换当前内容。历史记录可随时查看。</small>
     ${tags.length ? `<div><b>近 7 天常见问题</b><div class="actions note-topics">${tags.map((g, i) => button(g.topic + ' · ' + g.n, 'choose-topic', i, 'soft compact')).join('')}</div><small>点标签带入已有建议，可继续修改或补充。</small></div>` : '<small>近 7 天未发现已归因的中差评。</small>'}
     ${area('新提醒 · 最多 70 字', 'pin', '', 70, '如外带面和酱分装，封口再按一遍')}
     <div class="row"><b>提醒历史</b><small>最近 50 条</small></div>${pinHistory(true)}</div>`,
    (info.kitchen_note ? button('撤下置顶', 'remove-pin', '', 'flat danger') : '') +
      button(info.kitchen_note ? '替换置顶' : '发送并置顶', 'send-pin', '', 'green', 'pin'),
  );
  function fillPin(t) {
    const input = $('pin');
    const next = [...new Set([input.value.trim(), t].filter(Boolean))].join('；');
    if (next.length > 70) throw Error('合并后超过 70 字，请先缩短当前提醒。');
    input.value = next;
    input.focus();
    input.scrollIntoView({ block: 'center' });
  }
  on('choose-topic', (id) => fillPin(tags[id].tip || tags[id].topic));
  on('reuse-note', (id) => fillPin(A.data.kitchen_notes.find((n) => n.id === +id)?.content || ''));
  async function update(value) {
    if (info.kitchen_note === value) throw Error('这句话已在出餐屏置顶，请修改后再发');
    await A.op('settings', { ver: info.settings_ver, kitchen_note: value });
    close();
    toast(value ? '后厨已同步 · 只置顶最新一条' : '已撤下置顶，历史仍保留');
  }
  on('remove-pin', () => update(''));
  on('send-pin', () => {
    if (!val('pin')) throw Error('请先写一句话或选一个常见问题');
    return update(val('pin'));
  });
});

const destinations = {
  web: ['门店点单', 'store', '扫码选桌，堂食或打包'],
  mt: ['美团模拟店', 'shopping-bag', '购券、看菜品、写评价'],
  elm: ['饿了么模拟店', 'bike', '购券、看菜品、写评价'],
  cashier: ['柜台收银', 'scan-line', '验券和点餐，不能改价或查账'],
  kitchen: ['后厨出餐屏', 'chef-hat', '查看备注、接单和交付'],
  owner: ['店主工作台', 'key-round', '仅供店主的另一台设备使用'],
};
function target(id, network = false, seat = '') {
  if (id === 'owner') return A.url('owner', 'today', { k: A.token }, 'web', network);
  if (id === 'kitchen' || id === 'cashier') return A.url(id, 'queue', { k: A.data.info[id] }, 'web', network);
  return A.url('guest', id === 'web' ? 'welcome' : 'landing', seat ? { seat } : {}, id, network);
}
function entryRow(id) {
  const [label, icon, desc] = destinations[id];
  return `<div class="access-row">
    <span class="task-icon ${id}">${ico(icon, 23)}</span><div class="grow"><strong>${label}</strong><p class="muted">${desc}</p></div>
    ${link('打开', target(id), 'soft', 'arrow-up-right')}${iconBtn('显示' + label + '二维码', 'show-qr', 'qr-code', id)}
    </div>`;
}
function intro() {
  return `<div class="stack">
    ${window.parent === window ? link('双手机与店主同屏', 'try.html#' + A.shop, 'green', 'monitor-smartphone') : ''}
    ${link('模拟工作台 · 四平台', 'try.html?view=platforms#' + A.shop, 'soft', 'store')}
    <div>${['web', 'cashier', 'kitchen'].map(entryRow).join('')}</div>
    ${hint('每部手机共用自己的门店券包。平台买券后，回小程序或到收银台验券。')}
    ${link('第一次用？看一页说明', 'guide.html', 'flat compact', 'arrow-up-right')}
   </div>`;
}
export function openEntrances() {
  sheet(
    '体验各端',
    intro(),
    link('管理入口与桌码', path('owner', A.shop, 'links'), '', 'qr-code', false) +
      button('返回店主端', 'close', '', 'primary'),
  );
}
function linkPage() {
  const shops = Object.keys(localStorage)
    .filter((k) => k.startsWith('taoxianju.v1.owner.'))
    .map((k) => k.split('.').pop())
    .filter((s) => s !== A.shop);
  return `<div class="section-stack"><div class="two-up">
   <section class="panel">${titleRow('各端入口')}${intro()}</section>
   <section class="panel stack">${titleRow('门店桌码', '', '桌号会自动填入堂食单，可打印张贴。')}
     <div class="table-grid">${A.data.info.tables.map((i) => `<button data-do="quick-table" data-id="${i}">${qr(target('web', true, i), 'table-code')}<b>${i} 号桌</b></button>`).join('')}</div>
     <div class="code-row">${numField('新桌号', 'tableCode', '', '1 到 99') + button('新增并生成桌码', 'table-qr', '', 'primary', 'qr-code')}</div>
     ${hint('顾客只扫点单码。收银码能核销，后厨码能出餐，店主码能查账和管理门店，请分别保管。', 'warm', 'shield-check')}
     ${button('查看店主专属入口', 'show-qr', 'owner', 'soft', 'key-round')}
     <h3>本店编号</h3><p>${e(A.shop)} · ${A.data.info.sample ? '含模拟历史' : '空白记录起步'}</p>
     <div class="actions">${button('新建空白营业记录', 'create-clean', '', '', 'plus') + button('新开模拟店', 'create-demo', '', 'flat')}</div>
     ${shops.map((id) => link('返回本机门店 ' + id, path('owner', id, 'today'), 'flat', 'history', false)).join('')}
   </section></div>
   <section class="panel">${titleRow('当班操作记录', '', '显示最近 35 条') + A.data.trail.map((r) => row(e(r.item) + ' · ' + e(r.message), stamp(r.at), 'divider')).join('')}</section></div>`;
}
on('simulate', async () => {
  const newWindow = window.open('about:blank', '_blank');
  try {
    await enterGuest({ experience: true }, A.token);
    const link = A.url('guest', 'orders', { demo: 1 }, 'mt');
    if (newWindow) {
      newWindow.opener = null;
      newWindow.location.replace(link);
    } else location.href = link;
  } catch (err) {
    newWindow?.close();
    throw err;
  }
});
function displayQR(id, seat = '') {
  const address = target(id, true, seat);
  const title = destinations[id][0] + (seat ? ' · ' + seat + ' 桌' : '');
  const privateCode = ['owner', 'kitchen', 'cashier'].includes(id);
  sheet(
    title,
    `<div class="ticket-code print-area"><h2>陶仙居 · ${title}</h2>${qr(address)}
    <p>${privateCode ? '专属入口，请勿公开或贴在餐桌上。' : '扫码打开 · 模拟支付与模拟渠道'}</p>
    <small>${e(address.split('#')[0])}</small></div>
    ${
      !A.data.share && /^(127\.|localhost)/.test(location.hostname)
        ? hint('当前仅本机可访问。连接同一可信 Wi-Fi，双击「手机同网启动.cmd」，再重新打开此码。', 'warm')
        : A.data.share && A.data.share.startsWith('http:')
          ? hint('手机需与本机在同一可信网络。若无法访问，请检查局域网地址或防火墙。')
          : ''
    }`,
    button('复制入口', 'copy-url', '', '', 'copy') +
      (privateCode ? '' : button('打印', 'print-qr', '', '', 'printer')) +
      link('打开', target(id, false, seat), 'primary', 'external-link'),
  );
  on('copy-url', () => copy(address));
}
on('table-qr', async () => {
  const seat = val('tableCode');
  if (!/^[1-9]\d?$/.test(seat)) throw Error('桌号为 1 到 99');
  if (!A.data.info.tables.includes(+seat))
    await A.op('settings', { ver: A.data.info.settings_ver, addTable: +seat });
  displayQR('web', seat);
});
on('show-qr', (id) => displayQR(id));
on('print-qr', () => window.print());
on('create-clean', () =>
  confirmSheet(
    '另开一家空白门店',
    hint('新门店保留示例菜单，没有历史收支、会员和订单。当前门店会保留在本机门店列表内。'),
    '创建并打开',
    async () => {
      const id = await newShop(false);
      location.hash = path('owner', id, 'today');
    },
  ),
);
on('create-demo', () =>
  confirmSheet(
    '新开模拟店',
    hint('当前门店保留，另建一套独立的模拟订单、会员和评价。'),
    '创建并打开',
    async () => {
      const id = await newShop(true);
      location.hash = path('owner', id, 'today');
    },
  ),
);

export function cashier() {
  const orders = A.data.orders;
  return `<div class="register">
    <header class="kitchen-top"><div class="brand"><img src="static/brand.svg" alt=""><div><strong>陶仙居</strong><small>柜台收银 · 模拟</small></div></div>
      <div class="actions"><span class="connection ${A.online ? '' : 'down'}" data-connection>${A.online ? '实时同步' : '重连中'}</span>
      ${button(A.large ? '标准字' : '大字', 'large', '', 'flat', 'a-large-small')}</div></header>
    <main id="main" tabindex="-1" class="section-stack">
      <div class="register-actions">
        <button data-do="cashier">${ico('scan-line', 32)}<strong>收银验券</strong><span>录入原价，只收差额</span></button>
        <button data-do="counter-order">${ico('soup', 32)}<strong>代客点餐</strong><span>收款后交给后厨</span></button>
      </div>
      <section class="panel">${titleRow('本班收款', '', '仅展示今天最近 12 笔柜台单')}
       ${
         orders
           .map(
             (o) => `<button class="list-row" data-do="order" data-id="${o.id}"><div class="grow">
       <strong>${serial(o)} · ${e(o.mode)}</strong> ${o.off ? chip('用券抵 ' + yuan(o.off), 'good') : ''}<p>${stamp(o.created)} · ${o.state === 'refunded' ? '已退款' : o.state === 'done' ? '已完成' : '后厨处理中'}</p></div>
       <strong>${yuan(o.paid)}</strong>${ico('chevron-right')}</button>`,
           )
           .join('') || empty('还没有柜台收款', '收款后在这里核对小票', 'receipt-text')
       }</section>
       ${hint('退餐和退款请找店主。只在核对完金额、券名后确认收款。', '', 'shield-check')}
    </main></div>`;
}
on('quick-table', (id) => displayQR('web', id));
on('catalog', () =>
  confirmSheet(
    '补充菜单示例',
    hint('按菜单识别结果补齐缺少的条目，使用模拟价格和 AI 示意图。不会覆盖已有菜品或恢复已移除菜品。'),
    '确认补充',
    async () => {
      const r = await A.op('catalog');
      close();
      toast('已补充 ' + r.count + ' 道菜');
    },
  ),
);
