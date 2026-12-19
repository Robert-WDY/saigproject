"""Build the twenty-file demonstration from the project's existing drawings."""
import csv
import hashlib
import io
import json
import sys
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from engine import marked, metadata

base = root / 'holdout'
dest = root / 'demo'
dest.mkdir(exist_ok=True)
cases = json.loads((base / 'truth.json').read_text('utf8'))
# Keep the original two-file quick trial first. Never pass the key to the detector.
cases.sort(key=lambda c: {'1d9df531.jpg': 0, '0e9124e6.jpg': 1}.get(c['name'], 2))
assert len(cases) == 20 and sum(c['visible'] for c in cases) == 10
counts = {True: 0, False: 0}
answer = io.StringIO(newline='')
writer = csv.writer(answer)
writer.writerow(['文件名', '显式声明', '图中文字', '隐式标识', '素材来源', '原文件', 'SHA256'])
catalog = []
with zipfile.ZipFile(dest / 'test-20.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
    for i, case in enumerate(cases, 1):
        original, visible = case['name'], case['visible']
        name = f'{i:02d}' + Path(original).suffix
        raw = (base / original).read_bytes()
        counts[visible] += 1
        embedded = counts[visible] % 2 == 0
        if embedded:
            raw = marked(raw, '墨检模拟服务（自制测试）')
        assert bool(metadata(raw)) == embedded
        (dest / name).write_bytes(raw)
        digest = hashlib.sha256(raw).hexdigest()
        catalog.append(f'{name},{digest}')
        source = f'墨检自制测试图 {i:02d} · Python / Pillow 程序绘制'
        writer.writerow([name, '有' if visible else '无', case['label'], '有' if embedded else '无',
                         source, 'holdout/' + original, digest])
        archive.writestr('图片/' + name, raw)
    archive.writestr('素材来源与预期结果.csv', answer.getvalue().encode('utf-8-sig'))
    archive.writestr('使用说明.txt', (
        '解压后在「批量上传」中全选「图片」内 20 张文件，或把这 20 张一起拖入。\r\n'
        '先核对结果，再打开 CSV 对照。显式与隐式各 10 张，四种组合各 5 张。\r\n'
        '01.jpg 有显式、无隐式，02.jpg 均无，03.png 两者都有，04.jpg 只有隐式。\r\n'
        '全部由本项目 tests/holdout.py 用 Pillow 绘制，tests/prepare_demo.py 选取其中 10 张写入模拟元数据。\r\n'
        '图中文字和生成服务均为测试用途。来源按文件指纹匹配，权利状态由使用者自行核实。\r\n'
        '本包不含导师来图，也不代表真实生成作品或授权凭证。').encode('utf-8-sig'))
(dest / 'catalog.csv').write_text('\n'.join(catalog) + '\n', encoding='ascii')
