'use strict';

const $ = (id) => document.getElementById(id);

const PROMPT_POOL = [
  { tag: '今日物价', q: '刚才那顿饭或那杯热饮花了多少钱，味道合胃口吗，当时坐在哪儿？' },
  { tag: '窗外天气', q: '此刻窗外的天色、气温和能听到的声音是什么样的？' },
  { tag: '生活小纠结', q: '最近反复在心里盘算、但十年后回头看可能会笑出声的一件小事是什么？' },
  { tag: '随手一拍', q: '翻翻手机相册最新的一张照片，拍的是什么画面，为什么随手拍了它？' },
  { tag: '下班以后', q: '忙完今天最想立刻做的一件放松小事是什么？' },
  { tag: '循环歌单', q: '这段时间单曲循环的一首歌，或者吃饭时总在重看的一部片子是什么？' },
  { tag: '笨拙坚持', q: '2026 年的自己身上，哪一个看起来很普通的小习惯希望十年后别丢？' },
  { tag: '身边的人', q: '最近聊得最开心的一次见面是和谁，你们聊了些什么琐碎事？' },
  { tag: '小小心愿', q: '心里藏着一个还没大声说出口的小盼头，能先悄悄写给 2036 年的自己吗？' },
  { tag: '十年问候', q: '如果 2036 年拆信那天你刚好有点累，现在的你想端着热茶对他说哪句实在话？' },
];

const state = {
  step: 1,
  theme: localStorage.getItem('saig33.theme') || 'mono',
  soundOn: localStorage.getItem('saig33.sound') !== 'off',
  sessionToken: '',
  promptOffset: 0,
  messages: [], // { role: 'me'|'ai', text }
  drafts: { polish: '', voice: '', brief: '', raw: '' },
  scene: '',
  lastAutoArtKey: '',
  artMode: 'ai', // ai | photo | local
  motif: 'postmark',
  artDataUrl: '',
  photoDataUrl: '',
  aiArtDataUrl: '',
  aiAbort: null,
  sealed: null,
  openedPacket: null,
  dispatchTimers: [],
  audioCtx: null,
};

function todayLabel() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

function themeToArtStyle(theme) {
  if (theme === 'paper') return 'ink';
  if (theme === 'night') return 'film';
  return 'print';
}

function showToast(msg, isErr = false) {
  const el = $('toast');
  if (!msg) {
    el.hidden = true;
    return;
  }
  el.textContent = msg;
  el.className = isErr ? 'toast err' : 'toast';
  el.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => (el.hidden = true), 5200);
}

// ---------------------------------------------------------------------------
// 0. 轻量 Web Audio 拟物音效（本地纯代码合成，零外部资源，随时可静音）
// ---------------------------------------------------------------------------
function getAudio() {
  if (!state.soundOn) return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!state.audioCtx) state.audioCtx = new Ctx();
  if (state.audioCtx.state === 'suspended') state.audioCtx.resume().catch(() => {});
  return state.audioCtx;
}

function playStampSound() {
  try {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    // 木柄邮戳砸落纸面的沉实“咚咔”声
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);

    // 纸面短促墨声噪点
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.06), ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 950;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.16, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    noise.connect(flt);
    flt.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);
  } catch {}
}

function playWaxSound() {
  try {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.12);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  } catch {}
}

function playSendSound() {
  try {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.42);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.Q.value = 1.8;
    flt.frequency.setValueAtTime(320, now);
    flt.frequency.exponentialRampToValueAtTime(1250, now + 0.38);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    noise.connect(flt);
    flt.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  } catch {}
}

function playUnsealSound() {
  try {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.08);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
    setTimeout(playSendSound, 160);
  } catch {}
}

function syncSoundBtn() {
  const btn = $('btnSoundToggle');
  if (!btn) return;
  btn.setAttribute('aria-pressed', String(state.soundOn));
  btn.textContent = state.soundOn ? '音效：开' : '音效：关';
}
$('btnSoundToggle').onclick = () => {
  state.soundOn = !state.soundOn;
  try { localStorage.setItem('saig33.sound', state.soundOn ? 'on' : 'off'); } catch {}
  syncSoundBtn();
  if (state.soundOn) playWaxSound();
};

function triggerCardStamp(elId = 'livePostmarkStamp', withSound = true) {
  const el = $(elId);
  if (!el) return;
  el.classList.remove('stamp-hit', 'stamp-visible');
  void el.offsetWidth;
  el.classList.add('stamp-hit');
  if (withSound) setTimeout(playStampSound, 140);
}

// ---------------------------------------------------------------------------
// 1. 三套主题切换（黑白版画 / 暖纸慢递 / 暗夜胶片）
// ---------------------------------------------------------------------------
function applyTheme(t) {
  state.theme = ['mono', 'paper', 'night'].includes(t) ? t : 'mono';
  document.documentElement.dataset.theme = state.theme;
  try { localStorage.setItem('saig33.theme', state.theme); } catch {}
  document.querySelectorAll('[data-theme-set]').forEach((b) => {
    b.classList.toggle('active', b.dataset.themeSet === state.theme);
  });
  if ($('selAiStyle')) {
    $('selAiStyle').value = themeToArtStyle(state.theme);
  }
  if (state.artMode === 'local' || (state.artMode === 'ai' && !state.aiArtDataUrl)) {
    state.artDataUrl = drawLocalArt(state.motif, state.theme);
    $('liveArtImg').src = state.artDataUrl;
  }
  if (state.sealed) {
    renderPoster();
  }
}

document.querySelectorAll('[data-theme-set]').forEach((b) => {
  b.onclick = () => applyTheme(b.dataset.themeSet);
});

