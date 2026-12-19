import {
  A,
  $,
  e,
  ico,
  channel,
  channels,
  button,
  chip,
  iconBtn,
  area,
  select,
  field,
  check,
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
  stamp,
  amount,
  cashField,
  numField,
  cents,
  int,
  download,
  copy,
} from './ui.js';
import { trend } from './shift.js';
import { spokenOrder } from './cart.js';
import { infer } from './model.js';

let period = '1',
  ledgerType = 'all',
  display = 30,
  activeDay = '',
  activeChannel = '',
  inputText = '',
  lines = [];
const days = () => A.data.daily.slice(0, Number(period));
const values = () => {
  const d = days(),
    start = d.at(-1).day;
  return A.data.ledger.filter(
    (l) =>
      (!activeChannel || l.channel === activeChannel) &&
      (activeDay ? l.created.startsWith(activeDay) : l.created >= start) &&
      (ledgerType === 'all' ||
        (ledgerType === 'voucher' && ['购券', '退券'].includes(l.kind)) ||
        (ledgerType === 'counter' && ['线下补收', '进货支出', '经营支出', '撤销'].includes(l.kind)) ||
        (ledgerType === 'order' && ['餐费', '退餐'].includes(l.kind))),
  );
};
function sum(key) {
  return days().reduce((a, d) => a + d[key], 0);
}
function channelSummary() {
  const w = A.data.wallet;
  const range = days().filter((d) => !activeDay || d.day === activeDay);
  return `<section class="panel" id="byChannel">
    ${titleRow((activeDay ? activeDay + ' · ' : '') + '按收款渠道对账', activeChannel ? button('全部渠道', 'book-channel', '', 'soft') : '')}
    <div class="daily heading"><span>渠道</span><span>餐费</span><span>售券</span><span>支出</span><span>净额</span></div>
    ${Object.keys(channels)
      .map(
        (ch) =>
          `<button data-do="book-channel" data-id="${ch}" aria-pressed="${activeChannel === ch}" class="daily ${activeChannel === ch ? 'active' : ''}"><span>${channels[ch]}</span>${['meals', 'prepaid', 'expense', 'net'].map((k) => `<span>${amount(range.reduce((n, d) => n + d.channels[ch][k], 0))}</span>`).join('')}</button>`,
      )
      .join('')}
    <p class="muted">选渠道筛选下方流水。比如在美团买券、到店补差价，售券款归美团，补款归门店。</p>
    ${w.openCount ? hint('目前有 ' + w.openCount + ' 张付费券未用，共预收 ' + yuan(w.openCash) + '。' + (w.expired ? '其中 ' + w.expired + ' 张已过期，仍可退。' : '顾客可在券包内退回。'), 'warm', 'ticket-percent') : ''}
  </section>`;
}
export function books() {
  const list = values();
  const reversed = new Set(A.data.ledger.filter((l) => l.correction).map((l) => l.correction));
  return `<div class="section-stack">
    <div class="tools">${tabs({ 1: '今日', 7: '近 7 天', 30: '近 30 天' }, period, 'period')}
    <div class="actions">${button('导出明细', 'export', '', '', 'download')}${button('记一笔', 'manual', '', 'primary', 'mic')}</div></div>
    <section class="stats">
      ${[
        ['餐费净收', 'meals'],
        ['售券净收', 'prepaid'],
        ['全部支出', 'expense'],
        ['收支净额', 'net'],
      ]
        .map(([label, key]) => `<div><small>${label}</small><strong>${yuan(sum(key))}</strong></div>`)
        .join('')}
    </section>
    ${trend(days())}
    ${hint('本期已退 ' + yuan(sum('refunds')) + '。售券款只在购买时入账，核销只收差价。已登记的房租、人工等已扣除，未登记的成本未扣，净额不代表利润。', '', 'banknote')}
    ${
      period !== '1'
        ? `<section class="panel"><details ${period === '7' ? 'open' : ''}><summary>逐日收支 · 选日期查看流水</summary>
    <div class="daily heading"><span>日期</span><span>餐费</span><span>售券</span><span>支出</span><span>净额</span></div>
    ${days()
      .map(
        (d) =>
          `<button class="daily ${activeDay === d.day ? 'active' : ''}" data-do="day" data-id="${d.day}"><span>${d.day.slice(5)}</span>${['meals', 'prepaid', 'expense', 'net'].map((k) => '<span>' + amount(d[k]) + '</span>').join('')}</button>`,
      )
      .join('')}</details></section>`
        : ''
    }
    ${channelSummary()}
    <section class="panel" id="cashLedger">
      ${titleRow((activeDay || '') + (channels[activeChannel] || '收支') + '流水 · ' + list.length + ' 笔', activeDay ? button('看全部日期', 'day', '', 'soft') : '')}
      ${tabs({ all: '全部', order: '订单', voucher: '售券', counter: '补记' }, ledgerType, 'ledger-type', 'scroll')}
      ${
        list
          .slice(0, display)
          .map(
            (l) => `<div class="list-row">
        <div class="list-icon ${l.amount < 0 ? 'coral' : ''}">${ico(l.amount < 0 ? 'arrow-up-right' : 'arrow-down-right')}</div>
        <div class="grow"><strong>${e(l.kind)}</strong> ${channel(l.channel)} ${l.sample ? chip('示例') : ''}
         <p>${e(l.label)}</p><small>${stamp(l.created)} · 流水 ${l.id}${l.ticket ? ' · 券单 ' + l.ticket : ''}</small></div>
        <div class="right"><strong class="${l.amount < 0 ? 'red' : 'green-text'}">${l.amount > 0 ? '+' : ''}${yuan(l.amount)}</strong>
        ${
          l.oid && find('orders', l.oid)
            ? button('看餐单', 'order', l.oid, 'flat compact')
            : ['线下补收', '进货支出', '经营支出'].includes(l.kind) && !l.sample
              ? reversed.has(l.id)
                ? chip('已冲回')
                : button('撤销', 'correct', l.id, 'flat compact')
              : ''
        }</div></div>`,
          )
          .join('') || empty('暂无这类流水', '接单和售券后会自动入账', 'notebook-pen')
      }
      ${list.length > display ? button('再看 30 笔', 'more-ledger', '', 'soft') : ''}
    </section></div>`;
}
on('period', (id) => {
  period = id;
  display = 30;
  activeDay = '';
  activeChannel = '';
  A.render();
});
on('book-channel', (id) => {
  activeChannel = activeChannel === id ? '' : id;
  display = 30;
  A.render();
});
on('day', (id) => {
  activeDay = id;
  display = 30;
  A.render();
});
on('ledger-type', (id) => {
  ledgerType = id;
  display = 30;
  A.render();
});
on('more-ledger', () => {
  display += 30;
  A.render();
});
on('export', () => {
  const escape = (v) =>
    '"' +
    (typeof v === 'string' && /^\s*[=+\-@\t\r]/.test(v) ? "'" : '') +
    String(v ?? '').replaceAll('"', '""') +
    '"';
  const data = [
    ['流水号', '时间', '渠道', '类型', '内容', '金额（元）', '订单', '券单', '示例记录'],
    ...values().map((r) => [
      r.id,
      r.created,
      channels[r.channel],
      r.kind,
      r.label,
      r.amount / 100,
      r.oid,
      r.ticket,
      r.sample ? '是' : '否',
    ]),
  ];
  download(
    '陶仙居-' + (activeDay || day()) + '-收支.csv',
    '\ufeff' + data.map((line) => line.map(escape).join(',')).join('\r\n'),
    'text/csv;charset=utf-8',
  );
});
on('correct', (id) => {
  const item = find('ledger', id);
  confirmSheet(
    '确认撤销这条补记？',
    `<p>${e(item.label)} · ${yuan(item.amount)}</p>` +
      hint('原记录保留，另记一笔反向流水，食材库存也会冲回。'),
    '确认撤销',
    async () => {
      await A.op('correct', { id: item.id });
      close();
      toast('已记入反向流水');
    },
  );
});

