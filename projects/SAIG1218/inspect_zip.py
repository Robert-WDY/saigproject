from pathlib import Path
import zipfile,hashlib,re,sys,json,io
from PIL import Image
base=Path(__file__).parent.resolve()
result={}
for file in sorted(base.glob('*/交付.zip')):
 n=file.parent.name
 if n not in {str(x) for x in [*range(12,26),*range(27,35)]}:continue
 with zipfile.ZipFile(file) as z:
  assert z.testzip() is None
  paths=z.namelist()
  suspicious=[]; shots=set(); docs=[]; audit=[]; apps=[]
  for p in paths:
   if '..' in Path(p).parts or p.startswith('/') or p.endswith(('.key','.env','.db','.sqlite','.xlsx')):suspicious.append(p)
   if re.search('screens|截图|delivery/\\d\\d-|^\\d\\d[-_]|关键图',p,re.I) and p.lower().endswith(('.jpg','.png','.jpeg')):
    b=z.read(p);Image.open(io.BytesIO(b)).verify();shots.add(hashlib.sha256(b).hexdigest())
   if '说明' in p or 'guide.' in p or '规则.pdf' in p:docs.append(p)
   if '审计' in p or '验收记录' in p:audit.append(p)
   if p.lower().endswith(('.cmd','index.html','start.ps1','核价台.html')):apps.append(p)
   if p.lower().endswith(('.py','.md','.html','.js','.txt','.json','.ps1','.cmd','.csv','.log')):
    b=z.read(p)
    if re.search(rb'(?i)(?:sk-[A-Za-z0-9_-]{16,}|Bearer\s+[A-Za-z0-9_.-]{22,}|SAIG-2026-API-Keys|wxid_[A-Za-z0-9_-]{5,})',b):suspicious.append(p)
  print(n,len(paths),len(shots),docs[:2],audit[:1],apps[:2],suspicious[:4])
  result[n]=dict(sha256=hashlib.sha256(file.read_bytes()).hexdigest(),count=len(paths),unique_screens=len(shots),entry=apps,docs=docs,audit=audit,review=suspicious)
(base/'封包校验.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