// ---------------------------------------------------------------------------
// 2. 本机黑白版画 / 极简胶片封面生成器（Canvas，0 秒出图，同时作自动配图占位）
// ---------------------------------------------------------------------------
function drawLocalArt(motif, theme) {
  const c = document.createElement('canvas');
  c.width = 800;
  c.height = 600;
  const g = c.getContext('2d');

  const pal =
    theme === 'night'
      ? { bg: '#181a1f', fg: '#e9e6de', sub: '#7c7e85', acc: '#c84b3c' }
      : theme === 'paper'
        ? { bg: '#f7f0e2', fg: '#2c221b', sub: '#8d7a69', acc: '#943025' }
        : { bg: '#f6f6f3', fg: '#141414', sub: '#7a7a76', acc: '#141414' };

  g.fillStyle = pal.bg;
  g.fillRect(0, 0, 800, 600);

  g.strokeStyle = pal.sub;
  g.globalAlpha = 0.12;
  for (let y = 16; y < 600; y += 14) {
    g.beginPath();
    g.moveTo(28, y);
    g.lineTo(772, y);
    g.stroke();
  }
  g.globalAlpha = 1;

  g.strokeStyle = pal.fg;
  g.lineWidth = 2;
  g.strokeRect(28, 28, 744, 544);
  g.lineWidth = 1;
  g.strokeRect(36, 36, 728, 528);

  g.strokeStyle = pal.fg;
  g.fillStyle = pal.fg;

  if (motif === 'window') {
    g.lineWidth = 3;
    g.beginPath();
    g.arc(400, 260, 120, Math.PI, 0);
    g.lineTo(520, 450);
    g.lineTo(280, 450);
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(400, 140); g.lineTo(400, 450);
    g.moveTo(280, 260); g.lineTo(520, 260);
    g.moveTo(280, 355); g.lineTo(520, 355);
    g.stroke();
    g.fillStyle = pal.acc;
    g.globalAlpha = 0.85;
    g.beginPath(); g.arc(465, 205, 18, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
  } else if (motif === 'coffee') {
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(305, 260, 175, 145, [6, 6, 48, 48]);
    g.stroke();
    g.beginPath();
    g.arc(480, 325, 36, -Math.PI * 0.45, Math.PI * 0.45);
    g.stroke();
    g.beginPath();
    g.moveTo(250, 412); g.lineTo(550, 412);
    g.stroke();
    g.lineWidth = 2;
    for (const sx of [355, 395, 435]) {
      g.beginPath();
      g.moveTo(sx, 238);
      g.bezierCurveTo(sx - 16, 205, sx + 16, 180, sx, 148);
      g.stroke();
    }
  } else if (motif === 'moon') {
    g.fillStyle = pal.fg;
    g.beginPath(); g.arc(400, 200, 56, 0, Math.PI * 2); g.fill();
    g.fillStyle = pal.bg;
    g.beginPath(); g.arc(424, 186, 48, 0, Math.PI * 2); g.fill();
    g.strokeStyle = pal.fg;
    g.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const yy = 330 + i * 22;
      const span = 180 - i * 18;
      g.beginPath(); g.moveTo(400 - span, yy); g.lineTo(400 + span, yy); g.stroke();
    }
  } else {
    g.lineWidth = 3;
    g.beginPath(); g.arc(400, 290, 128, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(400, 290, 112, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(220, 255); g.lineTo(580, 255); g.stroke();
    g.beginPath(); g.moveTo(220, 325); g.lineTo(580, 325); g.stroke();
    g.textAlign = 'center';
    g.font = '700 22px ui-monospace, monospace';
    g.fillText('2026  →  2036', 400, 298);
    g.font = '600 15px Georgia, serif';
    g.fillStyle = pal.sub;
    g.fillText('WUHAN · JIANG AN', 400, 224);
    g.fillText('TIME CAPSULE', 400, 368);
  }

  g.fillStyle = pal.acc;
  g.fillRect(686, 486, 46, 46);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.font = '700 24px "Songti SC", Georgia, serif';
  g.fillText('印', 709, 518);

  return c.toDataURL('image/jpeg', 0.9);
}

// ---------------------------------------------------------------------------
// 3. 会话与后端调用（仅按需建会话，失败自动降级本地）
// ---------------------------------------------------------------------------
async function ensureSession() {
  if (state.sessionToken) return state.sessionToken;
  const r = await fetch('api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ start: true }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.token) throw new Error(d.error || '暂时无法建立安全会话');
  state.sessionToken = d.token;
  return state.sessionToken;
}

async function apiJson(path, body, signal) {
  const tok = await ensureSession();
  const r = await fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Mark-Session': tok,
    },
    body: JSON.stringify(body),
    signal,
  });
  if (r.status === 401) {
    state.sessionToken = '';
    const tok2 = await ensureSession();
    const r2 = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Mark-Session': tok2 },
      body: JSON.stringify(body),
      signal,
    });
    const d2 = await r2.json().catch(() => ({}));
    if (!r2.ok) throw new Error(d2.error || `HTTP ${r2.status}`);
    return d2;
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
  return d;
}

// ---------------------------------------------------------------------------
// 4. 步骤 1：生活琐事切片卡 + 轻聊（支持 Enter 直发 + 进度引导）
// ---------------------------------------------------------------------------
function renderPrompts() {
  const box = $('promptCards');
  box.replaceChildren();
  for (let i = 0; i < 4; i++) {
    const p = PROMPT_POOL[(state.promptOffset + i) % PROMPT_POOL.length];
    const btn = document.createElement('button');
    btn.className = 'p-card';
    btn.type = 'button';
    const sm = document.createElement('small');
    sm.textContent = p.tag;
    const sp = document.createElement('span');
    sp.textContent = p.q;
    btn.append(sm, sp);
    btn.onclick = () => {
      state.messages.push({ role: 'ai', text: p.q });
      renderChat();
      $('chatInput').focus();
    };
    box.append(btn);
  }
}

function updateChatProgress() {
  const mine = state.messages.filter((m) => m.role === 'me');
  const count = mine.length;
  const chars = mine.reduce((acc, m) => acc + m.text.length, 0);
  const ready = count >= 2 || chars >= 55;
  const bar = $('chatProgress');
  const txt = $('chatProgressText');
  bar.classList.toggle('ready', ready);
  if (count === 0) {
    txt.textContent = '已记录 0 段生活切片 · 建议随口聊 2–3 句琐事，成信更饱满耐读';
  } else if (!ready) {
    txt.textContent = `已记录 ${count} 段切片（${chars} 字）· 再补 1–2 句具体小事（如天气、价钱、身边人），信会更有画面感`;
  } else {
    txt.textContent = `已记录 ${count} 段切片（${chars} 字）· 琐事素材很鲜活，可继续聊或点「整理成一封信」生成完整长信`;
  }
  $('btnSendMsg').classList.toggle('primary', !ready);
  $('btnToStep2').classList.toggle('primary', ready);
}

