import {
  A,
  $,
  e,
  channel,
  channels,
  button,
  chip,
  iconBtn,
  field,
  area,
  numField,
  cashField,
  check,
  select,
  hint,
  tabs,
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
  amount,
  stamp,
  cents,
  int,
  ticketStatus,
  qr,
  copy,
  price,
} from './ui.js';
import { setTicket } from './cart.js';

let view = 'offers',
  walletView = 'active';
const salesFor = (d) => d.channels.split(',').map(channel).join(' ');
import { expiryTools } from './assistant.js';
import { infer } from './model.js';
const bundle = (d) => (typeof d?.bundle === 'string' ? JSON.parse(d.bundle) : d?.bundle || []);
const packText = (d) =>
  bundle(d)
    .map((x) => e(x.name) + ' × ' + x.qty)
    .join('、');
const rules = (d) => packText(d) || '满 ' + yuan(d.minimum) + ' 抵 ' + yuan(d.face);
const offerText = (d) => (d.cost ? yuan(d.cost) + ' 购买' : '免费领取');
const left = (d) => d.quota - d.issued;
const isActive = (d) => d.active && left(d) > 0;
const status = (d) => (!d.active ? '已下架' : left(d) < 1 ? '已抢完' : '发售中');
export const offers = () => A.data.deals.filter((d) => d.channels.split(',').includes(A.channel));
export const available = () => A.data.tickets.filter((t) => ticketStatus(t) === '可使用');
export const ticketsCount = () => available().length;

const rateOf = (cost, gross) => (gross ? amount(Math.round((cost * 1000) / gross)) : '');
const saving = (cost, gross) =>
  cost > 0 && gross > cost ? '约 ' + rateOf(cost, gross) + ' 折 · 省 ' + yuan(gross - cost) : '';
