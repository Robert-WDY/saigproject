import {
  A,
  $,
  e,
  button,
  chip,
  hint,
  titleRow,
  row,
  area,
  field,
  select,
  on,
  sheet,
  close,
  toast,
  val,
  yuan,
  stamp,
  find,
  artUrl,
  previewUrl,
  copy,
  download,
  check,
  confirmSheet,
} from './ui.js';
import { weekAgo } from './shift.js';
const platforms = ['小红书', '大众点评'];
const fonts = '"Microsoft YaHei","PingFang SC",sans-serif';
const tones = ['#992e1d', '#174e40'];

import { infer } from './model.js';
export function renderQR(ctx, url, x, y, w) {
  const qr = new window.QRCodeTool(0, 0);
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount(),
    k = Math.floor(w / (n + 8));
  ctx.fillStyle = '#fff';
  ctx.fillRect(x, y, w, w);
  const inset = Math.floor((w - k * n) / 2);
  ctx.fillStyle = '#18201e';
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(x + inset + c * k, y + inset + r * k, k, k);
}
async function draw(canvas, post, src, printed = false) {
  const revision = Number(canvas.dataset.draw || 0) + 1;
  canvas.dataset.draw = revision;
  const im = new Image();
  im.src = src || artUrl(post.art);
  await im.decode();
  if (!canvas.isConnected || Number(canvas.dataset.draw) !== revision) return;
  if (!post.dish && post.platform && post.campaignImage) {
    canvas.width = im.naturalWidth;
    canvas.height = im.naturalHeight;
    canvas.getContext('2d').drawImage(im, 0, 0);
    return;
  }
  const theme = printed ? '门店' : post.platform;
  const red = theme !== '大众点评';
  const ink = red ? tones[0] : tones[1];
  const w = 1080,
    h = 1440;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const block = (color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const label = (t, x, y, size, width, color = ink, weight = 700) => {
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px ' + fonts;
    ctx.fillText(t, x, y, width);
  };
  const a = theme === '小红书',
    y = a ? 0 : 156,
    fh = a ? 1060 : 825;
  block('#fff7e7', 0, 0, w, h);
  const scale = (Math.max(w / im.naturalWidth, fh / im.naturalHeight) * post.crop) / 100;
  const iw = im.naturalWidth * scale,
    ih = im.naturalHeight * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, w, fh);
  ctx.clip();
  ctx.filter = 'brightness(' + post.brightness + '%)';
  ctx.drawImage(im, (w - iw) / 2, y + (fh - ih) / 2, iw, ih);
  ctx.restore();
  if (a) {
    block('#fffaed', 48, 56, 332, 79);
    label('陶仙居  /  武汉', 74, 110, 37, 285);
    label(post.title, 54, 1182, 66, 970, '#342918');
    label(post.name + '    ' + yuan(post.price), 54, 1290, 58, 963);
  } else {
    block(ink, 0, 0, w, 156);
    label('陶 仙 居', 54, 103, 67, 550, '#fff8e8');
    label(printed ? '武 汉   ·   过 早' : '大众点评   /   模拟', 706, 99, 37, 326, '#fff8e8');
    label(post.name, 45, 1114, 105, printed ? 715 : 960);
    label(yuan(post.price), 46, 1282, 140, 640);
    if (printed) renderQR(ctx, A.url('guest', 'menu', {}, 'web', true), 775, 1010, 262);
    else label('堂食  ·  打包自取', 600, 1252, 43, 435);
  }
  block(ink, 50, 1335, 980, 3);
  label(
    (src || post.art.startsWith('img-') ? '自选图' : 'AI 示意或美化图') +
      '    /    ' +
      (printed ? '扫码看实时菜单' : '模拟图文 · 以当天菜单为准'),
    55,
    1400,
    34,
    970,
    '#625044',
    500,
  );
}
function impact(platform) {
  const data = A.data.impact.filter((x) => x.platform === platform);
  const count = (action, recent = true) =>
    data.filter((x) => x.action === action && x.day >= weekAgo(6) === recent).reduce((n, x) => n + x.n, 0);
  const read = count('read'),
    likes = count('like');
  return `<div class="inset stack">${titleRow(platform, chip('点赞率 ' + (read ? ((likes * 100) / read).toFixed(1) + '%' : '—')))}
 <strong>阅读 ${read}　喜欢 ${likes}</strong>
 <div class="meter"><i style="width:${read ? Math.min(100, (100 * likes) / read) : 0}%"></i></div>
 <small>前 7 天 · 阅读 ${count('read', false)}　喜欢 ${count('like', false)}</small></div>`;
}
export function studio(page) {
  if (page === 'menu')
    return `<section class="panel stack"><details><summary>菜单与单品排版</summary><div class="stack">${button('单品图文与实拍排版', 'compose', '', 'soft', 'image')}
 <div class="print-samples"><a href="static/menu.pdf?v=60" target="_blank" rel="noopener"><img src="static/thumbs/menu.webp?v=60" loading="lazy" alt="新版菜单"><b>店头价目表</b><small>原版 · 21 项 · PDF</small></a><a href="static/poster.png" target="_blank" rel="noopener"><img src="static/thumbs/poster.webp" loading="lazy" alt="鱼籽炸酱面海报"><b>鱼籽炸酱面</b><small>AI 招贴样稿 · PNG</small></a></div>
 </div></details></section>`;
  if (page === 'report')
    return `<section class="panel stack">${titleRow('图文周报', button('分析两平台表现', 'impact', '', 'soft'), '近 7 天，每篇按账号和动作去重，喜欢为有效点赞')}
 <div class="fields">${platforms.map(impact).join('')}</div>
 <details class="likes"><summary>最近点赞 · ${A.data.interactions.length} 条记录</summary>
 ${
   A.data.interactions
     .slice(0, 30)
     .map(
       (a) =>
         `<div class="divider"><b>${e(a.name)}</b> 在${e(a.platform)}赞了「${e(a.title)}」 <small>${stamp(a.created)}${a.sample ? ' · 示例' : ''}</small></div>`,
     )
     .join('') || '暂无点赞'
 }</details>
 <h3>发布记录</h3>${A.data.posts
   .map(
     (
       p,
     ) => `<div class="divider">${row('<b>' + p.platform + ' · ' + e(p.title) + '</b>', p.withdrawn ? chip('已撤下') : button('撤下', 'withdraw', p.id, 'flat danger'))}
 <small>${stamp(p.created)} · 累计阅读 ${p.reads} · 喜欢 ${p.likes}</small>
 ${!p.withdrawn && stale(p) ? hint('菜价或供应变化，建议撤下旧图文重新发布。', 'warm') : ''}</div>`,
   )
   .join('')}
 </section>`;
  if (page === 'posts')
    return `<section class="panel stack">
 ${titleRow('写推文', button('自己填主题', 'write-post', '', 'soft') + button('GEO 一键写推文', 'geo-auto', '', 'green', 'send'), '用店内现有照片，分别写小红书笔记和大众点评推文。')}
 ${titleRow('GEO 选题榜', button('全部关键词', 'all-keywords', '', 'flat compact'))}
 <small>${scope}</small>${leaderboard()}<details><summary>GEO · 怎样让人搜到这家店</summary>
 <p>围绕顾客会问的问题写。统一店名、城市、品名、价格、规格和使用条件。发布前按菜单核对，缺少的营业时间和地标先向门店确认。</p>
 <p><b>小红书</b>　用“武汉过早吃什么”开场。选竖幅实拍，第一张拍刚端上的整碗，第二张拍拌面细节。店主用自己的口吻写，避免冒充探店顾客。</p>
 <p><b>大众点评</b>　回答“一份多少钱、几个人吃、能否打包”。拍完整份量、门头和价目表，把规格放在价格旁。</p>
 <p><b>美团和饿了么</b>　展示到店套餐份量、券的门槛和有效期。同步经营菜单与券，无须重复录入。</p>
 <small>以上是内容建议，不能保证平台推荐或 AI 搜索排名。</small></details>
 
 </section><section class="panel stack">${titleRow('推文草稿', drafts(true).length > 4 ? button('全部草稿 · ' + drafts(true).length, 'drafts', 'post', 'flat compact') : '')}
 ${drafts(true).slice(0, 4).map(draftRow).join('') || '<small>写好的两份文案会自动保存在这里。</small>'}</section>`;
  return `<section class="panel stack">
 ${titleRow('活动海报', button('做活动海报', 'paint', '', 'green', 'image'), '选个样稿改版，或写下这次的活动要求。')}
 ${campaignHome()}</section>`;
}
const stale = (p) => {
  if (!p.dish) return false;
  const d = find('menu', p.dish);
  return !d || d.sold || !d.stock || p.price !== d.price || p.name !== d.name || p.art !== d.art;
};
on('withdraw', (id) =>
  confirmSheet('撤下这条图文？', hint('顾客端不再展示，保留历史统计。'), '撤下', async () => {
    await A.op('publish', { withdraw: Number(id) });
    close();
  }),
);
on('compose', async () => {
  const menu = A.data.menu.filter((d) => !d.sold && d.stock);
  if (!menu.length) throw Error('请先上架菜品');
  let d = menu[0],
    src = '',
    tab = 0;
  sheet(
    '制作图文与门店海报',
    `<div class="studio">
 <div class="stack">
 ${select('从实时菜单选一道菜', 'studioDish', Object.fromEntries(menu.map((d) => [d.id, d.name + ' · ' + yuan(d.price)])), d.id)}
 <canvas id="proof" aria-label="海报预览"></canvas>
 ${select('预览版式', 'styleView', { 0: '小红书 · 竖版笔记', 1: '大众点评 · 价目卡', 2: '门口海报 · 扫码菜单' })}
 <label>提亮<input type="range" min="80" max="125" value="102" id="light"></label>
 <label>取景<input type="range" min="100" max="160" value="100" id="zoom"></label>
 <label class="btn soft">用手机实拍图试排<input class="sr" type="file" id="localArt" accept="image/jpeg,image/png,image/webp"></label>
 <small>自选图仅在本机处理和导出。模拟发布使用菜单图。本机版可先在菜单里上传实拍图，再同步发布。</small>
 ${button('恢复菜单图', 'reset-art', '', 'flat')}</div>
 <div class="stack"><div id="copies" class="stack"></div>
 ${button('按 GEO 重写两套文案', 'rebuild', '', 'soft')}
 ${hint('发布到本店的模拟页面。顾客可在小红书和大众点评阅读和点赞。只填模拟资料。')}</div></div>`,
    button('下载当前图', 'save-poster', '', 'soft', 'download') +
      button('一键发布到所选平台', 'post-now', '', 'primary', 'send'),
    {
      wide: true,
      cleanup: () => {
        if (src) URL.revokeObjectURL(src);
      },
    },
  );
  function params() {
    return { brightness: +val('light'), crop: +val('zoom') };
  }
  function render() {
    const canvas = $('proof');
    canvas.dataset.ready = 'no';
    return draw(
      canvas,
      { ...d, ...params(), title: val('caption' + tab), platform: platforms[tab] },
      src,
      tab === 2,
    )
      .then(() => {
        canvas.dataset.ready = 'yes';
      })
      .catch(() => toast('图像未能读取，换一张试试', 'error'));
  }

  let attempt = 0;
  async function refill() {
    const current = ++attempt;
    const box = $('copies'),
      old = box.dataset.dish === String(d.id);
    if (!old) {
      box.dataset.dish = d.id;
      box.innerHTML =
        '<div id="copyStatus"></div>' +
        platforms
          .map(
            (name, i) =>
              `<div class="inset stack">${check(name + ' · 模拟发布', 'pub' + i, true)}${field('标题', 'caption' + i, '', 'text', 'maxlength="40"')}${area('正文', 'body' + i, '', 500)}</div>`,
          )
          .join('');
      render();
    }
    const values = () => [0, 1].flatMap((i) => [val('caption' + i), val('body' + i)]).join('|'),
      before = values(),
      status = $('copyStatus');
    try {
      const r = await infer('promo', { id: d.id }, status);
      if (!box.isConnected || current !== attempt) return;
      status.insertAdjacentHTML('beforeend', hint(r.text));
      if (values() !== before) return toast('已保留你修改的内容');
      [r.xhs, r.dp].forEach((a, i) => {
        $('caption' + i).value = a.title;
        $('body' + i).value = a.body;
      });
      await render();
    } catch (err) {
      if (box.isConnected) toast(err.message, 'error');
    }
  }
  $('studioDish').onchange = () => {
    d = menu.find((x) => x.id === +val('studioDish'));
    if (src) URL.revokeObjectURL(src);
    src = '';
    refill();
  };
  $('styleView').onchange = () => {
    tab = +val('styleView');
    render();
  };
  for (const id of ['light', 'zoom', 'copies']) $(id).oninput = render;
  $('localArt').onchange = () => {
    const f = $('localArt').files[0];
    if (!f) return;
    if (f.size > 15000000) return toast('请选择 15 MB 以内的图', 'error');
    if (src) URL.revokeObjectURL(src);
    src = URL.createObjectURL(f);
    render();
  };
  on('rebuild', refill);
  on('reset-art', () => {
    if (src) URL.revokeObjectURL(src);
    src = '';
    $('localArt').value = '';
    return render();
  });
  on('save-poster', () => {
    if ($('proof').dataset.ready !== 'yes') throw Error('请等图像加载完成');
    $('proof').toBlob((blob) =>
      download(d.name + '-' + (platforms[tab] || '海报') + '.png', blob, 'image/png'),
    );
  });
  on('post-now', async () => {
    if (src) throw Error('自选图片仅在本机导出。请恢复菜单图再发布。');
    const parts = {};
    platforms.forEach((name, i) => {
      if ($('pub' + i).checked) parts[name] = { title: val('caption' + i), body: val('body' + i) };
    });
    if (!Object.keys(parts).length) throw Error('请勾选发布平台');
    await A.op('publish', { dish: d.id, ver: d.ver, parts, ...params() });
    close();
    toast('已发布至模拟' + Object.keys(parts).join('、'));
  });
  await refill();
});

