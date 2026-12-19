// Run from the repository root with sharp on NODE_PATH. Preserve full resolution files for zoom and print.
const sharp = require('sharp'),
  fs = require('node:fs'),
  path = require('node:path');
const base = path.join(__dirname, '../static');
const dest = path.join(base, 'thumbs');
fs.mkdirSync(dest, { recursive: true });
async function thumbnail(src, name, width, q = 76) {
  await sharp(path.join(base, src))
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: q, effort: 5 })
    .toFile(path.join(dest, name + '.webp'));
}
(async () => {
  // Optional source directory for a frozen-only refresh. Resolve every SKU before writing.
  if (process.argv[2] === '--frozen') {
    const sources = ['虾仁', '财鱼', '香菇'].map((kind, i) => {
      const id = String(i + 20);
      const png = path.join(process.argv[3], `${id}-速冻${kind}烧梅.png`);
      return { id, data: fs.readFileSync(png) };
    });
    for (const { id, data } of sources) {
      const name = 'dishes/' + id + '.webp';
      await sharp(data)
        .resize({ width: 960, withoutEnlargement: true })
        .webp({ quality: 85, effort: 5 })
        .toFile(path.join(base, name));
      await thumbnail(name, id, 208, 72);
      await thumbnail(name, 'cover-' + id, 480, 74);
    }
    return;
  }
  for (const name of fs.readdirSync(path.join(base, 'dishes')).filter((n) => n.endsWith('.webp'))) {
    await thumbnail('dishes/' + name, path.parse(name).name, 208, 72);
    await thumbnail('dishes/' + name, 'cover-' + path.parse(name).name, 480, 74);
  }
  for (const name of ['bowl', 'lift', 'shop', 'roe']) await thumbnail('art/' + name + '.jpg', name, 640);
  for (const name of ['menu', 'poster']) await thumbnail(name + '.png', name, 260, 81);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