function coupon(d, action, right, details = '') {
  return `<article class="voucher" data-deal="${d.id}">
    <div class="voucher-number">${price(d.face)}<small>${bundle(d).length ? '团购原价' : '满 ' + yuan(d.minimum) + ' 可用'}</small></div>
    <div class="voucher-info"><h3>${e(d.name)}</h3>${packText(d) ? '<p>' + packText(d) + '</p><small>' + saving(d.cost, d.face) + '</small>' : ''}${details}<div class="actions">${right}</div></div>
    ${action ? `<div class="voucher-action">${action}</div>` : ''}</article>`;
}
const modeLabel = (d) => (d.limit_mode === 'held' ? '同时持有' : '累计限购');
function allowance(d) {
  const total = d.limit_mode !== 'held';
  const tickets = A.data.tickets.filter((t) => t.deal === d.id && !t.refunded);
  const used = tickets.filter((t) => t.used_by).length;
  const expired = tickets.filter((t) => !t.used_by && t.expires < day()).length;
  const more = Math.max(0, Math.min(left(d), d.per - d.mine));
  const extra = total
    ? [used && '已核销 ' + used + ' 张', expired && '已过期 ' + expired + ' 张'].filter(Boolean).join('、')
    : '';
  return `<div class="allowance">${modeLabel(d)} ${d.per} 张 · ${total ? '已购' : '持有'} ${d.mine} 张${extra ? '（含' + extra + '）' : ''}<br><b>${!left(d) ? '已抢完' : more ? '还可' + (d.cost ? '买' : '领') + ' ' + more + ' 张' : '已达限购'}</b> · 三端共用额度</div>`;
}
const repeatText = (d) => (d.cost ? '再买一张' : '再领一张');
export function offer(d) {
  const unavailable = bundle(d).some((r) => {
    const x = find('menu', r.id);
    return !x || x.sold || x.name !== r.name || (x.stock >= 0 && x.stock < r.qty);
  });
  const limited = d.mine >= d.per;
  return coupon(
    d,
    (limited
      ? button('查看购券记录', 'deal-receipts', d.id, 'soft')
      : button(
          unavailable ? '套餐暂时售罄' : left(d) < 1 ? '已抢完' : d.mine ? repeatText(d) : offerText(d),
          'purchase',
          d.id,
          'primary',
          null,
          unavailable || left(d) < 1,
        )) + (d.mine ? button('去券包', 'wallet', '', 'flat compact') : ''),
    `<small>剩 ${left(d)} 张 · ${d.days} 个自然日有效</small>`,
    (d.mine ? `<p>${offerText(d)}</p>` : '') + allowance(d),
  );
}
on('deal-receipts', (id) => {
  const d = find('deals', id);
  if (!d) throw Error('活动已下架，请到券包查看');
  sheet(
    d.name,
    '<div class="stack">' +
      allowance(d) +
      hint(
        d.limit_mode === 'held'
          ? '核销、过期或退款后即可恢复个人额度。'
          : '已核销和过期券计入累计限购，已退款的券不计入。',
      ) +
      A.data.tickets
        .filter((t) => t.deal === d.id)
        .map(
          (t) =>
            `<div class="list-row"><div class="grow">${channel(t.channel)} ${e(t.source)}<p>${e(t.issued.slice(0, 16).replace('T', ' '))} · ${yuan(t.cost)}</p></div>${chip(ticketStatus(t))}</div>`,
        )
        .join('') +
      '</div>',
    button('知道了', 'close'),
  );
});
function renewal(t, list) {
  const d = A.data.deals.find((x) => x.id === t.deal);
  if (!d || list.find((x) => x.deal === t.deal) !== t) return '';
  const allowed = d.channels.split(',').includes(A.channel);
  const action =
    d.mine >= d.per
      ? button('查看购券记录', 'deal-receipts', d.id, 'flat compact')
      : left(d) > 0 && allowed
        ? button(repeatText(d) + (d.cost ? ' ' + yuan(d.cost) : ''), 'purchase', d.id, 'soft compact')
        : '';
  return allowance(d) + action;
}
function manage(d) {
  return `<article class="panel deal-card">
    <div class="row"><div class="source">${chip(status(d), isActive(d) ? 'good' : 'muted')}<small>第 ${d.ver} 版</small></div>
    ${iconBtn('编辑' + d.name, 'edit-deal', 'square-pen', d.id, 'flat')}</div>
    <h2>${e(d.name)}</h2><p class="deal-price">${d.cost ? price(d.cost) : '<b>免费领</b>'} <span>${rules(d)}</span></p>
    ${bundle(d).length ? '<small>' + saving(d.cost, d.face) + '</small>' : ''}
    <p class="muted">领后 ${d.days} 天有效 · ${modeLabel(d)} ${d.per} 张 / 人</p>
    <div class="progress"><span style="width:${Math.min(100, (d.issued / d.quota) * 100)}%"></span></div>
    ${row(`已发 ${d.issued} / ${d.quota} 张`, `已核销 ${d.used} 张`)}
    <div class="channels">${salesFor(d)}<small>${d.active ? '共用库存' : '已停止发售'}</small></div>
    <div class="actions">${button('改券与限购', 'edit-deal', d.id, 'soft') + button(d.active ? '下架' : '上架', 'deal-switch', d.id, 'flat') + button('明细', 'deal-history', d.id, 'flat')}
    </div></article>`;
}
function sale(t) {
  return `<div class="list-row"><div class="grow"><div class="source">${channel(t.channel)}<strong>${e(t.name)}</strong></div>
    <p>${rules(t)} · ${t.cost ? yuan(t.cost) : '免费'} · 尾号 ${e(t.suffix)}</p>
    <small>${stamp(t.issued)} · ${e(t.source)}${t.ver ? ' · 第 ' + t.ver + ' 版' : ''}</small></div>
    <div class="right">${chip(ticketStatus(t), t.used_by ? 'good' : '')}
    ${t.used_by && find('orders', t.used_by) ? button('看餐单', 'order', t.used_by, 'flat compact') : ''}</div></div>`;
}
export function dealsPage() {
  const deals = A.data.deals;
  const tabsBar = tabs({ offers: '券活动', sales: '发券与核销记录' }, view, 'deal-tab');
  return `<div class="section-stack"><div class="tools">${tabsBar}
    <div class="actions">${button('收银验券', 'cashier', '', '', 'scan-line') + button('团购搭配建议', 'suggest-pack', '', 'soft') + button('新建团购券', 'new-pack', '', 'green', 'plus') + button('新建优惠券', 'edit-deal', '', 'primary', 'plus')}</div></div>
    ${
      view === 'offers'
        ? `${hint('一次发布到所选渠道。改价和下架只影响新购，已领券按原条件使用。', '', 'ticket-check')}
     <div class="responsive-grid">${deals.map(manage).join('') || empty('先上架一张店里的券', '可免费领取，也可设置购券价格', 'ticket-percent', button('新建优惠券', 'edit-deal', '', 'primary'))}</div>`
        : `<section class="panel">${titleRow('发券与核销记录', '', '显示最近 300 张 · 隐藏完整券码')}
      ${A.data.sales.map(sale).join('') || empty('还没有人领券', '顾客领券后，这里能看到购买渠道和使用进度', 'ticket-percent')}</section>`
    }</div>`;
}
on('deal-tab', (id) => {
  view = id;
  A.render();
});
function editDeal(id, saved = null) {
  const old = id ? find('deals', id) : null;
  const d = saved ||
    old || {
      name: '',
      cost: 990,
      face: 1500,
      minimum: 1800,
      days: 7,
      quota: 100,
      per: 2,
      channels: 'web,mt,elm',
    };
  const group = d.group || bundle(d).length;
  const ver = saved?.ver || old?.ver;
  sheet(
    group ? '团购券 · 指定菜品' : old ? '修改优惠券' : '新建优惠券',
    `<div class="stack">
    ${field('顾客看到的券名', 'dealName', d.name, 'text', 'maxlength="28"', '比如 午市拌面券')}
    ${group ? `<div class="inset stack"><b id="packSum"></b><small>最多 8 种，每种 1–20 份。套餐按菜品核销，可另加菜。</small><div class="bundle-editor">${A.data.menu.map((x) => `<label><span>${e(x.name)} · ${yuan(x.price)}<small>近30天 ${x.volume} 份${x.sold || !x.stock ? ' · 已售罄' : ''}</small></span><input type="number" min="0" max="20" aria-label="${e(x.name)}份数" value="${bundle(d).find((i) => i.id === x.id)?.qty || 0}" data-pack="${x.id}" ${x.sold || !x.stock ? 'disabled' : ''}></label>`).join('')}</div></div>` : ''}
    <div class="fields three">${cashField('售价（元）', 'dealCost', group && !d.cost && !old && !saved?.fixed ? '' : amount(d.cost)) + (group ? cashField('折扣（折）', 'dealRate', '', '如 8.5') : '') + cashField('抵扣（元）', 'dealFace', amount(d.face)) + (group ? '<input type="hidden" id="dealMin">' : cashField('满多少可用', 'dealMin', amount(d.minimum)))}</div>
    ${group ? '<div class="rate-panel"><div class="actions">' + ['9', '8.5', '8', '7'].map((r) => button(r + ' 折', 'set-rate', r, 'soft compact')).join('') + '</div><small id="rateInfo" role="status"></small></div>' : ''}
    <div class="fields three">${numField('有效天数', 'dealDays', d.days) + numField('总发行量', 'dealQty', d.quota) + numField('每人限购', 'dealLimit', d.per)}</div>
    ${select('限购方式 · 门店、美团、饿了么合计', 'limitMode', { total: '活动期间累计限购', held: '仅限制同时持有的可用券' }, d.limit_mode || 'total')}
    <small>累计限购含已核销、已过期的券。按持有量限制时，用掉一张就能再买一张。退款都会恢复额度。</small>
    <div><h3>同步发售</h3><div class="actions">${Object.entries(channels)
      .map(([key, name]) =>
        check(name + (key === 'web' ? '网页' : '（模拟）'), 'channel-' + key, d.channels.includes(key)),
      )
      .join('')}</div></div>
    ${hint('售价填 0 即为免费领取。三端库存互通，发售范围不限制使用渠道。领券当天算第 1 天。')}
    ${old ? hint('已发 ' + old.issued + ' 张。原券条款保持不变，修改会即时同步到新购页面。', 'warm') : ''}</div>`,
    button('取消', 'close') + button('预览并确认', 'preview-deal', '', 'primary', 'arrow-right'),
  );
  const readPack = () =>
    [...document.querySelectorAll('[data-pack]')]
      .filter((el) => +el.value > 0 && !el.disabled)
      .map((el) => {
        const dish = find('menu', el.dataset.pack);
        return { id: dish.id, name: dish.name, price: dish.price, qty: +el.value };
      });
  let packPricing;
  if (group) {
    const cost = $('dealCost'),
      rate = $('dealRate'),
      info = $('rateInfo');
    let source = saved?.pricing || 'price';
    $('dealFace').readOnly = true;
    $('dealFace').previousElementSibling.textContent = '单点合计（元）';
    if (source === 'rate') rate.value = saved.rate;
    const sum = () => {
      const rows = readPack(),
        gross = rows.reduce((n, r) => n + r.price * r.qty, 0);
      $('dealMin').value = $('dealFace').value = amount(gross);
      $('packSum').textContent = '已选 ' + rows.length + ' 种 · ' + yuan(gross);
      const ratio = cents(rate.value);
      if (source === 'rate')
        cost.value =
          gross && ratio !== null && ratio < 1000 ? amount(Math.round((gross * ratio) / 1000)) : '';
      else rate.value = cents(cost.value) === null ? '' : rateOf(cents(cost.value), gross);
      const price = cents(cost.value);
      let error = '';
      if (!gross) error = '选好菜品后，改售价或折扣会自动换算。';
      else if (source === 'rate' && (ratio === null || ratio >= 1000))
        error = '折扣请填 0 至 9.99，如 8.5 表示八五折。';
      else if (price === null || price >= gross) error = '售价应低于单点合计，最多两位小数。';
      else if (price === 0 && source === 'rate' && ratio > 0) error = '折后不足一分钱，请提高折扣。';
      info.textContent =
        error ||
        (price
          ? '每套省 ' +
            yuan(gross - price) +
            ' · ' +
            (source === 'rate' ? '份数变化时保留折扣，售价按分四舍五入' : '份数变化时保留售价，折扣为近似值')
          : '免费领取 · 每套让利 ' + yuan(gross));
      info.classList.toggle('price-warn', !!gross && !!error);
      return error;
    };
    cost.oninput = () => {
      source = 'price';
      sum();
    };
    rate.oninput = () => {
      source = 'rate';
      sum();
    };
    on('set-rate', (r) => {
      rate.value = r;
      rate.oninput();
    });
    document.querySelector('.bundle-editor').oninput = sum;
    sum();
    packPricing = () => {
      if (
        [...document.querySelectorAll('[data-pack]')].some(
          (el) =>
            el.validity.badInput ||
            (el.value !== '' && (!Number.isInteger(+el.value) || +el.value < 0 || +el.value > 20)),
        )
      )
        throw Error('数量请填 0 至 20 的整数，填 0 就是不选。');
      const err = sum();
      if (err) throw Error(err);
      return { fixed: true, pricing: source, rate: rate.value };
    };
  }
  on('preview-deal', () => {
    const editing = packPricing?.();
    const data = {
      name: val('dealName'),
      cost: cents(val('dealCost')),
      face: cents(val('dealFace')),
      minimum: cents(val('dealMin')),
      days: int(val('dealDays')),
      quota: int(val('dealQty')),
      per: int(val('dealLimit')),
      limit_mode: val('limitMode'),
      channels: Object.keys(channels).filter((k) => $('channel-' + k).checked),
    };
    if (group) {
      data.bundle = readPack();
      if (
        !data.bundle.length ||
        data.bundle.length > 8 ||
        data.bundle.some((x) => x.qty > 20 || !Number.isInteger(x.qty))
      )
        throw Error('选 1–8 种餐品，每种 1–20 份');
    }
    if (old) Object.assign(data, { id: old.id, ver });
    if (!data.name || !data.channels.length) throw Error('请填写券名并选择发售渠道');
    if (
      data.cost === null ||
      !data.face ||
      !data.minimum ||
      data.cost >= data.face ||
      data.face > data.minimum
    )
      throw Error('请确认售价低于抵扣额，门槛不低于抵扣额');
    if (!data.days || !data.per || !data.quota || data.quota < (old?.issued || 0))
      throw Error('请检查天数、限购和总量，总量不能小于已发数');
    const copy = { ...data, ...editing, channels: data.channels.join(',') };
    const verb = old && !old.active ? '保存并保持下架' : '确认同步上架';
    confirmSheet(
      '核对顾客看到的内容',
      coupon(copy, '', salesFor(copy), `<p>${offerText(data)} · 有效 ${data.days} 天</p>`) +
        `<p>共 ${data.quota} 张，每人${modeLabel(data)} ${data.per} 张。每核销一张，店里让利 ${yuan(data.face - data.cost)}。</p>` +
        hint(
          '按门槛金额消费，顾客买券和补款合计 ' + yuan(data.cost + data.minimum - data.face) + '。',
          'warm',
          'hand-coins',
        ),
      verb,
      async () => {
        await A.op('deal', data);
        view = 'offers';
        close();
        A.render();
        toast(old && !old.active ? '已保存，仍处于下架状态' : '已同步到所选渠道');
      },
      () => editDeal(id, copy),
    );
  });
}
on('edit-deal', (id) => editDeal(id));
on('deal-switch', (id) => {
  const d = find('deals', id);
  confirmSheet(
    d.active ? '停止发售这张券？' : '重新上架这张券？',
    `<h3>${e(d.name)}</h3><p>${d.active ? '各渠道停止新购，已买的券仍可用。' : '重新开放发售，剩余 ' + left(d) + ' 张。'}</p>`,
    d.active ? '确认下架' : '确认上架',
    async () => {
      await A.op('deal', { id: d.id, ver: d.ver, action: d.active ? 'pause' : 'resume' });
      close();
      toast('渠道状态已同步');
    },
  );
});
on('deal-history', (id) => {
  const d = find('deals', id);
  sheet(
    d.name,
    `<p>净售券款 ${yuan(d.cash)} · 来自海报 ${d.poster} 张 · 核销 ${d.used} 张</p>
    ${
      A.data.sales
        .filter((t) => t.deal === d.id)
        .map(sale)
        .join('') || empty('暂无领取记录')
    }`,
  );
});
on('purchase', (id) => {
  const d = find('deals', id);
  if (!d) throw Error('这张券已下架');
  const until = new Date(Date.parse(day() + 'T00:00:00Z') + (d.days - 1) * 86400000)
    .toISOString()
    .slice(0, 10);
  confirmSheet(
    d.cost ? '确认购券' : '确认领取',
    `<div class="stack">${coupon(d, '', channel(A.channel), `<p>使用期限至 ${until}</p>${allowance(d)}`)}
    ${hint('门店、美团和饿了么模拟店通用。每单一张，已购条款不随商家改价而变。' + (d.cost ? '未使用可退，包括过期券。' : '免费券不折现。'))}
    <p>${packText(d) ? '到店整套兑换，可另加菜。套餐内商品不能拆退，未使用可退券。' : rules(d) + '，按门槛消费，含本次购券共支付 ' + yuan(d.cost + d.minimum - d.face) + '。'}</p>
    <small class="muted">购买后自动放入本账号券包，无需入会。不扣真实资金。</small></div>`,
    d.cost ? '模拟支付 ' + yuan(d.cost) : '放入券包',
    async () => {
      await A.op('buy', {
        id: d.id,
        ver: d.ver,
        channel: A.channel,
        poster: Number(A.params.d) === d.id && A.params.src === 'poster',
      });
      close();
      walletView = 'active';
      A.nav('wallet');
      toast('已自动存入门店券包');
    },
  );
});
export function wallet() {
  const active = available(),
    history = A.data.tickets.filter((t) => ticketStatus(t) !== '可使用');
  const list = walletView === 'active' ? active : history;
  return `<div class="section-stack">${titleRow('我的券包', A.channel === 'web' ? button('找优惠', 'goto', 'offers', 'soft') : button('找优惠', 'goto', 'landing', 'soft', 'ticket-percent'))}
    ${A.channel === 'web' ? expiryTools() : ''}
    ${tabs({ active: '可用 ' + active.length, history: '已核销 / 过期 / 已退' }, walletView, 'wallet-tab')}
    ${hint('美团和饿了么的券自动到账。在门店小程序抵扣，或向收银员出示券码。')}
    ${
      list
        .map((t) =>
          coupon(
            t,
            ticketStatus(t) === '可使用'
              ? button('出示券码', 'show-code', t.id, 'primary') +
                  (A.channel === 'web'
                    ? button(packText(t) ? '兑换套餐' : '点单抵扣', 'apply-ticket', t.id)
                    : button('到店使用', 'mini-wallet'))
              : chip(ticketStatus(t)),
            `${channel(t.channel)}<small>${t.cost ? '购券 ' + yuan(t.cost) : '免费领取'}</small>
       ${t.cost && !t.used_by && !t.refunded ? button('退券', 'return-ticket', t.id, 'flat compact') : ''}
       ${t.used_by && A.channel === 'web' ? button('看订单', 'order', t.used_by, 'flat compact') : ''}`,
            `<p>${e(t.expires)} 到期 ${t.expires === day() ? chip('今天到期', 'bad') : ''}</p>${renewal(t, list)}`,
          ),
        )
        .join('') ||
      empty(
        walletView === 'active' ? '暂时没有可用券' : '没有历史记录',
        '',
        'tickets',
        A.channel === 'web' ? '' : button('看看优惠', 'goto', 'landing', 'primary'),
      )
    }</div>`;
}
on('mini-wallet', () => {
  walletView = 'active';
  A.nav('wallet', {}, 'web');
});
on('wallet', () => {
  walletView = 'active';
  A.nav('wallet');
});
on('wallet-tab', (id) => {
  walletView = id;
  A.render();
});
on('apply-ticket', (id) => setTicket(id));
// Numeric Code 39 for the same simulated voucher a cashier can scan in the QR.
function barcode(code) {
  const widths = [
    '111221211',
    '211211112',
    '112211112',
    '212211111',
    '111221112',
    '211221111',
    '112221111',
    '111211212',
    '211211211',
    '112211211',
  ];
  let x = 14,
    bars = '';
  for (const c of '*' + code + '*') {
    const pattern = c === '*' ? '121121211' : widths[+c];
    for (let i = 0; i < 9; i++) {
      const w = pattern[i] === '2' ? 3 : 1;
      if (!(i % 2)) bars += '<rect x="' + x + '" width="' + w + '" height="35"/>';
      x += w;
    }
    x += 1;
  }
  return (
    '<svg aria-label="券码条形码" class="voucher-bars" viewBox="0 0 ' + (x + 14) + ' 35">' + bars + '</svg>'
  );
}
on('show-code', (id) => {
  const t = find('tickets', id);
  if (!t || ticketStatus(t) !== '可使用') throw Error('这张券已不能使用');
  sheet(
    '当面核销 · 模拟券码',
    `<div class="ticket-code"><h2>${e(t.name)}</h2><p>${rules(t)}</p>${barcode(t.code)}${qr(t.code)}
    <strong id="shownCode">${t.code.slice(0, 4)} ${t.code.slice(4)}</strong>
    ${button('复制券码', 'copy-code', id, 'flat', 'copy')}
    <p>${t.expires} 前有效（含当天）</p>
    ${hint('请让收银员扫码，或报券码后 4 位。尾号重复时请出示完整码。', 'warm', 'shield-check')}</div>`,
    button('返回券包', 'close'),
    { cleanup: () => (A.syncSheet = null) },
  );
  A.syncSheet = () => {
    const current = find('tickets', id);
    if (current && ticketStatus(current) !== '可使用') {
      close();
      sheet(
        ticketStatus(current),
        empty(ticketStatus(current), current.name, 'circle-check'),
        current.used_by && A.channel === 'web'
          ? button('查看这一单', 'order', current.used_by, 'primary')
          : button('知道了', 'close'),
      );
    }
  };
});
on('copy-code', (id) => copy(find('tickets', id).code));
on('return-ticket', (id) => {
  const t = find('tickets', id);
  confirmSheet(
    '确认退券？',
    `<p>${e(t.name)} · 退回 ${yuan(t.cost)} 到原模拟渠道，券码立即失效。</p>`,
    '确认退券',
    async () => {
      await A.op('return', { id: t.id });
      close();
      toast('已按购券时原价模拟退款');
    },
  );
});