on('read-story', async (id) => {
  A.syncSheet = null;
  A.op('engage', { post: Number(id), action: 'read' }).catch((err) => toast(err.message, 'error'));
  const p = find('posts', id);
  if (!p) throw Error('已撤下');
  sheet(
    p.platform + ' · 模拟',
    `<div class="stack"><canvas id="article" aria-label="${e(p.name)}"></canvas><h3>${e(p.title)}</h3><p class="story-text">${e(p.body)}</p>${stale(p) ? hint('当前菜品供应或价格已有变化，请核对菜单。', 'warm') : ''}</div>`,
    button('返回', 'close', '', 'flat') + button(p.liked ? '取消赞' : '点赞', 'like-story', id, 'primary'),
    { cleanup: () => (A.syncSheet = null) },
  );
  A.syncSheet = () => {
    const fresh = find('posts', id);
    if (!$('article')) return;
    if (!fresh) {
      close();
      return;
    }
    const like = document.querySelector('#sheet [data-do="like-story"]');
    if (like) like.textContent = fresh.liked ? '取消赞' : '点赞';
  };
  await draw($('article'), { ...p, campaignImage: !p.dish });
});

on('like-story', async (id, b) => {
  const p = find('posts', id);
  if (!p) throw Error('该图文已撤下');
  await A.op('engage', { post: +id, action: p.liked ? 'unlike' : 'like' });
  if (b.isConnected) b.textContent = find('posts', id)?.liked ? '取消赞' : '点赞';
});

