import {
  A,
  $,
  e,
  ico,
  button,
  chip,
  iconBtn,
  area,
  select,
  field,
  hint,
  tabs,
  empty,
  titleRow,
  on,
  sheet,
  close,
  toast,
  val,
  day,
  stamp,
  stampText,
  itemsText,
  serial,
  earnsStamp,
  check,
  numField,
  cashField,
  cents,
  amount,
  int,
  yuan,
} from './ui.js';

import { available } from './deals.js';
const accountLabel = (u) => (u.sample ? '示例会员' : u.joined ? '街坊会员' : '普通顾客');
function stampLedger(list) {
  return (
    list
      .filter((o) => !o.sample && o.mode !== '当面收款')
      .map(
        (o) =>
          `<button class="stamp-line" data-do="order" data-id="${o.id}"><small>${stamp(o.created)} · ${serial(o)}</small><b>${stampText(o)}</b><span>${e(itemsText(o))}</span></button>`,
      )
      .join('') || '<small>还没有点餐记录</small>'
  );
}
export function account() {
  const { user: u, messages } = A.data;
  const vouchers = available(),
    previous = A.data.orders.find(
      (o) => !o.sample && o.channel === A.channel && o.state === 'done' && o.items[0]?.id,
    );
  return `<div class="section-stack my-shop"><section class="member-card">
    ${A.data.info.publicDemo ? '<small>公开体验，请使用虚构昵称和生日。</small>' : ''}
    <div class="row"><div class="source">${ico('circle-user-round', 34)}<h2>${e(u.name)}</h2>${chip(accountLabel(u))}</div>${iconBtn('修改昵称和生日', 'profile', 'square-pen', '', 'flat')}</div>
    <div class="my-summary"><button data-do="wallet"><strong>${vouchers.length}</strong>优惠券</button><button data-do="goto" data-id="orders"><strong>${A.data.orders.length}</strong>订单</button><button data-do="stamps"><strong>${u.stamps}</strong>面章</button><button data-do="points"><strong>${u.points}</strong>积分</button></div>
    </section>
    <div class="member-links"><button data-do="goto" data-id="orders"><b>我的订单 ›</b><small>${previous ? e(previous.items[0].name) : '查看点单进度'}</small></button>
    <button data-do="${vouchers.length ? 'show-code' : 'goto'}" data-id="${vouchers[0]?.id || 'offers'}"><b>${vouchers.length ? '出示券码' : '领取优惠'}</b>${ico(vouchers.length ? 'qr-code' : 'ticket-percent', 32)}</button></div>
    ${notifications(u, messages)}
    <section class="panel stack" id="loyalty">${titleRow('熟客与集章顾客', button('我的券包', 'wallet', '', 'flat compact'))}
    ${
      u.joined
        ? `<div class="row"><div><strong class="balance">${u.points}</strong> 积分</div><small>${u.points < 0 ? '退款后待抵回积分' : '10 积分抵 1 元'}</small></div>
      <p>完成订单后，按实付每满 1 元积 1 分。买券不重复计分。</p>`
        : `<p>加入后，餐单完成可积积分，填写生日可领生日月券。无需手机号，集章后可收到站内到店礼，随时可关。</p>
       ${button('自愿加入会员', 'join', '', 'light', 'plus')}`
    }</section>
    <section class="panel stack" id="stamps">${titleRow('吃面集章', chip('已积 ' + u.stamps + ' 章', 'good'))}
    <div class="stamps">${Array.from({ length: A.data.rules.goal }, (_, i) => '<span class="' + (u.stamps > i ? 'ink' : '') + '">' + (u.stamps > i ? '面' : i + 1) + '</span>').join('')}</div>
    <p>${u.stamps >= A.data.rules.goal ? '下次交付参与餐品时结算奖励' : '再集 ' + (A.data.rules.goal - u.stamps) + ' 章，送 ' + yuan(A.data.rules.gift) + ' 现金券'}。每份参与餐品交付后自动集一章，退款扣回。</p>
    <details><summary>参与集章的菜品</summary><p>${e(
      A.data.menu
        .filter(earnsStamp)
        .map((d) => d.name)
        .join('、') || '暂无',
    )}。可换粉的菜品换粉同样集章。</p></details>
    <details><summary>集章明细</summary>${stampLedger(A.data.orders)}</details>
    ${vouchers.some((t) => t.source === '集章奖励') ? button('查看集章奖励券', 'wallet', '', 'green') : ''}

    ${!u.welcomed && A.data.rules.bonus ? hint('自愿加入会员并首次开启提醒，另送满 ' + yuan(A.data.rules.minimum) + ' 减 ' + yuan(A.data.rules.bonus) + ' 券，有效 ' + A.data.rules.days + ' 天。可随时退订。', 'ok') : ''}</section>
    ${
      u.joined
        ? `<section class="panel stack">${titleRow('生日月券', button(u.birth ? '修改' : '设置生日', 'profile', '', 'soft', 'gift'))}
      <p>${u.birth ? '生日 ' + u.birth.replace('-', ' 月 ') + ' 日' : '只需月日，可随时删除'} · 生日月领满 15 减 5 元券，每年一次。</p>
      ${u.birth && u.birth.startsWith(day().slice(5, 7)) ? button('去券包查看', 'wallet', '', 'flat red', 'tickets') : ''}</section>
`
        : ''
    }
</div>`;
}
function letter(m) {
  return `<article class="inbox-letter"><small>${stamp(m.created)}</small><p>${e(m.content)}</p></article>`;
}
function notifications(u, list) {
  const active = !!u.consent || u.auto_notice === 1;
  const label = active ? '关闭通知' : u.auto_notice === -1 ? '重新开启' : '开启通知';
  const toggle = u.joined
    ? button(label, 'consent', active ? '' : '站内信', 'soft compact')
    : button(label, 'auto-notice', active ? 'off' : 'on', 'soft compact');
  return `<section id="guestNews" class="panel stack">
 ${titleRow('通知', toggle)}
 <small>${active ? '已开启 · 普通顾客每天一条，食客021 可重复测试' : '未订阅 · 开启后可收到到店提醒'}${A.data.info.noticeRelay ? '。大肥鱼会将同一条通知发到演示 QQ，模拟短信。' : ''}</small>
 ${list.length ? letter(list[0]) : '<small>暂无通知</small>'}
 ${list.length > 1 ? button('查看全部通知（' + list.length + '）', 'open-inbox', '', 'flat compact') : ''}
 </section>`;
}
on('open-inbox', () => {
  sheet('全部通知', '<div class="stack" id="allNotices"></div>');
  A.syncSheet = () => {
    $('allNotices').innerHTML = A.data.messages.map(letter).join('');
  };
  A.syncSheet();
});
on('points', () => $('loyalty').scrollIntoView({ block: 'center' }));
on('stamps', () => $('stamps').scrollIntoView({ block: 'center' }));
on('join', async () => {
  await A.op('account', { action: 'join' });
  toast('已加入会员');
});
on('profile', () => {
  const u = A.data.user;
  const months = { '': '月' },
    days = { '': '日' };
  for (let i = 1; i <= 31; i++) {
    const k = String(i).padStart(2, '0');
    if (i <= 12) months['m' + k] = i + ' 月';
    days['d' + k] = i + ' 日';
  }
  sheet(
    '我的资料',
    `<div class="stack">${field('昵称', 'nickname', u.name, 'text', 'maxlength="12"')}
   ${
     u.joined
       ? `<div class="fields">${select('生日月份', 'birthMonth', months, 'm' + u.birth.slice(0, 2)) + select('日期', 'birthDay', days, 'd' + u.birth.slice(3))}</div>
    ${hint('生日选填，两个选项都留空即可删除。今年已领过不再重复发。')}`
       : ''
   }</div>`,
    button('保存', 'profile-save', '', 'primary'),
  );
  on('profile-save', async () => {
    const month = val('birthMonth').slice(1),
      d = val('birthDay').slice(1);
    if (Boolean(month) !== Boolean(d)) throw Error('请同时选择月、日或都留空');
    await A.op('account', {
      action: 'profile',
      name: val('nickname'),
      birth: month && d ? month + '-' + d : '',
    });
    close();
    toast('资料已保存');
  });
});
on('consent', async (method) => {
  await A.op('account', { action: 'consent', method, cver: A.data.user.cver });
  toast(method ? '已开启通知' : '已退订，店里无法继续给你发提醒');
});
export function loyalty() {
  const people = A.data.people,
    buyers = people.filter((p) => p.visits > 0),
    repeat = buyers.filter((p) => p.visits > 1);
  return {
    buyers: buyers.length,
    repeat: repeat.length,
    rate: buyers.length ? ((repeat.length * 100) / buyers.length).toFixed(1) + '%' : '—',
  };
}
let memberView = 'all',
  segment = 'customers',
  pageNumber = 0,
  memberQuery = '',
  chosen = new Set(),
  groupShop = '';
