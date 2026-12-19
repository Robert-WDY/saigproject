'use strict';

const $ = (id) => document.getElementById(id);
const STORAGE_PREFIX = 'saig25.reg.v2.';

const items = [];
let selectedIdx = -1;
let currentFilter = 'all';
let busy = false;

const GB_LABELS = [
  ['Label', '标识类型 (Label)'],
  ['ContentProducer', '内容生产者 (Producer)'],
  ['ProduceID', '生产编号 (ProduceID)'],
  ['ContentPropagator', '内容传播者 (Propagator)'],
  ['PropagateID', '传播编号 (PropagateID)'],
  ['ReservedCode1', '保留字段 1'],
  ['ReservedCode2', '保留字段 2'],
];

function banner(msg, isError = false) {
  const el = $('statusBanner');
  if (!msg) {
    el.hidden = true;
    return;
  }
  el.textContent = msg;
  el.className = isError ? 'banner error' : 'banner';
  el.hidden = false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,isError?8000:3800);
}

function isRegComplete(r) {
  return (
    Boolean(r.reg.source.trim()) &&
    ['原创自有', '已获许可', '公有领域'].includes(r.reg.rights) &&
    r.reg.ckFont &&
    r.reg.ckPortrait &&
    r.reg.ckOriginal &&
    r.reg.ckArchive
  );
}

function isReadyToPublish(r) {
  return Boolean(r.done && !r.err && r.visible?.found && r.implicit?.found && isRegComplete(r));
}

function saveReg(r) {
  saveSession();
  if (!r.hash) return;
  try {
    localStorage.setItem(STORAGE_PREFIX + r.hash, JSON.stringify(r.reg));
  } catch {
    banner('无法保存来源，请及时导出。',true)
  }
  storeChecks(readChecks().map(x=>x.hash===r.hash?{...x,source:r.reg.source,rights:r.reg.rights}:x));
  for (const x of items) {
    if (x !== r && x.hash === r.hash) {
      x.reg = { ...r.reg };
    }
  }
}

function loadReg(r) {
  if (!r.hash) return;
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + r.hash);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        r.reg = { ...r.reg, ...parsed };
        return;
      }
    }
  } catch {
    // 忽略损坏缓存
  }
  if (r.sampleMeta) {
    r.reg.source = r.sampleMeta.source || '';
    r.reg.rights = r.sampleMeta.rights || '原创自有';
    r.reg.author = r.sampleMeta.author || '自测样本';
    r.reg.proof = r.sampleMeta.proof || '';
  }
}

function matchesFilter(r) {
  if (currentFilter === 'all') return true;
  if (!r.done || r.err) return currentFilter === 'all';
  if (currentFilter === 'ready') return isReadyToPublish(r);
  if (currentFilter === 'no_vis') return !r.visible?.found;
  if (currentFilter === 'no_imp') return !r.implicit?.found;
  if (currentFilter === 'no_reg') return !isRegComplete(r);
  return true;
}

function updateSummary() {
  const done = items.filter((r) => r.done && !r.err);
  const ready = done.filter(isReadyToPublish).length;
  const noVis = done.filter((r) => !r.visible?.found).length;
  const noImp = done.filter((r) => !r.implicit?.found).length;
  const noReg = done.filter((r) => !isRegComplete(r)).length;

  $('kpiTotal').textContent = `${items.filter((r) => r.done).length} / ${items.length}`;
  $('kpiReady').textContent = String(ready);
  $('kpiNoVis').textContent = String(noVis);
  $('kpiNoImp').textContent = String(noImp);
  $('kpiNoReg').textContent = String(noReg);

  $('btnExportCsv').disabled = !done.length || busy;
  $('btnPrintReport').disabled = !done.length || busy;
  $('btnClear').disabled = !items.length || busy;
  $('sampleBatch').disabled = busy;
  $('batchBox').hidden = !items.length;

  syncView();
}

function renderQueue() {
  updatePager();
  const list = $('queueList');
  list.replaceChildren();
  items.forEach((r, idx) => {
    if (!matchesFilter(r)) return;
    const btn = document.createElement('button');
    btn.className = 'q-item' + (idx === selectedIdx ? ' on' : '');
    const img = document.createElement('img');
    img.src = r.previewUrl || '';
    img.alt = '';img.loading='lazy';btn.title=r.name;
    const info = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'q-name';
    name.textContent = r.name;
    const sub = document.createElement('div');
    if (r.err) {
      sub.className = 'q-sub bad';
      sub.textContent = '检测失败 · ' + r.err;
    } else if (!r.done) {
      sub.className = 'q-sub';
      sub.textContent = r.active ? '正在检测…' : '等待检测';
    } else if (isReadyToPublish(r)) {
      sub.className = 'q-sub good';
      sub.textContent = '自查完成 · 双标齐全';
    } else {
      sub.className = 'q-sub warn';
      const parts = [];
      parts.push(r.visible?.found ? '显式✓' : '未见显式');
      parts.push(r.implicit?.found ? '隐式✓' : '未见隐式');
      if (!isRegComplete(r)) parts.push('待登记');
      sub.textContent = parts.join(' · ');
    }
    info.append(name, sub);
    btn.append(img, info);
    btn.onclick=()=>selectRecord(idx);
    list.append(btn);
  });
  $('queueCount').textContent=list.childElementCount+' 张';
  if(!list.childElementCount)list.textContent='此分类暂无作品';
}

function drawCrop(r) {
  const panel = $('cropPanel');
  const box = r.visible?.box;
  if (!r.visible?.found || !box) {
    panel.hidden = true;
    return;
  }
  const img = new Image();
  panel.hidden=true;
  img.onload = () => {
    if(items[selectedIdx]!==r)return;
    const [x1, y1, x2, y2] = box;
    const padX = Math.max(0.03, (x2 - x1) * 0.25);
    const padY = Math.max(0.03, (y2 - y1) * 0.45);
    const sx = Math.max(0, Math.floor((x1 - padX) * img.naturalWidth));
    const sy = Math.max(0, Math.floor((y1 - padY) * img.naturalHeight));
    const sw = Math.min(img.naturalWidth - sx, Math.max(24, Math.ceil((x2 - x1 + padX * 2) * img.naturalWidth)));
    const sh = Math.min(img.naturalHeight - sy, Math.max(24, Math.ceil((y2 - y1 + padY * 2) * img.naturalHeight)));
    const canvas = $('cropCanvas');
    const targetW = 320;
    const targetH = Math.max(70, Math.min(180, Math.round((sh / sw) * targetW)));
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
    panel.hidden = false;
  };
  img.src = r.previewUrl;
}