// Editorial examples are separate from generated plans and never add fake engagement.
const briefs = [
  ['周末两人堂食，鱼籽炸酱面买一送一活动预告。两碗面配红色大字，不加日期。', 'red'],
  ['武汉过早，两人尝鲜点单攻略，鱼籽炸酱面18元加虾仁烧梅四个15元，单点合计33元，不是套餐。', 'journal'],
  ['武汉过早的清晨门店氛围与营业时间，用店铺门口的照片参考做一张到店指南。', 'photo'],
  ['从碗底往上拌，挑起面条的近景，鱼籽炸酱面18元，给第一次来吃的客人一个拌面小窍门。', 'type'],
];
const samples = [
  [
    '活动预告',
    '买一送一',
    '明早约谁一起嗦面？',
    '约人过早，最怕两个人盯着最后一筷子鱼籽。我们想试试，干脆一人端一碗。\n\n这张是陶仙居的活动设计稿，想做堂食鱼籽炸酱面买一送一。大家更想周末慢慢吃，还是平时上班路上带同事来？\n\n活动还没开，时间和规则等店里确认，先别拿图来兑哦。\n#武汉过早 #陶仙居 #鱼籽炸酱面',
    '堂食买赠方案征集',
    '陶仙居正考虑推出堂食鱼籽炸酱面买一送一。活动尚未上线，图片仅为提案，暂不可凭图核销。',
    ['武汉过早', '鱼籽炸酱面', '买一送一'],
  ],
  [
    '搭配手账',
    '两个人怎么点',
    '武汉过早｜33 元，两个人都想尝一口',
    '想吃鱼籽炸酱面，又想给烧梅留点肚子？在陶仙居，两个人想尝味道，可以这样分。\n\n🍜 面 18 元一碗，先从碗底往上拌，趁热分到两只小碗。\n🥢 虾仁烧梅 15 元四个，一人两个，正好不用让最后一个。\n\n33 元是两样单点加起来，饭量大的记得再点主食。早上六点到下午一点，别睡过头啦。\n#武汉过早 #武汉早餐 #陶仙居 #虾仁烧梅',
    '两人尝鲜怎么点？单点合计33元',
    '陶仙居 06:00–13:00。鱼籽炸酱面 18 元一碗，虾仁烧梅 15 元一份四个。两人分食适合想多尝几样的食客。单点合计 33 元，非套餐价。',
    ['武汉过早', '两人', '虾仁烧梅'],
  ],
  [
    '门头纪实',
    '早上六点开门',
    '武汉过早｜一点钟来，可能就扑空啦',
    '经常有人问，午饭时间还吃得到吗？\n\n陶仙居早上 6 点开门，下午 1 点收。想赶最后一笼烧梅，建议早点来，碰上卖完了就只能换个口味。\n\n第一次来不妨先看看价目表。香菇烧梅一份 4 个，8 元。只想简单吃碗面的，全料热干面 6 元。\n\n#武汉过早 #陶仙居 #热干面 #烧梅',
    '营业到几点？过早价格一起看',
    '陶仙居营业时间 06:00–13:00。全料热干面每碗 6 元，香菇烧梅每份 4 个 8 元。可堂食、打包，供应情况以当天菜单为准。',
    ['武汉过早', '热干面', '烧梅'],
  ],
  [
    '挑面特写',
    '拌面的第一筷',
    '先别拍！这碗面第一筷要伸到底',
    '在陶仙居，鱼籽炸酱面端上来，别光在上头打圈圈。\n\n筷子顺着碗边探到底，把底下的酱挑上来。翻两下，再把面提起来抖开，细细的鱼籽就跟着面条一起上来了。\n\n18 元一碗，喜欢吃粉也能换。想拍照的话，试试让同桌帮你挑这一筷。\n#鱼籽炸酱面 #武汉过早 #陶仙居',
    '鱼籽炸酱面能换粉吗？',
    '在陶仙居可以选面或米粉，每碗 18 元。建议上桌后从碗底往上翻拌，趁热吃。06:00–13:00 供应，可堂食或打包。',
    ['鱼籽炸酱面', '武汉过早', '换粉'],
  ],
].map(([label, headline, title, body, dpTitle, dpBody, keywords], i) => ({
  label,
  headline,
  style: briefs[i][1],
  example: i + 1,
  art: 'idea' + (i + 1),
  xhs: { title, body },
  dp: { title: dpTitle, body: dpBody },
  keywords,
  refs: [['02'], ['02', '03'], ['front'], ['lift']][i],
  brief: briefs[i][0],
  originalPrompt:
    i === 2
      ? '为武汉早餐店设计横幅标题，朱红底色米金书法大字，居中，文字仅有“陶仙居”“早上六点开门”“06:00—13:00”。保留安全边距，不加建筑与人物。'
      : '',
}));