function options() {
  return A.data.people
    .filter(
      (u) =>
        !memberQuery ||
        [u.name, String(u.id).padStart(3, '0')].some((x) =>
          x.toLowerCase().includes(memberQuery.trim().toLowerCase()),
        ),
    )
    .filter(
      (u) =>
        memberView === 'all' ||
        (memberView === 'lapsed' && u.absent >= A.data.rules.inactive) ||
        (memberView === 'suggest' && u.suggest) ||
        (memberView === 'allowed' && !u.block) ||
        (memberView === 'blocked' && u.block),
    );
}
function selected() {
  return A.data.people.filter((x) => chosen.has(x.id) && !x.block);
}
function person(u) {
  const consent = u.consent ? '通知已开启' : u.auto_notice === -1 ? '已退订' : '免打扰';
  return `<label class="member-row"><input class="pick-member" data-person="${u.id}" type="checkbox" aria-label="选择${e(u.name)}" ${u.block ? 'disabled' : chosen.has(u.id) ? 'checked' : ''}>
    <div class="grow"><div class="source"><strong>${e(u.name)}</strong>${u.testPhone ? chip('手机 1 · 可重复测试', 'good') : ''}${u.sample ? chip('示例') : ''}${u.suggest ? chip('适合回访', 'good') : ''}</div>
      <small>${u.last ? (u.absent ? u.absent + ' 天没来' : '今天来过') + ' · ' + u.last : '尚未消费'} · 近 30 天 ${u.visits} 天到店${u.expiry ? ' · 券至 ' + u.expiry : ''}</small>
    </div><div class="right"><span>${e(consent)}</span><small>${e(u.block || '可提醒')}</small></div></label>`;
}
function benefits() {
  return `    <section class="panel stack">${titleRow('集章与回访', button('查集章', 'stamp-lookup', '', 'flat') + button('设置福利', 'benefit', '', 'soft'))}
    <p>满 ${A.data.rules.goal} 章送 ${yuan(A.data.rules.gift)} · 首次订阅 ${yuan(A.data.rules.bonus)} · ${A.data.rules.inactive} 天未消费可发 ${yuan(A.data.rules.recall)} 回访金。</p>
    ${['回访金', '订阅礼', '集章奖励']
      .map((t) => {
        const issued = A.data.sales.filter((x) => x.source === t && !x.refunded);
        return (
          '<small>' +
          t +
          '　近期发出 ' +
          issued.length +
          ' 张 · 核销 ' +
          issued.filter((x) => x.used_by).length +
          ' 张</small>'
        );
      })
      .join('')}</section>
 <div class="panel stack"><b>参与集章的菜品</b><p>${
   A.data.menu
     .filter(earnsStamp)
     .map((d) => e(d.name))
     .join('、') || '暂无参与菜品'
 }</p>${button('去菜单设置集章', 'goto', 'menu', 'soft compact')}</div>`;
}
const pageSize = 8;
function paginate(list, view) {
  const total = Math.max(1, Math.ceil(list.length / pageSize));
  pageNumber = Math.max(0, Math.min(pageNumber, total - 1));
  const start = pageNumber * pageSize;
  return `<div class="${segment === 'customers' ? 'people-grid' : 'send-log'}">${list
    .slice(start, start + pageSize)
    .map(view)
    .join(
      '',
    )}</div>${total > 1 ? `<div class="page-switch">${button('上一页', 'people-page', '-1', 'soft compact', '', !pageNumber)}<small>${pageNumber + 1} / ${total} 页 · ${list.length} 条</small>${button('下一页', 'people-page', '1', 'soft compact', '', pageNumber + 1 === total)}</div>` : ''}`;
}
function listMembers() {
  const list = options();
  return list.length
    ? paginate(list, person)
    : empty(
        '没有符合当前条件的会员',
        memberQuery ? '请换个名字或编号再找' : '顾客可从“我的”开启或关闭通知',
        'users-round',
      );
}
function sendHistory() {
  return `<section class="panel stack">${titleRow('近期发送记录', '', '最近 60 条站内通知')}${A.data.messages.length ? paginate(A.data.messages, (m) => `<article class="divider"><div class="row"><b>${e(m.name)} · 站内已送达${A.data.info.noticeRelay && m.relay_ver != null && m.relay_ver !== -1 ? (m.relay_ver === -2 ? ' · QQ 已发送' : m.relay_ver === -3 ? ' · QQ 已停止' : ' · QQ 待发送') : ''}</b><small>${stamp(m.created)}</small></div><p>${e(m.content)}</p>${m.coupon ? chip('随通知发券', 'good') : ''}</article>`) : empty('还没有发送记录', '发过提醒后会显示在这里', 'send')}</section>`;
}
function customerList(people) {
  const usable = people.filter((x) => !x.block).length;
  const count = selected().length;
  return `<section class="panel stack">
    <div class="tools"><b>街坊会员</b><div class="actions member-actions">${button('查集章', 'stamp-lookup', '', 'flat compact') + button('设置福利', 'benefit', '', 'soft compact') + button('定时送券', 'plan-gift', '', 'soft compact')}</div></div>
    ${tabs({ all: '全部 ' + people.length, lapsed: '久未到店', suggest: '建议回访 ' + people.filter((u) => u.suggest).length, allowed: '可提醒 ' + usable, blocked: '免打扰 ' + (people.length - usable) }, memberView, 'member-tab', 'scroll')}
    ${memberView === 'suggest' ? hint(A.data.rules.inactive + ' 天未到店或券将到期，排除当天已来、正在等餐或有待处理反馈的人。') : ''}
    <div class="tools"><label class="search">${ico('search', 17)}<input id="memberSearch" maxlength="35" aria-label="查找会员" placeholder="搜昵称或编号" value="${e(memberQuery)}"></label><small>普通顾客每天一次 · 手机 1 食客021 可重复测试</small></div>
    <div class="member-bulk">${button(count && count === usable ? '取消全选' : '全选所有可提醒顾客 · ' + usable, 'choose-all', '', 'flat green-text compact', 'check-check', !usable, 'id="pickAll"')}${button('预览提醒 (' + count + ')', 'preview-msg', '', 'primary compact', 'send', !count, 'id="previewBtn"')}</div>
    <div id="peopleList">${listMembers()}</div>
  </section>`;
}
export function memberPage() {
  const { people } = A.data;
  if (groupShop !== A.shop) {
    groupShop = A.shop;
    chosen.clear();
    segment = 'customers';
    pageNumber = 0;
    memberView = 'all';
    memberQuery = '';
  }
  const allowed = new Set(people.filter((p) => !p.block).map((p) => p.id));
  for (const id of chosen) if (!allowed.has(id)) chosen.delete(id);
  const report = loyalty();
  return `<div class="section-stack member-center">
    <div class="stats three">${[
      ['近 30 天复购率', report.rate],
      ['到店顾客', report.buyers + ' 人'],
      ['跨日回店', report.repeat + ' 人'],
    ]
      .map(([k, v]) => `<div><small>${k}</small><strong>${v}</strong></div>`)
      .join('')}</div>
    <details class="explain-count"><summary>复购率怎么算？</summary>近 30 天至少两天完成消费的人数 ÷ 完成消费人数。同日加单算一天，含入会前消费。整单退款、未完成和单独购券不计。</details>
    ${tabs({ customers: '顾客回访', plans: '发券计划', benefits: '集章福利', history: '发送记录' }, segment, 'member-section', 'member-sections')}
    ${segment === 'customers' ? customerList(people) : segment === 'plans' ? scheduleList() : segment === 'benefits' ? benefits() : sendHistory()}
  </div>`;
}
on('member-section', (key) => {
  segment = key;
  pageNumber = 0;
  A.render();
});
on('member-tab', (id) => {
  memberView = id;
  pageNumber = 0;
  memberQuery = '';
  chosen.clear();
  A.render();
});
on('people-page', (step) => {
  pageNumber += Number(step);
  A.render();
  document.querySelector('.member-sections')?.scrollIntoView({ block: 'start' });
});
on('choose-all', () => {
  const available = A.data.people.filter((x) => !x.block);
  const reset = selected().length === available.length;
  chosen = reset ? new Set() : new Set(available.map((x) => x.id));
  if (!reset) {
    memberView = 'allowed';
    memberQuery = '';
    pageNumber = 0;
  }
  A.render();
  toast(reset ? '已取消全选' : '已跨页选择全部 ' + available.length + ' 位可提醒顾客');
});
function updateCount() {
  const count = selected().length,
    usable = A.data.people.filter((x) => !x.block).length;
  $('previewBtn').disabled = !count;
  $('previewBtn').innerHTML = ico('send') + '预览提醒 (' + count + ')';
  $('pickAll').innerHTML =
    ico('check-check') + (count && count === usable ? '取消全选' : '全选所有可提醒顾客 · ' + usable);
}
document.addEventListener('input', (event) => {
  if (event.target.id !== 'memberSearch') return;
  memberQuery = event.target.value;
  pageNumber = 0;
  chosen.clear();
  updateCount();
  $('peopleList').innerHTML = listMembers();
});
document.addEventListener('change', (event) => {
  if (!event.target.matches('.pick-member')) return;
  const id = Number(event.target.dataset.person);
  if (event.target.checked) chosen.add(id);
  else chosen.delete(id);
  updateCount();
});
import { infer } from './model.js';
on('preview-msg', async () => {
  const people = selected();
  if (!people.length) throw Error('先勾选一位同意接收、且当前适合回访的会员');
  const targets = people.map((p) => ({ id: p.id, cver: p.cver, method: p.consent }));
  const policy = A.data.rules;
  const all = targets.length === A.data.people.filter((x) => !x.block).length;
  const selection = all ? { audience: A.data.audience, count: targets.length } : { targets };
  const canSend = people.every((x) => x.absent != null && x.absent >= policy.inactive);

  const text = '';
  sheet(
    '确认到店提醒',
    `<div class="stack">
    <details class="recipients" ${people.length < 5 ? 'open' : ''}><summary>共 ${people.length} 位 · 站内通知</summary><div>${people.map((p) => chip(p.name)).join(' ')}</div></details><div id="msgStatus"></div>${area('发送内容', 'msgText', text, 180)}
    ${canSend ? check('随消息发满 ' + yuan(policy.minimum) + ' 减 ' + yuan(policy.recall) + ' 回访金 · ' + policy.days + ' 天有效', 'sendGift') : hint('如需发券，请只选至少 ' + policy.inactive + ' 天未消费的会员。')}
    ${hint('顾客在「我的 → 通知」直接阅读。' + (A.data.info.noticeRelay ? '同批通知由大肥鱼向你的 QQ 发一条模拟短信。' + (A.data.info.relay ? '' : '当前离线，24 小时内重连补发。') : ''), 'warm', 'shield-check')}</div>`,
    button('取消', 'close') +
      button('确认发送给 ' + people.length + ' 人', 'send-msg', '', 'primary', 'send'),
  );
  const box = $('msgText');
  on('send-msg', async () => {
    if (!val('msgText')) throw Error('请先核对邀请内容');
    const r = await A.op('remind', {
      ...selection,
      coupon: $('sendGift')?.checked ? policy : null,
      text:
        val('msgText') +
        ($('sendGift')?.checked
          ? ' 已放入满 ' +
            yuan(policy.minimum) +
            ' 减 ' +
            yuan(policy.recall) +
            ' 回访券，' +
            policy.days +
            ' 天内可用。'
          : ''),
      confirmed: true,
    });
    chosen.clear();
    close();
    A.render();
    toast('已向 ' + r.count + ' 位顾客发送站内通知');
  });
  const status = $('msgStatus');
  let r;
  try {
    r = await infer('recall', { count: people.length }, status);
  } catch {
    if (status.isConnected) status.textContent = '暂时没有建议文案，可以直接写一句话。';
    return;
  }
  if (box.isConnected && !box.value) box.value = r.text;
});