let capture = null;
const WebAudio = window.AudioContext || window.webkitAudioContext;
let recognition = 0;
export function stopAudio() {
  if (!capture) return;
  const { media, ctx, processor, timer } = capture;
  clearTimeout(timer);
  clearInterval(capture.previewTimer);
  processor.disconnect();
  media.getTracks().forEach((t) => t.stop());
  ctx.close().catch(() => {});
  capture = null;
}
function pcmFrom(samples, rate) {
  const ratio = rate / 16000,
    n = Math.min(480000, Math.floor(samples.length / ratio)),
    pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const j = Math.floor(i * ratio),
      k = Math.max(j + 1, Math.floor((i + 1) * ratio));
    let v = 0;
    for (let m = j; m < k; m++) v += samples[m];
    pcm[i] = Math.round(32767 * Math.max(-1, Math.min(1, v / (k - j))));
  }
  return pcm.buffer;
}
async function recognize(pcm, node = $('voice-status'), live = null) {
  if (!node || node !== $('voice-status')) return;
  const id = ++recognition;
  const original = live ? live.last : $('speech').value;
  node.textContent = '正在识别…';
  try {
    const result = await A.op('listen', pcm, true);
    if (node !== $('voice-status') || id !== recognition) return;
    if ($('speech').value !== original) {
      node.textContent = '已保留你新输入的文字。录音识别结果为「' + result.text + '」';
      return;
    }
    if ($('chat-compose')) {
      const text = (original.trim() ? original.trim() + '，' : '') + result.text;
      if (text.length > 240) {
        node.textContent = '这段话超过 240 字，请分两次说。';
        return;
      }
      $('speech').value = text;
      $('speech').dispatchEvent(new Event('input', { bubbles: true }));
      node.textContent = '已转成文字，修改后再发送';
      return;
    }
    $('speech').value = live ? live.prefix + result.text : result.text;
    if (A.role === 'guest') {
      node.textContent = '已转成文字，未付款';
      await spokenOrder(result.text);
      return;
    }
    inputText = $('speech').value;
    lines = [];
    showLines();
    node.textContent = '可以修改文字，确认后提取收支。';
    if (!live) {
      $('journal').classList.add('captured');
      await parse();
    }
  } catch (err) {
    if (node === $('voice-status') && id === recognition) node.textContent = err.message;
  }
}
function recordingPcm(rec) {
  const samples = new Float32Array(rec.parts.reduce((n, a) => n + a.length, 0));
  let offset = 0;
  for (const part of rec.parts) {
    samples.set(part, offset);
    offset += part.length;
  }
  return pcmFrom(samples, rec.ctx.sampleRate);
}
async function previewSpeech(rec) {
  if (capture !== rec || rec.waiting || rec.last !== rec.field.value || rec.finished) return;
  const pcm = recordingPcm(rec);
  if (pcm.byteLength < 12800) return;
  rec.waiting = A.op('listen', pcm, true);
  try {
    const { text } = await rec.waiting;
    if (capture !== rec || !rec.field.isConnected || rec.last !== rec.field.value) return;
    rec.field.value = rec.last = rec.prefix + text;
    rec.field.scrollTop = rec.field.scrollHeight;
    inputText = rec.last;
  } catch {
    /* A short pause may yield no words. Retry the complete utterance on stop. */
  } finally {
    rec.waiting = null;
  }
}
async function doneRecording() {
  const rec = capture;
  if (!rec || rec.finished) return;
  rec.finished = true;
  const pcm = recordingPcm(rec),
    trigger = $('record'),
    node = $('voice-status');
  stopAudio();
  if ($('chat-compose')) {
    trigger.innerHTML = ico('mic');
    trigger.setAttribute('aria-label', '语音输入');
  } else trigger.innerHTML = ico('mic') + (rec.live ? '继续说' : '重新录音');
  trigger.classList.remove('solid', 'danger');
  trigger.disabled = true;
  if (rec.live) {
    rec.field.readOnly = false;
    node.textContent = '正在核对最后一句…';
    if (rec.waiting) await rec.waiting.catch(() => {});
  }
  try {
    if (pcm.byteLength < 12800) {
      node.textContent = '录音太短，请再说一次';
      return;
    }
    await recognize(pcm, node, rec.live ? rec : null);
  } finally {
    trigger.disabled = false;
    if (rec.live && trigger.isConnected) {
      $('journal').classList.remove('hearing');
      $('journal').classList.add('captured');
      if (!rec.field.value.trim()) $('journal').classList.remove('captured');
    }
  }
}
on('record', async () => {
  if (capture) {
    await doneRecording();
    return;
  }
  if (!WebAudio || !navigator.mediaDevices?.getUserMedia)
    throw Error('麦克风需要本机或 HTTPS，当前可用键盘语音输入或导入音频');
  const trigger = $('record');
  if ($('journal') || $('chat-compose')) $('voice-status').textContent = '正在打开麦克风…';
  let media;
  try {
    media = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    if (trigger !== $('record')) return;
    $('voice-status').textContent = '';
    $('journal')?.classList.add('captured');
    throw Error('无法使用麦克风，可在浏览器允许录音，或直接输入');
  }
  if (trigger !== $('record')) {
    media.getTracks().forEach((t) => t.stop());
    return;
  }
  let ctx, source, processor;
  try {
    ctx = new WebAudio();
    await ctx.resume();
    if (trigger !== $('record')) throw Error();
    source = ctx.createMediaStreamSource(media);
    processor = ctx.createScriptProcessor(4096, 1, 1);
  } catch {
    media.getTracks().forEach((t) => t.stop());
    ctx?.close().catch(() => {});
    if (trigger !== $('record')) return;
    throw Error('当前无法开启麦克风，请改用录音文件或输入文字。');
  }
  const parts = [];
  processor.onaudioprocess = (ev) => parts.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
  source.connect(processor);
  processor.connect(ctx.destination);
  const field = $('speech'),
    live = !!$('journal');
  const rec = (capture = {
    parts,
    ctx,
    media,
    processor,
    field,
    live,
    prefix: field.value.trim() ? field.value.trim() + '，' : '',
    last: field.value,
    timer: setTimeout(doneRecording, 29500),
  });
  if (live) {
    ++recognition;
    lines = [];
    showLines();
    $('journal').classList.add('hearing');
    field.readOnly = true;
    rec.previewTimer = setInterval(() => previewSpeech(rec), 1800);
  }
  if ($('chat-compose')) {
    trigger.innerHTML = ico('circle-stop', 24);
    trigger.setAttribute('aria-label', '结束并识别');
  } else trigger.innerHTML = ico('circle-stop', live ? 32 : 18) + (live ? '说完了' : '结束并识别');
  trigger.classList.add('solid', 'danger');
  $('voice-status').textContent = live
    ? '正在听，点一下结束 · 最长 30 秒'
    : '正在录音，最长 30 秒。说完请点结束。';
});
// Uncompressed PCM WAV works even in browsers without Web Audio. Walk RIFF
// chunks since metadata can occur between the format and the actual samples.
function wavePCM(buffer) {
  const view = new DataView(buffer);
  const u32 = (i) => view.getUint32(i, true);
  const u16 = (i) => view.getUint16(i, true);
  if (buffer.byteLength < 44 || u32(0) !== 0x46464952 || u32(8) !== 0x45564157) return null;
  let channels = 0,
    rate = 0;
  for (let pos = 12; pos + 8 <= buffer.byteLength; ) {
    const name = u32(pos),
      size = u32(pos + 4),
      data = pos + 8;
    if (data + size > buffer.byteLength) return null;
    if (name === 0x20746d66) {
      if (size < 16 || u16(data) !== 1 || u16(data + 14) !== 16) return null;
      channels = u16(data + 2);
      rate = u32(data + 4);
      if (![1, 2].includes(channels) || rate < 8000 || rate > 96000) return null;
    }
    if (name === 0x61746164 && channels) {
      const frames = size / (2 * channels);
      if (!Number.isInteger(frames)) return null;
      if (frames > rate * 30.5) throw Error('请选取 30 秒以内的录音');
      if (channels === 1 && rate === 16000) return buffer.slice(data, data + size);
      const mono = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        const j = data + i * 2 * channels;
        mono[i] =
          (channels === 1
            ? view.getInt16(j, true)
            : (view.getInt16(j, true) + view.getInt16(j + 2, true)) / 2) / 32768;
      }
      return pcmFrom(mono, rate);
    }
    pos = data + size + (size % 2);
  }
  return null;
}
async function decode(buffer, node) {
  if (!node || node !== $('voice-status')) return;
  const pcm = wavePCM(buffer);
  if (pcm) return recognize(pcm, node);
  if (!WebAudio) throw Error('此浏览器仅支持 16 位 PCM WAV 录音，也可直接输入文字。');
  const ctx = new WebAudio();
  try {
    const audio = await ctx.decodeAudioData(buffer).catch(() => {
      throw Error('无法读取录音，请改用 WAV 或直接输入文字。');
    });
    if (audio.duration > 30.5) throw Error('请选取 30 秒以内的录音');
    await recognize(pcmFrom(audio.getChannelData(0), audio.sampleRate), node);
  } finally {
    ctx.close().catch(() => {});
  }
}
on('sample', async () => {
  const node = $('voice-status');
  const response = await fetch('static/sample.wav');
  if (!response.ok) throw Error('样例录音暂时无法打开，请直接输入文字。');
  await decode(await response.arrayBuffer(), node);
});
on('dictate', () =>
  sheet(
    '说一句点单',
    `<div class="stack">
${A.data.voice ? button('开始说话', 'record', '', 'green', 'mic', false, 'id="record"') : ''}
<span id="voice-status" class="muted">${A.data.sharedVoice ? '使用本站语音识别，请只说模拟内容。' : '也可以用键盘语音输入。'}识别后直接加购，请核对菜品、数量和忌口再付款。</span>
${area('要吃什么', 'speech', '', 86, '两碗鱼籽炸酱面，一碗换粉不要辣')}<div id="speechStatus"></div>
</div>`,
    button('加入餐单', 'spoken', '', 'primary'),
    { cleanup: stopAudio },
  ),
);
on('spoken', () => spokenOrder(val('speech')));
function manual() {
  sheet(
    '记一笔',
    `<div id="journal" class="stack ${inputText || lines.length || !(A.data.voice && WebAudio && navigator.mediaDevices?.getUserMedia) ? 'captured' : ''}">
    ${A.data.voice && WebAudio && navigator.mediaDevices?.getUserMedia ? button('点一下说话', 'record', '', 'green', 'mic', false, 'id="record"') : ''}
    <div id="voice-status" role="status">${A.data.voice && WebAudio && navigator.mediaDevices?.getUserMedia ? '卖了什么、进了什么，可以一起说。' : '可直接输入，也可用键盘语音。'}</div>
    <div class="voice-extra actions">${A.data.voice ? button('试用样例录音', 'sample', '', 'flat compact', 'play') + '<label class="btn flat compact">导入录音<input class="sr" type="file" id="audioFile" accept="audio/*"></label>' : ''}</div>
    ${button('手动输入', 'type-entry', '', 'flat compact')}
    ${area('记账内容', 'speech', inputText, 380, '卖了两碗鱼籽炸酱面，进了十斤鲜面条花了三十块')}
    <div class="actions journal-actions">${button('提取收支', 'parse', '', 'primary', 'list-checks') + button('手动加一笔', 'add-line', '', 'flat', 'plus')}</div>
    <div id="speechStatus"></div><div id="parsed"></div></div>`,
    button('核对入账', 'pre-ledger', '', 'primary'),
    { wide: true, cleanup: stopAudio },
  );
  on('type-entry', () => {
    $('journal').classList.add('captured');
    $('speech').focus();
  });
  if ($('audioFile'))
    $('audioFile').onchange = async () => {
      const f = $('audioFile').files[0];
      const node = $('voice-status');
      if (!f) return;
      try {
        if (f.size > 8000000) throw Error('录音过大，请选择较短的音频');
        await decode(await f.arrayBuffer(), node);
      } catch (err) {
        if (node === $('voice-status')) node.textContent = err.message;
      }
    };
  $('speech').oninput = () => {
    $('journal').classList.add('captured');
    inputText = $('speech').value;
    lines = [];
    showLines();
  };
  showLines();
}
on('manual', () => {
  inputText = '';
  lines = [];
  manual();
});