const finished = (p) => p.painted && p.art?.startsWith('gen-');
const obsolete = (p) => p.refs?.includes('shop');
const archived = () => A.data.campaigns.filter((p) => obsolete(p) && finished(p));
const posters = () =>
  A.data.campaigns
    .filter((p) => !obsolete(p) && (finished(p) || p.job === 'pending' || p.job === 'failed'))
    .sort((a, b) => b.id - a.id);
const isPost = (p) =>
  p && !p.example && !p.art && !p.job && (p.kind === 'post' || (!p.kind && !p.prompt && !p.needsDirection));
const drafts = (post = false) => A.data.campaigns.filter((p) => !p.art && !p.job && isPost(p) === post);
const portfolio = (p) =>
  p.job === 'pending' || p.job === 'failed'
    ? `<button class="proof-job" data-do="view-plan" data-id="${p.id}">${p.job === 'pending' ? '<i class="printing"></i>生成中' : '未完成 · 查看原因'}<strong>${e(p.headline)}</strong><small>${stamp(p.created)}</small></button>`
    : `<div class="folio-entry"><button class="folio-item" data-do="view-plan" data-id="${p.example ? 'e' + p.example : p.id}"><img loading="lazy" src="${previewUrl(p.art, true)}" alt="${e(p.headline)}"><small>${p.label || (p.sourceId ? '改版 · ' : '') + stamp(p.painted)}</small><strong>${e(p.headline)}</strong></button>${p.example ? button('同主题重新生成', 'remake', p.example, 'soft compact', 'image') : ''}</div>`;
on('remake', (id) => {
  const p = samples[+id - 1];
  return briefSheet(p.brief, p.style, p);
});
const draftRow = (p) =>
  row(
    '<div><strong>' +
      e(isPost(p) ? p.xhs.title : p.headline) +
      '</strong><p>' +
      stamp(p.created) +
      '</p></div>',
    button('继续编辑', 'view-plan', p.id, 'soft compact'),
    'divider',
  );
on('drafts', (id) =>
  sheet(
    id === 'post' ? '推文草稿' : '海报草稿',
    drafts(id === 'post')
      .map(draftRow)
      .join('') || '还没有草稿',
  ),
);
on('impact', async () => {
  sheet('图文周分析', '<div id="analysisResult" class="stack" aria-live="polite"></div>');
  const target = $('analysisResult'),
    r = await infer('impact', {}, target);
  if (!target.isConnected) return;
  target.insertAdjacentHTML(
    'beforeend',
    '<p>' +
      e(r.text) +
      '</p>' +
      ['xhs', 'dp']
        .map(
          (key, i) =>
            `<section class="stack divider"><small>${platforms[i]} · 下周选题</small><b>${e(r[key].title)}</b><p>${e(r[key].brief)}</p><div class="actions">${button('用这个主题写推文', 'topic-write', i, 'primary') + button('调整要求', 'topic-edit', i, 'soft')}</div></section>`,
        )
        .join(''),
  );
  const brief = (i) => {
    const t = r[['xhs', 'dp'][i]];
    return platforms[i] + '周报选题「' + t.title + '」。' + t.brief;
  };
  on('topic-write', (i) => buildPlan(brief(i), false, 'journal', +i));
  on('topic-edit', (i) => copyBrief(brief(i), +i));
});
function leaderboard(limit = 5) {
  return `<div class="kw-board"><div><b>关键词</b><span>笔记</span><span>阅读</span><span>赞</span><span>评价</span></div>${A.data.keywords
    .slice(0, limit)
    .map(
      (k, i) =>
        `<button data-do="geo-word" data-id="${e(k.word)}"><strong><em>${i + 1}</em> ${e(k.word)}</strong><span>${k.posts}</span><span>${k.reads}</span><span>${k.likes}</span><span>${k.mentions}</span></button>`,
    )
    .join('')}</div>`;
}
const scope =
  '按本店两平台含该词的图文累计点赞、阅读、评价提及数依次排序，含模拟数据。每篇只算一次。点击关键词做选题。';
function campaignHome() {
  const h = posters();
  return `<div class="folio">${samples.map(portfolio).join('')}</div>
 <small>点图看样稿与双平台文案。同主题可换参考图、编辑提示词，确认后才生图。</small>
 ${titleRow('海报历史', (drafts().length ? button('海报草稿 · ' + drafts().length, 'drafts', '', 'soft compact') : '') + button('全部记录 · ' + h.length, 'plan-history', '', 'flat compact'))}
 ${h.length ? `<div class="folio">${h.slice(0, 4).map(portfolio).join('')}</div>` : '<small>新生成的海报与文案会自动存到这家店，可重新下载、改版或发布。</small>'}
`;
}
on('all-keywords', () =>
  sheet(
    '本店关键词 · 累计表现',
    hint(scope + ' 新选题中的词会自动留在词库。这里不代表平台搜索排名。') + leaderboard(Infinity),
  ),
);
on('plan-history', () => {
  sheet('海报历史', '<div id="allPosters" class="folio"></div>', '', { wide: true });
  A.syncSheet = () => {
    $('allPosters').innerHTML =
      (posters().map(portfolio).join('') || '还没有生成记录') +
      (archived().length
        ? `<details class="archive-plans"><summary>已归档 · 旧门头示意（${archived().length}）</summary><p>与实景不符，已停止发布。可查看原稿并用实拍改版。</p>${archived()
            .map((p) => button(p.headline, 'view-plan', p.id, 'soft compact'))
            .join('')}</details>`
        : '');
  };
  A.syncSheet();
});
on('write-post', () => copyBrief());
on('geo-word', (word) => copyBrief('围绕「' + word + '」回答顾客关心的问题，给出到店建议。'));
on('geo-auto', () => buildPlan('', false));
const steps = (n) =>
  `<ol class="design-steps" aria-label="制作进度">${['选题与风格', '确认画面', '生成与发布'].map((label, i) => `<li class="${i + 1 === n ? 'now' : i < n ? 'done' : ''}" ${i + 1 === n ? 'aria-current="step"' : ''}><span>${i + 1}</span>${label}</li>`).join('')}</ol>`;