on('stamp-lookup', () => {
  const accounts = A.data.stamp_accounts || [];
  sheet(
    '近 30 天集章明细',
    field('顾客昵称或编号', 'stamp-name', '', 'search', 'maxlength="24"', '例如 021') +
      '<div id="stamp-report"></div>',
  );
  const lookup = () => {
    const matched = accounts.filter((x) => x.name.includes(val('stamp-name')));
    $('stamp-report').innerHTML =
      matched
        .map(
          (u) =>
            `<details class="divider" ${matched.length === 1 ? 'open' : ''}><summary>${e(u.name)} · 现有 ${u.stamps} 章</summary>${stampLedger(A.data.orders.filter((o) => o.guest === u.id))}</details>`,
        )
        .join('') || '<p>未找到近 30 天点餐的顾客</p>';
  };
  $('stamp-name').oninput = lookup;
  lookup();
});
on('benefit', () => {
  const r = A.data.rules,
    ver = A.data.info.settings_ver;
  sheet(
    '门店福利',
    `<div class="stack">
 <div class="fields">${numField('集满几章送券', 'goal', r.goal) + cashField('集章奖励（元）', 'gift', amount(r.gift)) + numField('多少天未消费可发券', 'inactive', r.inactive) + cashField('回访金（元）', 'recall', amount(r.recall))}</div><details><summary>订阅礼、门槛和有效期</summary><div class="fields">${cashField('首次订阅礼，0 关闭', 'bonus', amount(r.bonus)) + cashField('订阅和回访满几元可用', 'minimum', amount(r.minimum)) + numField('赠券有效天数', 'days', r.days)}</div></details>
 ${hint('每份粉面默认集一章，可在菜单管理中单独设置参与菜品。门槛从下次交付生效。提醒须经顾客同意，单人每日一次，有有效回访金时不重复发放。')}</div>`,
    button('保存福利', 'save-benefit', '', 'primary'),
  );
  on('save-benefit', async () => {
    const rules = Object.fromEntries(
      Object.keys(r).map((k) => [k, (['goal', 'inactive', 'days'].includes(k) ? int : cents)(val(k))]),
    );
    await A.op('settings', { rules, ver });
    close();
    toast('福利已更新');
  });
});

