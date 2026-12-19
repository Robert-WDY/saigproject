import {
  A,
  $,
  e,
  ico,
  channels,
  button,
  link,
  wire,
  on,
  sheetOpen,
  close,
  requestClose,
  toast,
  serial,
  yuan,
  elapsed,
  since,
} from './ui.js';
import { route, newShop, path } from './net.js';
import { owner, kitchen, cashier, openEntrances, showMore } from './owner.js';
import { guest, resetBrowse } from './guest.js';
import { syncTable } from './cart.js';
import { openReview } from './reviews.js';
import { orderSheet, remedyState } from './orders.js';
import './deals.js';
import './accounts.js';
import './book.js';
import './media.js';

let audio,
  notifyOn = false,
  lastBell = 0,
  pageMoving = false;
const paired = window.parent !== window && location.pathname.endsWith('/panel.html');
document.body.classList.toggle('paired', paired);
const sub = () =>
  A.role === 'guest'
    ? channels[A.channel] + ' · 顾客'
    : A.role === 'owner'
      ? '店主工作台'
      : A.role === 'cashier'
        ? '柜台收银'
        : '后厨出餐';
function urgent() {
  if (A.role !== 'owner') return [];
  return A.data.reviews
    .filter((r) => r.kind === 'bad' && !r.reply)
    .sort(
      (a, b) =>
        a.sample - b.sample ||
        b.risk - a.risk ||
        Number(!!a.seen) - Number(!!b.seen) ||
        b.created.localeCompare(a.created),
    );
}
function sound() {
  if (!audio || !notifyOn) return;
  if (audio.state === 'suspended') audio.resume().catch(() => {});
  for (const [idx, hz] of [784, 1046].entries()) {
    const tone = audio.createOscillator(),
      g = audio.createGain();
    tone.type = 'sine';
    tone.frequency.value = hz;
    const t = audio.currentTime + idx * 0.16;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    tone.connect(g);
    g.connect(audio.destination);
    tone.start(t);
    tone.stop(t + 0.34);
  }
}
function notify(msg, kind, id) {
  $('live').textContent = msg;
  $('toast').className = '';
  sound();
  const actionLink = A.url(
    A.role,
    kind === 'review' ? 'reviews' : 'orders',
    {
      focus: id,
      ...(A.params.demo ? { demo: 1 } : {}),
      ...(A.params.phone ? { phone: A.params.phone } : {}),
      ...(A.params.seat ? { seat: A.params.seat } : {}),
    },
    A.role === 'guest' && kind === 'order' ? 'web' : A.channel,
  );
  if (notifyOn && 'Notification' in window && Notification.permission === 'granted' && document.hidden) {
    try {
      const alert = new Notification('陶仙居 · ' + msg, { icon: 'static/brand.svg', tag: kind + id });
      alert.onclick = () => {
        window.focus();
        if (sheetOpen()) window.open(actionLink, '_blank', 'noopener');
        else kind === 'review' ? openReview(id) : orderSheet(id);
        alert.close();
      };
    } catch {
      /* Android may only support service-worker notifications. The in-app banner stays visible. */
    }
  }
  if (sheetOpen()) {
    const alert = $('dialogNews');
    if (kind !== 'review' && alert.querySelector('.live-alert') && alert.dataset.review) return;
    if ($('orderDetail')?.dataset.id === String(id) && kind === 'order') {
      alert.replaceChildren();
      return;
    }
    alert.dataset.review = kind === 'review' ? String(id) : '';
    $('dialogNews').innerHTML =
      `<div class="live-alert">${ico('bell-ring', 17)}<span class="grow">${e(msg)}</span>${link(kind === 'review' ? '新窗口回复' : '打开订单', actionLink, 'compact alert-action', 'arrow-up-right')}</div>`;
  } else toast(msg, 'notice');
}
function compare(prior) {
  if (!prior) return;
  const { orders, reviews = [], messages = [] } = A.data;
  const old = (arr, id) => arr.find((x) => x.id === id);
  if (A.role === 'owner') {
    const bad = urgent().find((r) => !old(prior.reviews, r.id) || old(prior.reviews, r.id).kind !== 'bad');
    if (bad) {
      lastBell = Date.now();
      notify(
        channels[bad.channel] +
          '有新差评 · ' +
          bad.topic +
          (A.data.info.relay && A.data.info.alerts.includes('QQ')
            ? ' · 正在通知 QQ'
            : A.data.info.alerts
              ? A.data.info.qq_bound && A.data.info.alerts.includes('QQ')
                ? ' · QQ 离线待发'
                : ' · 仅网页提醒'
              : ''),
        'review',
        bad.id,
      );
      return;
    }
    const help = orders.find((o) => o.problem && !o.handled && !old(prior.orders, o.id)?.problem);
    if (help) {
      notify(serial(help) + ' 顾客需要帮助', 'order', help.id);
      return;
    }
  }
  const after = orders.find((o) => o.remedy && o.remedy.state !== old(prior.orders, o.id)?.remedy?.state);
  if (
    after &&
    (A.role === 'guest' ||
      after.remedy.state === 'new' ||
      (A.role === 'owner' && after.remedy.state === 'done'))
  ) {
    notify(
      serial(after) + ' ' + after.remedy.kind + ' · ' + remedyState[after.remedy.state],
      'order',
      after.id,
    );
    return;
  }
  if (A.role !== 'guest') {
    const amended = orders.find(
      (o) =>
        ['new', 'cooking', 'ready'].includes(o.state) &&
        old(prior.orders, o.id) &&
        o.prep_ver !== old(prior.orders, o.id).prep_ver,
    );
    if (amended) {
      const priorOrder = old(prior.orders, amended.id);
      const removed = priorOrder.items
        .map((i) => {
          const left = amended.items.find((t) => t.id === i.id && t.name === i.name);
          const count = i.qty - (left?.qty || 0);
          return count > 0 ? i.name + ' × ' + count : '';
        })
        .filter(Boolean);
      notify(
        serial(amended) +
          (removed.length
            ? ' 停做 ' + removed.join('、') + '，请核对新餐单'
            : ' 用餐信息已改，请核对位置和备注'),
        'order',
        amended.id,
      );
      return;
    }
    if (A.role === 'kitchen') {
      const cancelled = prior.orders.find(
        (o) => ['new', 'cooking', 'ready'].includes(o.state) && !old(orders, o.id),
      );
      if (cancelled) {
        toast(serial(cancelled) + ' 已退单，请停止制作和上菜', 'notice');
        return;
      }
    }
    const incoming = orders.find((o) => o.state === 'new' && !old(prior.orders, o.id));
    if (incoming) notify(channels[incoming.channel] + ' 新单 ' + serial(incoming), 'order', incoming.id);
  } else {
    const rewards = A.data.tickets.filter(
      (t) => t.source === '集章奖励' && !t.refunded && !old(prior.tickets, t.id),
    );
    if (rewards.length) {
      toast('集章成功，' + rewards.length + ' 张 ' + yuan(rewards[0].face) + ' 现金券已放入券包', 'notice');
      return;
    }
    const reply = reviews.find((r) => r.reply && old(prior.reviews, r.id)?.reply !== r.reply);
    const changed = orders.find((o) => old(prior.orders, o.id) && old(prior.orders, o.id).state !== o.state);
    const adjusted = orders.find((o) => o.changes?.length > old(prior.orders, o.id)?.changes?.length);
    const handled = orders.find((o) => o.handled && old(prior.orders, o.id)?.handled !== o.handled);
    if (reply && reply.channel === A.channel && A.channel !== 'web')
      toast('店主已回复你的评价，打开本平台评价查看', 'notice');
    else if (changed)
      notify(
        serial(changed) +
          ' ' +
          ({
            cooking: '店家已接单',
            ready: changed.mode === '外送' ? '正在配送' : '请取餐',
            done: '已交付',
            refunded: '已退餐款 ' + yuan(changed.paid) + (changed.ticket ? '，原券已返还' : ''),
          }[changed.state] || '订单有更新'),
        'order',
        changed.id,
      );
    else if (adjusted) {
      const c = adjusted.changes.at(-1);
      notify(
        serial(adjusted) +
          (c.kind === '换菜'
            ? ' 已换成' + c.replacement + '，实付不变'
            : ' 已退菜 · 退餐款 ' +
              yuan(c.cash) +
              (c.release ? '，原券已返还' : c.ticket ? '，原券继续抵扣' : '')),
        'order',
        adjusted.id,
      );
    } else if (handled) notify('店主处理了你的反馈', 'order', handled.id);
    else if (messages.length > prior.messages.length)
      toast(
        '陶仙居通知 · ' + messages[0].content.slice(0, 36) + (messages[0].content.length > 36 ? '…' : ''),
        'notice',
      );
    else if (A.data.tickets.some((t) => t.used_by && !old(prior.tickets, t.id)?.used_by))
      toast('你的券已核销，可在订单中查看');
    else if (A.data.tickets.length > prior.tickets.length) toast('券已放入你的券包');
  }
}
function alertBar() {
  const list = urgent();
  const waiting = A.data.orders.filter((o) => o.problem && !o.handled);
  if (!list.length && !waiting.length) return '';
  const r = list[0],
    help = waiting[0];
  const label = r ? (r.risk ? '优先处理' : '差评待回复') : '顾客求助';
  const title = r
    ? (r.sample ? '示例 · ' : '') + channels[r.channel] + ' · ' + r.topic + ' · ' + since(r.created)
    : serial(help) + ' · ' + help.problem;
  return `<div class="urgent" role="status"><div class="bell-dot">${ico('bell-ring', 22)}</div>
    <div class="alert-text"><strong>${list.length || waiting.length} 条${label}</strong><span>${e(title)}</span></div>
    ${waiting.length && r ? button('求助 ' + waiting.length, 'order', help.id, 'compact flat desktop-only') : ''}
    ${button(r ? '去回复' : '去处理', r ? 'review' : 'order', r ? r.id : help.id, 'compact alert-button', 'arrow-right')}</div>`;
}
function render() {
  if (!A.data) return;
  const body = document.body;
  body.dataset.role = A.role;
  body.dataset.channel = A.channel;
  body.classList.toggle('large', A.large);
  const current = document.activeElement,
    id = current?.id;
  const typed =
    id && current.matches('input,textarea') && !sheetOpen()
      ? { text: current.value, start: current.selectionStart, end: current.selectionEnd }
      : null;
  const pos = [...document.querySelectorAll('#layout [data-scroll]')].map((el) => [
    el.dataset.scroll,
    el.scrollLeft,
  ]);
  const scrollY = window.scrollY;
  $('layout').innerHTML = { owner, guest, kitchen, cashier }[A.role]();
  if ($('attention')) $('attention').innerHTML = alertBar();
  if (A.role === 'guest') {
    syncTable();
  }
  if (!pageMoving) {
    for (const [k, v] of pos) {
      const el = document.querySelector('[data-scroll="' + k + '"]');
      if (el) el.scrollLeft = v;
    }
    if (typed && $(id)) {
      $(id).value = typed.text;
      $(id).focus({ preventScroll: true });
      try {
        $(id).setSelectionRange(typed.start, typed.end);
      } catch {}
      $(id).dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (!sheetOpen()) window.scrollTo(0, scrollY);
  }
  const count = urgent().length;
  document.title = (count ? '(' + count + ' 条差评) ' : '') + '陶仙居 · ' + sub();
}
function update(prior) {
  if (!prior) {
    lastBell = Date.now();
    notifyOn = false;
  }
  const news = $('dialogNews');
  if (news.dataset.review && !urgent().some((r) => String(r.id) === news.dataset.review)) {
    news.replaceChildren();
    news.dataset.review = '';
  }
  compare(prior);
  render();
  if (paired && A.role === 'owner') {
    const waiting = A.data.orders.filter((o) => o.state === 'new' || o.remedy?.state === 'new').length;
    const hasNew =
      prior && urgent().some((r) => !prior.reviews.some((x) => x.id === r.id && x.kind === 'bad'));
    const problem =
      prior &&
      A.data.orders.some((o) => o.problem && !o.handled && !prior.orders.find((x) => o.id === x.id)?.problem);
    window.parent.postMessage(
      {
        type: 't03:queue',
        kitchen: A.data.info.kitchen,
        cashier: A.data.info.cashier,
        waiting,
        complaints: urgent().length,
        alert: hasNew ? '收到新差评，点「店主」核对原单' : problem ? '顾客求助，请店主查看' : '',
      },
      location.origin,
    );
  }
  if (prior && sheetOpen()) A.syncSheet?.(prior);
}
A.render = render;
A.update = update;
A.ringing = () => notifyOn;
A.tick = () => {
  const pending = urgent();
  for (const el of document.querySelectorAll('[data-since]')) el.textContent = since(el.dataset.since);
  if ($('attention')) $('attention').innerHTML = alertBar();
  const overlooked = pending.find((r) => elapsed(r.created) >= 5);
  if (overlooked && Date.now() - lastBell >= 120000) {
    lastBell = Date.now();
    if (notifyOn) notify('差评还在等待回复 · ' + overlooked.topic, 'review', overlooked.id);
  }
};
on('notify', async () => {
  if ($('inbox-items')) close();
  if (notifyOn) {
    notifyOn = false;
    render();
    toast('已关闭提示音，保留页内提醒');
    return;
  }
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (Audio) {
    try {
      audio = audio || new Audio();
      await audio.resume();
    } catch {
      audio = null;
    }
  }
  const canNotify = 'Notification' in window && window.isSecureContext;
  notifyOn = !!audio;
  sound();
  render();
  if (canNotify && Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch {
      /* Keep in-page notices. */
    }
  }
  const desktop = canNotify && Notification.permission === 'granted';
  if (!audio && desktop) {
    notifyOn = true;
    render();
  }
  toast(
    audio
      ? desktop
        ? '声音已开启，后台标签页可发桌面通知'
        : '已开启提示音，请保持页面打开'
      : desktop
        ? '已开启桌面通知。此浏览器暂不支持铃声。'
        : '此浏览器无法开启铃声或桌面通知。页内提醒仍然有效。',
  );
});
on('large', () => {
  A.large = !A.large;
  localStorage.setItem('t03.large', A.large ? '1' : '0');
  render();
});
on('entrances', openEntrances);
on('more', showMore);
on('reload', () => location.reload());
on('new-sample', async () => {
  const shop = await newShop(true);
  location.hash = path('owner', shop, 'today');
});
on('new-clean', async () => {
  const shop = await newShop(false);
  location.hash = path('owner', shop, 'today');
});
async function start(event) {
  if (event?.type === 'hashchange' && sheetOpen() && !requestClose()) {
    history.replaceState(null, '', event.oldURL);
    return;
  }
  if (sheetOpen()) close();
  A.syncSheet = null;
  pageMoving = true;
  try {
    A.large = localStorage.getItem('t03.large') === '1';
    resetBrowse();
    await route();
    if (A.params.focus) {
      const id = Number(A.params.focus);
      delete A.params.focus;
      history.replaceState(null, '', path(A.role, A.shop, A.page, A.params, A.channel));
      if (A.page === 'reviews' && A.role === 'owner') openReview(id);
      else if (A.page === 'orders') orderSheet(id);
      else if (A.page === 'menu' && A.role === 'guest')
        document.querySelector('.dish-thumb[data-id="' + id + '"]')?.click();
    }
    window.scrollTo(0, 0);
  } catch (err) {
    $('layout').innerHTML =
      `<div class="loading"><img src="static/brand.svg" alt=""><h1>未能打开门店</h1><p>${e(err.message)}</p>
      <div class="actions">${button('重新连接', 'reload', '', 'primary', 'refresh-cw')}${button('新开模拟店', 'new-sample')}</div></div>`;
    console.warn(err);
  } finally {
    pageMoving = false;
  }
}
history.scrollRestoration = 'manual';
wire();
window.addEventListener('hashchange', start);
start();
