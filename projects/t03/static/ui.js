import { paths } from './icons.js';

export const A = {
  data: null,
  page: '',
  role: '',
  shop: '',
  channel: 'web',
  params: {},
  online: false,
  large: false,
};
export const channels = { web: '门店', mt: '美团', elm: '饿了么' };
export const states = {
  new: '待接单',
  cooking: '制作中',
  ready: '待交付',
  done: '已完成',
  refunded: '已退款',
};
export const kinds = { bad: '差评', mid: '中评', good: '好评' };
export const $ = (id) => document.getElementById(id);
export const e = (x) =>
  String(x ?? '').replace(/[&<>“"']/g, (c) => (c === '“' ? c : '&#' + c.charCodeAt(0) + ';'));
export const amount = (n) =>
  (n / 100)
    .toFixed(2)
    .replace(/\.00$/, '')
    .replace(/(\.\d)0$/, '$1');
export const yuan = (n) => (n < 0 ? '−¥' : '¥') + amount(Math.abs(n));
export const cents = (n) =>
  /^\d{1,6}(?:\.\d{1,2})?$/.test(String(n).trim()) ? Math.round(Number(n) * 100) : null;
export const int = (x) => (/^-?\d+$/.test(String(x).trim()) ? Number(x) : null);
export const val = (id) => $(id)?.value.trim() || '';
export const day = () => A.data.at.slice(0, 10);
export const time = (at) => (at ? at.slice(11, 16) : '');
export const stamp = (at) =>
  at ? (at.slice(0, 10) === day() ? '今天' : at.slice(5, 10)) + ' ' + time(at) : '';
export const elapsed = (at) =>
  Math.max(0, Math.floor((Date.now() + (A.offset || 0) - Date.parse(at)) / 60000));
export const since = (at) => {
  const n = elapsed(at);
  return n < 1 ? '刚刚' : n < 60 ? n + ' 分钟前' : n < 1440 ? Math.floor(n / 60) + ' 小时前' : stamp(at);
};
export const serial = (o) => '#' + String(o.serial).padStart(3, '0');
export const find = (list, id) => A.data[list].find((x) => x.id === Number(id));
export const destination = (o) =>
  o.mode === '堂食'
    ? o.seat +
      ' 桌 · ' +
      (o.diners ? o.diners + ' 人' : '堂食') +
      (o.parent_no ? ' · 加菜 #' + o.parent_no : '')
    : o.mode === '外送'
      ? '配送 · ' + o.seat
      : o.mode === '打包'
        ? '打包带走'
        : o.mode;
export const earnsStamp = (i) =>
  i.collectible == null ? ['面食', '米粉'].includes(i.kind || i.category) : !!i.collectible;
export const stampsFor = (items) => items.filter(earnsStamp).reduce((n, i) => n + i.qty, 0);
export function stampText(o) {
  if (o.mode === '当面收款' || o.sample || !o.items?.length) return '';
  if (o.state === 'refunded') return '已退款，不计章';
  const n = stampsFor(o.items);
  return n
    ? o.state === 'done'
      ? o.stamped
        ? '本单已集 ' + n + ' 章'
        : '未集章'
      : '交付后可集 ' + n + ' 章'
    : '本单餐品不参与集章';
}
export const itemsText = (o) => o.items.map((i) => i.name + ' × ' + i.qty).join('、');
export const ticketStatus = (t) =>
  t.refunded ? '已退款' : t.used_by ? '已核销' : t.expires < day() ? '已过期' : '可使用';
export function ico(name, size = 19) {
  if (!paths[name]) console.warn('缺少图标', name);
  return `<svg width="${size}" height="${size}" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${paths[name] || paths.info}</svg>`;
}
export const chip = (label, kind = '') => `<span class="chip ${kind}">${e(label)}</span>`;
export const channel = (key) => chip(channels[key], key);
export const price = (n) => `<span class="price"><small>¥</small>${amount(n)}</span>`;
export function button(label, action, id = '', cls = '', icon = '', disabled = false, extra = '') {
  return `<button type="button" class="btn ${cls}" data-do="${e(action)}" data-id="${e(id)}" ${disabled ? 'disabled' : ''} ${extra}>${icon ? ico(icon) : ''}${e(label)}</button>`;
}
export const iconBtn = (label, action, icon, id = '', cls = '') =>
  button('', action, id, 'square ' + cls, icon, false, `aria-label="${e(label)}" title="${e(label)}"`);
export const link = (label, url, cls = '', icon = '', blank = true) =>
  `<a class="btn ${cls}" href="${e(url)}" ${blank ? 'target="_blank" rel="noopener"' : ''}>${icon ? ico(icon) : ''}${e(label)}</a>`;
export const titleRow = (title, right = '', sub = '') =>
  `<div class="title-row"><div><h2>${e(title)}</h2>${sub ? `<p class="muted">${e(sub)}</p>` : ''}</div>${right}</div>`;
export const row = (title, right, cls = '') =>
  `<div class="row ${cls}"><div>${title}</div><div>${right}</div></div>`;
export const hint = (text, kind = '', icon = 'info') =>
  `<div class="hint ${kind}">${ico(icon, 18)}<span>${e(text)}</span></div>`;
export const empty = (title, detail = '', icon = 'inbox', extra = '') =>
  `<div class="empty">${ico(icon, 34)}<h3>${e(title)}</h3>${detail ? `<p>${e(detail)}</p>` : ''}${extra}</div>`;
const campaignArt = (art, small = false) => {
  if (['front', 'realbowl'].includes(art)) return 'static/thumbs/' + art + '.webp';
  if (art.startsWith('gen-')) return 'api/art/' + art.slice(4) + (small ? '?small=1' : '');
  if (/^(?:idea|note)[1-4]$/.test(art)) return 'static/examples/' + art + (small ? '-sm' : '') + '.webp?v=61';
  if (['shop', 'lift', 'bowl'].includes(art))
    return small ? 'static/thumbs/' + art + '.webp' : 'static/art/' + art + '.jpg';
  return '';
};
const dishFile = (id) => id + '.webp' + (/^2[012]$/.test(id) ? '?v=63' : '');
export const artUrl = (art) =>
  campaignArt(art) ||
  (/^\d\d$/.test(art)
    ? 'static/dishes/' + dishFile(art)
    : art.startsWith('img-')
      ? 'api/photo/' + art
      : 'static/art/' + art + '.svg');
export const previewUrl = (art, cover = false) =>
  campaignArt(art, true) ||
  (/^\d\d$/.test(art) ? 'static/thumbs/' + (cover ? 'cover-' : '') + dishFile(art) : artUrl(art));
export const pic = (dish, cls = 'dish-img') => {
  const cover = cls === 'cover-photo',
    zoom = cls === 'large-dish';
  const src = zoom ? artUrl(dish.art) : previewUrl(dish.art, cover);
  return `<img class="${cls}" alt="${e(dish.name)}" src="${src}" decoding="async" ${cover || zoom ? 'fetchpriority="high"' : 'loading="lazy"'}>`;
};
export function field(label, id, value = '', type = 'text', extra = '', example = '') {
  return `<label class="field" for="${id}"><span>${e(label)}</span><input id="${id}" type="${type}" value="${e(value)}" placeholder="${e(example)}" ${extra}></label>`;
}
export const cashField = (label, id, value = '', example = '') =>
  field(label, id, value, 'text', 'inputmode="decimal" maxlength="10"', example);
export const numField = (label, id, value = '', example = '') =>
  field(label, id, value, 'text', 'inputmode="numeric" maxlength="7"', example);
export const area = (label, id, value = '', length = 200, placeholder = '') =>
  `<label class="field"><span>${e(label)}</span><textarea rows="3" id="${id}" maxlength="${length}" placeholder="${e(placeholder)}">${e(value)}</textarea></label>`;
export const select = (label, id, options, current = '') =>
  `<label class="field"><span>${e(label)}</span><select id="${id}">${Object.entries(options)
    .sort(([a], [b]) => Number(b === '') - Number(a === ''))
    .map(([k, v]) => `<option value="${e(k)}" ${String(current) === k ? 'selected' : ''}>${e(v)}</option>`)
    .join('')}</select></label>`;
export const check = (label, id, checked = false, disabled = false) =>
  `<label class="check"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span>${e(label)}</span></label>`;
export function tabs(options, current, action, cls = '') {
  return `<div class="tabs ${cls}">${Object.entries(options)
    .map(([key, label]) =>
      button(
        label,
        action,
        key,
        String(current) === key ? 'picked' : '',
        '',
        false,
        'aria-pressed="' + (String(current) === key) + '"',
      ),
    )
    .join('')}</div>`;
}

const handlers = new Map();
export function on(action, fn) {
  handlers.set(action, fn);
}
export const sheetOpen = () => $('sheet').open;
// A late receipt must not replace the next form the operator has already started.
// Only the active form is locked while submitting. Urgent links stay usable.
export function lockForm() {
  const form = $('dialogBody');
  if (!sheetOpen() || !form || form.inert) return () => {};
  form.inert = true;
  form.setAttribute('aria-busy', 'true');
  const timer = setTimeout(() => form.classList.add('submitting'), 330);
  return () => {
    clearTimeout(timer);
    form.inert = false;
    form.removeAttribute('aria-busy');
    form.classList.remove('submitting');
  };
}
let cleanup, previousFocus, toastId, loader, guardClose;
export function requestClose() {
  if (guardClose?.() === false) return false;
  close();
  return true;
}
export function sheet(title, content, actions = '', options = {}) {
  if (!sheetOpen()) previousFocus = document.activeElement;
  $('toast').className = '';
  if ($('toast').parentNode !== document.body) document.body.append($('toast'));
  if (cleanup) cleanup();
  cleanup = options.cleanup;
  guardClose = options.beforeClose;
  A.syncSheet = null;
  $('sheet').className = options.wide ? 'wide' : '';
  $('dialogBody').innerHTML =
    `<header><h2 id="sheet-title">${e(title)}</h2>${iconBtn('关闭', 'close', 'x', '', 'flat')}</header>
    <div class="sheet-main">${content}</div>
    <div id="formError" role="alert" hidden></div>${actions ? `<footer>${actions}</footer>` : ''}`;
  if (!sheetOpen()) $('sheet').showModal();
  $('sheet').scrollTop = 0;
  $('dialogBody').scrollTop = 0;
  document.body.classList.add('locked');
  if (options.focus) $(options.focus)?.focus();
}
export function close() {
  cleanup?.();
  cleanup = null;
  guardClose = null;
  A.syncSheet = null;
  $('sheet').close();
  if ($('toast').parentNode !== document.body) document.body.append($('toast'));
  $('dialogBody').replaceChildren();
  $('dialogNews').replaceChildren();
  document.body.classList.remove('locked');
  previousFocus?.focus({ preventScroll: true });
}
export function toast(message, tone = '') {
  clearTimeout(toastId);
  const el = $('toast');
  el.textContent = message;
  el.className = 'show ' + tone;
  if (sheetOpen()) $('sheet').append(el);
  else document.body.append(el);
  toastId = setTimeout(() => (el.className = ''), 3600);
}
export function fail(text) {
  if (sheetOpen() && $('formError')) {
    $('formError').textContent = text;
    $('formError').hidden = false;
    $('formError').scrollIntoView({ block: 'nearest' });
  } else toast(text, 'error');
}
export function confirmSheet(title, body, label, callback, back, kind = 'primary') {
  sheet(
    title,
    body,
    button(back ? '返回修改' : '取消', back ? 'back-step' : 'close') +
      button(label, 'confirm-step', '', kind),
  );
  on('back-step', back || close);
  on('confirm-step', callback);
}
export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const input = document.createElement('textarea');
    input.value = text;
    (sheetOpen() ? $('sheet') : document.body).append(input);
    input.select();
    const ok = document.execCommand('copy');
    input.remove();
    if (!ok) throw Error('请长按文字选择复制');
  }
  toast('已复制');
}
export function qr(text, cls = 'qr') {
  const code = new window.QRCodeTool(0, 0);
  code.addData(text);
  code.make();
  const n = code.getModuleCount();
  let path = '';
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) if (code.isDark(i, j)) path += `M${j + 4} ${i + 4}h1v1h-1z`;
  return `<svg class="${cls}" role="img" aria-label="二维码" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><rect fill="white" width="100%" height="100%"/><path fill="#151919" d="${path}"/></svg>`;
}
export function download(name, data, mime = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function script(file) {
  if (!loader)
    loader = new Promise((ok, no) => {
      const t = document.createElement('script');
      t.src = 'static/' + file;
      t.onload = ok;
      t.onerror = () => {
        loader = null;
        no(Error('扫码程序加载失败，可直接输码'));
      };
      document.head.append(t);
    });
  return loader;
}
export function wire() {
  on('close', requestClose);
  $('dialogBody').addEventListener('input', () => {
    if ($('formError')) $('formError').hidden = true;
  });
  on('goto', (page) => A.nav(page));
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-do]');
    if (!b || b.disabled || b.getAttribute('aria-busy') === 'true') return;
    ev.preventDefault();
    if ($('formError')) $('formError').hidden = true;
    const fn = handlers.get(b.dataset.do);
    if (!fn) {
      console.error('未连接操作', b.dataset.do);
      return;
    }
    b.setAttribute('aria-busy', 'true');
    const stageButton = ['step', 'remedy-step'].includes(b.dataset.do);
    if (stageButton) b.disabled = true;
    try {
      await fn(b.dataset.id, b);
    } catch (err) {
      fail(err.message || '操作未完成，请重试');
    } finally {
      b.removeAttribute('aria-busy');
      if (stageButton) b.disabled = false;
    }
  });
  $('sheet').addEventListener('click', (ev) => {
    if (ev.target !== $('sheet') || $('dialogBody').inert) return;
    const { left, right, top, bottom } = $('sheet').getBoundingClientRect();
    if (ev.clientX < left || ev.clientX > right || ev.clientY < top || ev.clientY > bottom) requestClose();
  });
  $('sheet').addEventListener('cancel', (event) => {
    event.preventDefault();
    if (!$('dialogBody').inert) requestClose();
  });
  $('skip').onclick = (ev) => {
    ev.preventDefault();
    $('main')?.focus();
  };
}