on('auto-notice', async (id) => {
  await A.op('account', { action: 'notice', enabled: id === 'on', cver: A.data.user.cver });
  toast(id === 'on' ? '已开启通知' : '已取消，再集章也不会自动开启');
});
function scheduleList() {
  return `<section class="panel stack">${titleRow('定时送券', button('新建计划', 'plan-gift', '', 'green', 'calendar'), '审核通过后由店主确认。按北京时间发券，退订后不再发送。')}
 ${A.data.schedules
   .map(
     (
       p,
     ) => `<div class="inset stack"><div class="row"><b>${e(p.name)}</b>${chip(p.active ? '下次 ' + p.next_day : !p.approved_at ? '待审核 · 已暂停' : '已停止')}</div><div>${p.style} · 满 ${yuan(p.minimum)} 减 ${yuan(p.face)} · ${p.days} 天有效</div>
 <small>${p.absent} 天没来 · ${p.period ? '每 ' + p.period + ' 天' : '仅一次'}${p.last_run ? ' · ' + stamp(p.last_run) + ' 发出 ' + p.sent + ' 张' : ''}</small>
 ${p.note ? `<p>${e(p.note)}</p>` : ''}${p.approved_at ? `<small>店主确认于 ${stamp(p.approved_at)}</small>` : ''}
 <div class="actions">${button(p.active ? '编辑' : '编辑并审核', 'plan-gift', p.id, 'soft compact')}${p.active ? button('暂停', 'pause-gift', p.id, 'flat danger compact') : ''}</div></div>`,
   )
   .join('')}</section>`;
}
const planById = (id) => A.data.schedules.find((x) => x.id === +id);
on('pause-gift', async (id) => {
  const x = planById(id);
  await A.op('schedule', { action: 'pause', id: x.id, ver: x.ver });
  toast('已暂停，发过的券仍可使用');
});
on('plan-gift', (id) => {
  const old = planById(id);
  const p = old || {
    name: '街坊回店礼',
    style: '现金券',
    face: 300,
    minimum: 1500,
    period: 0,
    absent: A.data.rules.inactive,
    days: 7,
    note: '',
  };
  sheet(
    '定时送券',
    `<div id="giftEditor" class="stack">
 ${old?.active ? hint('修改确认前，原计划仍会执行。如需立即停止，请先暂停原计划。', 'warm') : ''}
 ${field('券名', 'giftName', p.name, 'text', 'maxlength="28"')}
 <div class="fields">${field('下次发券日期', 'giftWhen', p.next_day >= day() ? p.next_day : day(), 'date', 'min="' + day() + '"') + numField('间隔天数 · 0 仅一次', 'giftPeriod', p.period)}</div>
 <div class="fields">${numField('至少几天没来', 'giftAbsent', p.absent) + numField('有效天数', 'giftDays', p.days)}</div>
 <div class="fields">${select('赠券类型', 'giftKind', { 现金券: '现金券', 满减券: '满减券' }, p.style) + cashField('券额（元）', 'giftCost', amount(p.face))}</div>
 <div id="giftGate">${cashField('满多少可用（元）', 'giftMin', amount(p.minimum))}</div>
 ${area('给熟客的一句话（可选） · 自动附上券额和有效期', 'giftNote', p.note, 120)}
 <div class="actions">${button('帮我写一句', 'draft-gift', '', 'soft compact')}</div>
 <div id="giftStatus" aria-live="polite"></div>
 <small>间隔 0–365 天，未到店与有效期 1–365 天，最大券额 100 元。现金券消费满券额可用。已有回访券、今天已提醒、等餐中或投诉未处理的顾客会跳过。</small>
 <div id="giftScope" class="inset"></div></div>
 <div id="giftReview" aria-live="polite"></div>`,
    button('审核并预览', 'save-plan', '', 'primary'),
  );
  const editor = $('giftEditor'), review = $('giftReview'), status = $('giftStatus');
  const footer = editor.closest('dialog').querySelector('footer');
  const note = $('giftNote');
  let revision = 0;
  const refresh = () => {
    revision++;
    status.textContent = '';
    $('giftGate').hidden = val('giftKind') === '现金券';
    $('giftScope').textContent = '只发给已订阅且符合条件的顾客。每次发送前重新核对。';
  };
  editor.addEventListener('input', refresh);
  editor.addEventListener('change', refresh);
  refresh();
  const reset = () => {
    editor.style.display = '';
    review.replaceChildren();
    footer.innerHTML = button('审核并预览', 'save-plan', '', 'primary');
    note.focus();
  };
  on('draft-gift', async () => {
    const before = revision;
    const r = await infer('recall', { count: 1 }, status);
    if (!note.isConnected || before !== revision || editor.style.display === 'none') return;
    const use = () => {
      note.value = r.text;
      refresh();
      note.focus();
    };
    if (!val('giftNote')) use();
    else {
      status.innerHTML = `<p>${e(r.text)}</p>` + button('使用这句', 'use-gift-copy', '', 'soft compact');
      on('use-gift-copy', use);
    }
  });
  on('save-plan', async () => {
    const before = ++revision;
    const spec = {
      id: old?.id,
      ver: old?.ver,
      name: val('giftName'),
      style: val('giftKind'),
      minimum: val('giftKind') === '现金券' ? cents(val('giftCost')) : cents(val('giftMin')),
      face: cents(val('giftCost')),
      days: int(val('giftDays')),
      period: int(val('giftPeriod')),
      absent: int(val('giftAbsent')),
      next_day: val('giftWhen'),
      note: val('giftNote'),
    };
    status.scrollIntoView({ block: 'nearest' });
    const r = await infer('gift_review', spec, status);
    if (!editor.isConnected) return;
    if (before !== revision) {
      status.textContent = '内容有变化，请重新审核。';
      return;
    }
    if (!r.approved || !r.approval) {
      status.innerHTML = hint('审核未通过。' + r.text, 'warm');
      status.scrollIntoView({block: 'center'});
      return;
    }
    editor.style.display = 'none';
    review.innerHTML = `<div class="stack">
      <h3>顾客收到的完整消息</h3>
      <article class="inbox-letter"><p id="giftPreview">${e(r.preview)}</p></article>
      <small>${A.data.info.noticeRelay ? '站内通知同步到已绑定的演示 QQ。' : '发送至顾客的站内通知。'}有效期按每次实际发券日期顺延，其他文字保持不变。</small>
      <div class="inset stack"><b>${e(spec.name)} · ${e(spec.style)}</b>
      <span>已订阅且至少 ${spec.absent} 天没来的顾客</span>
      <span>${spec.next_day === day() ? '今天确认后即安排发放' : e(spec.next_day) + ' 开始'} · ${spec.period ? '每 ' + spec.period + ' 天一次' : '仅一次'} · 有效 ${spec.days} 天</span></div>
      ${hint('审核通过。' + r.text, '', 'check')}
      <small>请在 15 分钟内确认。返回修改后需重新审核。</small>
    </div>`;
    footer.innerHTML = button('返回修改', 'edit-gift', '', 'soft') +
      button('确认并启用', 'approve-plan', '', 'primary');
    review.closest('.sheet-main').scrollTop = 0;
    on('edit-gift', reset);
    on('approve-plan', async () => {
      if (!review.isConnected || !review.childElementCount || before !== revision)
        throw Error('请重新审核计划');
      const back = footer.querySelector('[data-do="edit-gift"]');
      back.disabled = true;
      try {
        await A.op('schedule', { ...spec, approval: r.approval, confirmed: true });
      } finally {
        back.disabled = false;
      }
      if (!review.isConnected) return;
      close();
      segment = 'plans';
      pageNumber = 0;
      A.render();
      toast('已确认，到期按预览内容发放');
    });
  });
});