const localBrief = () => `t03.brief.${A.shop}`;
on('paint', () => {
  let draft;
  try {
    draft = JSON.parse(sessionStorage.getItem(localBrief()));
  } catch {
    draft = null;
  }
  briefSheet(draft?.brief || '', draft?.style || 'journal', draft?.base || null);
});
function guardEditor(dirty, save, reason) {
  let confirming = false;
  const warn = (ev) => {
    if (dirty()) {
      ev.preventDefault();
      ev.returnValue = '';
    }
  };
  window.addEventListener('beforeunload', warn);
  function restore() {
    confirming = false;
    $('exitPlan')?.remove();
    $('dialogBody').querySelector('.sheet-main').inert = false;
    $('dialogBody').querySelector('footer').hidden = false;
    $('dialogBody').querySelector('[data-do=close]')?.focus({ preventScroll: true });
  }
  function beforeClose() {
    if (!dirty()) return true;
    if (confirming) {
      restore();
      return false;
    }
    confirming = true;
    const body = $('dialogBody');
    body.querySelector('.sheet-main').inert = true;
    body.querySelector('footer').hidden = true;
    body.insertAdjacentHTML(
      'beforeend',
      `<section role="alertdialog" id="exitPlan" aria-labelledby="exitTitle"><h3 id="exitTitle">退出前要保存吗？</h3><small>${e(reason)}</small><div class="actions">${button('继续编辑', 'stay-editor', '', 'soft') + button('放弃退出', 'leave-editor', '', 'flat danger') + button('保存草稿并退出', 'save-exit', '', 'green')}</div></section>`,
    );
    $('exitPlan').querySelector('button').focus({ preventScroll: true });
    on('stay-editor', restore);
    on('leave-editor', () => {
      close();
    });
    on('save-exit', async () => {
      try {
        await save();
      } catch (err) {
        if ($('exitPlan')) restore();
        throw err;
      }
    });
    return false;
  }
  return { beforeClose, cleanup: () => window.removeEventListener('beforeunload', warn) };
}
function briefSheet(brief, style = 'journal', sample = null) {
  const changed = () => !!sample?._edited || val('creative-brief') !== brief || val('paintStyle') !== style;
  sheet(
    sample ? '在原稿上调整' : '做活动海报',
    `<div class="stack">${steps(1)}
 ${sample ? `<div class="brief-source"><b>${e(sample.headline)}</b><small>${e(sample.focus ? '重点词 · ' + sample.focus : '将沿用当前图文和参考图，另存新版')}</small></div>` : ''}
 ${area(sample ? '补充改动要求' : '想让顾客看到什么？', 'creative-brief', brief, 300, '如两人堂食买一送一。留空可从本店选题榜找主题。')}
 <div class="actions">${['买一送一', '两个人怎么点', '第一次来怎么找店', '早上十块钱吃什么'].map((t) => button(t, 'brief-tag', t, 'soft compact')).join('')}</div>
 <b>海报风格</b>${styleSelect(style)}
 ${sample ? refStrip(sample) + (sample.originalPrompt ? '<details><summary>查看原样张提示词</summary>' + e(sample.originalPrompt) + '</details>' : '') : ''}
 <small>先选图、写推文，等你确认提示词再生图。促销方案不会自动上券。</small></div>`,
    (sample ? button('返回原稿', 'return-source', '', 'flat compact') : '') +
      button('下一步 · 确认画面', 'brief-art', '', 'primary', 'image'),
    guardEditor(
      changed,
      () => {
        sessionStorage.setItem(
          localBrief(),
          JSON.stringify({ brief: val('creative-brief'), style: val('paintStyle'), base: sample }),
        );
        close();
        toast('要求已保存在此标签页，再次做海报可继续');
      },
      '还没生成图文。可将要求暂存在此标签页，下次点做活动海报时继续。',
    ),
  );
  on('return-source', () => viewPlan(sample, false, !!sample?._edited));

  on('brief-art', () => buildPlan(val('creative-brief'), true, val('paintStyle'), null, sample));
}
const styles = { journal: '过早手账', photo: '门店纪实', red: '活动招贴', type: '大字推荐' };
const styleSelect = (style) =>
  `<div><div class="lookbook">${samples.map((p, i) => `<button type="button" data-do="look" data-id="${p.style}" aria-pressed="${style === p.style}"><img src="${previewUrl(p.art)}"><span>${styles[p.style]}</span></button>`).join('')}</div><div hidden>${select('海报风格', 'paintStyle', styles, style)}</div></div>`;
