"""Restore the public artwork and typefaces before local preview."""
from pathlib import Path
import hashlib,json,urllib.request
root=Path(__file__).resolve().parent
for name,digest in json.loads((root/'assets.json').read_text()).items():
    path=(root/'www'/name).resolve()
    if not path.is_relative_to((root/'www').resolve()): raise ValueError(name)
    if path.exists() and hashlib.sha256(path.read_bytes()).hexdigest()==digest: continue
    if path.exists(): raise FileExistsError(path)
    with urllib.request.urlopen('https://projects.wuduoyi.cn/saig22/'+name,timeout=60) as r:
        data=r.read()
    if hashlib.sha256(data).hexdigest()!=digest: raise ValueError('Unexpected asset version: '+name)
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_bytes(data)
    print(name)
