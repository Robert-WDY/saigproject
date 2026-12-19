import {
  A,
  $,
  e,
  ico,
  channel,
  channels,
  kinds,
  button,
  chip,
  area,
  select,
  check,
  hint,
  tabs,
  empty,
  row,
  on,
  sheet,
  close,
  toast,
  confirmSheet,
  find,
  val,
  day,
  serial,
  stamp,
  itemsText,
} from './ui.js';
import { reviewTools, qqReceipt } from './shift.js';
import { orderSheet, canRemedy, remedyInfo } from './orders.js';

let filter = 'todo',
  q = '',
  source = 'all';
const status = (r) =>
  r.reply ? (r.kind === 'bad' && !r.resolved ? '待跟进' : '已回复') : r.seen ? '处理中' : '待回复';
const score = (n) =>
  `<span class="stars" role="img" aria-label="${n} 星">${[1, 2, 3, 4, 5].map((i) => `<span class="${i <= n ? 'on' : ''}">${ico('star', 15)}</span>`).join('')}</span>`;
const sorted = () =>
  A.data.reviews
    .slice()
    .sort(
      (a, b) =>
        Number(!b.reply && b.kind === 'bad') - Number(!a.reply && a.kind === 'bad') ||
        b.risk - a.risk ||
        b.created.localeCompare(a.created),
    );
const matching = (r, tab) =>
  tab === 'all' ||
  (tab === 'todo' && !r.reply) ||
  (tab === 'sent' && r.reply) ||
  (tab === 'follow' && r.reply && r.kind === 'bad' && !r.resolved) ||
  tab === r.kind;
function contents() {
  const list = sorted().filter(
    (r) =>
      matching(r, filter) &&
      (source === 'all' || r.channel === source) &&
      [r.text, r.topic, r.reply, r.draft, channels[r.channel]].join('').includes(q),
  );
  return (
    list
      .map(
        (r) => `<article class="panel review-row">
     <div class="grow">
       <div class="source">${channel(r.channel)}${chip(r.stars >= 4 && r.kind === 'bad' ? '高星投诉' : kinds[r.kind], r.kind)}${score(r.stars)}
       <small>${e(r.topic)}</small>${qqReceipt(r) ? chip(qqReceipt(r), qqReceipt(r) === 'QQ 已发出' ? 'good' : 'warm') : ''}${r.risk ? chip('优先核查', 'bad') : ''}
       <small>${stamp(r.created)}${r.sample ? ' · 示例' : ''}</small></div>
       <p class="quote">${e(r.text)}</p>
       ${r.reply ? `<div class="merchant-reply">${e(r.reply)}</div>` : ''}
       ${r.result ? `<small>内部记录 · ${e(r.result)}</small>` : ''}
     </div>
     <div class="review-buttons">${chip(status(r), !r.reply && r.kind === 'bad' ? 'bad' : status(r) === '待跟进' ? 'warm' : '')}
     ${button(!r.reply ? '查看并回复' : status(r) === '待跟进' ? '记录跟进' : '详情', 'review', r.id, !r.reply ? 'primary' : '', 'message-circle-reply')}</div>
    </article>`,
      )
      .join('') ||
    empty('这里暂时没有评价', filter === 'todo' ? '有新反馈时会自动显示' : '换个条件看看', 'message-square')
  );
}
export function reviewsPage() {
  const r = A.data.reviews;
  const labels = Object.fromEntries(
    Object.entries({
      todo: '待回复',
      follow: '待跟进',
      bad: '差评',
      mid: '中评',
      good: '好评',
      sent: '已回复',
      all: '全部',
    }).map(([v, label]) => [v, label + ' ' + r.filter((x) => matching(x, v)).length]),
  );
  const count = {};
  r.filter(
    (x) =>
      x.kind === 'bad' &&
      x.created.slice(0, 10) >= new Date(Date.parse(day()) - 6 * 86400000).toISOString().slice(0, 10),
  ).forEach((x) => (count[x.topic] = (count[x.topic] || 0) + 1));
  const top = Object.entries(count)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  return `<div class="section-stack">
    ${reviewTools()}
    <div class="tools">${tabs(labels, filter, 'review-filter', 'scroll')}
    </div><div class="tools review-tools"><div class="actions">${tabs({ all: '所有渠道', ...channels }, source, 'review-source', 'plain')}</div>
    <label class="search">${ico('search', 18)}<input id="reviewSearch" aria-label="搜索评价" placeholder="搜索原文、回复或问题" value="${e(q)}"></label></div>
    ${top.length ? `<div class="focus-topics"><strong>近 7 天常见问题</strong>${top.map(([t, n]) => button(t + ' ' + n, 'review-topic', t, 'flat compact')).join('')}${button('提醒后厨', 'kitchen-note', '', 'flat red', 'pin')}</div>` : ''}
    <div id="reviewRows" class="stack">${contents()}</div>
    <p class="fine">按星级和反馈内容分类，店主可修正。只有确认的回复会出现在原订单。含“示例”的历史记录只供演练。</p></div>`;
}
on('review-filter', (id) => {
  filter = id;
  A.render();
});
on('review-source', (id) => {
  source = id;
  A.render();
});
on('review-topic', (id) => {
  filter = 'all';
  q = id;
  source = 'all';
  A.render();
});
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'reviewSearch') {
    q = val('reviewSearch');
    $('reviewRows').innerHTML = contents();
  }
  if (ev.target.id === 'replyText') {
    $('draftInfo').textContent = '手动修改 · 可先保存草稿';
  }
});
const reviewIntro = (
  r,
) => `<div class="source">${channel(r.channel)}${score(r.stars)}${chip(r.stars >= 4 && r.kind === 'bad' ? '高星投诉' : kinds[r.kind], r.kind)}<span>${e(r.topic)}</span></div>
  <div class="review-quote"><p>${e(r.text)}</p><small>${stamp(r.created)}${r.sample ? ' · 示例评价' : ''}</small></div>`;