function renderChat() {
  const box = $('chatThread');
  box.replaceChildren();
  for (const m of state.messages) {
    const d = document.createElement('div');
    d.className = 'bubble ' + m.role;
    d.textContent = m.text;
    box.append(d);
  }
  box.scrollTop = box.scrollHeight;
  updateChatProgress();
  updateLivePreview();
}

function localFollowUp() {
  const picks = [
    '记下来了。这件事里，周围的声音、天气或者手里拿着的小物件，也想留一句吗？',
    '这个生活片段很真实。今天陪在身边的人，或者刚花出去的一笔小钱，想一起写进信里吗？',
    '十年后再读到这些琐事一定会很有画面感。你还想顺手问 2036 年的自己一个小问题吗？',
  ];
  return picks[state.messages.length % picks.length];
}

function localDraftsFromMessages() {
  const mine = state.messages.filter((m) => m.role === 'me').map((m) => m.text.trim()).filter(Boolean);
  const raw = mine.join('\n\n');
  const voice = mine.length
    ? `写下这封信的时候是 ${todayLabel()}，窗外的一天正慢慢往前走。\n\n${mine.join('\n\n')}\n\n今天记下的大多是寻常的生活琐事，但愿十年后的你拆开这封信时，还能顺着这些字句想起今天的空气和心情。`
    : '';
  const brief = raw.length > 160 ? raw.slice(0, 156) + '……' : raw;
  return { polish: voice, voice, brief, raw };
}

async function sendChatMessage() {
  if ($('btnSendMsg').disabled) return;
  const txt = $('chatInput').value.trim();
  if (!txt) return;
  $('chatInput').value = '';
  state.messages.push({ role: 'me', text: txt });
  renderChat();

  const mineCount = state.messages.filter((m) => m.role === 'me').length;
  if (!$('chkCloudAI').checked) {
    state.messages.push({
      role: 'ai',
      text: mineCount >= 3 ? '这些生活琐事已经很鲜活了，可以点下方「整理成一封信」看看完整长信。' : localFollowUp(),
    });
    renderChat();
    return;
  }

  $('btnSendMsg').disabled = true;
  try {
    const context = state.messages
      .slice(-8)
      .map((m) => (m.role === 'me' ? '我：' : '慢递员：') + m.text)
      .join('\n');
    const res = await apiJson('api/letter', { consent: true, style: 'reply', source: context });
    state.messages.push({ role: 'ai', text: res.reply || localFollowUp() });
  } catch {
    state.messages.push({ role: 'ai', text: localFollowUp() });
  } finally {
    $('btnSendMsg').disabled = false;
    renderChat();
    $('chatInput').focus();
  }
}

function applyDraftVersion(verKey) {
  const text = state.drafts[verKey] || state.drafts.polish || state.drafts.voice || state.drafts.raw;
  if (!text) return;
  $('inpBody').value = text;
  document.querySelectorAll('[data-ver]').forEach((x) => {
    x.classList.toggle('active', x.dataset.ver === verKey);
  });
  updateLivePreview();
}

async function fetchDraftsFromSource(sourceText, preferredVer) {
  const res = await apiJson('api/letter', {
    consent: true,
    style: 'drafts',
    source: sourceText,
  });
  if (res.polish) state.drafts.polish = res.polish;
  if (res.voice) state.drafts.voice = res.voice;
  if (res.brief) state.drafts.brief = res.brief;
  if (res.scene) state.scene = res.scene;
  applyDraftVersion(preferredVer);
}

async function buildDraftsAndGoStep2() {
  const pending = $('chatInput').value.trim();
  if (pending) {
    state.messages.push({ role: 'me', text: pending });
    $('chatInput').value = '';
    renderChat();
  }
  const mine = state.messages.filter((m) => m.role === 'me').map((m) => m.text.trim()).filter(Boolean);
  if (!mine.length && !$('inpBody').value.trim()) {
    showToast('先写一两句今天的生活琐事，或点上方卡片起笔。', true);
    $('chatInput').focus();
    return;
  }

  const fallback = localDraftsFromMessages();
  state.drafts = { ...fallback };
  const wantPolish = $('chkAiPolish').checked;
  const wantCloud = $('chkCloudAI').checked;
  const preferredVer = wantPolish && wantCloud ? 'polish' : wantCloud ? 'voice' : 'raw';

  if (mine.length && (wantCloud || wantPolish)) {
    $('btnToStep2').disabled = true;
    $('btnToStep2').textContent = wantPolish ? '正在 AI 润色成完整长信…' : '正在整理信笺…';
    try {
      const sourceText = mine.map((t, i) => `片段${i + 1}：${t}`).join('\n');
      await fetchDraftsFromSource(sourceText, preferredVer);
    } catch {
      showToast('云端整理暂忙，已保留你的原话整理成信。');
      state.scene = mine.join('，').slice(0, 90);
      applyDraftVersion(wantPolish ? 'voice' : 'raw');
    } finally {
      $('btnToStep2').disabled = false;
      $('btnToStep2').textContent = '整理成一封信 →';
    }
  } else if (mine.length) {
    state.scene = mine.join('，').slice(0, 90);
    applyDraftVersion('raw');
  }

  if (state.scene) {
    $('inpScene').value = state.scene;
  }
  goStep(2);
  // 进入信笺定稿时，在纸信右上角动态盖下今日复古邮戳
  triggerCardStamp('livePostmarkStamp', true);

  // 自动根据信件内容生成契合风格的 AI 配图
  const autoScene = ($('inpScene').value.trim() || state.scene || $('inpBody').value.trim().slice(0, 90));
  const autoStyle = themeToArtStyle(state.theme);
  $('selAiStyle').value = autoStyle;
  if (wantCloud && autoScene) {
    const key = `${autoStyle}::${autoScene}`;
    if (state.lastAutoArtKey !== key || !state.aiArtDataUrl) {
      setArtMode('ai');
      runAiArt(autoScene, autoStyle, true);
    }
  }
}