on('look', (key) => {
  $('paintStyle').value = key;
  document
    .querySelectorAll('.lookbook button')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === key)));
  $('paintStyle').dispatchEvent(new Event('change'));
});
on('brief-tag', (t) => {
  const input = $('creative-brief');
  const next = [...new Set([input.value.trim(), t].filter(Boolean))].join('，');
  if (next.length > 300) throw Error('活动要求最多 300 字，请删减后再加');
  input.value = next;
  input.focus();
});
async function buildPlan(brief, paint, style = 'journal', preferred = null, base = null) {
  const editing = base
    ? {
        brief: base.brief || '',
        focus: base.focus || '',
        headline: base.headline,
        sub: base.sub || '',
        prompt: base.prompt || '',
        refs: base.refs.map((k) => (k === 'shop' ? 'front' : k)),
        xhs: base.xhs,
        dp: base.dp,
      }
    : undefined;
  sheet(
    paint ? '正在准备海报' : '正在写推文',
    `<div class="stack">${paint ? steps(1) : ''}<b>${e(brief || '从本店选题榜找顾客关心的问题')}</b><div class="press-status"><i class="printing"></i>读取菜单、挑选照片、撰写两份推文</div><p id="finding">${base ? '将根据原稿调整，旧版会保留。' : ''}可先关闭，完成后在${paint ? '海报' : '推文'}草稿中查看。</p></div>`,
  );
  const target = $('finding'),
    localKey = localBrief();
  try {
    const p = await A.op('model', {
      task: 'geo',
      kind: paint ? 'poster' : 'post',
      preferred,
      brief,
      style,
      editing,
    });
    if (
      paint &&
      sessionStorage.getItem(localKey) &&
      JSON.parse(sessionStorage.getItem(localKey)).brief === brief
    )
      sessionStorage.removeItem(localKey);
    if (target.isConnected) {
      const next = { ...p, style, preferred };
      if (paint) viewPlan(next, true);
      else editCopy(next);
    }
    A.refresh();
  } catch (err) {
    if (target.isConnected) {
      if (paint) briefSheet(brief, style, base);
      else copyBrief(brief, preferred, base);
      throw err;
    } else toast(err.message, 'error');
  }
}
function copyBrief(brief = '', preferred = null, base = null) {
  sheet(
    base ? '修改推文要求' : '推文选题',
    `<div class="stack">
 ${base ? '<strong>' + e(base.question) + '</strong>' : ''}
 ${area(base ? '在原稿上怎么改？' : '想写什么？', 'copy-brief', brief, 300, '比如，早上十块钱在陶仙居能吃什么？')}
 <small>${base ? '将保留原稿，改写后另存一份。' : '也可以留空，让模型从本店选题榜选题。'}配图直接用图库照片。</small></div>`,
    (base ? button('返回原稿', 'back-copy', '', 'soft') : '') +
      button(base ? '改写推文' : '生成推文', 'generate-copy', '', 'green', 'send'),
  );
  on('back-copy', () => editCopy(base));
  on('generate-copy', () => buildPlan(val('copy-brief'), false, 'journal', preferred, base));
}
function editCopy(p) {
  let initial = '',
    focus = p.focus || '',
    refs = [...p.refs];
  const changes = () => ({
    refs,
    focus,
    xhs: { title: val('title-0'), body: val('body-0') },
    dp: { title: val('title-1'), body: val('body-1') },
  });
  const dirty = () => JSON.stringify(changes()) !== initial;
  async function save() {
    const fields = changes();
    const next = await A.op('save-plan', {
      ...fields,
      style: p.style || 'journal',
      id: p.id,
      editToken: p.editToken,
      headline: fields.xhs.title.slice(0, 24) || p.headline,
      sub: '',
    });
    p = { ...p, ...next };
    initial = JSON.stringify(fields);
  }
  const finish = async () => {
    await save();
    close();
    toast('已保存到 GEO 推文草稿');
  };
  sheet(
    '编辑推文',
    `<div class="stack"><b>${e(p.question)}</b>
 ${p.brief ? `<details><summary>选题与原始要求</summary><p>${e(p.brief)}</p><p>${e(p.text)}</p></details>` : ''}
 <div class="copy-tools"><img id="copy-photo" src="${artUrl(refs[0])}" alt="推文配图">
 <div class="stack"><b>${p.storefront ? '门头实拍' : '发布配图'}</b>
 ${!p.storefront && refs.length > 1 ? `<div class="copy-pics">${refs.map((k, i) => `<button data-do="post-photo" data-id="${e(k)}" aria-pressed="${i === 0}"><img src="${previewUrl(k)}" alt="选择配图 ${i + 1}"></button>`).join('')}</div>` : ''}
 <small>可选一个关键词再改写</small><div class="actions">${p.keywords.map((k) => button(k, 'post-focus', k, 'soft compact', '', false, `aria-pressed="${k === focus}"`)).join('')}</div>
 ${button('按当前稿改写', 'rewrite-copy', '', 'soft compact')}</div></div>
 <div class="copy-columns">${['xhs', 'dp'].map((key, i) => `<section class="stack divider">${row(check(platforms[i], 'share-' + i, p.preferred == null || i === p.preferred), button('复制', 'copy-ad', i, 'flat compact'))}${field('标题', 'title-' + i, p[key].title, 'text', 'maxlength="40"')}${area('正文', 'body-' + i, p[key].body, 500)}</section>`).join('')}</div></div>`,
    button('保存草稿', 'save-copy', '', 'soft') + button('发布推文', 'publish-copy', '', 'green', 'send'),
    guardEditor(dirty, finish, '配图或文案有改动，保存后可在 GEO 推文中继续。'),
  );
  initial = JSON.stringify(changes());
  const active = (action, key) =>
    document
      .querySelectorAll('[data-do="' + action + '"]')
      .forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.id === key)));
  on('post-photo', (k) => {
    refs = [k, ...refs.filter((x) => x !== k)];
    $('copy-photo').src = artUrl(k);
    active('post-photo', k);
  });
  on('post-focus', (k) => {
    focus = k === focus ? '' : k;
    active('post-focus', focus);
  });
  on('copy-ad', (i) => copy(val('title-' + i) + '\n' + val('body-' + i)));
  on('save-copy', finish);
  on('rewrite-copy', async () => {
    if (dirty()) await save();
    copyBrief(focus ? '突出「' + focus + '」' : '', p.preferred, { ...p, ...changes() });
  });
  on('publish-copy', async () => {
    const parts = {};
    platforms.forEach((k, i) => {
      if ($('share-' + i).checked) parts[k] = { title: val('title-' + i), body: val('body-' + i) };
    });
    if (!Object.keys(parts).length) throw Error('请选择平台');
    if (dirty()) await save();
    await A.op('publish', { parts, campaign: p.id, art: refs[0], brightness: 100, crop: 100 });
    close();
    toast('已发布至模拟' + Object.keys(parts).join('、'));
  });
}
const refLabels = {
  front: '门头实拍',
  realbowl: '鱼籽面实拍',
  shop: '旧版门头示意',
  lift: '挑面特写',
  bowl: '整碗面',
};
function working(p) {
  const body =
    () => `<div class="stack">${steps(3)}<div class="press-status"><i class="printing"></i><b>生成中 · ${e(p.headline)}</b></div>
 <ol class="press-flow"><li>✓ 已确认参考图与提示词</li><li>正在排队或绘制${p.preserve ? '标题条，随后嵌入原图' : '整张海报'}</li><li>完成后自动保存并同步海报历史</li></ol>${refStrip(p)}<small>可以关闭窗口，离开页面后仍会继续。</small></div>`;
  sheet('海报制作中', body(), button('回到工作台', 'close', '', 'green'));
  A.syncSheet = () => {
    const next = find('campaigns', p.id);
    if (next && next.job !== 'pending') viewPlan(next);
  };
  A.syncSheet();
}
function artControls(p) {
  const pics = {
    front: '门头实拍',
    realbowl: '鱼籽面实拍',
    ...Object.fromEntries(p.refs.filter((k) => k.startsWith('img-')).map((k) => [k, '原菜品照片'])),
    ...Object.fromEntries(
      A.data.menu.filter((d) => d.art.startsWith('img-')).map((d) => [d.art, d.name + ' · 店主上传']),
    ),
    ...Object.fromEntries(A.data.menu.filter((d) => /^\d\d$/.test(d.art)).map((d) => [d.art, d.name])),
    lift: '挑面特写',
    bowl: '整碗面',
  };
  const ids = [...new Set([...p.refs.map((k) => (k === 'shop' ? 'front' : k)), ...Object.keys(pics)])].filter(
    (x) => pics[x],
  );
  return `<div class="stack">
 ${p.error ? hint(p.error, 'warm') : ''}
 <b>海报风格</b>${styleSelect(p.style || 'journal')}
 <div class="row"><b>参考图 · 选 1–3 张</b><small>首张为主图</small></div>
 <div id="refPreview"></div><details class="ref-library"><summary>更换参考图</summary>${ids.some((k) => k.startsWith('img-')) ? '<small>店主上传的菜图可手动选用。点「拟提示词」时，所选照片会提交视觉模型读图，成图中保留照片。</small>' : ''}
 <div id="refPicker">${ids.map((k) => `<button data-do="toggle-ref" data-id="${k}" type="button"><img loading="lazy" src="${previewUrl(k)}"><span>${e(pics[k])}</span></button>`).join('')}</div>
 </details>${check('保留主图原貌，只生成标题条', 'keep-photo', p.preserve ?? (p.refs.includes('front') || p.style === 'photo'))}
 <small id="lockText"></small>
 </div>`;
}
function refStrip(p) {
  return `<div class="ad-refs">${p.refs.map((k) => `<figure><a href="${artUrl(k)}" target="_blank" rel="noopener"><img src="${previewUrl(k)}" alt=""></a><figcaption>${e(refLabels[k] || A.data.menu.find((d) => d.art === k)?.name || '参考图')}</figcaption></figure>`).join('')}</div>`;
}

