import { A, $, e, hint, on, sheet } from './ui.js';
export async function infer(task, args = {}, target) {
  const scope = A.shop,
    page = A.page;
  if (target) target.innerHTML = '<small role="status">正在分析…</small>';
  try {
    const result = await A.op('model', { task, ...args });
    if (scope !== A.shop || page !== A.page) throw Error('页面已切换，请重试');
    if (target)
      target.innerHTML =
        '<small>' + e(result.model) + ' · ' + (result.elapsed / 1000).toFixed(1) + ' 秒 · 请核对</small>';
    return result;
  } catch (err) {
    if (target) target.innerHTML = hint(err.message, 'warm');
    throw err;
  }
}
export async function analysis(title, task, args = {}, extra = () => '') {
  sheet(title, '<div id="analysisResult" class="stack" aria-live="polite"></div>');
  const node = $('analysisResult'),
    r = await infer(task, args, node);
  node.insertAdjacentHTML('beforeend', '<p>' + e(r.text) + '</p>' + extra(r));
}

on('report-model', (id) => analysis('经营趋势解读', 'report', { period: +id }));
