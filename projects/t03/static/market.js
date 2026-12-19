import { assistantLink } from './assistant.js';
import { A, e, ico, button, hint, pic, previewUrl, stamp, yuan, price, row, empty } from './ui.js';
import { lack } from './cart.js';
const routes = { mt: '美团', elm: '饿了么', xhs: '小红书', dp: '大众点评' };
export const social = () => ['xhs', 'dp'].includes(A.page);
export function platformBar() {
  return `<div class="markets" role="group" aria-label="模拟平台">${Object.entries(routes)
    .map(
      ([id, n]) =>
        `<button data-do="channel" data-id="${id}" class="m-${id}" aria-pressed="${(social() ? A.page : A.channel) === id}">${n}</button>`,
    )
    .join('')}</div>`;
}
const list = () => A.data.feed.filter((r) => r.channel === A.channel);
function score() {
  const r = list();
  return r.length
    ? (r.reduce((s, x) => s + x.stars, 0) / r.length).toFixed(1) + ' 分 · ' + r.length + ' 条评价'
    : '暂无评价';
}
const featured = () =>
  [...A.data.menu].sort(
    (a, b) => Number(lack(a)) - Number(lack(b)) || b.featured - a.featured || b.volume - a.volume,
  );
const outsideRating = () => (A.channel === 'web' ? '武汉过早' : score());
function storeName() {
  return `<div class="shop-name"><img src="static/brand.svg" alt=""><div><h2>陶仙居</h2><b>★ ${outsideRating()}</b><small>武汉 · 06:00–13:00　到店使用</small></div></div>`;
}
export function shopHead() {
  const outside = A.channel !== 'web';
  const sections = outside
    ? { landing: '团购券', ratings: '评价', dishes: '菜品', wallet: '券包' }
    : { menu: '点菜', combos: '套餐', business: '商家' };
  return `<div class="shop-head">${storeName()}${A.data.info.notice ? '<p>' + e(A.data.info.notice) + '</p>' : ''}</div><div class="shop-tabs">${Object.entries(
    sections,
  )
    .map(
      ([id, n]) =>
        `<button data-do="${id === 'wallet' ? 'wallet' : 'goto'}" data-id="${id}" aria-pressed="${A.page === id || (id === 'landing' && A.page === 'offers')}">${n}</button>`,
    )
    .join('')}</div>`;
}
export function dishes() {
  return `<section class="shop-detail">${featured()
    .map(
      (d) =>
        `<button class="catalog-line" data-do="zoom-dish" data-id="${d.id}">${pic(d)}<span><strong>${e(d.name)}</strong><small>${e(d.category)} · 月售 ${d.volume} · ${lack(d) ? '已售罄' : '店内供应'}</small></span>${price(d.price)}</button>`,
    )
    .join('')}<p class="fine">到店请用小程序点单</p></section>`;
}
const sets = [
  ['招牌过早', '02', '18'],
  ['热干面配蛋酒', '14', '16'],
  ['两人分享', '02', '07', '01'],
  ['蒸笼小点', '03', '19'],
];
export function storePage() {
  let body;
  if (A.page === 'ratings')
    body = `${row('<b>' + score() + '</b>', A.data.info.sample ? button('写模拟评价', 'fake-review', '', 'soft compact') : '')}
 ${list()
   .map(
     (r) =>
       `<div class="opinion"><b>${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</b> <small>${stamp(r.created)}</small><p>${e(r.text)}</p>${r.reply ? '<p class="merchant-reply">店主回复　' + e(r.reply) + '</p>' : '<small>等待店主回复</small>'}${r.mine ? button('删除我的评价', 'remove-review', r.id, 'flat compact danger') : ''}</div>`,
   )
   .join('')}`;
  else if (A.page === 'combos')
    body = `${assistantLink(true)}<small>按单品价合计。结算时可换粉、备注口味。</small>${sets
      .map(([name, ...ids]) => {
        const parts = ids.map((k) => A.data.menu.find((d) => d.sku === k));
        if (parts.some((d) => !d)) return '';
        const unavailable = parts.some(lack);
        return `<article class="bundle"><h3>${name}</h3><div class="trays">${parts.map((d) => '<div><button data-do="zoom-dish" data-id="' + d.id + '">' + pic(d) + '</button><strong>' + e(d.name) + '</strong>' + yuan(d.price) + '</div>').join('')}</div>
 ${row(price(parts.reduce((s, d) => s + d.price, 0)), button(unavailable ? '暂时售罄' : '选套餐', 'pick-meal', JSON.stringify(parts.map(({ id, ver }) => ({ id, ver, qty: 1 }))), 'buy', '', unavailable))}</article>`;
      })
      .join('')}`;
  else
    body = `<h3>陶仙居 · 武汉</h3><p>营业时间　早上 06:00 至中午 13:00</p><p>${e(A.data.info.notice)}</p>${hint('有忌口请在下单时备注。')}${button('查看券包', 'wallet', '', 'soft')}`;
  return shopHead() + '<section class="shop-detail">' + body + '</section>';
}
export function community() {
  const x = A.page === 'xhs',
    posts = A.data.posts.filter((p) => p.platform === routes[A.page]);
  return `<section class="community ${x ? 'redbook' : 'dianping'}"><div class="profile">
 <div class="shop-name"><img src="static/brand.svg" alt=""><div class="grow"><h2>陶仙居 <em>商家号</em></h2><small>武汉　·　${x ? '小红书号 TXJ_WH' : '大众点评 · 早餐小吃'}</small></div></div>
 <p>早上六点到中午一点，来过早。<br>鱼籽炸酱面 / 烧梅 / 热干面</p>
 <div class="profile-meta"><b>${posts.length}</b> ${x ? '笔记' : '商家动态'}　<b>${posts.reduce((s, p) => s + p.likes, 0)}</b> 获赞　<b>${posts.reduce((s, p) => s + p.reads, 0)}</b> 阅读</div></div>
 <div class="stories">${
   posts
     .map(
       (
         p,
       ) => `<article><button class="open-post" data-do="read-story" data-id="${p.id}"><img loading="lazy" class="${p.dish ? '' : 'campaign-cover'}" src="${previewUrl(p.art, true)}"  style="filter:brightness(${Number(p.brightness)}%)" alt="${e(p.name)}"><div><strong>${e(p.title)}</strong>${x ? '' : '<p>' + e(p.body) + '</p>'}<small>${stamp(p.created)} · ${p.reads} 阅读</small></div></button>
 <div class="byline"><span><img src="static/brand.svg" alt="">陶仙居</span><button aria-label="${p.liked ? '取消赞' : '点赞'}" aria-pressed="${!!p.liked}" data-do="like-story" data-id="${p.id}">${ico('heart', 17)} ${p.likes}</button></div></article>`,
     )
     .join('') || empty('还没有图文', '店主发布后在这里展示')
 }</div></section>`;
}