function openPack(opt = {}) {
  editDeal('', {
    group: true,
    bundle: opt.items || [],
    name: opt.name || '',
    cost: opt.cost || 0,
    minimum: 0,
    face: 0,
    days: 7,
    quota: 50,
    per: 2,
    channels: 'web,mt,elm',
  });
}
on('new-pack', () => openPack());
on('suggest-pack', () => {
  sheet(
    '团购搭配建议',
    `<div class="stack">${area('想做什么套餐？', 'packGoal', '', 160, '比如两个人一共 30 元，想各吃一碗面，再配一份烧梅')}
 <div class="actions">${['两人过早，30 元以内', '赶时间，单人打包', '带动近30天卖得少的菜', '适合新客的招牌搭配'].map((x) => button(x, 'pack-goal', x, 'soft compact')).join('')}</div>
 ${button('推荐', 'ask-pack', '', 'green')}<div id="packStatus"></div><div id="packIdeas" class="stack"></div></div>`,
  );
  const input = $('packGoal');
  input.oninput = () => {
    $('packIdeas').replaceChildren();
    $('packStatus').replaceChildren();
  };
  on('pack-goal', (t) => {
    input.value = t;
    input.oninput();
  });
  on('ask-pack', async (_, btn) => {
    const node = $('packIdeas');
    node.innerHTML = '';
    btn.disabled = true;
    const question = val('packGoal');
    const r = await infer(
      'combo',
      { goal: question || '请推荐适合本店的两套团购搭配，说明适合谁和理由' },
      $('packStatus'),
    ).finally(() => {
      btn.disabled = false;
    });
    if (!node.isConnected) return;
    if (question !== val('packGoal')) {
      $('packStatus').textContent = '要求已修改，请重新点推荐';
      return;
    }
    node.innerHTML =
      `<p>${e(r.text)}</p>${r.budget ? chip('折后总预算 ' + yuan(r.budget)) : ''}${r.usedSales ? chip('已参考近 30 天销量') : ''}` +
      r.options
        .map(
          (x, i) =>
            `<article class="inset stack"><h3>${e(x.name)} · ${yuan(x.cost)}</h3><small>单点 ${yuan(x.gross)} · ${saving(x.cost, x.gross)}</small>${x.items.map((d) => `<div class="row">${e(d.name)} × ${d.qty}<small>${yuan(d.price * d.qty)}</small></div>`).join('')}<p>${e(x.why)}</p>${button('采用并调价', 'pick-pack', i, 'green')}</article>`,
        )
        .join('');
    on('pick-pack', (i) => openPack(r.options[i]));
  });
});