async function parse() {
  if (capture || $('record')?.disabled) throw Error('请等录音完成');
  inputText = val('speech');
  const field = $('speech'),
    text = inputText;
  if (!text) throw Error('先说一句或输入内容');
  const trigger = $('journal').querySelector('[data-do="parse"]');
  if (trigger.disabled) return;
  trigger.disabled = true;
  let r;
  try {
    r = await infer('ledger', { text }, $('speechStatus'));
  } finally {
    trigger.disabled = false;
  }
  if (!field.isConnected || text !== val('speech')) return;
  if (!r.lines.length) throw Error(r.text || '请核对项目和金额');
  lines = r.lines.map((x, i) => ({ ...x, index: i + 1, note: i ? '' : r.text }));
  showLines();
}
on('parse', parse);
function collect() {
  lines = lines.map((line, i) => ({
    ...line,
    kind: val('kind' + i),
    expenseOnly: false,
    name: val('name' + i),
    qty: Number(val('qty' + i)),
    unit: val('unit' + i),
    cents: cents(val('money' + i)),
  }));
}
function showLines() {
  const has = lines.length > 0;
  $('journal').classList.toggle('has-lines', has);
  $('dialogBody').querySelector('footer').hidden = !has;
  $('parsed').innerHTML = lines
    .map(
      (r, i) => `<div class="inset stack">
    ${row('<strong>明细 ' + (i + 1) + '</strong>', iconBtn('移除明细 ' + (i + 1), 'del-line', 'x', i, 'flat'))}
    ${r.note ? hint(r.note, 'warm') : ''}<div class="fields">${select('收支', 'kind' + i, { sale: '线下补收', buy: '进货支出', expense: '经营支出' }, r.kind) + field('项目', 'name' + i, r.name)}</div>
    <div class="fields three">${cashField('数量', 'qty' + i, r.qty) + field('单位', 'unit' + i, r.unit) + cashField('合计（元）', 'money' + i, r.cents ? amount(r.cents) : '')}</div>
  </div>`,
    )
    .join('');
}
on('add-line', () => {
  collect();
  lines.push({ name: '', qty: 1, unit: '笔', kind: 'sale', cents: 0 });
  showLines();
});
on('del-line', (id) => {
  collect();
  lines.splice(Number(id), 1);
  showLines();
});
on('pre-ledger', async () => {
  if (capture) throw Error('请先结束录音');
  collect();
  if (!lines.length) throw Error('请先整理明细或手动加一笔');
  if (lines.some((r) => !r.name || !r.unit || r.qty <= 0 || !Number.isFinite(r.qty) || !r.cents))
    throw Error('请补全每条明细的名称、数量、单位和金额');
  await reviewLedger();
});