on('view-plan', (id) => viewPlan(id.startsWith('e') ? samples[+id.slice(1) - 1] : find('campaigns', id)));
function viewPlan(p, auto = false, restored = false) {
  if (isPost(p)) return editCopy(p);
  if (p?.job === 'pending') return working(p);
  if (!p) throw Error('请刷新后打开历史记录');
  const art = p.art || p.refs[0];
  let initial = '',
    artEdit = null,
    focus = p.focus || '',
    saved = false;
  const edits = () => ({
    ...artEdit?.snapshot(),
    focus,
    xhs: { title: val('title-0'), body: val('body-0') },
    dp: { title: val('title-1'), body: val('body-1') },
  });
  const dirty = () => !saved && (restored || JSON.stringify(edits()) !== initial);
  const current = () => ({ ...p, ...edits(), _edited: dirty() });
  async function saveEditor() {
    if (p.example) {
      sessionStorage.setItem(
        localBrief(),
        JSON.stringify({ brief: p.brief, style: p.style, base: current() }),
      );
      close();
      toast('样稿改动已暂存，再次点做活动海报可继续');
      return;
    }
    const data = edits();
    if (!data.refs?.length || !data.headline) throw Error('请填写标题并至少选一张参考图');
    await A.op('save-plan', data);
    saved = true;
    close();
    toast('已存入海报草稿，可继续改稿和生图');
  }
  sheet(
    p.example ? '图文样例' : p.art ? '海报与推文' : auto ? '确认画面与提示词' : '选图与推文',
    `${steps(p.art ? 3 : 2)}<nav class="proof-jumps" aria-label="稿件分区">${button('看配图', 'jump-proof', 'pictureArea', 'flat compact') + (p.example ? '' : button('改提示词', 'jump-proof', 'promptArea', 'soft compact')) + button('看推文', 'jump-proof', 'postCopy', 'flat compact')}</nav>
    <div class="ad-work">
 <div class="stack" id="pictureArea">
 ${
   p.art
     ? `<a href="${artUrl(art)}" target="_blank" rel="noopener"><img id="painting" src="${artUrl(art)}" alt="${e(p.headline)}"></a>
 <small>${p.example ? '样稿 · 点击看大图' : obsolete(p) ? '旧版门头与实景不符，仅供存档。请用下方实拍改版。' : '已保存 · 点击看大图'}</small>`
     : hint(
         auto ? '已存图文草稿。核对照片和提示词后，再确认生图。' : '已存图文草稿。仅发推文时使用首张参考图。',
       )
 }
 
 ${p.example ? refStrip(p) + (p.originalPrompt ? '<p>实拍原图嵌入 · 标题条生图提示词</p><p>' + e(p.originalPrompt) + '</p>' : '') : artControls(p)}
 <div class="keyword-edit stack"><b>想突出哪个词？</b><div class="actions">${p.keywords.map((k) => button(k, 'focus-word', k, 'soft compact', '', false, `aria-pressed="${k === focus}"`)).join('')}</div>
 <small id="focusHelp">${focus ? '已选「' + e(focus) + '」，将在改写时使用。' : '选择关键词后可调整当前稿，原版会保留。'}</small>
 ${button('按当前稿改写', 'revise-brief', '', 'soft compact')}</div>
 </div>
 <div class="stack">
 ${
   p.question
     ? `<details class="geo-explainer"><summary>${e(p.question)}</summary><p>${e(p.text)}</p>${p.keywords
         .map((k) => {
           const stat = A.data.keywords.find((r) => r.word === k);
           return stat?.posts
             ? `<p>${e(k)} · ${stat.posts} 篇 · ${stat.reads} 阅读 · ${stat.likes} 赞</p>`
             : '';
         })
         .join('')}<small>${e(p.brief || 'GEO 自动选题')}</small></details>`
     : ''
 }
 ${
   p.example
     ? ''
     : `<div class="inset stack" id="promptArea">${field('海报大字', 'headline', p.headline, 'text', 'maxlength="24"')}${field('补充说明', 'sub', p.sub, 'text', 'maxlength="45"')}${button('按当前选图拟提示词', 'direct-art', '', 'soft compact')}<div id="paintHint" role="status"></div>
 ${p.art && !p.prompt ? '<small>旧海报未保存当时的提示词，可按参考图重新拟一份。</small>' : ''}
 ${area('实际生图提示词 · 可编辑', 'finalPrompt', obsolete(p) ? '' : p.prompt || '', 1600, '点击上方按钮读图拟稿，也可以自己填写')}<div class="row"><small id="promptCount"></small>${button('保存草稿', 'save-poster-draft', '', 'flat compact')}</div>
 ${p.art ? button('确认生成新版本', 'create-art', '', 'green', 'image') : ''}</div>`
 }
 <b id="postCopy">发布文案</b>
 ${['xhs', 'dp'].map((key, i) => `<div class="divider stack">${row(check(platforms[i] + '（模拟）', 'share-' + i, p.preferred == null || p.preferred === i), button('复制笔记', 'copy-ad', i, 'flat compact'))}${field('标题', 'title-' + i, p[key].title, 'text', 'maxlength="40"')}${area('正文', 'body-' + i, p[key].body, 500)}</div>`).join('')}
 <small>发布前请核对时间、价格、优惠条件及配图。可勾选一个或两个模拟平台。修改海报文字后需重新生成。</small>
 </div></div>`,
    (p.example ? button('同主题改版', 'edit-sample', '', 'soft') : '') +
      (p.art ? button('下载原图', 'download-art', '', 'soft', 'download') : '') +
      (p.art
        ? obsolete(p)
          ? button('改用实拍', 'revise-version', '', 'green')
          : button('一键发布', 'share-ad', '', 'primary', 'send')
        : button('存草稿并退出', 'save-footer', '', 'soft') +
          button('确认生成海报', 'create-art', '', 'green', 'image')),
    {
      wide: true,
      ...guardEditor(
        dirty,
        saveEditor,
        p.example
          ? '可将样稿改动暂存在此标签页。'
          : '提示词、选图和推文的修改尚未保存。保存后可从「海报草稿」继续。',
      ),
    },
  );
  on('jump-proof', (id) => $(id)?.scrollIntoView({ block: 'start' }));
  on('focus-word', (word, b) => {
    focus = focus === word ? '' : word;
    for (const btn of document.querySelectorAll('[data-do=focus-word]'))
      btn.setAttribute('aria-pressed', String(btn.dataset.id === focus));
    $('focusHelp').textContent = focus
      ? '已选「' + focus + '」。点下方按钮后，再确认改写要求。'
      : '已取消重点词，原稿未变。';
    b.focus({ preventScroll: true });
  });
  on('revise-brief', () => {
    const base = current();
    briefSheet(base.brief || '', base.style, base);
  });
  on('edit-sample', () => briefSheet(p.brief, p.style, current()));
  on('save-poster-draft', saveEditor);
  on('save-footer', saveEditor);
  on('revise-version', () => {
    $('headline').focus();
    $('headline').scrollIntoView({ block: 'center' });
  });
  on('copy-ad', (i) => copy(val('title-' + i) + '\n' + val('body-' + i)));
  if (!p.example) artEdit = setupArt(p, auto, () => focus);
  initial = JSON.stringify(edits());
  on('download-art', async () => {
    const r = await fetch(artUrl(art));
    if (!r.ok) throw Error('原图未能加载');
    const blob = await r.blob();
    download('陶仙居-' + p.headline + '.' + (blob.type.split('/')[1] || 'png'), blob, blob.type);
  });
  on('share-ad', async () => {
    if (!p.art && val('finalPrompt')) throw Error('已拟好生图提示词。要只发布首张参考图，请先清空提示词。');
    if (!p.example && (p.headline !== val('headline') || p.sub !== val('sub') || artEdit.changed()))
      throw Error('配图、提示词或海报文字已更改，请先保存草稿或生成新版再发布');
    const parts = {};
    platforms.forEach((k, i) => {
      if ($('share-' + i).checked) parts[k] = { title: val('title-' + i), body: val('body-' + i) };
    });
    if (!Object.keys(parts).length) throw Error('请选择平台');
    await A.op('publish', { parts, campaign: p.id, example: p.example, art, brightness: 100, crop: 100 });
    close();
    toast('已发布至模拟' + Object.keys(parts).join('、'));
  });
}