// ---------------------------------------------------------------------------
// 5. 步骤切换与实时信笺预览
// ---------------------------------------------------------------------------
function goStep(n) {
  state.step = n;
  [1, 2, 3].forEach((i) => {
    $('step' + i).hidden = i !== n;
  });
  document.querySelectorAll('.stepper .step').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.go) === n);
  });
  if (n === 3) {
    $('sealForm').hidden = false;
    $('sealedResult').hidden = true;
  }
  updateLivePreview();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateLivePreview() {
  const dateStr = todayLabel();
  $('pmDate').textContent = dateStr;
  if ($('svgStampDate')) $('svgStampDate').textContent = dateStr;
  const to = $('inpTo').value.trim() || '2036 年的自己';
  const from = $('inpFrom').value.trim();
  const body =
    $('inpBody').value.trim() ||
    state.messages.filter((m) => m.role === 'me').map((m) => m.text).join('\n\n') ||
    '你的日常琐事会像一封真正的纸信，安静地落在这里。';

  $('liveTo').textContent = `致 ${to}：`;
  $('liveBody').textContent = body;
  $('liveFrom').textContent = from ? `—— ${from} · ${dateStr}` : `—— ${dateStr} · 武汉江岸`;

  const len = $('inpBody').value.length;
  $('charCount').textContent = `${len} / 2000 字`;
  $('nfcFitHint').textContent =
    len <= 180
      ? 'NFC 直连与短链托管均适配'
      : '长信推荐使用「NFC 短链托管」，连配图也可装进所有 NFC 卡';
}

// ---------------------------------------------------------------------------
// 6. 配图切换：AI 内容自动配图 / 照片拍立得 / 本机版画（随时可取消）
// ---------------------------------------------------------------------------
function setArtMode(mode) {
  state.artMode = mode;
  document.querySelectorAll('[data-art-mode]').forEach((b) => b.classList.toggle('active', b.dataset.artMode === mode));
  $('artAiPane').hidden = mode !== 'ai';
  $('artPhotoPane').hidden = mode !== 'photo';
  $('artLocalPane').hidden = mode !== 'local';

  if (mode === 'local') {
    state.artDataUrl = drawLocalArt(state.motif, state.theme);
  } else if (mode === 'photo' && state.photoDataUrl) {
    state.artDataUrl = state.photoDataUrl;
  } else if (mode === 'ai') {
    state.artDataUrl = state.aiArtDataUrl || drawLocalArt(state.motif, state.theme);
  }
  $('liveArtImg').src = state.artDataUrl;
}

document.querySelectorAll('[data-art-mode]').forEach((b) => {
  b.onclick = () => setArtMode(b.dataset.artMode);
});
document.querySelectorAll('[data-motif]').forEach((b) => {
  b.onclick = () => {
    state.motif = b.dataset.motif;
    document.querySelectorAll('[data-motif]').forEach((x) => x.classList.toggle('active', x === b));
    state.artDataUrl = drawLocalArt(state.motif, state.theme);
    $('liveArtImg').src = state.artDataUrl;
  };
});

async function handlePhotoFile(file) {
  if (!file) return;
  const img = await createImageBitmap(file);
  const c = document.createElement('canvas');
  c.width = 800;
  c.height = 600;
  const g = c.getContext('2d');
  const srcRatio = img.width / img.height;
  const dstRatio = 4 / 3;
  let sx = 0, sy = 0, sw = img.width, sh = img.height;
  if (srcRatio > dstRatio) {
    sw = img.height * dstRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / dstRatio;
    sy = (img.height - sh) / 2;
  }
  if ($('chkPhotoMono').checked) {
    g.filter = 'grayscale(100%) contrast(1.08)';
  }
  g.drawImage(img, sx, sy, sw, sh, 0, 0, 800, 600);
  g.filter = 'none';
  img.close();
  g.strokeStyle = 'rgba(255,255,255,0.92)';
  g.lineWidth = 22;
  g.strokeRect(11, 11, 778, 578);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.font = '600 18px ui-monospace, monospace';
  g.fillText(todayLabel(), 645, 560);
  state.photoDataUrl = c.toDataURL('image/jpeg', 0.85);
  state.artDataUrl = state.photoDataUrl;
  $('liveArtImg').src = state.artDataUrl;
}

$('btnPickPhoto').onclick = () => $('photoInput').click();
$('photoInput').onchange = (e) => {
  handlePhotoFile(e.target.files[0]).catch(() => showToast('照片读取失败，请换一张图', true));
  e.target.value = '';
};

const STYLE_LABELS = {
  print: '黑白木刻版画',
  ink: '暖纸淡墨水彩',
  film: '黑白银盐胶片',
};

async function runAiArt(sceneInput, styleInput, isAuto = false) {
  const scene = (sceneInput || $('inpScene').value.trim() || $('inpBody').value.trim().slice(0, 90)).trim();
  const style = styleInput || $('selAiStyle').value || themeToArtStyle(state.theme);
  if (!scene) {
    if (!isAuto) showToast('先写一句画面意向或信件正文再画图。', true);
    return;
  }
  if (state.aiAbort) state.aiAbort.abort();
  const ctrl = new AbortController();
  state.aiAbort = ctrl;
  $('btnGenAiArt').disabled = true;
  $('btnCancelAiArt').hidden = false;
  $('artLoadingOverlay').hidden = false;
  const label = STYLE_LABELS[style] || '艺术插图';
  $('aiArtStatus').textContent = isAuto
    ? `已根据信件内容自动绘制「${label}」（约 15–30 秒），可先修改正文或直接去寄出…`
    : `正在重新绘制「${label}」（约 15–30 秒）…`;

  try {
    const res = await apiJson('api/picture', { consent: true, source: scene, style }, ctrl.signal);
    state.aiArtDataUrl = res.image;
    state.lastAutoArtKey = `${style}::${scene}`;
    if (state.artMode === 'ai') {
      state.artDataUrl = res.image;
      $('liveArtImg').src = res.image;
    }
    $('aiArtStatus').textContent = `已生成「${label}」专属插图（可切换风格或修改画面意向重画）。`;
  } catch (err) {
    if (err.name === 'AbortError') {
      $('aiArtStatus').textContent = '已取消等待，可随时点击「重新绘制」或改用照片/版画。';
    } else {
      $('aiArtStatus').textContent = err.message || 'AI 配图暂忙，已保留当前封面。';
    }
  } finally {
    if (state.aiAbort === ctrl) state.aiAbort = null;
    $('btnGenAiArt').disabled = false;
    $('btnCancelAiArt').hidden = true;
    $('artLoadingOverlay').hidden = true;
  }
}