const draftKey = (r) => 't03.draft.' + A.shop + '.' + r.id + '.' + r.ver;
import { infer } from './model.js';
// Prepare at most one alternate for the open model draft, with no silent replacement of typed text.
let prepared;
function alternate(r, previous) {
  const key = draftKey(r) + '|' + previous;
  if (prepared?.key === key && prepared.expires > Date.now()) return prepared.request;
  const request = infer('review', { id: r.id, previous });
  prepared = { key, expires: Date.now() + 90000, request };
  request.catch(() => {
    if (prepared?.request === request) prepared = null;
  });
  return request;
}
export function openReview(id, override = null) {
  const r = find('reviews', id);
  if (!r) return;
  const o = r.oid ? find('orders', r.oid) : null;
  const versions = A.data.versions.filter((v) => v.review === r.id);
  const stored = sessionStorage.getItem(draftKey(r));
  const text = override ?? stored ?? r.draft;
  const past =
    versions.length > 1
      ? `<details><summary>查看 ${versions.length} 次回复记录</summary>${versions.map((v) => `<p>${e(v.content)}</p><small>${stamp(v.created)}</small>`).join('')}</details>`
      : '';
  const needsFollow = r.kind === 'bad' && r.reply && !r.resolved;
  sheet(
    r.reply ? '回复与跟进' : '处理评价',
    `<div class="stack">
    ${reviewIntro(r)}
    ${r.stars >= 4 && r.kind === 'bad' ? hint('星级较高，文字里可能有投诉或反讽，请核对原文。', 'warm') : ''}
    ${r.risk ? hint('需优先人工核查，保留订单信息并检查同批出品。', 'warm', 'triangle-alert') : ''}
    ${
      o
        ? `<div class="inset">${row(`<b>${serial(o)} · ${e(itemsText(o))}</b>`, button('看原单', 'review-order', r.id, 'soft compact'))}
    ${o.note ? `<small>下单备注 · ${e(o.note)}</small>` : ''}${remedyInfo(o)}</div>`
        : ''
    }
    <div class="tools">${select('分类有误可修正', 'classify', kinds, r.kind)}
      ${chip(status(r))}</div>
    ${r.reply ? `<div class="merchant-reply"><strong>已回复 · ${stamp(r.replied)}</strong><p>${e(r.reply)}</p></div>${past}` : ''}
    ${needsFollow ? hint('顾客已经收到回复。记录店内处理结果后，这条反馈才会移出待跟进。', 'warm', 'clipboard-list') : ''}
    ${r.result ? hint('内部跟进 · ' + r.result, 'ok', 'check-check') : ''}
    ${area(r.reply ? '修改回复' : '给顾客的回复草稿', 'replyText', text, 260)}
    <div class="tools"><small id="draftInfo">${stored ? '已恢复本机未发草稿' : r.engine === 'pending' ? '正在拟稿，可先手写' : r.engine === 'failed' ? '未能拟稿，可重试或手写' : /^(qwen|deepseek)/.test(r.engine) ? '模型草稿，请核对' : '请核对后发布'}</small>
    <div class="actions">${button('换一条', 'suggest', id, 'flat', 'refresh-cw') + button('保存草稿', 'save-draft', id, 'flat', 'save')}</div></div>
    <div id="reviewConflict"></div></div>`,
    (needsFollow ? button('记录跟进', 'follow-review', id, 'green', 'clipboard-check') : '') +
      button(
        r.reply ? '核对修改' : '一键发布到' + channels[r.channel],
        r.reply || r.risk ? 'preview-reply' : 'quick-reply',
        id,
        'primary',
        'send',
      ),
    { cleanup: () => (A.syncSheet = null) },
  );
  const textarea = $('replyText');
  if (!r.reply && text && text === r.draft && /^(qwen|deepseek)/.test(r.engine)) {
    setTimeout(() => {
      if (textarea.isConnected && textarea.value === text) alternate(r, text);
    }, 500);
  }
  $('replyText').oninput = () => sessionStorage.setItem(draftKey(r), $('replyText').value);
  A.syncSheet = () => {
    const fresh = find('reviews', r.id);
    if (!fresh) {
      close();
      toast('这条评价已删除');
      return;
    }
    if (
      r.engine === 'pending' &&
      fresh &&
      fresh.engine !== 'pending' &&
      fresh.ver === r.ver &&
      $('replyText')
    ) {
      openReview(id, $('replyText').value || null);
      return;
    }
    if ($('reviewConflict') && find('reviews', r.id)?.ver !== r.ver) {
      $('reviewConflict').innerHTML = hint(
        '这条评价刚被另一位店员处理。已保留输入，请重新打开核对。',
        'warm',
      );
    }
  };
  async function change(action, payload = {}) {
    await A.op('reply', { id: r.id, ver: r.ver, action, ...payload });
    sessionStorage.removeItem(draftKey(r));
  }
  $('classify').onchange = async () => {
    const kind = val('classify'),
      draft = val('replyText');
    try {
      await change('classify', { kind });
      openReview(id, draft !== r.draft ? draft : null);
      toast('已修正分类');
    } catch (err) {
      $('classify').value = r.kind;
      toast(err.message, 'error');
    }
  };
  on('review-order', () => orderSheet(o.id, r.id));
  on('suggest', async () => {
    const input = $('replyText'),
      prev = input.value;
    const marker = $('draftInfo');
    marker.textContent = '正在改写…';
    let res;
    try {
      res = await alternate(r, prev);
    } catch (err) {
      marker.textContent = err.message;
      return;
    }
    if (input.value === prev)
      marker.textContent = res.model + ' · ' + (res.elapsed / 1000).toFixed(1) + ' 秒 · 请核对';
    if (
      !input.isConnected &&
      $('replyText') &&
      document.querySelector('#sheet [data-do="suggest"]')?.dataset.id === String(id) &&
      !sessionStorage.getItem(draftKey(r))
    ) {
      openReview(id, res.text);
      sessionStorage.setItem(draftKey(r), res.text);
      return;
    }
    if (input.isConnected && prev === input.value) {
      input.value = res.text;
      sessionStorage.setItem(draftKey(r), res.text);
    }
  });
  on('save-draft', async () => {
    await change('draft', { text: val('replyText') });
    close();
    toast('草稿已保存，顾客还看不到');
  });
  on('quick-reply', async () => {
    await change('confirm', { confirmed: true, text: val('replyText') });
    close();
    toast('已回到' + channels[r.channel] + '原评价');
  });
  on('preview-reply', () => {
    const final = val('replyText');
    if (!final) throw Error('请先写下回复');
    if (final === r.reply) throw Error('回复没有变化，不需要重复发送');
    confirmSheet(
      '核对后再回复',
      reviewIntro(r) +
        `<div class="merchant-reply"><strong>店主回复</strong><p>${e(final)}</p></div>` +
        hint(
          r.sample
            ? '确认后同步到对应模拟平台评价区。'
            : '确认后，顾客可在' + channels[r.channel] + '模拟订单与门店网页看到回复。',
          'warm',
          'eye',
        ),
      '确认发送',
      async () => {
        const panel = $('dialogBody').firstElementChild;
        await change('confirm', { confirmed: true, text: final });
        if (!panel.isConnected) {
          toast('店主回复已同步到原单');
          return;
        }
        if (r.kind === 'bad' && !r.resolved) {
          sheet(
            '已回复，店里怎么改？',
            hint('回复已保存。可以给后厨加一条提醒，或稍后在“待跟进”处理。', 'ok', 'check-check'),
            button('稍后处理', 'close') +
              (canRemedy(o) ? button('补送或重做', 'arrange', o.id, 'green', 'cooking-pot') : '') +
              button('记录跟进', 'follow-review', id, 'primary'),
          );
        } else {
          close();
          toast('已保存并同步回复');
        }
      },
      () => openReview(id, final),
    );
  });
}
on('review', (id) => openReview(id));
on('follow-review', (id) => {
  const r = find('reviews', id);

  const settingsVer = A.data.info.settings_ver,
    tip = (r.advice || '').slice(0, 70);
  sheet(
    '记录内部处理结果',
    `<div class="stack">${reviewIntro(r)}
    ${area('处理结果（仅店内可见）', 'followNote', '', 160, '如已核对打包清单，并更换餐盒')}
    ${check('同步置顶提醒给后厨', 'pinNote', !!tip)}
    ${area('当班提醒 · 将替换原有置顶', 'pinText', tip, 70)}
    ${A.data.info.kitchen_note ? hint('原提醒 · ' + A.data.info.kitchen_note) : ''}</div>`,
    button('稍后处理', 'close') + button('标记已跟进', 'save-follow', '', 'primary'),
  );
  on('save-follow', async () => {
    await A.op('reply', {
      id: r.id,
      ver: r.ver,
      action: 'resolve',
      result: val('followNote'),
      settingsVer,
      pin: $('pinNote').checked ? val('pinText') : '',
    });
    close();
    toast('已记录处理结果');
  });
});
on('write', (id) => {
  const o = find('orders', id);
  let stars = 0;
  const draw = () =>
    [1, 2, 3, 4, 5]
      .map((i) =>
        button(
          '',
          'stars',
          i,
          'square flat ' + (i <= stars ? 'on' : ''),
          'star',
          false,
          'aria-label="' + i + ' 星" aria-pressed="' + (i === stars) + '"',
        ),
      )
      .join('') + `<span>${['请选择', '很不满意', '不满意', '一般', '满意', '很满意'][stars]}</span>`;
  sheet(
    '这次吃得怎么样？',
    `<div class="stack">
    <div class="source">${channel(o.channel)}<strong>${serial(o)}</strong>${e(itemsText(o))}</div>
    <div class="rating" id="rating">${draw()}</div>
    ${area('写下这次的用餐感受', 'reviewInput', '', 400, '口味、等餐、包装或店员服务……')}
    <small>评价将送至模拟门店。请勿填写真实姓名、电话或地址。</small></div>`,
    button('提交评价', 'submit-review', '', 'primary', 'send'),
  );
  on('stars', (val) => {
    stars = Number(val);
    $('rating').innerHTML = draw();
  });
  on('submit-review', async () => {
    if (!stars) throw Error('请点星星选择评分');
    await A.op('feedback', { id: o.id, stars, text: val('reviewInput') });
    close();
    orderSheet(o.id);
    toast('评价已送达，店主的回复会显示在这笔订单里');
  });
});
