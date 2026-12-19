from pathlib import Path
import hashlib,json,csv,sys,shutil,random
from PIL import Image,ImageOps
root=Path.cwd()
sys.path.insert(0,str(root))
import detector as d
# Reproduce round one without overwriting the original validation log.
import math
def first(im):
 with d._lock:
  if d._session is None: d._session=d._load()
  sess=d._session
  a,b=[float(sess.run(None,{sess.get_inputs()[0].name:d.transform(im,k)})[0].item()) for k in (440,800)]
 f=lambda v:1/(1+math.exp(-v))
 score=f((a+b)/2)
 return dict(base=round(f(a),6),score=round(score,6),verdict='ai' if score>=.40 else 'photo' if score<=.35 else 'uncertain')

src=Path(sys.argv[1])
out=Path('../独立验证62张')
out.mkdir(exist_ok=True)
imgs=out/'图片'
imgs.mkdir(exist_ok=True)
files=sorted(p for p in src.glob('*.jpg') if p.name!='s2880.jpg')
assert len(files)==62
random.Random(253).shuffle(files)
seen=set()
for p in [*Path('mixed').glob('m*.*'),*Path('../像素模型盲测/图片').glob('*')]:
 if p.suffix in ['.jpg','.png']:seen.add(hashlib.sha256(p.read_bytes()).hexdigest())
rows=[]
for i,p in enumerate(files,1):
 h=hashlib.sha256(p.read_bytes()).hexdigest()
 assert h not in seen
 seen.add(h)
 n=int(p.stem[1:])
 if p.stem.startswith('p'):
  label='photo';model='Picsum';url=f'https://picsum.photos/id/{n}/1200/800'
 else:
  label='ai';col='1' if p.stem.startswith('s') else '2'
  model=json.loads((src/f'row{n}.json').read_text())['model'+col]
  url=f'https://huggingface.co/datasets/Rapidata/Seedream-3_t2i_human_preference/viewer/default/train?row={n} image{col}'
 name=f'{i:02}-{model}-{n}.jpg'
 shutil.copyfile(p,imgs/name)
 rows.append([name,model,label,url,h])
(out/'冻结清单.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),'utf8')
if '--freeze' in sys.argv:quit()
with (out/'复现结果.csv').open('w',encoding='utf-8-sig',newline='') as f:
 w=csv.writer(f);w.writerow(['文件','来源','真值','链接','SHA256','原分','原判断','新分','新判断','原判对','新判对'])
 for row in rows:
  im=ImageOps.exif_transpose(Image.open(imgs/row[0])).convert('RGB')
  a=first(im)
  score=a['base']
  old='ai' if score>=.65 else 'photo' if score<=.2 else 'uncertain'
  w.writerow(row+[score,old,a['score'],a['verdict'],int(row[2]==old),int(row[2]==a['verdict'])])
  f.flush()


