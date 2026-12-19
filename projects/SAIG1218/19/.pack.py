from pathlib import Path
import zipfile, hashlib
root=Path.cwd()
dest=root/'交付.zip'
with zipfile.ZipFile(dest,'w',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
 for f in sorted(root.rglob('*')):
  if not f.is_file():continue
  d=f.relative_to(root)
  if d.parts[0] in ('demo',) or '__pycache__' in d.parts or any(p.startswith('.') for p in d.parts):continue
  if f.suffix=='.zip' or (d.parts[0]=='tests' and f.suffix in ('.txt','.png')): continue
  if d.parts[:2] in [('runtime','Scripts'),('runtime','bin')]:continue
  z.write(f,d.as_posix(),compress_type=zipfile.ZIP_STORED if f.suffix=='.onnx' else zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(dest) as z:
 assert z.testzip() is None
 names=z.namelist()
 assert sum(n.endswith('.png') and n.startswith('screens/') for n in names)==5
 assert sum(n.endswith('.pdf') for n in names)==1
 assert not any(n.endswith('.zip') or '__pycache__' in n for n in names)
 assert '审计.md' in names
 print(len(names),dest.stat().st_size,hashlib.file_digest(open(dest,'rb'),'sha256').hexdigest())
