import { A, toast, lockForm } from './ui.js';

const readOnly = new Set([
  'assistant',
  'savings',
  'quote',
  'return-quote',
  'verify',
  'plan-ledger',
  'model',
  'poster',
  'direction',
]);
// Insert-only previews let a fresh complaint or ticket reach an authenticated
// operator in one trip. They never advance the accepted full-state revision.
const arrivals = new Map();
const randomId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
let pending = null,
  ws,
  retry,
  ticker,
  delay = 400,
  foreground,
  updating = 0;
let busy = false,
  refreshAfter = false,
  epoch = 0,
  stale = false;
export const storeKey = (role, shop, param = {}) =>
  'taoxianju.v1.' +
  role +
  '.' +
  shop +
  (role === 'guest' && param.demo === '1'
    ? '.demo'
    : role === 'guest' && param.phone === '2'
      ? '.phone2'
      : '');
export const rootKey = 'taoxianju.v1.current';
export const rootUrl = () => location.origin + location.pathname.replace(/panel\.html$/, '');
export const path = (role, id, page, params = {}, channel = 'web') =>
  '#' +
  [role, id, role === 'guest' ? channel : '', page].filter(Boolean).join('/') +
  (Object.keys(params).length ? '?' + new URLSearchParams(params) : '');
export function url(role, page, params = {}, channel = 'web', publicLink = false) {
  return ((publicLink && A.data?.share) || rootUrl()) + path(role, A.shop, page, params, channel);
}
export function nav(page, params = {}, channel = A.channel) {
  if (A.role === 'guest') {
    for (const key of ['demo', 'phone', 'seat']) if (A.params[key]) params[key] = A.params[key];
  }
  const dest = path(A.role, A.shop, page, params, channel);
  if (location.hash === dest) {
    A.render();
    window.scrollTo(0, 0);
  } else location.hash = dest;
}
async function request(uri, p, token = '', key = '', binary = false) {
  const controller = new AbortController(),
    timer = setTimeout(
      () => controller.abort(),
      uri.endsWith('/poster')
        ? 230000
        : binary || uri.endsWith('/direction') || uri.endsWith('/model') || uri.endsWith('/assistant')
          ? 48000
          : 15000,
    );
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (key) {
    headers['X-Request-ID'] = key;
    headers['X-Return-State'] = '1';
  }
  if (p) headers['Content-Type'] = binary ? 'application/octet-stream' : 'application/json';
  try {
    const r = await fetch(uri, {
      method: p ? 'POST' : 'GET',
      signal: controller.signal,
      headers,
      body: p ? (binary ? p : JSON.stringify(p)) : undefined,
      cache: 'no-store',
    });
    if (!r.headers.get('content-type')?.includes('application/json'))
      throw Error('门店服务暂时不可用，请稍后重试');
    const obj = await r.json();
    if (!r.ok)
      throw Object.assign(
        new Error(
          obj.error ||
            (binary
              ? r.status === 429
                ? '识别正在使用中，请稍后重试'
                : '语音识别失败，请重新录制或输入文字'
              : '操作未完成'),
        ),
        { status: r.status },
      );
    if (binary && !obj.text) throw Error('没听清，请重新录制或直接输入文字');
    return obj;
  } catch (err) {
    if (err.name === 'AbortError' || err instanceof TypeError) throw Error('连接中断，请核对状态后重试');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
export async function newShop(sample, dual = false) {
  const a = await request('api/create', { sample, dual });
  if (dual && a.phones) {
    for (const [i, u] of a.phones.entries()) {
      const k = storeKey('guest', a.shop, { phone: String(i + 1) });
      localStorage.setItem(k, u.token);
      window.bootProfiles.set(k, u);
    }
  }
  localStorage.setItem(storeKey('owner', a.shop), a.token);
  localStorage.setItem(rootKey, a.shop);
  return a.shop;
}
const otherKey = (shop) => 'taoxianju.v1.switch.' + shop;
export function savedGuests() {
  try {
    const accounts = JSON.parse(localStorage.getItem(otherKey(A.shop)) || '[]');
    return Array.isArray(accounts)
      ? accounts.filter(
          (g) => typeof g?.token === 'string' && g.token !== A.token && Number.isSafeInteger(g.id),
        )
      : [];
  } catch {
    return [];
  }
}
function rememberCurrent(nextToken) {
  const { user, orders, tickets } = A.data;
  if (user.sample || A.token === nextToken) return;
  const list = savedGuests().filter((g) => g.token !== nextToken);
  if (user.joined || orders.length || tickets.length) {
    list.unshift({ id: user.id, name: user.name, token: A.token });
  }
  localStorage.setItem(otherKey(A.shop), JSON.stringify(list));
}
export async function restoreGuest(id) {
  const previous = savedGuests().find((g) => g.id === Number(id));
  if (!previous) throw Error('账号已切换，请重新打开');
  const data = await request('api/' + A.shop + '/guest/state', null, previous.token);
  if (data.user.id !== previous.id || data.info.id !== A.shop) throw Error('请核对账号后重试');
  rememberCurrent(previous.token);
  localStorage.setItem(storeKey('guest', A.shop), previous.token);
  location.reload();
}
let firstState;
export async function enterGuest(data, owner = '') {
  const shop = A.shop;
  const key = storeKey('guest', shop, data.experience ? { demo: '1' } : A.params || {});
  const login = async () => {
    if (!data.experience && !data.code && localStorage.getItem(key)) return localStorage.getItem(key);
    const u = await request('api/' + shop + '/enter', { ...data, snapshot: true }, owner);
    if (!data.experience && !data.code && localStorage.getItem(key)) return localStorage.getItem(key);
    if (data.code && A.role === 'guest' && A.data?.user && !A.params.demo) rememberCurrent(u.token);
    firstState = u;
    localStorage.setItem(key, u.token);
    return u.token;
  };
  return navigator.locks ? navigator.locks.request(key, login) : login();
}
window.addEventListener('storage', (ev) => {
  if (
    A.token &&
    A.role === 'guest' &&
    ev.key === storeKey('guest', A.shop, A.params) &&
    ev.newValue !== A.token
  )
    location.reload();
});
function endpoint(action) {
  return 'api/' + A.shop + '/' + A.role + '/' + action;
}
function status(live) {
  A.online = live;
  for (const el of document.querySelectorAll('[data-connection]')) {
    el.classList.toggle('down', !live);
    el.textContent = live ? '实时同步' : '重连中';
  }
}
async function read(gen, initial = false) {
  const order = ++updating;
  const data = await request(endpoint('state'), null, A.token);
  if (gen !== epoch || order !== updating) return;
  accept(data, initial);
}
function preview(rev, row) {
  if (!row || !A.data || rev <= A.data.info.rev || arrivals.has(rev)) return;
  const field =
    A.role === 'owner' && row.kind === 'bad'
      ? 'reviews'
      : A.role === 'kitchen' && row.state === 'new'
        ? 'orders'
        : null;
  if (!field || A.data[field].some((x) => x.id === row.id)) return;
  const prior = A.data;
  arrivals.set(rev, { field, row });
  A.data = { ...prior, [field]: [row, ...prior[field]] };
  A.update(prior);
}
function accept(data, initial = false) {
  if (!initial && A.data && data.info.rev < A.data.info.rev) return;
  const prior = initial ? null : A.data;
  A.offset = Date.parse(data.at) - Date.now();
  stale = false;
  if (ws?.readyState === WebSocket.OPEN) status(true);
  // A delayed websocket and the POST response can both report this revision.
  // Keep the current controls, keyboard focus and printable QR if nothing changed.
  if (
    prior &&
    data.info.rev === prior.info.rev &&
    data.at.slice(0, 10) === prior.at.slice(0, 10) &&
    data.info.relay === prior.info.relay &&
    data.info.qq_bound === prior.info.qq_bound &&
    String(data.info.qq_sent) === String(prior.info.qq_sent) &&
    data.share === prior.share &&
    data.voice === prior.voice
  )
    return;
  // A read started before the latest event may finish after it. Keep its
  // preview until an authoritative revision contains the insert or a later edit.
  for (const [rev, { field, row }] of arrivals) {
    if (data.info.rev >= rev) arrivals.delete(rev);
    else if (!data[field].some((x) => x.id === row.id)) data[field].unshift(row);
  }
  A.data = data;
  A.update(prior);
}
async function refresh() {
  if (!A.token) return;
  if (busy) {
    refreshAfter = true;
    return;
  }
  const gen = epoch;
  if (pending) {
    refreshAfter = true;
    return pending;
  }
  pending = read(gen)
    .catch(() => {
      stale = true;
      status(false);
    })
    .finally(() => {
      if (gen !== epoch) return;
      pending = null;
      if (refreshAfter) {
        refreshAfter = false;
        refresh();
      }
    });
  return pending;
}
let socialUpdates = Promise.resolve();
export async function operate(action, p = {}, raw = false) {
  if (action === 'engage') {
    const gen = epoch,
      tok = A.token,
      uri = endpoint(action);
    const job = socialUpdates.then(async () => {
      if (epoch !== gen) return;
      const res = await request(uri, p, tok, randomId());
      if (epoch === gen && res.snapshot) accept(res.snapshot);
    });
    socialUpdates = job.catch(() => {});
    return job;
  }
  const querying = readOnly.has(action) || raw;
  if (querying) {
    const unlock =
      raw ||
      action === 'assistant' ||
      action === 'savings' ||
      action === 'model' ||
      action === 'poster' ||
      action === 'direction'
        ? () => {}
        : lockForm();
    try {
      return await request(
        raw && A.data.sharedVoice ? 'transcribe' : endpoint(action),
        p,
        raw && A.data.sharedVoice ? '' : A.token,
        '',
        raw,
      );
    } finally {
      unlock();
    }
  }
  if (busy) throw Error('正在处理上一笔，请稍候');
  busy = true;
  const gen = epoch;
  const signature = action + JSON.stringify(p);
  // A lost HTTP acknowledgement is retried with the same action ID, including a manual retry.
  const previous = A.retryOp;
  const key = previous?.signature === signature ? previous.key : randomId();
  A.retryOp = { signature, key };
  const unlock = lockForm();
  try {
    const result = await request(endpoint(action), p, A.token, key);
    if (gen !== epoch) throw Error('当前入口已切换，请核对记录');
    A.retryOp = null;
    if (result.snapshot) {
      updating++;
      accept(result.snapshot);
      return result.answer;
    }
    try {
      await read(gen);
    } catch {
      stale = true;
      status(false);
      toast('操作已保存，正在重新同步');
    }
    return result;
  } catch (err) {
    if (err.status) A.retryOp = null;
    refreshAfter = true;
    throw err;
  } finally {
    unlock();
    busy = false;
    if (refreshAfter) {
      refreshAfter = false;
      refresh();
    }
  }
}
let seatMessage = '',
  seatTimer;
function sendSeat() {
  seatTimer = null;
  if (ws?.readyState === WebSocket.OPEN && seatMessage) ws.send(seatMessage);
}
A.cartKey = randomId;
A.tableRequest = (data) => request(endpoint('table-cart'), data, A.token);
A.reportTable = (seat) => {
  const message = JSON.stringify({ seat });
  if (message === seatMessage) return;
  seatMessage = message;
  // Coalesce bursts without waiting for the diner to stop tapping.
  if (!seatTimer) seatTimer = setTimeout(sendSeat, 50);
};
function connect(gen) {
  if (gen !== epoch) return;
  const u = new URL('api/watch', location.href);
  u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const stream = new WebSocket(u);
  ws = stream;
  stream.onopen = () => {
    if (gen !== epoch || ws !== stream) return;
    stream.send(JSON.stringify({ shop: A.shop, role: A.role, token: A.token }));
    if (A.role === 'guest' && seatMessage) {
      clearTimeout(seatTimer);
      sendSeat();
    }
  };
  stream.onmessage = (ev) => {
    if (gen !== epoch || stream !== ws) return;
    delay = 400;
    status(true);
    const { rev, network, arrival, table } = JSON.parse(ev.data);
    if (table) {
      A.tableUpdate?.(table);
      return;
    }
    preview(rev, arrival);
    if (network || stale || !A.data || rev > A.data.info.rev) refresh();
  };
  stream.onclose = () => {
    if (gen !== epoch || stream !== ws) return;
    status(false);
    A.tableUpdate?.(null);
    clearTimeout(retry);
    retry = setTimeout(() => connect(gen), delay);
    delay = Math.min(delay * 2, 8000);
  };
}
function disconnect() {
  clearTimeout(seatTimer);
  seatTimer = null;
  seatMessage = '';
  A.tableUpdate?.(null);
  arrivals.clear();
  epoch++;
  updating++;
  clearInterval(ticker);
  clearTimeout(retry);
  if (ws) {
    ws.onclose = null;
    ws.close();
    ws = null;
  }
  pending = null;
  refreshAfter = false;
  document.removeEventListener('visibilitychange', foreground);
  window.removeEventListener('online', foreground);
  A.online = false;
  A.data = null;
}
export async function route() {
  let [hash, query] = location.hash.slice(1).split('?');
  if (!hash) {
    let shop = localStorage.getItem(rootKey);
    if (!shop || !localStorage.getItem(storeKey('owner', shop))) shop = await newShop(true);
    hash = path('owner', shop, 'today').slice(1);
    history.replaceState(null, '', '#' + hash);
  }
  const [role, shop, part, tab] = hash.split('/');
  if (!['owner', 'kitchen', 'cashier', 'guest'].includes(role) || !/^[\w-]{12}$/.test(shop))
    throw Error('入口不完整，请使用本店二维码');
  const params = Object.fromEntries(new URLSearchParams(query));
  const channel = role === 'guest' && ['mt', 'elm', 'web'].includes(part) ? part : 'web';
  const page = role === 'guest' ? tab || 'menu' : part || 'today';
  const key = storeKey(role, shop, params);
  if (params.k) {
    localStorage.setItem(key, params.k);
    delete params.k;
    history.replaceState(null, '', path(role, shop, page, params, channel));
  }
  const same = A.data && A.shop === shop && A.role === role && localStorage.getItem(key) === A.token;
  if (!same) disconnect();
  Object.assign(A, { role, shop, channel, page, params });
  if (same) {
    A.render();
    return;
  }
  const gen = epoch;
  let token = localStorage.getItem(key);
  if (!token && role === 'guest' && params.demo !== '1') token = await enterGuest({});
  if (!token) throw Error('需要专属入口。请向店主索取当前角色的二维码。');
  if (gen !== epoch) return;
  A.token = token;
  A.retryOp = null;
  const profiles =
    location.pathname.endsWith('/panel.html') && window.parent !== window ? window.parent.bootProfiles : null;
  const profile = profiles?.get(key) || firstState;
  profiles?.delete(key);
  firstState = null;
  if (role === 'guest' && profile?.snapshot?.info?.id === shop && profile.token === token)
    accept(profile.snapshot, true);
  else await read(gen, true);
  if (gen !== epoch) return;
  if (role === 'owner') localStorage.setItem(rootKey, shop);
  connect(gen);
  ticker = setInterval(() => {
    const today = new Date(Date.now() + A.offset + 8 * 3600000).toISOString().slice(0, 10);
    if (!A.online || stale || today !== A.data.at.slice(0, 10)) refresh();
    A.tick?.();
  }, 5000);
  foreground = () => {
    if (document.visibilityState === 'visible') {
      refresh();
      if (ws?.readyState === WebSocket.OPEN && seatMessage) {
        clearTimeout(seatTimer);
        sendSeat();
      }
      if (!ws || ws.readyState >= 2) {
        clearTimeout(retry);
        connect(gen);
      }
    }
  };
  document.addEventListener('visibilitychange', foreground);
  window.addEventListener('online', foreground);
}
A.nav = nav;
A.url = url;
A.op = operate;
A.refresh = refresh;