function renderDetail() {
  const r = items[selectedIdx];
  $('emptyState').hidden = Boolean(r);
  if (!r) {
    $('loadingState').hidden = true;
    $('recordPane').hidden = true;
    return;
  }
  if (!r.done || r.err) {
    $('loadingState').hidden = false;
    $('recordPane').hidden = true;
    $('loadingTitle').textContent = r.err ? `${r.name} · 读取失败` : `${r.name} · 正在检测…`;
    if(!r.err&&!r.active)$('loadingTitle').textContent=r.name+' · 等待检测';
    $('loadingSub').textContent=r.err||(r.active?'正在检查画面和文件标识…':busy?'即将处理':'点击上方按钮继续。');
    return;
  }

  $('loadingState').hidden = true;
  $('recordPane').hidden = false;

  syncRecord(r);
  $('recName').textContent = r.name;
  $('recMeta').textContent = `${r.fmt} · ${r.size} · ${(r.bytes / 1024).toFixed(1)} KB · ${(r.elapsed_ms / 1000).toFixed(2)} 秒`;

  const ready = isReadyToPublish(r);
  $('badgeOverall').className = 'pill ' + (ready ? 'good' : 'warn');
  $('badgeOverall').textContent = ready ? '自查完成' : '待核对';

  const expBadge = $('badgeExpected');
  if (r.sampleMeta && typeof r.sampleMeta.expect_visible === 'boolean') {
    const ok =
      Boolean(r.visible?.found) === r.sampleMeta.expect_visible &&
      Boolean(r.implicit?.found) === r.sampleMeta.expect_implicit;
    expBadge.hidden = false;
    expBadge.className = 'pill ' + (ok ? 'good' : 'bad');
    expBadge.textContent = ok ? '与预期一致' : '与预期不符';
  } else {
    expBadge.hidden = true;
  }

  // 1. 显式标识
  const vis = r.visible || {};
  $('visTag').className = 'pill ' + (vis.found ? 'good' : 'warn');
  $('visTag').textContent = vis.found ? `已检出 · ${vis.region}` : '未检出';
  $('previewImg').src = r.previewUrl;
  const vb = $('visBox');
  if (vis.found && Array.isArray(vis.box)) {
    const [x1, y1, x2, y2] = vis.box;
    vb.style.left = `${x1 * 100}%`;
    vb.style.top = `${y1 * 100}%`;
    vb.style.width = `${Math.max(2, (x2 - x1) * 100)}%`;
    vb.style.height = `${Math.max(2, (y2 - y1) * 100)}%`;
    vb.hidden = false;
  } else {
    vb.hidden = true;
  }
  drawCrop(r);
  $('visNote').hidden=!vis.found;
  $('visNote').textContent = vis.found
    ? `「${vis.text}」`
    : vis.visibility_note || '未检出显式 AI 标识';
  $('ocrRaw').textContent = `[路径: ${vis.pass || '-'}]\n${vis.ocr_text || '未识别到文字'}`;

  // 2. 隐式元数据
  const imp = r.implicit || {};
  $('impTag').className = 'pill ' + (imp.gb_compliant ? 'good' : imp.found ? 'neutral' : 'warn');
  $('impTag').textContent = imp.gb_compliant
    ? '已读取'
    : imp.found
      ? '含平台/C2PA 线索'
      : '未检出';

  $('producer').textContent=imp.aigc?.ContentProducer?'生产者 · '+imp.aigc.ContentProducer:'';
  $('metaFold').hidden=!imp.aigc&&!imp.clues?.length;
  const gbTable = $('gbTable');
  gbTable.replaceChildren();
  if (imp.aigc) {
    for (const [key, title] of GB_LABELS) {
      const row = document.createElement('div');
      row.className = 'gb-row';
      const s = document.createElement('span');
      s.textContent = title.split(' ')[0];
      const c = document.createElement('code');
      c.textContent = String(imp.aigc[key] ?? '');
      row.append(s, c);
      gbTable.append(row);
    }
  } else {
    const p = document.createElement('div');
    p.className = 'meta-line';
    p.textContent = '原图未检出 GB 45438-2025 标准 AIGC JSON 字段。';
    gbTable.append(p);
  }

  const clueEl = $('clueList');
  clueEl.replaceChildren();
  for (const clue of imp.clues || []) {
    const d = document.createElement('div');
    d.textContent = '· ' + clue;
    clueEl.append(d);
  }

  // 3. 合规补标状态
  const appendMode = Boolean(imp.has_existing_producer);
  $('writeModeTag').textContent = appendMode ? '追加传播方（保留原生产者）' : '新建生产与传播标识';
  $('writeGuardTip').textContent = appendMode
    ? '已有生产者信息，仅追加传播方。请核对机构名称。'
    : '仅为有权处理的生成作品或测试图补标。写入新副本，保留原件。';

  $('markActor').value=r.actor??(r.sampleMeta&&r.sampleMeta.category!=='实拍'?'墨检样图工作室':'');
  $('markLabel').value=r.markLabel||'1';
  $('markVisPos').value=r.markVisPos||'br';
  $('markVisText').value=r.markVisText??'AI生成';
  $('btnWriteCopy').textContent=writing?'正在写入…':r.copy?'重新生成副本':'生成副本并回读';
  const canAddVis = !imp.has_c2pa;
  $('chkAddVisible').disabled = !canAddVis;
  if (!canAddVis) {
    $('chkAddVisible').checked = false;
  } else if (r.addVisPref === undefined) {
    $('chkAddVisible').checked = false;
  } else {
    $('chkAddVisible').checked = Boolean(r.addVisPref);
  }
  $('visMarkOpts').hidden = !$('chkAddVisible').checked;

  $('btnReimportCopy').textContent=r.rechecked?'查看已复验的副本':'重新导入副本复验';
  if (r.copy) {
    $('copyResult').hidden = false;
    $('copySummary').textContent =
      `已生成并回读通过（${r.copy.mode === 'append_propagator' ? '已保留原生产者并追加传播者' : '已写入国标生产标识'}` +
      `${r.copy.visible?.found ? ` + 显式角标「${r.copy.visible.text}」复检通过` : ''}）`;
    $('copyReadback').textContent = JSON.stringify(r.copy.aigc, null, 2);
    $('btnDownloadCopy').href = r.copy.url;
    $('btnDownloadCopy').download = '已补标-' + r.name;
  } else {
    $('copyResult').hidden = true;
  }

  // 4. 来源与版权登记
  $('regSource').value = r.reg.source;
  $('regRights').value = r.reg.rights;
  $('regAuthor').value = r.reg.author;
  $('regProof').value = r.reg.proof;
  $('ckFont').checked = Boolean(r.reg.ckFont);
  $('ckPortrait').checked = Boolean(r.reg.ckPortrait);
  $('ckOriginal').checked = Boolean(r.reg.ckOriginal);
  $('ckArchive').checked = Boolean(r.reg.ckArchive);
  updateRegBadge(r);
}

function updateRegBadge(r) {
  const ok = isRegComplete(r);
  $('regTag').className = 'pill ' + (ok ? 'good' : 'warn');
  $('regTag').textContent = ok ? '来源与版权已登记' : '待补齐';
}

async function checkFile(r) {
  const res = await fetch('api/check', {
    method: 'POST',
    body: r.file,
  });
  const data = await res.json().catch(() => ({ error: '服务端返回格式异常' }));
  if (!res.ok || data.error) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

async function enqueueFiles(fileList, sampleMetaList = null,parent=null,step=0) {
  const arr = Array.from(fileList || []);
  if (!arr.length) return;
  if(loading||writing) return banner('请等待当前操作完成。');
  const startIdx = items.length;
  filterBy('all');
  arr.forEach((file, i) => {
    items.push({
      name: file.name,parent,
      file,
      previewUrl: URL.createObjectURL(file),
      done: false,
      active: false,
      err: '',
      sampleMeta: sampleMetaList ? sampleMetaList[i] : null,
      reg: {
        source: '',
        rights: '待核实',
        author: '',
        proof: '',
        ckFont: false,
        ckPortrait: false,
        ckOriginal: false,
        ckArchive: false,
      },
      copy: null,
    });
  });
  if(parent)parent.rechecked=items[startIdx];
  selectedIdx=startIdx;
  desk(true);
  setTab(step);
  renderDetail();
  renderQueue();
  updateSummary();
  saveSession();
  return processQueue(parent,step);
}
async function processQueue(parent=null,step=0){
  if (busy || writing || loading) return;
  busy = true;
  updateSummary();
  try {
    for (let i = 0; i < items.length; i++) {
      const r = items[i];
      if (r.done) continue;
      r.active = true;
      renderQueue();
      if (i === selectedIdx) renderDetail();
      try {
        const res = await checkFile(r);
        Object.assign(r, res);
        loadReg(r);
        if(r.parent){
          r.reg={...r.parent.reg,ckArchive:false};
          saveReg(r);
        }
      } catch (err) {
        r.err = err.message || '检测失败';
      }
      r.done = true;
      logCheck(r);
      saveSession();
      if(selectedIdx<0 && matchesFilter(r))selectedIdx=i;
      r.active = false;
      renderQueue();
      updateSummary();
      if (i === selectedIdx) renderDetail();
    }
  } finally {
    busy = false;
    updateSummary();
    if(parent&&items[selectedIdx]?.parent===parent)selectRecord(selectedIdx);
    if(step&&tab===step)setTab(step,true);
  }
}

// 绑定事件
$('btnUpload').onclick = () => $('fileInput').click();

$('fileInput').onchange = (e) => {
  stageLocal([...e.target.files]);
  e.target.value = '';
};

for (const id of ['markActor','markLabel','markVisPos','markVisText']) {
 $(id).oninput=()=>{const r=items[selectedIdx];if(r)r[id==='markActor'?'actor':id]=$(id).value}
}

document.querySelectorAll('.kpi').forEach((btn) => {
  btn.onclick = () => {
    filterBy(btn.dataset.filter);
    selectRecord(items.findIndex(matchesFilter),0,false);
  };
});

$('chkAddVisible').onchange = () => {
  const r = items[selectedIdx];
  if (r) r.addVisPref = $('chkAddVisible').checked;
  $('visMarkOpts').hidden = !$('chkAddVisible').checked;
};

$('btnWriteCopy').onclick = async () => {
  const r = items[selectedIdx];
  if (!r || !r.done || r.err) return;
  if(writing||loading)return;
  const actor = $('markActor').value.trim();
  if (!actor) {
    banner('请先填写机构或生成服务名称。', true);
    $('markActor').focus();
    return;
  }
  const opts = {
    actor,
    label: $('markLabel').value,
    add_visible: $('chkAddVisible').checked,
    visible_text: $('markVisText').value.trim() || 'AI生成',
    visible_pos: $('markVisPos').value,
    note: r.reg.rights || '',
  };
  writing=true;syncView();
  $('btnWriteCopy').disabled = true;
  $('btnWriteCopy').textContent = '正在写入并回读核验…';
  banner('');
  try {
    const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(opts))));
    const res = await fetch('api/mark', {
      method: 'POST',
      headers: { 'X-Mark-Options': b64 },
      body: r.file,
    });
    const data = await res.json().catch(() => ({ error: '写入响应异常' }));
    if (!res.ok || data.error) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    const bin = Uint8Array.from(atob(data.bytes_b64), (c) => c.charCodeAt(0));
    const mime = data.fmt === 'PNG' ? 'image/png' : data.fmt === 'WEBP' ? 'image/webp' : 'image/jpeg';
    const blob = new Blob([bin], { type: mime });
    if (r.copy?.url) URL.revokeObjectURL(r.copy.url);
    
    r.rechecked=null;
    r.copy = {
      ...data,
      blob,
      url: URL.createObjectURL(blob),
    };
    saveSession();
    if(items[selectedIdx]===r){
      renderDetail();
      $('copyResult').scrollIntoView({block:'nearest'});
    }
    banner(`${r.name} · 国标元数据写入并回读校验通过（耗时 ${(data.elapsed_ms / 1000).toFixed(2)} 秒）。`);
  } catch (err) {
    banner(err.message || '写入失败', true);
  } finally {
    writing=false;syncView();
    $('btnWriteCopy').disabled = false;
    $('btnWriteCopy').textContent = items[selectedIdx]?.copy?'重新生成副本':'生成副本并回读';
  }
};

