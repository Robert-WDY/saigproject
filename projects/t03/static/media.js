import { A, button, titleRow, on, sheet, day, yuan, link, $, download, artUrl, e, toast } from './ui.js';
import { studio } from './studio.js';
const sections = { poster: '活动海报', posts: 'GEO 推文', report: '发布与周报', menu: '菜单素材' };
on('media-tab', (section) => A.nav('media', { section }));
export function mediaPage() {
  const tab = Object.hasOwn(sections, A.params.section) ? A.params.section : 'poster';
  const nav = `<nav aria-label="海报图文分栏" class="media-tabs">${Object.entries(sections)
    .map(([id, t]) => button(t, 'media-tab', id, 'flat', '', false, tab === id ? 'aria-current="page"' : ''))
    .join('')}</nav>`;
  if (tab !== 'menu') return `<div class="section-stack">${nav}${studio(tab)}</div>`;
  return `<div class="section-stack">${nav}
<section class="panel">${titleRow('动态菜单', button('预览并打印当前菜单', 'print-menu', '', 'soft', 'receipt-text'), '按当前菜单排版，最多 120 项，菜名 26 字、分类 12 字，长菜名换行，多页自动续排。')}</section>
${studio(tab)}
<section class="panel stack">${titleRow('门店成品与源文件', link('下载素材包', 'https://projects.wuduoyi.cn/t03/static/media/originals.zip', 'soft', 'download', false), '两张 A2 海报、原版菜单、六张图文及可编辑源文件。原版菜单为样稿，实时价格请打印上方菜单。')}
      <div class="poster-files">${['满碗小金粒', '趁热拌']
        .map(
          (
            t,
            i,
          ) => `<article><img src="static/thumbs/${i ? 'lift' : 'bowl'}.webp" alt="${t} AI 示意素材" loading="lazy"><div><h3>${t}</h3><small>A2 · AI 生成示意图</small>
      ${link('原版 PDF', 'static/media/poster0' + (i + 1) + '.pdf', 'flat', 'file-down')}</div></article>`,
        )
        .join('')}</div>
    </section>

</div>`;
}

import { renderQR } from './studio.js';
const family = '"Microsoft YaHei","PingFang SC",sans-serif';
const ink = '#32231d',
  red = '#a42317',
  cream = '#fff7e4',
  gold = '#ffe6a5';