$('btnGenAiArt').onclick = () => {
  setArtMode('ai');
  runAiArt($('inpScene').value.trim(), $('selAiStyle').value, false);
};
$('btnCancelAiArt').onclick = () => {
  if (state.aiAbort) state.aiAbort.abort();
};

// ---------------------------------------------------------------------------
// 7. 沉浸式全屏「装信入封 → 动态盖邮戳 → 火漆压印 → 乘风寄出」仪式动画
// ---------------------------------------------------------------------------
function clearDispatchTimers() {
  while (state.dispatchTimers.length) clearTimeout(state.dispatchTimers.pop());
}

function playDispatchCeremony({ to, from, body, dateStr }) {
  return new Promise((resolve) => {
    clearDispatchTimers();
    const stage = $('dispatchStage');
    const finish = () => {
      clearDispatchTimers();
      stage.hidden = true;
      stage.classList.remove('phase-fold', 'phase-stamp', 'phase-send');
      resolve();
    };

    $('btnSkipDispatch').onclick = finish;
    $('stageToLabel').textContent = `致 ${to}`;
    $('stageDateLabel').textContent = dateStr;
    $('stageStampDate').textContent = dateStr;
    $('stageEnvTo').textContent = `TO: ${to}`;
    $('stageEnvFrom').textContent = `FROM: ${from} · ${dateStr}`;
    $('stageSnippet').textContent = body.replace(/\s+/g, ' ').slice(0, 72) + (body.length > 72 ? '…' : '');
    $('dispatchTitle').textContent = '正在折好信纸，装入慢递信封…';
    $('dispatchSub').textContent = '01 / 03 · 端到端加密完成，准备盖邮戳';

    stage.classList.remove('phase-fold', 'phase-stamp', 'phase-send');
    stage.hidden = false;
    void stage.offsetWidth;

    // 阶段 1：信笺滑入信封 & 封舌折合
    state.dispatchTimers.push(
      setTimeout(() => {
        stage.classList.add('phase-fold');
      }, 120)
    );

    // 阶段 2：重锤盖邮戳 + 纸面微震 + 火漆压印
    state.dispatchTimers.push(
      setTimeout(() => {
        stage.classList.add('phase-stamp');
        $('dispatchTitle').textContent = '盖上武汉江岸慢递邮戳与 2036 火漆印…';
        $('dispatchSub').textContent = `02 / 03 · WUHAN JIANG'AN · ${dateStr} → 2036`;
        setTimeout(playStampSound, 160);
        setTimeout(playWaxSound, 540);
      }, 1050)
    );

    // 阶段 3：信封沿时间航迹飞出寄往 2036
    state.dispatchTimers.push(
      setTimeout(() => {
        stage.classList.add('phase-send');
        $('dispatchTitle').textContent = '已寄往 2036 慢递邮路';
        $('dispatchSub').textContent = '03 / 03 · 十年后凭口令与 NFC 卡片启封';
        playSendSound();
      }, 2250)
    );

    // 优雅收场，展示写卡凭证与纪念海报
    state.dispatchTimers.push(setTimeout(finish, 3450));
  });
}

// ---------------------------------------------------------------------------
// 8. 端到端 AES-256-GCM + PBKDF2 加密与封存寄出
// ---------------------------------------------------------------------------
function toB64Url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64Url(str) {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function compressBytes(u8) {
  if (typeof CompressionStream === 'undefined') return { raw: u8, z: 0 };
  const cs = new CompressionStream('deflate-raw');
  const w = cs.writable.getWriter();
  w.write(u8);
  w.close();
  const ab = await new Response(cs.readable).arrayBuffer();
  const out = new Uint8Array(ab);
  return out.length < u8.length ? { raw: out, z: 1 } : { raw: u8, z: 0 };
}

async function decompressBytes(u8, z) {
  if (!z) return u8;
  const ds = new DecompressionStream('deflate-raw');
  const w = ds.writable.getWriter();
  w.write(u8);
  w.close();
  const ab = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(ab);
}

async function deriveKey(password, salt) {
  const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptPacket(payloadObj, password, hint) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const plainBytes = new TextEncoder().encode(JSON.stringify(payloadObj));
  const { raw, z } = await compressBytes(plainBytes);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, raw));
  return {
    v: 2,
    z,
    d: todayLabel(),
    h: hint.slice(0, 60),
    s: toB64Url(salt),
    i: toB64Url(iv),
    c: toB64Url(ct),
  };
}

async function decryptPacket(pkt, password) {
  const salt = fromB64Url(pkt.s);
  const iv = fromB64Url(pkt.i);
  const ct = fromB64Url(pkt.c);
  const key = await deriveKey(password, salt);
  const raw = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct));
  const plain = await decompressBytes(raw, pkt.z);
  return JSON.parse(new TextDecoder().decode(plain));
}