$('btnReimportCopy').onclick = () => {
  const r = items[selectedIdx];
  if (!r?.copy?.blob||busy) return;
  if(r.rechecked&&!r.rechecked.err)return goTo(r.rechecked);
  banner('');
  const extFile = new File([r.copy.blob], '复验副本-' + r.name, { type: r.copy.blob.type });
  enqueueFiles([extFile],null,r);
};

function bindRegField(id, key, isCheckbox = false) {
  $(id).addEventListener(isCheckbox ? 'change' : 'input', () => {
    const r = items[selectedIdx];
    if (!r) return;
    r.reg[key] = isCheckbox ? $(id).checked : $(id).value;
    saveReg(r);
    updateRegBadge(r);
    updateSummary();
    renderQueue();
    const ready = isReadyToPublish(r);
    $('badgeOverall').className = 'pill ' + (ready ? 'good' : 'warn');
    $('badgeOverall').textContent = ready ? '自查完成' : '待核对';
  });
}

bindRegField('regSource', 'source');
bindRegField('regRights', 'rights');
bindRegField('regAuthor', 'author');
bindRegField('regProof', 'proof');
bindRegField('ckFont', 'ckFont', true);
bindRegField('ckPortrait', 'ckPortrait', true);
bindRegField('ckOriginal', 'ckOriginal', true);
bindRegField('ckArchive', 'ckArchive', true);

$('btnBatchApply').onclick = () => {
  const val = $('batchSource').value.trim();
  if (!val) return;
  let count = 0;
  for (const r of items) {
    if (r.done && !r.err && !r.reg.source.trim()) {
      r.reg.source = val;
      saveReg(r);
      count++;
    }
  }
  $('batchSource').value = '';
  renderQueue();
  updateSummary();
  renderDetail();
  banner(`已为 ${count} 张待补来源的作品填入统一素材来源。`);
};

$('btnClear').onclick = () => {
  if (!items.length||busy||writing||!confirm('清空本批作品？未下载的副本将丢失，历史与登记信息会保留。')) return;
  filterBy('all');
  desk(false);
  for (const r of items) {
    if (r.previewUrl) URL.revokeObjectURL(r.previewUrl);
    if (r.copy?.url) URL.revokeObjectURL(r.copy.url);
  }
  items.length = 0;
  saveSession();
  $('resume').hidden=true;$('batchSource').value='';$('previewImg').removeAttribute('src');
  selectedIdx = -1;
  banner('');
  renderQueue();
  updateSummary();
  renderDetail();
};