async function reviewLedger(candidate = lines) {
  const original = $('sheet-title');
  const { lines: plan } = await A.op('plan-ledger', { lines: candidate });
  if (original !== $('sheet-title')) return;
  lines = candidate;
  const net = lines.reduce((n, r, i) => n + (r.kind === 'sale' ? 1 : -1) * (plan[i].missing ?? r.cents), 0);
  const repeated = plan.some((line) => line.duplicate);
  const materials = A.data.prep.supplies;
  function previewLine(line, i) {
    const { effects, weight, missing, booked, other } = plan[i];
    if (missing)
      return hint(
        '当天餐费总数 ' +
          yuan(line.cents) +
          '，已记 ' +
          yuan(booked) +
          '，本次另报 ' +
          yuan(other) +
          '，只补差额 ' +
          yuan(missing) +
          '。未计算售券款。',
        'warm',
      );
    let note = effects.length
      ? hint(
          effects.map((m) => m.name + ' ' + (m.grams > 0 ? '+' : '') + kg(m.grams)).join('、'),
          'ok',
          'boxes',
        )
      : '<small class="muted">只记收支，未关联称重库存</small>';
    if (weight > 0 && !effects.length) {
      const choices = {
        '': '请选择处理方式',
        ...Object.fromEntries(materials.map((m) => ['m' + m.id, m.name + ' ＋ ' + kg(weight)])),
        cash: '只记支出，不增加库存',
      };
      note =
        hint('没有匹配到「' + line.name + '」。请核对名称，或选择已登记的食材。', 'warm') +
        select('这笔进货加到哪里', 'whichStock' + i, choices);
    }
    return `<div class="stack inset">${row(e(line.name) + ' × ' + line.qty + e(line.unit), (line.kind === 'sale' ? '+' : '−') + yuan(line.cents))}${note}</div>`;
  }
  confirmSheet(
    '确认补记',
    `<div class="stack">${lines.map(previewLine).join('')}
    ${row('销售补收', yuan(lines.reduce((n, r, i) => n + (r.kind === 'sale' ? (plan[i].missing ?? r.cents) : 0), 0)))}
    ${row('采购与其他支出', yuan(lines.reduce((n, r) => n + (r.kind === 'sale' ? 0 : r.cents), 0)))}
    ${row('本次净额', yuan(net), 'total-line')}${repeated ? check('今天有相同明细，确认这是一笔新的收支', 'duplicate') : ''}</div>`,
    plan.some((line) => line.weight > 0 && !line.effects.length) ? '核对选择' : '确认入账',
    async () => {
      const decisions = lines.map((line, i) => {
        if (!$('whichStock' + i)) return line;
        const picked = val('whichStock' + i);
        if (!picked) throw Error('请为「' + line.name + '」选择对应食材或只记支出。');
        if (picked === 'cash') return { ...line, expenseOnly: true };
        const match = materials.find((m) => picked === 'm' + m.id);
        return { ...line, name: match.name, expenseOnly: false };
      });
      if (decisions.some((line, i) => line !== lines[i])) {
        await reviewLedger(decisions);
        return;
      }
      await A.op('manual', { lines, checked: plan, allowDuplicate: !!$('duplicate')?.checked });
      close();
      period = '1';
      ledgerType = 'all';
      activeDay = '';
      if (A.page !== 'book') A.nav('book');
      else A.render();
      toast(
        '已补记 ' +
          lines.length +
          ' 条' +
          (plan.some((line) => line.effects.length) ? '，相关食材已同步' : '，库存未变'),
      );
    },
    manual,
  );
}
function kg(grams) {
  return +(grams / 1000).toFixed(3) + ' kg';
}
let proposal;
const basis = () => A.shop + JSON.stringify(A.data.prep);
const plan = () => (proposal?.basis === basis() ? proposal.value : A.data.prep);
on('prepare', async () => {
  const before = basis(),
    r = await infer('prep', {}, $('prepStatus'));
  if (before !== basis()) throw Error('销量或库存已变动，请重新计算');
  proposal = { basis: before, value: r.plan };
  A.render();
});
export function stockPage() {
  const p = plan(),
    info = A.data.info;
  return `<div class="section-stack"><div class="tools">
    ${button('调整天气与预订', 'weather', '', '', 'sliders-horizontal')}
    <div class="actions">${button('补记进货', 'manual', '', '', 'mic') + button('加食材', 'stock-edit', '', 'primary', 'plus')}</div></div>
    <div class="stats three">${[
      [p.reason ? '明日建议' : '均值参考', p.target + ' 碗'],
      ['今日已售', p.today + ' 碗'],
      ['采购预算', yuan(p.budget)],
    ]
      .map(([l, n]) => `<div><small>${l}</small><strong>${n}</strong></div>`)
      .join('')}</div>
    <div class="actions">${button(p.reason ? '重新分析' : '千问规划明日备料', 'prepare', '', 'green')} <small>${e(p.weather)} · ${e(p.scenario)} · 额外预订 ${p.extra} 碗</small></div><div id="prepStatus">${p.reason ? hint(p.reason) : '<small>当前为进销存试算。先核对天气、假期与预订，再生成采购建议。</small>'}</div>
<section class="panel"><details><summary>查看每日销量与参考日 · ${info.sample ? '含模拟天气和假期' : '天气手填'}</summary><p>均值取过去七天有记录的售粉面日，缺少整日记录时暂看今天。模型结合下方历史、天气、日期类型和预订单独估算，不套固定增减比例。</p>${p.history
    .slice()
    .reverse()
    .map((x) => row(x.day + ' · ' + x.scene + ' · ' + x.weather, x.qty + ' 碗 · 其中粉 ' + x.rice))
    .join('')}</details></section>
    <section class="panel">${titleRow('明日采购单', button('复制清单', 'copy-stock', '', 'soft', 'copy'), '开做时扣料，进货时按登记名称和重量补库存')}
    ${p.supplies
      .map(
        (m) => `<div class="stock-row">
      <div class="grow"><h3>${e(m.name)} ${m.stock < 0 ? chip('库存待盘点', 'bad') : ''}</h3>
      <p>${e(m.product || '全部面食（不含粉）')} · ${m.units} 份 × ${m.grams} g</p>
      <small>余 ${kg(m.stock)} · ${m.life ? '盘点后可留 ' + m.life + ' 晚' : '不隔夜'} · 明日可用 ${kg(m.carry)}<br>预计结余 ${kg(m.left)} · 预留 ${kg(m.reserve)} · ${yuan(m.cost)} / kg</small></div>
      <div class="right"><strong class="${m.buy ? 'red' : 'green-text'}">${m.buy ? '补 ' + kg(m.buy) : '够用'}</strong><span>${m.cost ? yuan(m.budget) : '待填进价'}</span></div>
      ${iconBtn('盘点' + m.name, 'stock-edit', 'square-pen', m.id, 'flat')}</div>`,
      )
      .join('')}
    </section><p class="fine">缺口向上取整至 0.1 kg。只核算已登记食材，未填价的不计预算。退款前已开始制作的食材需实际盘点。份数库存由菜单单独维护。</p></div>`;
}
on('copy-stock', () => {
  const p = plan();
  copy(
    [
      '陶仙居 · ' + (p.reason ? '明日预计' : '均值试算') + ' ' + p.target + ' 碗',
      ...p.supplies
        .filter((x) => x.buy)
        .map((x) => x.name + ' ' + kg(x.buy) + ' ' + (x.cost ? yuan(x.budget) : '待填进价')),
      '预算 ' + yuan(p.budget),
    ].join('\n'),
  );
});
on('weather', () => {
  const info = A.data.info;
  sheet(
    '调整备料假设',
    `<div class="stack">
    ${select('明天天气（手动）', 'weather', { 不调整: '暂不考虑', 晴好: '晴好', 下雨: '下雨', 降温: '降温', 高温: '高温' }, A.data.prep.weather)}
    ${select('明天客流背景', 'scenario', Object.fromEntries(['自动', '工作日', '周末', '节假日', '学校放假', '调休上班'].map((t) => [t, t])), A.data.prep.scenario)}
    ${numField('额外预订碗数', 'extra', A.data.prep.extra)}
    ${hint('按本店历史做试算。天气与假期由你填，日期到了会作为历史参考。')}</div>`,
    button('保存并重算', 'save-weather', '', 'primary'),
  );
  on('save-weather', async () => {
    await A.op('settings', {
      weather: val('weather'),
      scenario: val('scenario'),
      extra: int(val('extra')),
      ver: info.settings_ver,
    });
    close();
  });
});
on('stock-edit', (id) => {
  const m = A.data.prep.supplies.find((i) => i.id === Number(id)) || {
    name: '',
    dish: 0,
    stock: 0,
    grams: 0,
    reserve: 0,
    cost: 0,
  };
  const dishes = Object.fromEntries([[0, '全部面食（不含粉）'], ...A.data.menu.map((i) => [i.id, i.name])]);
  sheet(
    id ? '盘点与用量' : '添加食材',
    `<div class="stack">
   ${field('食材名称', 'matName', m.name)}${select('用于哪道菜', 'product', dishes, m.dish)}
   <div class="fields">${numField('现存（克）', 'matStock', Math.max(0, m.stock)) + numField('每份用量（克）', 'matGrams', m.grams) + numField('预留（克）', 'matReserve', m.reserve) + cashField('每公斤进价（元）', 'matCost', amount(m.cost))}</div>
   ${numField('本次盘点后还能留几晚，0 为不隔夜', 'matLife', m.life || 0)}
   ${hint('进货时请报同名食材，可用斤、两、公斤、千克或克。')}</div>`,
    button('保存盘点', 'save-stock', '', 'primary'),
  );
  on('save-stock', async () => {
    await A.op('stock', {
      id: m.id,
      ver: m.ver,
      name: val('matName'),
      dish: Number(val('product')),
      stock: int(val('matStock')),
      grams: int(val('matGrams')),
      reserve: int(val('matReserve')),
      life: int(val('matLife')),
      cost: cents(val('matCost')),
    });
    close();
    toast('盘点已保存');
  });
});