async function sealCapsule() {
  const body = $('inpBody').value.trim();
  const pass = $('inpPass').value;
  const hint = $('inpHint').value.trim();
  if (!body) {
    showToast('信件正文还是空的，请先写两句。', true);
    return;
  }
  if (pass.length < 6) {
    showToast('请设置至少 6 位的开启口令。', true);
    $('inpPass').focus();
    return;
  }

  $('btnSealNow').disabled = true;
  $('btnSealNow').textContent = '正在加密封缄，准备盖邮戳…';
  try {
    const mode = document.querySelector('input[name="saveMode"]:checked').value;
    const to = $('inpTo').value.trim() || '2036 年的自己';
    const from = $('inpFrom').value.trim() || '武汉江岸';
    const dateStr = todayLabel();
    const fullPayload = { to, from, body, date: dateStr, theme: state.theme, art: state.artDataUrl };
    const textOnlyPayload = { to, from, body, date: dateStr, theme: state.theme, art: '' };

    const fullPkt = await encryptPacket(fullPayload, pass, hint);
    const originPath = location.origin + location.pathname;
    let link = '';
    let hostedId = '';
    let revoke = '';

    if (mode === 'hosted') {
      const transportKeyRaw = crypto.getRandomValues(new Uint8Array(32));
      const iv2 = crypto.getRandomValues(new Uint8Array(12));
      const tk = await crypto.subtle.importKey('raw', transportKeyRaw, 'AES-GCM', false, ['encrypt']);
      const ct2 = new Uint8Array(
        await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv2 }, tk, new TextEncoder().encode(JSON.stringify(fullPkt)))
      );
      const blob = new Uint8Array(12 + ct2.length);
      blob.set(iv2, 0);
      blob.set(ct2, 12);

      const tok = await ensureSession();
      const res = await fetch('api/store', {
        method: 'POST',
        headers: { 'X-Mark-Session': tok, 'Content-Type': 'application/octet-stream' },
        body: blob,
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.id) {
        throw new Error(d.error || '云端短链托管暂忙，请改选“纯离线直连链接”');
      }
      hostedId = d.id;
      revoke = d.revoke;
      link = `${originPath}#h1.${d.id}.${toB64Url(transportKeyRaw)}`;
    } else {
      const inlinePkt = await encryptPacket(textOnlyPayload, pass, hint);
      const encoded = toB64Url(new TextEncoder().encode(JSON.stringify(inlinePkt)));
      link = `${originPath}#c1.${encoded}`;
    }

    state.sealed = { link, hostedId, revoke, fullPkt, dateStr, to, from, body };
    $('inpPass').value = '';

    // 播放完整动态「装信 → 盖邮戳 → 火漆压印 → 寄出」仪式动画
    await playDispatchCeremony({ to, from, body, dateStr });

    $('sealForm').hidden = true;
    $('sealedResult').hidden = false;
    $('outLink').value = link;
    $('btnOpenSealed').href = link;
    $('btnRemoveHosted').hidden = !hostedId;

    const byteLen = new TextEncoder().encode(link).length;
    const chipFit =
      byteLen <= 130
        ? '兼容 NTAG213 / 215 / 216 全部卡片'
        : byteLen <= 490
          ? '兼容 NTAG215 / 216 卡片'
          : byteLen <= 870
            ? '兼容 NTAG216 卡片'
            : '超出常见 NFC 卡容量，建议改用托管短链';
    $('sealedMeta').textContent = `寄出于 ${dateStr} · 链接长度 ${byteLen} 字节（${chipFit}）`;

    if ('NDEFReader' in window) {
      $('nfcBlock').hidden = false;
      $('nfcFallbackBlock').hidden = false;
      $('nfcByteInfo').textContent = `链接共 ${byteLen} 字节，${chipFit}。点击下方按钮后将手机背面贴近卡片。`;
    } else {
      $('nfcBlock').hidden = true;
      $('nfcFallbackBlock').hidden = false;
    }

    renderPoster();
  } catch (err) {
    showToast(err.message || '封存失败', true);
  } finally {
    $('btnSealNow').disabled = false;
    $('btnSealNow').textContent = '盖上邮戳，寄往 2036';
  }
}