const boardSize = 1680;
// Find the minimum page count first. A second pass distributes the ink across
// all columns, charging for every repeated section heading and orphan row.
function splitBoard(menu) {
  const groups = new Map();
  for (const d of menu) {
    if (!groups.has(d.category)) groups.set(d.category, []);
    groups.get(d.category).push(d);
  }
  const mains = ['面食', '米粉'];
  const rows = [...groups]
    .sort(([a], [b]) => Number(!mains.includes(a)) - Number(!mains.includes(b)))
    .flatMap(([name, list]) =>
      list.map((d, pos) => ({
        d,
        name,
        pos,
        size: list.length,
        h: Array.from(d.name).length > 11 ? 146 : 102,
      })),
    );
  const capacity = 1550,
    heading = 106,
    n = rows.length;
  const spans = rows.map((_, start) => {
    const options = [];
    let h = 0;
    for (let j = start; j < n; j++) {
      const r = rows[j];
      h += r.h + (start === j || r.pos === 0 ? heading : 0);
      if (h > capacity) break;
      options.push({ end: j + 1, h });
    }
    return options;
  });
  let minimum = 0;
  for (let i = 0; i < n; i = spans[i].at(-1).end) minimum++;
  const count = minimum === 1 && n <= 8 ? 1 : Math.ceil(minimum / 2) * 2;
  const ideal = rows.reduce((h, r) => h + r.h + (r.pos ? 0 : heading), 0) / count;
  const cost = Array.from({ length: count + 1 }, () => Array(n + 1).fill(Infinity));
  const back = cost.map(() => []);
  cost[0][0] = 0;
  for (let k = 1; k <= count; k++) {
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(cost[k - 1][i])) continue;
      for (const { end, h } of spans[i]) {
        if (n - end < count - k) break;
        const last = rows[end - 1],
          cut = last.pos + 1 < last.size;
        const alone = cut && (end - i === 1 || last.pos === 0 || last.pos + 2 === last.size);
        const score =
          cost[k - 1][i] + (h - ideal) ** 2 + (cut ? (k % 2 ? 16000 : 32000) : 0) + (alone ? 32000 : 0);
        if (score < cost[k][end]) {
          cost[k][end] = score;
          back[k][end] = i;
        }
      }
    }
  }
  const columns = [];
  for (let k = count, end = n; k > 0; k--) {
    const start = back[k][end],
      col = [];
    for (let j = start; j < end; j++) {
      const r = rows[j];
      if (j === start || !r.pos) col.push({ name: r.name + (r.pos ? ' · 续' : ''), h: heading });
      col.push(r);
    }
    columns.unshift(col);
    end = start;
  }
  return columns;
}
function boardCover(menu, permanent = false) {
  const live = menu.filter((d) => !d.sold && d.stock);
  return (
    (!permanent && live.find((d) => d.id === A.data.info.menu_cover)) ||
    live.find((d) => d.featured) ||
    live[0]
  );
}
export async function boardPages(menu, target, permanent = false) {
  if (!menu.length) {
    target.textContent = '菜单还没有餐品，请先添加。';
    return;
  }
  const cover = boardCover(menu, permanent);
  let image = new Image();
  if (cover) {
    image.src = artUrl(cover.art);
    try {
      await image.decode();
    } catch {
      image = null;
    }
  } else image = null;
  const columns = splitBoard(menu),
    total = Math.ceil(columns.length / 2);
  const pages = [];
  for (let index = 0; index < total; index++) {
    const c = document.createElement('canvas');
    c.width = boardSize;
    c.height = 2376;
    const g = c.getContext('2d');
    const fill = (x, y, w, h, color) => {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
    };
    const text = (str, x, y, size, color = ink, max = 1450, weight = 700, font = family) => {
      g.font = weight + ' ' + size + 'px ' + font;
      g.fillStyle = color;
      g.fillText(str, x, y, max);
    };
    fill(0, 0, 1680, 2376, cream);
    fill(0, 0, 1680, 476, red);
    if (image) {
      g.save();
      g.beginPath();
      g.rect(0, 0, 1680, 476);
      g.clip();
      g.beginPath();
      g.arc(1370, 211, 319, 0, Math.PI * 2);
      g.clip();
      const ratio = Math.max(644 / image.width, 644 / image.height);
      g.drawImage(
        image,
        1370 - (image.width * ratio) / 2,
        211 - (image.height * ratio) / 2,
        image.width * ratio,
        image.height * ratio,
      );
      g.restore();
    }
    text('武  汉    /    过  早      ·      堂 食   与   打 包', 90, 99, 38, gold);
    text('陶仙居', 74, 302, 202, cream, 780, 700, 'KaiTi,STKaiti,serif');
    text('早上六点开门    —    下午一点收摊', 92, 408, 42, cream, 925);
    if (image) {
      fill(1008, 396, 672, 80, '#59261d');
      const chars = Array.from(cover.name);
      if (chars.length > 13) {
        fill(1008, 354, 672, 122, '#59261d');
        text(chars.slice(0, 13).join(''), 1034, 401, 35, cream, 470);
        text(chars.slice(13).join(''), 1034, 450, 35, cream, 470);
        text(yuan(cover.price), 1510, 431, 39, gold, 148);
      } else text(cover.name + '   ' + yuan(cover.price), 1044, 451, 41, cream, 590);
    }
    const cols = columns.slice(index * 2, index * 2 + 2);
    const labels = [];
    for (const [j, lines] of cols.entries()) {
      const x = cols.length === 1 ? 225 : 84 + j * 788,
        w = cols.length === 1 ? 1230 : 721;
      const used = lines.reduce((n, l) => n + l.h, 0);
      const headers = lines.filter((l) => !l.d).length * 106;
      const space = Math.min(2.05, (1550 - headers) / (used - headers));
      const scale = Math.min(1.18, Math.sqrt(space));
      let y = 525;
      for (const line of lines) {
        if (!line.d) {
          fill(x, y + 17, 10, 56, red);
          text(line.name, x + 30, y + 63, 51, red, w - 34, 800);
          fill(x, y + 88, w, 3, red);
        } else {
          const startY = y;
          y += Math.round(line.h * (space - 1) * 0.34);
          const d = line.d,
            off = d.sold || !d.stock;
          const name = Array.from(d.name),
            long = name.length > 11;
          const label = d.variant
            ? '面 / 粉'
            : d.details?.includes('40 个')
              ? '40 个 / 斤'
              : d.details?.includes('4 个')
                ? '4 个 / 份'
                : Array.from(d.details || '')
                    .slice(0, 15)
                    .join('');
          const color = off ? '#8e8378' : ink;
          const split = long ? Math.ceil(name.length / 2) : 11;
          text(name.slice(0, split).join(''), x, y + 43, (long ? 38 : 44) * scale, color, w - 185);
          if (long) text(name.slice(split).join(''), x, y + 87, 38 * scale, color, w - 185);
          text(label, x, y + (long ? 129 : 83), 30 * scale, '#81695b', w - 185, 400);
          const price = off ? '售罄' : yuan(d.price);
          g.textAlign = 'right';
          text(price, x + w, y + 62, 52, off ? '#938b85' : red, 180);
          g.textAlign = 'left';
          y = startY;
          fill(x, y + line.h * space - 5, w, 1.5, '#d8c7af');
          labels.push(d.name + ' ' + price);
        }
        y += line.h * (line.d ? space : 1);
      }
    }
    fill(84, 2115, 1512, 4, red);
    text('现 点 现 做    ·    趁 热 拌 匀', 86, 2227, 48, red);
    text('标注「面 / 粉」可换米粉，同价。', 86, 2301, 36, ink, 950, 400);
    text(
      String(index + 1).padStart(2, '0') + '  /  ' + String(total).padStart(2, '0'),
      1154,
      2234,
      45,
      ink,
      190,
    );
    if (!permanent) {
      text(day(), 1141, 2301, 30, ink, 201);
      renderQR(g, A.url('guest', 'menu', {}, 'web', true), 1370, 2135, 225);
    } else text('价目表', 1380, 2234, 42, red);
    c.setAttribute('aria-label', labels.join('，'));
    c.dataset.rows = labels.length;
    c.dataset.columns = cols.length;
    c.dataset.page = index + 1;
    c.dataset.cover = cover?.name || '';
    c.dataset.sections = cols
      .flat()
      .filter((l) => !l.d)
      .map((l) => l.name)
      .join('、');
    c.setAttribute('role', 'img');
    const frame = document.createElement('figure');
    const label = document.createElement('figcaption');
    label.textContent =
      '第 ' + (index + 1) + ' / ' + total + ' 页　·　' + labels.length + ' 项　·　陶仙居　06:00 – 13:00';
    frame.append(c, label);
    pages.push(frame);
  }
  target.replaceChildren(...pages);
}
on('print-menu', () => {
  sheet(
    '当天价目表',
    `<div class="board-info"><div class="board-picker"><label>菜单封面<select id="boardCover"></select></label>${button('应用封面', 'cover-save', '', 'green compact')}</div><div class="actions"><small id="cover-current"></small><span id="cover-edit"></span></div><span id="boardCount"></span><div class="actions" id="boardNav"></div><small>每页最多 28 项，长名称与不同分类会占用额外行。支持 120 项、菜名 26 字、分类 12 字。跨页分类标“续”。在菜单管理的「编辑」里可以上传新菜图。</small></div><div id="boards">排版中…</div>`,
    button('下载本页图片', 'save-board', '', 'soft') +
      button('打印或存 PDF', 'print-qr', '', 'primary', 'printer'),
    { wide: true },
  );
  let generation = 0;
  async function refresh() {
    const rev = ++generation;
    const root = $('boards'),
      tmp = document.createElement('div');
    await boardPages(A.data.menu, tmp);
    if (rev !== generation || !root.isConnected) return;
    root.replaceChildren(...tmp.childNodes);
    $('boardCount').textContent = A.data.menu.length + ' 项 · ' + root.children.length + ' 页';
    $('boardNav').innerHTML = [...root.querySelectorAll('canvas')]
      .map((c) =>
        button(
          '第 ' + c.dataset.page + ' 页 · ' + c.dataset.rows + ' 项',
          'board-jump',
          c.dataset.page,
          'compact soft',
        ),
      )
      .join('');
    const picked = boardCover(A.data.menu);
    $('cover-edit').innerHTML = picked
      ? button('更换这道菜的图片', 'dish-edit', picked.id, 'flat compact')
      : '';
    $('boardCover').innerHTML =
      '<option value="0">自动选择推荐菜</option>' +
      A.data.menu
        .filter((d) => !d.sold && d.stock)
        .map((d) => `<option value="${d.id}">${e(d.name)}</option>`)
        .join('');
    $('boardCover').value = A.data.menu.some((d) => d.id === A.data.info.menu_cover && !d.sold && d.stock)
      ? String(A.data.info.menu_cover)
      : '0';
    $('cover-current').textContent = picked
      ? '当前封面 · ' +
        picked.name +
        (A.data.info.menu_cover && picked.id !== A.data.info.menu_cover ? '（原封面已停售，暂用推荐菜）' : '')
      : '暂无在售商品';
  }
  refresh();
  A.syncSheet = (prior) => {
    if (
      prior.info.menu_cover !== A.data.info.menu_cover ||
      JSON.stringify(prior.menu) !== JSON.stringify(A.data.menu)
    )
      refresh();
  };
  on('board-jump', (id) => $('boards').children[+id - 1]?.scrollIntoView({ block: 'start' }));
  on('cover-save', async () => {
    const node = $('boards');
    await A.op('settings', { ver: A.data.info.settings_ver, menu_cover: Number($('boardCover').value) });
    if (node.isConnected) {
      await refresh();
      toast('菜单封面已更新');
    }
  });
  on('save-board', () => {
    const pages = Array.from($('boards').querySelectorAll('canvas'));
    const c = pages.find((x) => x.getBoundingClientRect().bottom > innerHeight * 0.5) || pages.at(-1);
    c?.toBlob((blob) => download('陶仙居菜单-' + (pages.indexOf(c) + 1) + '.png', blob, 'image/png'));
  });
});