function csvEscape(val) {
  let s = String(val ?? '');
  if (/^\s*[=+@-]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}

$('btnExportCsv').onclick = () => {
  const header = [
    '文件名', '格式', '尺寸', 'SHA-256', '自查进度',
    '显式AI标识', '命中文字', '标识位置',
    '隐式AI标识', '国标Label', '内容生产者', '生产编号', '内容传播者', '平台线索',
    '素材来源', '版权授权', '生成工具/设计师', '凭证链接',
    '无未授权字体', '无他人肖像', '底图合法', '已留存原稿',
    '是否生成合规副本', '检测耗时(ms)',
  ];
  const rows = items
    .filter((r) => r.done && !r.err)
    .map((r) => [
      r.name, r.fmt, r.size, r.hash, isReadyToPublish(r) ? '自查完成' : '待补齐',
      r.visible?.found ? '有' : '无', r.visible?.text || '', r.visible?.region || '',
      r.implicit?.found ? '有' : '无',
      r.implicit?.aigc?.Label || '',
      r.implicit?.aigc?.ContentProducer || '',
      r.implicit?.aigc?.ProduceID || '',
      r.implicit?.aigc?.ContentPropagator || '',
      (r.implicit?.clues || []).join('；'),
      r.reg.source, r.reg.rights, r.reg.author, r.reg.proof,
      r.reg.ckFont ? '是' : '否',
      r.reg.ckPortrait ? '是' : '否',
      r.reg.ckOriginal ? '是' : '否',
      r.reg.ckArchive ? '是' : '否',
      r.copy ? '已生成并回读通过' : '未生成',
      r.elapsed_ms || '',
    ]);
  const csv = [header, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `墨检-作品自查台账-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
};

$('btnPrintReport').onclick = () => {
  $('exportPanel').close();
  const sheet = $('printSheet');
  sheet.replaceChildren();
  const head = document.createElement('div');
  head.className = 'ps-head';
  const h1 = document.createElement('h1');
  h1.textContent = 'AIGC 作品发布标识与版权自查单（GB 45438-2025）';
  const p = document.createElement('p');
  p.textContent = `生成时间：${new Date().toLocaleString('zh-CN', { hour12: false })} · 共核验 ${items.filter((r) => r.done && !r.err).length} 件作品 · 工具：墨检 #25（云端检测）`;
  head.append(h1, p);

  const table = document.createElement('table');
  table.className = 'ps-table';
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  for (const t of ['缩略图', '文件与指纹', '显式标识', '隐式国标/线索', '素材来源与版权自查', '发布结论']) {
    const th = document.createElement('th');
    th.textContent = t;
    hr.append(th);
  }
  thead.append(hr);
  const tbody = document.createElement('tbody');
  for (const r of items.filter((x) => x.done && !x.err)) {
    const tr = document.createElement('tr');
    const tdImg = document.createElement('td');
    const im = document.createElement('img');
    im.className = 'ps-thumb';
    im.src = r.previewUrl;
    tdImg.append(im);

    const tdFile = document.createElement('td');
    tdFile.textContent = `${r.name}\n${r.fmt} ${r.size}\nSHA256: ${r.hash.slice(0, 16)}…`;

    const tdVis = document.createElement('td');
    tdVis.textContent = r.visible?.found ? `有（${r.visible.region}）\n「${r.visible.text}」` : '未检出';

    const tdImp = document.createElement('td');
    tdImp.textContent = r.implicit?.aigc
      ? `GB 45438-2025\n生产者: ${r.implicit.aigc.ContentProducer || '-'}\n传播者: ${r.implicit.aigc.ContentPropagator || '-'}`
      : (r.implicit?.clues || []).join('\n') || '未检出';

    const tdReg = document.createElement('td');
    tdReg.textContent = `来源: ${r.reg.source || '未填'}\n授权: ${r.reg.rights}\n工具: ${r.reg.author || '-'}\n自查: ${isRegComplete(r) ? '4项全通过' : '未完备'}`;

    const tdOk = document.createElement('td');
    tdOk.textContent = isReadyToPublish(r) ? '自查完成' : '待补齐';

    tr.append(tdImg, tdFile, tdVis, tdImp, tdReg, tdOk);
    tbody.append(tr);
  }
  table.append(thead, tbody);

  const foot = document.createElement('div');
  foot.className = 'ps-foot';
  const f1 = document.createElement('span');
  f1.textContent = '审核人签字：____________________';
  const f2 = document.createElement('span');
  f2.textContent = '复核日期：____________________';
  foot.append(f1, f2);

  sheet.append(head, table, foot);
  window.print();
};

let tab=0, loading=false, writing=false, toastTimer;
const historyKey='saig25.checks.v1';
function readChecks(){
  try {
    const list=JSON.parse(localStorage.getItem(historyKey)||'[]');
    return Array.isArray(list)?list.filter(x=>x&&typeof x.name==='string').slice(0,100):[];
  } catch {return []}
}
function storeChecks(list) {
  try {localStorage.setItem(historyKey,JSON.stringify(list.slice(0,100)))}
  catch {banner('当前浏览器无法保存历史，请导出结果。',true)}
}
function logCheck(r){
  const entry={name:r.name,hash:r.hash,time:new Date().toLocaleString('zh-CN',{hour12:false}),
    vis:r.visible?.found?'有':'未检出',imp:r.implicit?.found?'有':'未检出',source:r.reg.source,err:r.err,
    producer:r.implicit?.aigc?.ContentProducer||'',rights:r.reg.rights,ms:r.elapsed_ms};
  storeChecks([entry,...readChecks()]);
}
function searchLog(){
  const q=$('query').value.toLowerCase().trim();
  return readChecks().filter(x=>[x.name,x.source,x.producer,x.time].join(' ').toLowerCase().includes(q))
}
function renderLog(){
  const list=$('logs'),rows=searchLog();
  list.replaceChildren();
  $('logExport').disabled=!rows.length;
  $('erase').disabled=!readChecks().length;
  if (!rows.length) list.textContent=$('query').value?'未找到匹配记录':'暂无记录，检测后自动保存。';
  for(const x of rows){
    const a=document.createElement('article'),t=document.createElement('small'),s=document.createElement('small');
    a.textContent=x.name;
    t.textContent=x.time+' · '+(x.err||('显式 '+x.vis+' · 隐式 '+x.imp+' · '+(x.ms/1000).toFixed(2)+' 秒'));
    s.textContent=[x.source||'来源待填',x.rights,x.producer].filter(Boolean).join(' · ');
    a.append(t,s);
    const match=items.find(r=>x.hash && r.hash===x.hash && r.name===x.name);
    if(match){
      const jump=document.createElement('button');
      jump.textContent='查看当前批次中的图片 →';
      jump.onclick=()=>{$('past').close();desk(true);goTo(match)};
      a.append(jump);
    }
    list.append(a);
  }
}
$('history').onclick=()=>{$('query').value='';renderLog();syncTray();$('past').showModal()};
$('query').oninput=renderLog;
$('erase').onclick=()=>{
  if(confirm('清空此浏览器全部检测历史？独立保存的来源登记仍保留。')){storeChecks([]);renderLog()}
};
$('logExport').onclick=()=>{
 const rows=[['检测时间','文件名','显式','隐式','生产者','来源','授权','耗时(ms)','错误','SHA256'],...searchLog().map(x=>[x.time,x.name,x.err?'':x.vis,x.err?'':x.imp,x.producer,x.source,x.rights,x.ms,x.err,x.hash])];
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.map(row=>row.map(csvEscape).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 a.download='墨检-检测历史.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
};
function setTab(n,move=false){
 tab=n;
 saveSession();
 syncView();
 document.querySelectorAll('.tabs button').forEach((b,i)=>{
   b.classList.toggle('on',n===i);
   b.setAttribute('aria-pressed',String(n===i));
 });
 ['inspectTab','markTab','regTab'].forEach((id,i)=>$(id).hidden=n!==i);
 if(move) {
   const el=document.querySelector('.tabs');
   if(el.getBoundingClientRect().top<0||innerWidth<721||el.getBoundingClientRect().top>innerHeight*.55)el.scrollIntoView({block:'start'});
 }
}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>setTab(+b.dataset.tab,true));
function selectRecord(i,step=0,move=true){
 selectedIdx=i;
 setTab(step);
 renderQueue();
 renderDetail();
 const btn=document.querySelector('.q-item.on');
 if(btn) {
   const l=$('queueList');
   l.scrollTop+=btn.getBoundingClientRect().top-l.getBoundingClientRect().top-9;
   l.scrollLeft+=btn.getBoundingClientRect().left-l.getBoundingClientRect().left-9;
 }
 if(move && i>=0){
   const target=innerWidth<721 && step!==0 ?document.querySelector('.tabs'):$('detailPane');
   if(innerWidth<=940||target.getBoundingClientRect().top<0)target.scrollIntoView({block:'start'});
 }
}
function filterBy(f){
 currentFilter=f;
 document.querySelectorAll('.kpi').forEach(b=>{
  b.classList.toggle('active',b.dataset.filter===f);
  b.setAttribute('aria-pressed',String(b.dataset.filter===f))
 })
}
function goTo(r,n=0){
 filterBy('all');
 selectRecord(items.indexOf(r),n);
}
function desk(open){
 $('desk').hidden=!open;
 $('landing').hidden=open;
 $('resume').hidden=open||!items.length;
 syncTray();saveSession();window.scrollTo(0,0)
}
$('home').onclick=()=>desk(false);
$('resumeBtn').onclick=()=>desk(true);
$('share').onclick=()=>$('qrDialog').showModal();
$('guide').onclick=()=>{$('browseSamples').disabled=busy||loading||writing;$('help').showModal()};
$('browseSamples').onclick=()=>{$('help').close();openStandard()};
$('addMore').onclick=()=>desk(false);
$('zoom').onclick=$('imgStage').onclick=()=>{
 $('full').src=$('previewImg').src;$('enlarge').showModal()
};
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
function openExport(){
 const done=items.filter(r=>r.done&&!r.err);
 if (busy||writing||loading||!done.length) return banner('请等待本批检测完成后导出。');
 $('exportNote').textContent='共 '+done.length+' 张（含 '+done.filter(x=>x.parent).length+' 张复验副本），'+done.filter(isReadyToPublish).length+' 张已完成自查。导出包含所有成功检测的作品，不受筛选影响。';
 $('exportPanel').showModal()
}
$('exportOpen').onclick=$('finish').onclick=openExport;
function syncView(){
 syncTray();
 const all=items.length, completed=items.filter(x=>x.done).length, failed=items.filter(x=>x.err).length;
 $('batchHint').textContent=failed?' · '+failed+' 张失败':busy?' · 正在检测':'';
 $('progressFill').style.width=(all?completed/all*100:0)+'%';
 $('btnClear').disabled=!all||busy||writing||loading;
 $('sampleBatch').disabled=busy||writing||loading;
 $('exportOpen').disabled=$('finish').disabled=!all||completed===failed||busy||writing||loading;
 $('btnReimportCopy').disabled=busy||writing||loading;
 $('btnWriteCopy').disabled=writing||loading;
 $('btnBatchApply').disabled=busy;
 document.querySelectorAll('[data-start]').forEach(x=>x.disabled=busy||writing||loading);
 const examples=items.filter(x=>x.sampleMeta), tested=examples.filter(x=>x.done);
 $('tour').hidden=!examples.length;
 if(!examples.length)return;
 const correct=(field,key)=>tested.filter(x=>!x.err && x[field]?.found===x.sampleMeta[key]).length;
 $('tourTitle').textContent=tested.length<examples.length?(busy?'样图检测中 ':'样图进度 ')+tested.length+' / '+examples.length:'样图对照 · '+examples.length+' 张';
 $('tourCopy').textContent='显式判对 '+correct('visible','expect_visible')+'/'+tested.length+'　隐式判对 '+correct('implicit','expect_implicit')+'/'+tested.length;
 if(!tested.length&&!busy)$('tourCopy').textContent='等待继续检测';else if(!tested.length)$('tourCopy').textContent='正在识别画面文字和文件元数据…';
 const missing=examples.find(x=>x.done&&!x.err&&!x.visible?.found&&!x.implicit?.found&&x.name.startsWith('17_'))||examples.find(x=>x.sampleMeta.category==='AI生成'&&x.done&&!x.err&&!x.visible?.found&&!x.implicit?.found);
 const copy=items.find(x=>x.parent?.sampleMeta && x.parent.rechecked===x && x.done&&!x.err);
 const b=$('tourNext');
 b.hidden=!copy&&!missing&&items[selectedIdx]===examples[0];
 b.disabled=busy||writing||loading;
 if(copy){
   b.textContent= isRegComplete(copy)?'导出本批结果 →':items[selectedIdx]===copy&&tab===2?'核对四项自查 →':'登记副本来源 →';
   b.onclick=()=>isRegComplete(copy)?openExport():items[selectedIdx]===copy&&tab===2?document.querySelector('.checklist').scrollIntoView({block:'center'}):goTo(copy,2);
 }else if(missing){
   const editing=items[selectedIdx]===missing && tab===1;
   b.textContent=missing.copy?'重新导入副本复验 →':editing?'生成副本并回读 →':'找一张未标图 →';
   b.onclick=()=>{
     if(missing.copy){
       goTo(missing,1);
       $('btnReimportCopy').click()
     }else if(editing){
       $('btnWriteCopy').click()
     }else goTo(missing,1)
   };
 }else{
   b.textContent='查看标识 →';b.onclick=()=>goTo(examples[0]);
 }
}
function syncRecord(r){
 const original=r.parent||r;
 const peer=original.rechecked;
 $('switchPair').hidden=!peer;
 $('viewOriginal').disabled=r===original;
 $('viewCopy').disabled=r===peer;
 $('viewOriginal').onclick=()=>goTo(original);
 $('viewCopy').onclick=()=>goTo(peer);
 $('originInfo').textContent=r.parent?'复验副本 · 源自 '+r.parent.name+'。请确认登记信息是否适用于副本。':r.sampleMeta?[r.sampleMeta.source,r.sampleMeta.note?.startsWith('墨检')?'标识由墨检添加，仅用于对照':''].filter(Boolean).join('。'):'仅检查画面文字和文件标识。未检出不代表实拍。';
 const missing=(r.sampleMeta?.category==='AI生成'||(r.sampleMeta&&!r.sampleMeta.code)||r.visible?.found||r.implicit?.found)&&(!r.visible?.found||!r.implicit?.found);
 $('inspectNext').textContent=missing?'下一步 · 写入标识 →':'下一步 · 核对来源 →';
 $('inspectNext').onclick=()=>setTab(missing?1:2,true);
 setTab(tab);
}
const scenes=[{"file": "A01-AI生成-车底维修现场-Imagen 4-Rapidata11032.jpg", "url": "sceneA01.jpg", "code": "A01", "category": "AI生成", "title": "车底维修现场", "source": "AI生成 · 车底维修现场 · Rapidata · imagen-4.0-ultra-generate-exp-05-20 · 11032 image2", "author": "Imagen 4-Rapidata11032", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=11032", "rights": "待核实", "expect_visible": true, "expect_implicit": true, "note": "墨检新增模拟标识，非平台原始标识", "license": "CDLA-Permissive-2.0"}, {"file": "A02-AI生成-城市烟花文字-Seedream 3.0-Rapidata25371.jpg", "url": "sceneA02.jpg", "code": "A02", "category": "AI生成", "title": "城市烟花文字", "source": "AI生成 · 城市烟花文字 · Rapidata · seedream-3-24-7-25 · 25371 image1", "author": "Seedream 3.0-Rapidata25371", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=25371", "rights": "待核实", "expect_visible": false, "expect_implicit": true, "note": "墨检新增模拟标识，非平台原始标识", "license": "CDLA-Permissive-2.0"}, {"file": "A03-实拍-武汉黄鹤楼-Gary Todd.jpg", "url": "sceneA03.jpg", "code": "A03", "category": "实拍", "title": "武汉黄鹤楼", "source": "实拍 · 武汉黄鹤楼 · Gary Todd · Commons 1280px 预览版", "author": "Gary Todd", "proof": "https://commons.wikimedia.org/wiki/File:Yellow_Crane_Tower_%2810160360295%29.jpg", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "CC0 1.0"}, {"file": "A04-AI生成-林地爬行的龟-Seedream 3.0-Rapidata5517.jpg", "url": "sceneA04.jpg", "code": "A04", "category": "AI生成", "title": "林地爬行的龟", "source": "AI生成 · 林地爬行的龟 · Rapidata · seedream-3-24-7-25 · 5517 image1", "author": "Seedream 3.0-Rapidata5517", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=5517", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "CDLA-Permissive-2.0"}, {"file": "B01-实拍-武汉黄昏街景-S.Fogarty.jpg", "url": "sceneB01.jpg", "code": "B01", "category": "实拍", "title": "武汉黄昏街景", "source": "实拍 · 武汉黄昏街景 · S.Fogarty · Commons 文件页原尺寸版本", "author": "S.Fogarty", "proof": "https://commons.wikimedia.org/wiki/File:Wuhan_City.jpg", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "Public domain"}, {"file": "B02-AI生成-超市密集货架-Ideogram-Rapidata6620.jpg", "url": "sceneB02.jpg", "code": "B02", "category": "AI生成", "title": "超市密集货架", "source": "AI生成 · 超市密集货架 · Rapidata · ideogram · 6620 image2", "author": "Ideogram-Rapidata6620", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=6620", "rights": "待核实", "expect_visible": true, "expect_implicit": true, "note": "墨检新增模拟标识，非平台原始标识", "license": "CDLA-Permissive-2.0"}, {"file": "B03-实拍-纵深城市街巷-Picsum57.jpg", "url": "sceneB03.jpg", "code": "B03", "category": "实拍", "title": "纵深城市街巷", "source": "实拍 · 纵深城市街巷 · Picsum 摄影图库 · ID 57", "author": "Picsum57", "proof": "https://picsum.photos/id/57/1200/800", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "来源见摄影图库，使用前核实授权"}, {"file": "B04-AI生成-网球比赛挥拍-Halfmoon-Rapidata24268.jpg", "url": "sceneB04.jpg", "code": "B04", "category": "AI生成", "title": "网球比赛挥拍", "source": "AI生成 · 网球比赛挥拍 · Rapidata · halfmoon-4-4-25 · 24268 image2", "author": "Halfmoon-Rapidata24268", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=24268", "rights": "待核实", "expect_visible": true, "expect_implicit": true, "note": "墨检新增模拟标识，非平台原始标识", "license": "CDLA-Permissive-2.0"}, {"file": "B05-实拍-武汉东湖-Nature42.jpg", "url": "sceneB05.jpg", "code": "B05", "category": "实拍", "title": "武汉东湖", "source": "实拍 · 武汉东湖 · Nature42 · Commons 1280px 预览版", "author": "Nature42", "proof": "https://commons.wikimedia.org/wiki/File:%E6%AD%A6%E6%B1%89%E4%B8%9C%E6%B9%96.jpg", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "CC0 1.0"}, {"file": "B06-AI生成-餐厨空间与家具-DALL-E 3-Rapidata4414.jpg", "url": "sceneB06.jpg", "code": "B06", "category": "AI生成", "title": "餐厨空间与家具", "source": "AI生成 · 餐厨空间与家具 · Rapidata · dalle-3 · 4414 image2", "author": "DALL-E 3-Rapidata4414", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=4414", "rights": "待核实", "expect_visible": false, "expect_implicit": true, "note": "墨检新增模拟标识，非平台原始标识", "license": "CDLA-Permissive-2.0"}, {"file": "B07-实拍-森林铁路-Picsum69.jpg", "url": "sceneB07.jpg", "code": "B07", "category": "实拍", "title": "森林铁路", "source": "实拍 · 森林铁路 · Picsum 摄影图库 · ID 69", "author": "Picsum69", "proof": "https://picsum.photos/id/69/1200/800", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "来源见摄影图库，使用前核实授权"}, {"file": "B08-AI生成-灯塔与马群-Seedream 3.0-Rapidata34195.jpg", "url": "sceneB08.jpg", "code": "B08", "category": "AI生成", "title": "灯塔与马群", "source": "AI生成 · 灯塔与马群 · Rapidata · seedream-3-24-7-25 · 34195 image1", "author": "Seedream 3.0-Rapidata34195", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=34195", "rights": "待核实", "expect_visible": true, "expect_implicit": true, "note": "墨检新增模拟标识，非平台原始标识", "license": "CDLA-Permissive-2.0"}, {"file": "B09-实拍-武汉四环线-梦夕琳.jpg", "url": "sceneB09.jpg", "code": "B09", "category": "实拍", "title": "武汉四环线", "source": "实拍 · 武汉四环线 · 梦夕琳 · Commons 1280px 预览版", "author": "梦夕琳", "proof": "https://commons.wikimedia.org/wiki/File:Wuhan_4th_Ring_20250819.jpg", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "CC0 1.0"}, {"file": "B10-AI生成-城市广场喷泉-Seedream 3.0-Rapidata29783.jpg", "url": "sceneB10.jpg", "code": "B10", "category": "AI生成", "title": "城市广场喷泉", "source": "AI生成 · 城市广场喷泉 · Rapidata · seedream-3-24-7-25 · 29783 image1", "author": "Seedream 3.0-Rapidata29783", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=29783", "rights": "待核实", "expect_visible": true, "expect_implicit": true, "note": "墨检新增模拟标识，非平台原始标识", "license": "CDLA-Permissive-2.0"}, {"file": "B11-实拍-石墙雕花木门-Picsum78.jpg", "url": "sceneB11.jpg", "code": "B11", "category": "实拍", "title": "石墙雕花木门", "source": "实拍 · 石墙雕花木门 · Picsum 摄影图库 · ID 78", "author": "Picsum78", "proof": "https://picsum.photos/id/78/1200/800", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "来源见摄影图库，使用前核实授权"}, {"file": "B12-AI生成-雪地单板滑雪者-GPT-4o.jpg", "url": "sceneB12.jpg", "code": "B12", "category": "AI生成", "title": "雪地单板滑雪者", "source": "AI生成 · 雪地单板滑雪者 · Rapidata · 公开评测集第 8000 行（从 0 起）image2 · 4o-26-3-25 · 展示版", "author": "GPT-4o", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=8000", "rights": "待核实", "expect_visible": false, "expect_implicit": true, "note": "墨检新增模拟标识，非平台原始标识", "license": "CDLA-Permissive-2.0"}, {"file": "B13-实拍-山城密集屋顶-Picsum61.jpg", "url": "sceneB13.jpg", "code": "B13", "category": "实拍", "title": "山城密集屋顶", "source": "实拍 · 山城密集屋顶 · Picsum 摄影图库 · ID 61", "author": "Picsum61", "proof": "https://picsum.photos/id/61/1200/800", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "来源见摄影图库，使用前核实授权"}, {"file": "B14-AI生成-超市里的狗-Seedream 3.0.jpg", "url": "sceneB14.jpg", "code": "B14", "category": "AI生成", "title": "超市里的狗", "source": "AI生成 · 超市里的狗 · Rapidata · 公开评测集第 50100 行（从 0 起）image1 · seedream-3-24-7-25 · 展示版", "author": "Seedream 3.0", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=50100", "rights": "待核实", "expect_visible": true, "expect_implicit": true, "note": "墨检新增模拟标识，非平台原始标识", "license": "CDLA-Permissive-2.0"}, {"file": "B15-实拍-火箭发射-SpaceX.jpg", "url": "sceneB15.jpg", "code": "B15", "category": "实拍", "title": "火箭发射", "source": "实拍 · 火箭发射 · SpaceX · scikit-image v0.25.2 · https://raw.githubusercontent.com/scikit-image/scikit-image/v0.25.2/skimage/data/rocket.jpg", "author": "SpaceX", "proof": "https://scikit-image.org/docs/0.25.x/api/skimage.data.html#skimage.data.rocket", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "Public domain"}, {"file": "B16-AI生成-电脑前的男子-Seedream 3.0-Rapidata12135.jpg", "url": "sceneB16.jpg", "code": "B16", "category": "AI生成", "title": "电脑前的男子", "source": "AI生成 · 电脑前的男子 · Rapidata · seedream-3-24-7-25 · 12135 image1", "author": "Seedream 3.0-Rapidata12135", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=12135", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "CDLA-Permissive-2.0"}, {"file": "B17-实拍-葡萄园特写-Picsum75.jpg", "url": "sceneB17.jpg", "code": "B17", "category": "实拍", "title": "葡萄园特写", "source": "实拍 · 葡萄园特写 · Picsum 摄影图库 · ID 75", "author": "Picsum75", "proof": "https://picsum.photos/id/75/1200/800", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "来源见摄影图库，使用前核实授权"}, {"file": "B18-AI生成-熊猫与咖啡-Seedream 3.0-Rapidata9929.jpg", "url": "sceneB18.jpg", "code": "B18", "category": "AI生成", "title": "熊猫与咖啡", "source": "AI生成 · 熊猫与咖啡 · Rapidata · seedream-3-24-7-25 · 9929 image1", "author": "Seedream 3.0-Rapidata9929", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=9929", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "CDLA-Permissive-2.0"}, {"file": "B19-实拍-宇航员肖像-NASA.png", "url": "sceneB19.png", "code": "B19", "category": "实拍", "title": "宇航员肖像", "source": "实拍 · 宇航员肖像 · NASA · scikit-image v0.25.2 · https://raw.githubusercontent.com/scikit-image/scikit-image/v0.25.2/skimage/data/astronaut.png", "author": "NASA", "proof": "https://scikit-image.org/docs/0.25.x/api/skimage.data.html#skimage.data.astronaut", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "Public domain"}, {"file": "B20-AI生成-棒球手 · 场边-GPT-4o.jpg", "url": "sceneB20.jpg", "code": "B20", "category": "AI生成", "title": "棒球手 · 场边", "source": "AI生成 · 棒球手 · 场边 · Rapidata · 公开评测集第 0 行（从 0 起）image2 · 4o-26-3-25 · 展示版", "author": "GPT-4o", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=0", "rights": "待核实", "expect_visible": true, "expect_implicit": true, "note": "墨检新增模拟标识，非平台原始标识", "license": "CDLA-Permissive-2.0"}, {"file": "C01-AI生成-牧场羊群-Seedream 3.0-Rapidata23165－原样.jpg", "url": "sceneC01.jpg", "code": "C01", "category": "AI生成", "title": "牧场羊群 · 原样", "source": "AI生成 · 牧场羊群 · Rapidata · seedream-3-24-7-25 · 23165 image1", "author": "Seedream 3.0-Rapidata23165", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=23165", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "CDLA-Permissive-2.0"}, {"file": "C02-AI生成-牧场羊群-Seedream 3.0-Rapidata23165－补标后.jpg", "url": "sceneC02.jpg", "code": "C02", "category": "AI生成", "title": "牧场羊群 · 补标后", "source": "AI生成 · 牧场羊群 · Rapidata · seedream-3-24-7-25 · 23165 image1", "author": "Seedream 3.0-Rapidata23165", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=23165", "rights": "待核实", "expect_visible": true, "expect_implicit": true, "note": "墨检新增模拟标识，非平台原始标识", "license": "CDLA-Permissive-2.0"}, {"file": "C03-AI生成-暗室旧冰箱-Seedream 3.0-Rapidata27577－原样.jpg", "url": "sceneC03.jpg", "code": "C03", "category": "AI生成", "title": "暗室旧冰箱 · 原样", "source": "AI生成 · 暗室旧冰箱 · Rapidata · seedream-3-24-7-25 · 27577 image1", "author": "Seedream 3.0-Rapidata27577", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=27577", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "CDLA-Permissive-2.0"}, {"file": "C04-AI生成-暗室旧冰箱-Seedream 3.0-Rapidata27577－补标后.jpg", "url": "sceneC04.jpg", "code": "C04", "category": "AI生成", "title": "暗室旧冰箱 · 补标后", "source": "AI生成 · 暗室旧冰箱 · Rapidata · seedream-3-24-7-25 · 27577 image1", "author": "Seedream 3.0-Rapidata27577", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=27577", "rights": "待核实", "expect_visible": false, "expect_implicit": true, "note": "墨检新增模拟标识，非平台原始标识", "license": "CDLA-Permissive-2.0"}, {"file": "C05-AI生成-钟楼-Seedream 3.0－原样.jpg", "url": "sceneC05.jpg", "code": "C05", "category": "AI生成", "title": "钟楼 · 原样", "source": "AI生成 · 钟楼 · Rapidata · 公开评测集第 2900 行（从 0 起）image1 · seedream-3-24-7-25 · 展示版", "author": "Seedream 3.0", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=2900", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "CDLA-Permissive-2.0"}, {"file": "C06-AI生成-钟楼-Seedream 3.0－补标后.jpg", "url": "sceneC06.jpg", "code": "C06", "category": "AI生成", "title": "钟楼 · 补标后", "source": "AI生成 · 钟楼 · Rapidata · 公开评测集第 2900 行（从 0 起）image1 · seedream-3-24-7-25 · 展示版", "author": "Seedream 3.0", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=2900", "rights": "待核实", "expect_visible": true, "expect_implicit": true, "note": "墨检新增模拟标识，非平台原始标识", "license": "CDLA-Permissive-2.0"}, {"file": "C07-AI生成-棒球手 · 球场-Seedream 3.0－原样.jpg", "url": "sceneC07.jpg", "code": "C07", "category": "AI生成", "title": "棒球手 · 球场 · 原样", "source": "AI生成 · 棒球手 · 球场 · Rapidata · 公开评测集第 0 行（从 0 起）image1 · seedream-3-24-7-25 · 展示版", "author": "Seedream 3.0", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=0", "rights": "待核实", "expect_visible": false, "expect_implicit": false, "note": "原样保留，来源以公开记录为准", "license": "CDLA-Permissive-2.0"}, {"file": "C08-AI生成-棒球手 · 球场-Seedream 3.0－补标后.jpg", "url": "sceneC08.jpg", "code": "C08", "category": "AI生成", "title": "棒球手 · 球场 · 补标后", "source": "AI生成 · 棒球手 · 球场 · Rapidata · 公开评测集第 0 行（从 0 起）image1 · seedream-3-24-7-25 · 展示版", "author": "Seedream 3.0", "proof": "https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row=0", "rights": "待核实", "expect_visible": true, "expect_implicit": true, "note": "墨检新增模拟标识，非平台原始标识", "license": "CDLA-Permissive-2.0"}];
// Local files and sample selections stay in a draft until the user confirms.
let mode=0,drafts=[], db=null, restored=false, group='B', expanded=false, standards=[];
const fileKeys=new WeakMap();
let existing=new Set();
const groups=()=>group==='E'?standards:scenes.filter(s=>s.code[0]===group);
const selected=s=>drafts.some(d=>d.meta?.url===s.url);
function warnStorage(){$('storageWarning').hidden=false}
function saveSession(){
 if(!restored||!db)return;
 try{
  const tx=db.transaction('cache','readwrite'), store=tx.objectStore('cache');
  const used=new Set();
  function ref(blob){
   if(!fileKeys.has(blob))fileKeys.set(blob,crypto.randomUUID());
   const id=fileKeys.get(blob);
   if(!existing.has(id))store.put(blob,id);
   used.add(id);
   return id
  }
  const entries=items.map(({parent,rechecked,previewUrl,copy,file,...r})=>({
   ...r,active:false,file:ref(file),parent:items.indexOf(parent),rechecked:items.indexOf(rechecked),
   copy:copy?{...copy,bytes_b64:undefined,url:undefined,blob:ref(copy.blob)}:null
  }));
  const pending=drafts.map(({file,meta})=>({file:file?ref(file):null,meta}));
  store.put({mode,entries,pending,tab,selectedIdx,open:!$('desk').hidden,group,expanded,batch:$('batchSource').value},'state');
  for(const key of existing)if(!used.has(key))store.delete(key);
  tx.onabort=()=>{db=null;warnStorage()};
  tx.commit?.();existing=used;
 }catch{db=null;warnStorage()}
}
function requestResult(req){
 return new Promise((ok,fail)=>{req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)})
}
async function restore(){
 try{
  const req=indexedDB.open('saig25.workspace',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('cache');
  db=await requestResult(req);
  const store=db.transaction('cache').objectStore('cache');
  const [keys,vals]=await Promise.all([requestResult(store.getAllKeys()),requestResult(store.getAll())]);
  const data=new Map(keys.map((k,i)=>[k,vals[i]])), state=data.get('state');
  if(state){
   function get(id){
    const blob=data.get(id);
    fileKeys.set(blob,id);existing.add(id);return blob
   }
   drafts=state.pending.map(d=>({meta:d.meta,file:d.file?get(d.file):null}));
   const entries=state.entries.map(r=>{
    r.sampleMeta ??= r.demoMeta;
    r.file=get(r.file);r.previewUrl=URL.createObjectURL(r.file);
    if(r.copy){r.copy.blob=get(r.copy.blob);r.copy.url=URL.createObjectURL(r.copy.blob)}
    return r
   });
   for(const r of entries){
    r.parent=entries[r.parent]||null;r.rechecked=entries[r.rechecked]||null
   }
   items.push(...entries);
   selectedIdx=items[state.selectedIdx]?state.selectedIdx:items.length?0:-1;
   mode=state.mode||0;group=state.group;expanded=state.expanded;
   $('batchSource').value=state.batch||'';
   desk(state.open&&items.length>0);
   setTab(state.tab);
  }
 }catch{db=null;warnStorage()}
 $('btnUpload').disabled=false;
 renderQueue();updateSummary();renderDetail();renderDrafts();
 restored=true;
 showGroup(group,true);
}
function syncTray(){
 const n=drafts.length, wait=items.filter(x=>!x.done).length;
 $('tray').hidden=!n;
 if(!n)setDraftExpanded(false);
 $('draftInfo').textContent='待检 '+n+' 张';
 $('startCheck').disabled=loading||busy||writing||!n;
 $('startCheck').textContent=loading?'准备图片…':busy?'检测中…':items.length?'追加并检测':'开始检测';
 document.querySelectorAll('[data-mode]').forEach(b=>{b.disabled=loading;b.setAttribute('aria-pressed',String(+b.dataset.mode===mode))});
 if(mode&&!busy&&!loading)$('startCheck').textContent=mode===1?'检测后去写入':'检测后去登记';
 $('resetDraft').disabled=loading;
 $('trayHint').textContent=(wait?'将继续未完成的 '+wait+' 张。':'')+'确认后上传，进度保存在本浏览器。';
 $('continueCheck').hidden=busy||!wait;
 $('continueCheck').disabled=loading||writing;
 $('resumeInfo').textContent='已检 '+(items.length-wait)+' / '+items.length+' 张';
 $('historyBack').hidden=!items.length;
 $('historyBack').textContent='返回工作台 · '+items.length+' 张';
 $('draftBack').hidden=!n;
 $('draftBack').textContent='查看待检 · '+n+' 张';
 $('btnUpload').disabled=!restored||loading;
 $('pickGroup').disabled=!groups().length||loading;
 $('pickGroup').textContent=(groups().length&&groups().every(selected)?'取消全选':'全选')+' '+groups().length+' 张';
 document.querySelectorAll('.sample').forEach(b=>{
  const on=drafts.some(d=>d.meta?.url===b.dataset.url);
  b.setAttribute('aria-pressed',String(on));
  b.querySelector('i').textContent=on?'✓':'+';
 });
}
function renderDrafts(){
 const row=$('drafts');
 row.replaceChildren();
 drafts.forEach((d,i)=>{
  const b=document.createElement('button'),label=document.createElement('span');
  const name=d.meta?.file||d.file.name;
  label.textContent=name;b.title=name;b.setAttribute('aria-label','移除 '+name);
  b.append(label,'×');
  b.onclick=()=>{if(!loading){drafts.splice(i,1);renderDrafts()}};
  row.append(b)
 });
 syncTray();saveSession();
}
function addSample(s,toggle=false){
 if(loading||!s)return;
 if(!selected(s))drafts.push({meta:s});
 else if(toggle)drafts=drafts.filter(x=>x.meta?.url!==s.url);
 renderDrafts()
}
function stageLocal(files){
 if(!restored||loading)return banner('正在准备图片，请稍后重试');
 const valid=files.filter(f=>f.size>0&&f.size<=20*1024*1024&&/\.(png|jpe?g|webp)$/i.test(f.name));
 if(valid.length!==files.length)banner('已跳过 '+(files.length-valid.length)+' 个文件。请选择 20 MB 内的 PNG、JPEG 或 WebP。',true);
 if(!valid.length)return;
 drafts.push(...valid.map(file=>({file})));
 if(!$('desk').hidden)desk(false);
 renderDrafts()
}
$('resetDraft').onclick=()=>{drafts=[];renderDrafts()};
$('historyBack').onclick=()=>{$('past').close();desk(true)};
$('draftBack').onclick=()=>{$('past').close();desk(false)};
$('continueCheck').onclick=()=>{goTo(items.find(x=>!x.done));processQueue()};
$('startCheck').onclick=async()=>{
 if(busy||writing||loading||!drafts.length)return;
 const list=drafts.slice();
 loading=true;syncView();
 try{
  const files=await Promise.all(list.map(async d=>{
   if(d.file)return d.file;
   const r=await fetch(d.meta.url);
   if(!r.ok)throw Error('无法读取 '+d.meta.file);
   const blob=await r.blob();
   return new File([blob],d.meta.file,{type:blob.type})
  }));
  loading=false;drafts=[];
  const task=enqueueFiles(files,list.map(d=>d.meta||null),null,mode);
  renderDrafts();await task
 }catch(e){banner('图片准备失败，请重试。'+e.message,true)}
 finally{loading=false;syncView()}
};
$('pickGroup').onclick=()=>{
 const list=groups();
 if(list.every(selected))drafts=drafts.filter(d=>!list.some(s=>d.meta?.url===s.url));
 else for(const meta of list)if(!selected(meta))drafts.push({meta});
 renderDrafts()
};
const dragType='application/x-saig25-sample';
function renderCards(){
 const cards=$('cards'),list=groups();
 cards.replaceChildren();
 for(const s of list.slice(0,expanded?list.length:8)){
  const el=document.createElement('article');
  el.innerHTML='<button class="sample"><img loading="lazy" alt=""><em></em><i aria-hidden="true"></i><b></b></button><div><small></small><a>下载</a></div>';
  const b=el.querySelector('button'),img=el.querySelector('img'),link=el.querySelector('a');
  img.src=s.url;img.draggable=true;
  b.title=s.file;b.dataset.url=s.url;b.setAttribute('aria-label',s.file);
  b.onclick=()=>addSample(s,true);
  img.ondragstart=e=>{
   e.dataTransfer.setData(dragType,s.url);e.dataTransfer.effectAllowed='copy';
   document.body.classList.add('fromGallery')
  };
  el.querySelector('em').textContent=s.category||'自测';
  el.querySelector('b').textContent=(s.code||'')+' '+s.title;
  el.querySelector('small').textContent=s.author;
  link.href=s.url;link.download=s.file;link.setAttribute('aria-label','下载 '+s.file);
  cards.append(el);
 }
 $('moreScenes').hidden=list.length<=8;
 $('moreScenes').textContent=expanded?'收起样图 ↑':'查看全部 '+list.length+' 张 ↓';
 syncTray();
}
async function showGroup(g,keep=false){
 group=g;if(!keep)expanded=false;
 document.querySelectorAll('[data-group]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.group===g)));
 renderCards();if(!keep)saveSession();
 if(g!=='E'||standards.length)return;
 $('cards').textContent='正在加载自测图…';
 try{
  const res=await fetch('samples/manifest.json');
  standards=(await res.json()).items.map(s=>({...s,url:'samples/'+encodeURIComponent(s.file),title:s.file.split('.')[0]}));
  if(group===g)renderCards();
 }catch{if(group===g)$('cards').textContent='加载失败，请重新点击「标准自测」。'}
}
function openStandard(){desk(false);showGroup('E');$('library').scrollIntoView()}
document.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>showGroup(b.dataset.group));
$('moreScenes').onclick=()=>{expanded=!expanded;renderCards();saveSession();if(!expanded)$('library').scrollIntoView()};
function endDrag(){document.body.classList.remove('fromGallery');$('dropHint').hidden=true}
document.ondragend=endDrag;
document.ondragover=e=>{
 const types=e.dataTransfer.types;
 if(!types.includes('Files')&&!types.includes(dragType))return;
 e.preventDefault();e.dataTransfer.dropEffect='copy';
 if(!document.querySelector('dialog[open]'))$('dropHint').hidden=false
};
document.ondragleave=e=>{if(!e.relatedTarget)$('dropHint').hidden=true};
document.ondrop=e=>{
 const dt=e.dataTransfer,src=dt.getData(dragType);
 endDrag();
 if(!src&&!dt.types.includes('Files'))return;
 e.preventDefault();
 if(document.querySelector('dialog[open]'))return;
 if(src)addSample([...scenes,...standards].find(s=>s.url===src));
 else stageLocal([...dt.files])
};
for(const id of ['batchSource','markActor','markLabel','markVisPos','markVisText','chkAddVisible']){
 $(id).addEventListener(id==='chkAddVisible'?'change':'input',saveSession)
}
$('btnUpload').disabled=true;


document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=+b.dataset.mode;syncTray();saveSession()});
$('browse').onclick=()=>$('library').scrollIntoView();
$('hiddenDemo').onclick=()=>{
 if(!restored||loading)return;
 mode=0;showGroup('C');
 for(const s of scenes.filter(s=>['C03','C04'].includes(s.code)))addSample(s);
 $('library').scrollIntoView();
 banner('已选 C03 原图和 C04 隐式标识副本。点击开始检测后对比两张图。')
};

// Review only this browser's current batch. The server receives anonymous flags.
const reviewDialog=$('reviewPanel');
let reviewFilter='all',reviewRows=[];
function paintReview(){
 const q=$('reviewSearch').value.trim().toLowerCase();
 const list=$('reviewList');
 list.replaceChildren();
 const rows=reviewRows.filter(x=>(reviewFilter==='all'||x.flags.includes(reviewFilter))&&items[x.index].name.toLowerCase().includes(q));
 $('reviewCount').textContent=rows.length+' 张';
 for(const entry of rows){
  const r=items[entry.index], row=document.createElement('div');
  row.className='reviewLine';
  const image=document.createElement('img');
  image.src=r.previewUrl;image.alt='';
  const title=document.createElement('div'),name=document.createElement('b'),source=document.createElement('small');
  name.textContent=r.name;source.textContent=r.reg.source||'来源待填写';
  title.append(name,source);
  row.append(image,title);
  for(const label of [r.visible?.found?'已检出':'未检出',r.implicit?.found?'已读取':'未检出',r.reg.rights||'待核实']){
   const tag=document.createElement('span');
   tag.textContent=label;
   tag.className=['待核实','未检出'].includes(label)?'pending':'checked';
   row.append(tag)
  }
  const open=document.createElement('button');
  open.textContent='去复核 →';
  open.onclick=()=>{
   reviewDialog.close();desk(true);
   goTo(r,['visible','implicit'].includes(reviewFilter)?0:2);
   $('detailPane').scrollIntoView({block:'start'});
  };
  row.append(open);
  list.append(row)
 }
 if(!rows.length)list.textContent=reviewRows.length?'没有符合条件的作品。':'还没有检测完成的图片。请先在首页选图并开始检测。';
 for(const b of document.querySelectorAll('[data-review]'))b.setAttribute('aria-pressed',String(b.dataset.review===reviewFilter));
}
$('reviewSearch').oninput=paintReview;
for(const b of document.querySelectorAll('[data-review]'))b.onclick=()=>{reviewFilter=b.dataset.review;paintReview()};
$('reviewOpen').onclick=async()=>{
 reviewFilter='all';reviewRows=[];$('reviewSearch').value='';
 $('reviewExport').disabled=true;
 $('reviewList').textContent='正在汇总本批检查结果…';
 $('reviewCount').textContent='';
 const controls=[...document.querySelectorAll('[data-review]')];
 for(const b of controls){b.disabled=true;b.querySelector('strong').textContent='—'}
 $('reviewSearch').disabled=true;
 reviewDialog.showModal();
 const rows=[];
 items.forEach((r,index)=>{
  if(r.done&&!r.err)rows.push({index,visible:!!r.visible?.found,implicit:!!r.implicit?.found,
   source:!!r.reg.source.trim(),rights:['原创自有','已获许可','公有领域'].includes(r.reg.rights)})
 });
 $('reviewStatus').textContent=rows.length===items.length?'本浏览器 · 当前批次':'当前批次 · 已排除 '+(items.length-rows.length)+' 张未完成或失败的作品';
 try{
  const res=await fetch('api/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(rows)});
  if(!res.ok)throw Error();
  const data=await res.json();
  reviewRows=data.rows;
  for(const b of controls){b.disabled=false;b.querySelector('strong').textContent=data.counts[b.dataset.review]}
  $('reviewSearch').disabled=false;
  $('reviewExport').disabled=busy||writing||!rows.length;
  paintReview();
 }catch{$('reviewList').textContent='暂时无法汇总，请关闭窗口后重试。'}
};
$('reviewExport').onclick=()=>{reviewDialog.close();openExport()};

// Appearance is stored separately from the batch and source records.
const themeKey = 'saig25.appearance';
const darkMedia = matchMedia('(prefers-color-scheme: dark)');
function loadAppearance() {
  try { return localStorage.getItem(themeKey); } catch { return null; }
}
function applyAppearance(mode) {
  const dark = mode ? mode === 'dark' : darkMedia.matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const next = dark ? '切换浅色模式' : '切换深色模式';
  $('appearance').title = next;
  $('appearance').setAttribute('aria-label', next);
  document.querySelector('meta[name="theme-color"]').content = dark ? '#111111' : '#ffffff';
}
$('appearance').onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyAppearance(next);
  try { localStorage.setItem(themeKey, next); } catch {}
};
darkMedia.addEventListener?.('change', () => applyAppearance(loadAppearance()));
applyAppearance(loadAppearance());

$('moreMenu').onclick = () => $('moreDialog').showModal();
for (const button of document.querySelectorAll('#moreDialog [data-open]')) {
  button.onclick = () => {
    $('moreDialog').close();
    $(button.dataset.open).click();
  };
}
function setDraftExpanded(expanded) {
  $('tray').classList.toggle('expanded', expanded);
  $('toggleDraft').setAttribute('aria-expanded', String(expanded));
  $('toggleDraft').textContent = expanded ? '收起' : '查看';
}
$('toggleDraft').onclick = () => setDraftExpanded(!$('tray').classList.contains('expanded'));

function updatePager() {
  const matches = items.filter(matchesFilter);
  const index = matches.indexOf(items[selectedIdx]);
  $('pager').hidden = matches.length < 2 || index < 0;
  $('position').textContent = (index + 1) + ' / ' + matches.length;
  $('prevWork').disabled = index <= 0;
  $('nextWork').disabled = index === matches.length - 1;
  function showAt(pos) {
    const target = matches[pos];
    if (target) selectRecord(items.indexOf(target), 0);
  }
  $('prevWork').onclick = () => showAt(index - 1);
  $('nextWork').onclick = () => showAt(index + 1);
}

restore();