// ---------------------------------------------------------------------------
// 9. 脱敏纪念海报（不含信件正文，带复古邮戳 + 火漆印）与离线单文件备份
// ---------------------------------------------------------------------------
function renderPoster() {
  const c = $('posterCanvas');
  const g = c.getContext('2d');
  const w = c.width, h = c.height;

  const pal =
    state.theme === 'night'
      ? { bg: '#131519', card: '#1c1f26', ink: '#f2efe8', muted: '#99978f', line: '#313540', seal: '#c84b3c' }
      : state.theme === 'paper'
        ? { bg: '#efe7d8', card: '#fdfaf3', ink: '#2c2119', muted: '#756354', line: '#d8cab6', seal: '#962f25' }
        : { bg: '#ecece8', card: '#ffffff', ink: '#121212', muted: '#646460', line: '#d2d2cc', seal: '#151515' };

  g.fillStyle = pal.bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = pal.card;
  g.fillRect(36, 36, w - 72, h - 72);
  g.strokeStyle = pal.line;
  g.lineWidth = 2;
  g.strokeRect(36, 36, w - 72, h - 72);

  g.fillStyle = pal.muted;
  g.font = '600 16px ui-monospace, monospace';
  g.textAlign = 'left';
  g.fillText('MARK 印 · TIME CAPSULE', 72, 92);
  g.textAlign = 'right';
  g.fillText(`${todayLabel()} → 2036`, w - 72, 92);

  const drawTextFooter = () => {
    g.textAlign = 'left';
    g.fillStyle = pal.ink;
    g.font = '700 34px "Songti SC", Georgia, serif';
    g.fillText('我给 2036 年的自己', 72, 650);
    g.fillText('寄出了一封十年慢递', 72, 698);

    g.fillStyle = pal.muted;
    g.font = '400 18px "PingFang SC", sans-serif';
    g.fillText('内容已端到端加密，仅本人凭口令启封', 72, 748);
    g.fillText(`寄出邮戳：武汉江岸 · ${todayLabel()}`, 72, 782);

    // 右下角复古双环邮戳 + 火漆印
    g.save();
    g.translate(w - 134, 832);
    g.rotate(-0.14);
    g.strokeStyle = pal.seal;
    g.globalAlpha = 0.72;
    g.lineWidth = 3;
    g.beginPath(); g.arc(0, 0, 58, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1.2;
    g.beginPath(); g.arc(0, 0, 48, 0, Math.PI * 2); g.stroke();
    g.fillStyle = pal.seal;
    g.textAlign = 'center';
    g.font = '700 11px ui-monospace, monospace';
    g.fillText('WUHAN JIANG AN', 0, -20);
    g.font = '700 16px ui-monospace, monospace';
    g.fillText(todayLabel(), 0, 6);
    g.font = '700 13px "Songti SC", serif';
    g.fillText('寄往 2036', 0, 30);
    g.restore();
  };

  if (state.artDataUrl) {
    const im = new Image();
    im.onload = () => {
      g.drawImage(im, 72, 126, w - 144, 440);
      g.strokeStyle = pal.line;
      g.lineWidth = 1.5;
      g.strokeRect(72, 126, w - 144, 440);
      drawTextFooter();
    };
    im.src = state.artDataUrl;
  } else {
    drawTextFooter();
  }
}

function buildOfflineBackupHtml(pkt) {
  const safeJson = JSON.stringify(pkt).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mark 印 · 2036 离线信封</title><style>body{margin:0;padding:24px;background:#f4f4f2;color:#111;font:15px/1.75 system-ui,sans-serif}.card{max-width:580px;margin:24px auto;background:#fff;border:1px solid #d4d4d0;border-radius:12px;padding:28px}h1{font-family:Georgia,serif;margin:0 0 8px}input,button{font:inherit;padding:9px 12px;border-radius:8px;border:1px solid #ccc}button{background:#111;color:#fff;border-color:#111;cursor:pointer}img{width:100%;border-radius:8px;margin:14px 0}pre{white-space:pre-wrap;font-family:Georgia,serif;font-size:15px;line-height:1.9}</style><div class="card"><h1>Mark 印 · 十年后启封</h1><p id="meta"></p><div id="lock"><input id="pw" type="password" placeholder="输入封存口令"> <button id="go">拆开火漆</button><p id="err" style="color:#a01c1c"></p></div><div id="out" hidden><img id="art" hidden><h2 id="to"></h2><pre id="body"></pre><p id="from" style="text-align:right;color:#666"></p></div></div><script>const PKT=${safeJson};document.getElementById('meta').textContent='封存于 '+PKT.d+(PKT.h?' · 口令提示：'+PKT.h:'');function fb(s){const p='='.repeat((4-s.length%4)%4);const b=atob(s.replace(/-/g,'+').replace(/_/g,'/')+p);const a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a}async function unlock(){try{const pw=document.getElementById('pw').value;const bk=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);const k=await crypto.subtle.deriveKey({name:'PBKDF2',salt:fb(PKT.s),iterations:250000,hash:'SHA-256'},bk,{name:'AES-GCM',length:256},false,['decrypt']);let raw=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:fb(PKT.i)},k,fb(PKT.c)));if(PKT.z){const ds=new DecompressionStream('deflate-raw');const w=ds.writable.getWriter();w.write(raw);w.close();raw=new Uint8Array(await new Response(ds.readable).arrayBuffer())}const d=JSON.parse(new TextDecoder().decode(raw));document.getElementById('lock').hidden=true;document.getElementById('out').hidden=false;document.getElementById('to').textContent='致 '+d.to+'：';document.getElementById('body').textContent=d.body;document.getElementById('from').textContent='—— '+d.from+' · '+d.date;if(d.art){const im=document.getElementById('art');im.src=d.art;im.hidden=false}}catch{document.getElementById('err').textContent='口令不对，请重试'}}document.getElementById('go').onclick=unlock;document.getElementById('pw').addEventListener('keydown',e=>{if(e.key==='Enter')unlock()});<\/script></html>`;
}

// ---------------------------------------------------------------------------
// 10. 独立启封模式（#c1. 或 #h1.）：破火漆 → 掀封口 → 抽信纸 → 盖启封邮戳
// ---------------------------------------------------------------------------
async function checkOpenMode() {
  const hash = location.hash || '';
  const isOpen = hash.startsWith('#c1.') || hash.startsWith('#h1.');
  if (!isOpen) {
    $('stepper').hidden = false;
    $('composeFlow').hidden = false;
    $('openFlow').hidden = true;
    return false;
  }

  $('stepper').hidden = true;
  $('composeFlow').hidden = true;
  $('openFlow').hidden = false;
  $('lockedEnvelope').hidden = false;
  $('lockedEnvelope').classList.remove('unsealing');
  $('openedLetter').hidden = true;
  $('openedLetter').classList.remove('rising');
  $('unlockErr').hidden = true;
  $('openHintLine').hidden = true;
  $('btnUnlock').disabled = false;

  try {
    let pkt;
    if (hash.startsWith('#c1.')) {
      const jsonStr = new TextDecoder().decode(fromB64Url(hash.slice(4)));
      pkt = JSON.parse(jsonStr);
    } else {
      const parts = hash.slice(4).split('.');
      if (parts.length !== 2) throw new Error('链接不完整');
      const [cid, sec] = parts;
      const res = await fetch('api/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: cid }),
      });
      if (!res.ok) throw new Error('未找到该托管信封，可能已被本人撤销或过期');
      const blob = new Uint8Array(await res.arrayBuffer());
      const iv2 = blob.slice(0, 12);
      const ct2 = blob.slice(12);
      const tk = await crypto.subtle.importKey('raw', fromB64Url(sec), 'AES-GCM', false, ['decrypt']);
      const dec = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv2 }, tk, ct2));
      pkt = JSON.parse(new TextDecoder().decode(dec));
    }
    state.openedPacket = pkt;
    $('openDateLine').textContent = `封存于 ${pkt.d || '2026 年'} · 仅持口令者可在本地解密阅读`;
    if (pkt.h) {
      $('openHintLine').hidden = false;
      $('openHintLine').textContent = `口令提示：${pkt.h}`;
    }
    setTimeout(() => $('unlockPass').focus(), 80);
  } catch (err) {
    $('unlockErr').hidden = false;
    $('unlockErr').textContent = err.message || '无法读取这封信，请检查链接是否完整。';
    $('btnUnlock').disabled = true;
  }
  return true;
}

window.addEventListener('hashchange', checkOpenMode);

async function doUnlock() {
  if (!state.openedPacket || $('btnUnlock').disabled) return;
  const pw = $('unlockPass').value;
  $('unlockErr').hidden = true;
  try {
    const data = await decryptPacket(state.openedPacket, pw);
    if (data.theme) applyTheme(data.theme);

    // 播放破火漆 + 掀盖动画，随后滑出完整纸信并盖「已启封」邮戳
    playUnsealSound();
    $('lockedEnvelope').classList.add('unsealing');
    $('openedDate').textContent = data.date || todayLabel();
    if ($('openedStampDate')) $('openedStampDate').textContent = data.date || todayLabel();
    $('openedTo').textContent = `致 ${data.to || '十年后的自己'}：`;
    $('openedBody').textContent = data.body || '';
    $('openedFrom').textContent = `—— ${data.from || '过去'} · ${data.date || ''}`;
    if (data.art) {
      $('openedArtWrap').hidden = false;
      $('openedArtImg').src = data.art;
    } else {
      $('openedArtWrap').hidden = true;
    }
    $('unlockPass').value = '';

    setTimeout(() => {
      $('lockedEnvelope').hidden = true;
      $('lockedEnvelope').classList.remove('unsealing');
      $('openedLetter').hidden = false;
      $('openedLetter').classList.remove('rising');
      void $('openedLetter').offsetWidth;
      $('openedLetter').classList.add('rising');
      setTimeout(() => triggerCardStamp('openedPostmarkStamp', true), 260);
    }, 620);
  } catch {
    $('unlockErr').hidden = false;
    $('unlockErr').textContent = '口令不对，信封保持封缄状态。';
  }
}

