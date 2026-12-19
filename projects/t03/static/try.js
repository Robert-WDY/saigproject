import { A, $ } from './ui.js';
import { newShop, rootKey, storeKey, path } from './net.js';

const titles = {
  guest: '本机顾客',
  second: '顾客手机二',
  owner: '店主工作台',
  cashier: '收银验券',
  kitchen: '后厨出餐',
};
const sideFor = (key) => (key === 'guest' ? 'customer' : key === 'second' ? 'second' : 'counter');
const frames = new Map(),
  small = matchMedia('(max-width: 735px)'),
  medium = matchMedia('(max-width: 1120px)');
const external = new URLSearchParams(location.search).get('view') === 'platforms';
let staff = 'owner',
  showing = 'customer',
  info,
  noticeTimer;
function updateTabs() {
  document.body.dataset.mobile = showing;
  for (const b of document.querySelectorAll('[data-side]')) {
    const id = b.dataset.side,
      g = sideFor(id);
    const visible = small.matches
      ? g === showing
      : medium.matches
        ? (g === 'counter') === (showing === 'counter')
        : true;
    b.setAttribute('aria-pressed', visible && (g !== 'counter' || staff === id));
  }
  for (const [id, frame] of frames) frame.hidden = sideFor(id) === 'counter' && id !== staff;
}
function setCount(id, count) {
  $(id).textContent = count > 99 ? '99+' : String(count);
  $(id).hidden = !count;
}
function status(text) {
  clearTimeout(noticeTimer);
  $('status').textContent = text;
  noticeTimer = setTimeout(() => ($('status').textContent = ''), 12000);
}
function mount(key) {
  if (frames.has(key)) return;
  const panel = document.createElement('iframe');
  panel.title = titles[key];
  panel.name = 't03-' + key;
  panel.allow = "camera 'self'; microphone 'self'; clipboard-write 'self'";
  let url;
  if (sideFor(key) !== 'counter')
    url = path(
      'guest',
      A.shop,
      external ? 'landing' : 'home',
      { phone: key === 'second' ? '2' : '1' },
      external ? 'mt' : 'web',
    );
  if (key === 'owner') url = path('owner', A.shop, 'today');
  if (key === 'cashier' || key === 'kitchen') {
    // Only the operator, after authentication, can initialise these staff panels.
    localStorage.setItem(storeKey(key, A.shop), info[key]);
    url = path(key, A.shop, 'queue');
  }
  panel.src = 'panel.html' + url;
  $(sideFor(key)).append(panel);
  frames.set(key, panel);
}
async function select(key) {
  if (sideFor(key) === 'counter') {
    if (key !== 'owner' && !info) {
      const res = await fetch('api/' + A.shop + '/owner/state', {
        headers: { Authorization: 'Bearer ' + localStorage.getItem(storeKey('owner', A.shop)) },
      });
      if (!res.ok) throw Error('请重新打开店主端');
      info = (await res.json()).info;
    }
    staff = key;
  }
  mount(key);
  showing = sideFor(key);
  updateTabs();
}
async function init() {
  window.bootProfiles = new Map();
  let id = location.hash.slice(1) || localStorage.getItem(rootKey);
  const invite = /^([\w-]{12})\?k=([\w-]{20,100})$/.exec(id || '');
  if (invite) {
    id = invite[1];
    localStorage.setItem(storeKey('owner', id), invite[2]);
    history.replaceState(null, '', location.pathname + location.search + '#' + id);
  }
  if (!/^[\w-]{12}$/.test(id || '') || !localStorage.getItem(storeKey('owner', id))) {
    id = await newShop(true, true);
  }
  A.shop = id;
  document.querySelector('nav a').href = 'try.html?view=platforms#' + id;
  document.querySelector('.solo').href = './' + path('owner', id, 'today');
  for (const button of document.querySelectorAll('[data-side]')) {
    button.onclick = async () => {
      button.disabled = true;
      try {
        await select(button.dataset.side);
      } catch (err) {
        status(err.message);
        $('tip').textContent = err.message;
      } finally {
        button.disabled = false;
      }
    };
  }
  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || event.source !== frames.get('owner')?.contentWindow) return;
    const data = event.data;
    if (data?.type !== 't03:queue') return;
    if (data.kitchen && data.cashier) info = { kitchen: data.kitchen, cashier: data.cashier };
    setCount('complaints', data.complaints);
    setCount('waiting', data.waiting);
    if (data.alert) status(data.alert);
  });
  mount('owner');
  mount('second');
  await select('guest');
  $('loading').hidden = true;
  medium.addEventListener('change', updateTabs);
  small.addEventListener('change', updateTabs);
}
init().catch((err) => {
  $('loading').textContent = err.message + ' ';
  const a = document.createElement('a');
  a.href = './';
  a.textContent = '返回店主页';
  $('loading').append(a);
});
