(() => {
  const $ = (id) => document.getElementById(id),
    input = $('draft'),
    publish = $('publish');
  const code = history.state?.reviewCode || location.pathname.split('/').pop();
  try {
    history.replaceState({ reviewCode: code }, '', 'open');
  } catch {
    /* Some embedded browsers restrict navigation. */
  }
  let dirty = false,
    row,
    timer,
    saving = false,
    revision = 0;
  const names = { mt: '美团', elm: '饿了么', web: '门店' };
  async function call(action, extra = {}) {
    const r = await fetch('../quick', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + code, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...extra }),
      cache: 'no-store',
      redirect: 'error',
    });
    const data = await r.json();
    if (!r.ok) throw Object.assign(new Error(data.error || '请重试'), { code: r.status });
    return data;
  }
  function fail(err) {
    $('loading').hidden = true;
    $('warning').hidden = false;
    $('error').textContent = err.code ? err.message : '网络不稳定，请稍后重试。';
    $('retry').hidden = err.code === 410 || err.code === 403;
    if ($('retry').hidden) {
      $('editor').hidden = true;
      clearTimeout(timer);
    }
  }
  function ready() {
    publish.disabled = saving || input.value.trim().length < 4;
  }
  input.oninput = () => {
    dirty = true;
    ready();
    $('hint').textContent = '发布前请核对内容';
  };
  async function read() {
    const ver = ++revision;
    clearTimeout(timer);
    $('warning').hidden = true;
    try {
      const r = await call('read');
      if (ver !== revision) return;
      row = r;
      $('details').hidden = $('editor').hidden = false;
      $('loading').hidden = true;
      $('platform').textContent = names[r.channel] + ' · 待回复';
      $('stars').textContent = '★'.repeat(r.stars) + '☆'.repeat(5 - r.stars);
      $('date').textContent = r.created.slice(0, 16).replace('T', ' ');
      $('review').textContent = r.text;
      $('risk').hidden = !r.risk;
      $('topic').textContent = (r.stars >= 4 ? '高星投诉 · ' : '') + r.topic;
      publish.textContent = '一键发布到' + names[r.channel];
      if (!dirty) input.value = r.draft || '';
      const waiting = r.engine === 'pending' && !r.draft;
      $('hint').textContent = dirty
        ? '已保留手写内容，请核对'
        : waiting
          ? '正在拟稿，也可以先手写'
          : r.draft
            ? '请核对草稿，再发给顾客'
            : '点击换一条重新拟稿，或直接输入';
      ready();
      if (waiting && !dirty) timer = setTimeout(read, 650);
    } catch (err) {
      if (ver === revision) fail(err);
    }
  }
  $('retry').onclick = read;
  $('suggest').onclick = async () => {
    const ver = ++revision,
      prev = input.value;
    clearTimeout(timer);
    $('suggest').disabled = true;
    $('warning').hidden = true;
    $('hint').textContent = '正在换个说法…';
    try {
      const res = await call('suggest', { previous: prev });
      if (ver === revision && input.value === prev) {
        input.value = res.text;
        dirty = true;
        ready();
        $('hint').textContent = '请核对新草稿';
      }
    } catch (err) {
      if (ver === revision) fail(err);
    } finally {
      $('suggest').disabled = false;
    }
  };
  publish.onclick = async () => {
    if (saving || !row || !input.value.trim()) return;
    if (row.risk && !window.confirm('已核实相关风险，并确认发布这条回复？')) return;
    saving = true;
    revision++;
    clearTimeout(timer);
    ready();
    $('warning').hidden = true;
    $('suggest').disabled = input.disabled = true;
    try {
      await call('publish', { text: input.value.trim(), ver: row.ver, confirmed: true });
      $('editor').hidden = true;
      $('done').hidden = false;
      $('done').textContent = '已发布到' + names[row.channel] + '，该条提醒已停止。';
      $('platform').textContent = names[row.channel] + ' · 已回复';
    } catch (err) {
      saving = false;
      ready();
      $('suggest').disabled = input.disabled = false;
      fail(err);
    }
  };
  read();
})();