$('btnUnlock').onclick = doUnlock;
$('unlockPass').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    doUnlock();
  }
});

$('btnRelock').onclick = () => {
  $('openedLetter').hidden = true;
  $('openedLetter').classList.remove('rising');
  $('lockedEnvelope').hidden = false;
  $('lockedEnvelope').classList.remove('unsealing');
  $('openedBody').textContent = '';
  $('unlockPass').focus();
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden && !$('openedLetter').hidden) {
    $('btnRelock').click();
  }
});

// ---------------------------------------------------------------------------
// 11. 交互绑定与启动
// ---------------------------------------------------------------------------
$('btnShufflePrompts').onclick = () => {
  state.promptOffset = (state.promptOffset + 4) % PROMPT_POOL.length;
  renderPrompts();
};
$('btnSendMsg').onclick = sendChatMessage;
$('chatInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    sendChatMessage();
  }
});
$('inpScene').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    $('btnGenAiArt').click();
  }
});
[$('inpPass'), $('inpHint')].forEach((el) => {
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      sealCapsule();
    }
  });
});

$('btnToStep2').onclick = buildDraftsAndGoStep2;
$('btnBack1').onclick = () => goStep(1);
$('btnToStep3').onclick = () => {
  if (!$('inpBody').value.trim()) {
    showToast('请先写好信件正文再封存。', true);
    return;
  }
  goStep(3);
};
$('btnBack2').onclick = () => goStep(2);
$('btnSealNow').onclick = sealCapsule;

$('btnReplayAnim').onclick = () => {
  if (!state.sealed) return;
  playDispatchCeremony(state.sealed);
};

$('btnRepolish').onclick = async () => {
  const src = $('inpBody').value.trim();
  if (!src) {
    showToast('正文还是空的，请先写两句生活琐事再润色。', true);
    return;
  }
  $('btnRepolish').disabled = true;
  $('btnRepolish').textContent = '正在 AI 润色展开…';
  try {
    state.drafts.raw = state.drafts.raw || src;
    await fetchDraftsFromSource(src, 'polish');
    if (state.scene) $('inpScene').value = state.scene;
    triggerCardStamp('livePostmarkStamp', true);
    showToast('已重新润色为丰满长信，可随时切回原话。');
  } catch {
    showToast('云端润色暂忙，保留当前正文。', true);
  } finally {
    $('btnRepolish').disabled = false;
    $('btnRepolish').textContent = '按当前内容重新润色展开';
  }
};

document.querySelectorAll('.stepper .step').forEach((b) => {
  b.onclick = () => {
    const target = Number(b.dataset.go);
    if (target === 2 && !$('inpBody').value.trim() && state.messages.some((m) => m.role === 'me')) {
      buildDraftsAndGoStep2();
      return;
    }
    if (target === 3 && !$('inpBody').value.trim()) {
      showToast('先写好信件正文再封存。', true);
      return;
    }
    goStep(target);
  };
});

document.querySelectorAll('[data-ver]').forEach((c) => {
  c.onclick = () => {
    const k = c.dataset.ver;
    if (state.drafts[k]) {
      applyDraftVersion(k);
    } else if (k === 'polish') {
      $('btnRepolish').click();
    }
  };
});

['inpTo', 'inpFrom', 'inpBody'].forEach((id) => $(id).addEventListener('input', updateLivePreview));

$('btnTogglePass').onclick = () => {
  const inp = $('inpPass');
  const isPw = inp.type === 'password';
  inp.type = isPw ? 'text' : 'password';
  $('btnTogglePass').textContent = isPw ? '隐藏' : '显示';
};

$('btnCopyLink').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('outLink').value);
    showToast('加密短链已复制。');
  } catch {
    $('outLink').select();
    showToast('请长按输入框复制链接。');
  }
};

$('btnWriteNfc').onclick = async () => {
  if (!state.sealed) return;
  try {
    const ndef = new NDEFReader();
    await ndef.write({ records: [{ recordType: 'url', data: state.sealed.link }] });
    showToast('已成功写入 Mark 印 NFC 卡片。');
  } catch (err) {
    showToast('写卡未完成：' + (err.message || '请将卡片贴近手机 NFC 感应区'), true);
  }
};

$('btnDownloadPoster').onclick = () => {
  const a = document.createElement('a');
  a.href = $('posterCanvas').toDataURL('image/png');
  a.download = `Mark印-2036纪念海报-${todayLabel()}.png`;
  a.click();
};

$('btnDownloadBackup').onclick = () => {
  if (!state.sealed) return;
  const html = buildOfflineBackupHtml(state.sealed.fullPkt);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  a.download = `Mark印-2036离线信封-${todayLabel()}.html`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
};

$('btnRemoveHosted').onclick = async () => {
  if (!state.sealed?.hostedId) return;
  try {
    const res = await fetch('api/remove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: state.sealed.hostedId, revoke: state.sealed.revoke }),
    });
    const d = await res.json().catch(() => ({}));
    if (d.removed) {
      state.sealed.hostedId = '';
      $('btnRemoveHosted').hidden = true;
      showToast('已永久删除云端加密副本。');
    } else {
      showToast('副本已不存在或已删除。');
    }
  } catch {
    showToast('删除请求失败，请稍后重试。', true);
  }
};

$('btnWriteAnother').onclick = () => {
  state.messages = [];
  state.sealed = null;
  state.aiArtDataUrl = '';
  state.lastAutoArtKey = '';
  state.drafts = { polish: '', voice: '', brief: '', raw: '' };
  $('inpBody').value = '';
  $('inpHint').value = '';
  $('inpScene').value = '';
  $('livePostmarkStamp').classList.remove('stamp-hit', 'stamp-visible');
  state.artDataUrl = drawLocalArt(state.motif, state.theme);
  $('liveArtImg').src = state.artDataUrl;
  renderChat();
  goStep(1);
};

// 初始化
syncSoundBtn();
applyTheme(state.theme);
renderPrompts();
state.artDataUrl = drawLocalArt(state.motif, state.theme);
$('liveArtImg').src = state.artDataUrl;
setArtMode('ai');
updateChatProgress();
updateLivePreview();
checkOpenMode();