function setupArt(p, auto, readFocus) {
  let refs = [...new Set(p.refs.map((k) => (k === 'shop' ? 'front' : k)))];
  const required = () => p.storefront || obsolete(p) || val('paintStyle') === 'photo';
  const pinned = () => required() || refs.includes('front');
  const pin = $('keep-photo');
  const lockText = $('lockText');
  const setLock = () => {
    if (pinned()) {
      refs = ['front', ...refs.filter((k) => k !== 'front')].slice(0, 3);
      pin.checked = true;
    }
    const hasUpload = refs.some((k) => k.startsWith('img-'));
    if (hasUpload) pin.checked = true;
    pin.disabled = pinned() || hasUpload;
    lockText.textContent = pinned()
      ? '已锁定真实门头。模型只绘制标题，原图直接排入海报。'
      : hasUpload
        ? '所选店内菜图将保留原貌，模型只绘制标题。'
        : pin.checked
          ? '保留首图原貌，其他照片放在下方。'
          : '由模型按提示词绘制，出品细节可能变化。';
  };
  const show = () => {
    setLock();
    for (const b of document.querySelectorAll('#refPicker button')) {
      const n = refs.indexOf(b.dataset.id) + 1;
      b.dataset.n = n || '';
      b.setAttribute('aria-pressed', String(!!n));
    }
    $('refPreview').innerHTML = refStrip({ refs });
  };
  show();
  const msg = $('paintHint'),
    prompt = $('finalPrompt');
  const args = () => ({
    id: p.id,
    editToken: p.editToken,
    style: val('paintStyle'),
    headline: val('headline'),
    sub: val('sub'),
    refs: refs.slice(),
    preserve: $('keep-photo').checked,
  });
  const sig = () => JSON.stringify(args());
  const first = sig(),
    firstPrompt = prompt.value;
  let prepared = prompt.value && !p.needsDirection ? sig() : '',
    manual = !!prompt.value;
  function count() {
    $('promptCount').textContent = prompt.value.length + ' / 1600 字';
  }
  count();
  prompt.oninput = () => {
    manual = true;
    count();
    prepared = sig();
    msg.textContent = '已采用你的提示词。确认生成前可以继续修改。';
  };
  const mark = () => {
    msg.textContent = '已调整，请按新图和文字重新生成提示词，或直接修改下方文字。';
  };
  for (const id of ['headline', 'sub']) $(id).oninput = mark;
  for (const id of ['paintStyle', 'keep-photo'])
    $(id).onchange = () => {
      show();
      mark();
    };
  on('toggle-ref', (k) => {
    if (k === 'front' && required()) throw Error('门店指引需要保留真实门头');
    if (refs.includes(k)) refs = refs.filter((x) => x !== k);
    else if (refs.length >= 3) throw Error('最多三张，点已选照片可移除');
    else {
      refs.push(k);
      if (k === 'front' && refs.length === 1) $('keep-photo').checked = true;
    }
    show();
    mark();
  });
  let preparing = false;
  async function prepare(confirmed = false) {
    if (manual && prompt.value && confirmed !== true) {
      msg.innerHTML =
        '替换手动编辑的提示词？ ' +
        button('保留原文', 'keep-prompt', '', 'soft compact') +
        button('重新拟稿', 'redo-prompt', '', 'green compact');
      return;
    }
    if (preparing) return;
    const signature = sig();
    if (!refs.length || !val('headline')) throw Error('请核对标题并至少选一张图片');
    msg.innerHTML =
      '<div class="press-status"><i class="printing"></i>第 2 步 · 正在读图、安排版式和标题</div>';
    const original = prompt.value;
    preparing = true;
    const btn = document.querySelector('#sheet [data-do=create-art]');
    btn.disabled = true;
    try {
      const r = await A.op('direction', args());
      if (!msg.isConnected || sig() !== signature) return;
      if (prompt.value !== original) {
        msg.textContent = '保留了你的修改，请再次确认。';
        return;
      }
      prepared = signature;
      prompt.value = r.prompt;
      manual = false;
      count();
      msg.textContent = '已读图，可直接修改下方内容。确认后按此原文生图。';
    } catch (err) {
      msg.textContent = err.message;
      throw err;
    } finally {
      preparing = false;
      btn.disabled = false;
    }
  }
  on('direct-art', () => prepare());
  on('keep-prompt', () => {
    prepared = sig();
    msg.textContent = '已保留原文，请确认文字与选图一致。';
  });
  on('redo-prompt', () => prepare(true));
  if (auto) prepare().catch(() => {});
  on('create-art', async (_, b) => {
    if (!val('finalPrompt') || prepared !== sig()) {
      await prepare();
      prompt.scrollIntoView({ block: 'center' });
      return;
    }
    if (!args().headline || !refs.length) throw Error('请检查标题和参考图');
    const data = { ...args(), focus: readFocus(), prompt: val('finalPrompt') };
    ['xhs', 'dp'].forEach((k, i) => (data[k] = { title: val('title-' + i), body: val('body-' + i) }));
    b.disabled = true;
    try {
      const r = await A.op('poster', data);
      if (b.isConnected) working({ ...p, ...data, ...r });
      A.refresh();
    } finally {
      b.disabled = false;
    }
  });
  return {
    snapshot: () => ({ ...args(), prompt: val('finalPrompt'), needsDirection: prepared !== sig() }),
    changed: () => (p.art ? first !== sig() || firstPrompt !== prompt.value : p.refs[0] !== refs[0]),
  };
}
