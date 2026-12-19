from pathlib import Path
from base64 import b64encode
import json
root=Path(__file__).resolve().parents[1]
src=root/'工具'
assets={p.stem:'data:image/'+('jpeg' if p.suffix=='.jpg' else 'png')+';base64,'+b64encode(p.read_bytes()).decode() for p in (root/'assets').glob('*') if p.suffix in ['.jpg','.png']}
s=(src/'入口.html').read_text('utf8')
s=s.replace('/*CSS*/',(src/'界面.css').read_text('utf8')).replace('/*JS*/','const assets='+json.dumps(assets)+';\n'+'\n'.join((src/name).read_text('utf8') for name in ['排布.js','绘图.js','工作台.js','导出.js','演示.js']))
(root/'index.html').write_text(s,'utf8')


