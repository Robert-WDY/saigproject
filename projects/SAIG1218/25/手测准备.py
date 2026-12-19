from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import io,csv,hashlib,requests,json,shutil
from PIL import Image
url='https://projects.wuduoyi.cn/saig25/'
out=Path('墨检-手动测试')
dirs=['A-快速上手4张','B-批量验收20张','C-真实来源8张','D-异常混传2个']
for name in dirs:(out/name).mkdir(parents=True,exist_ok=True)
def read(p):return list(csv.DictReader(Path(p).open(encoding='utf-8-sig')))
def sha(raw):return hashlib.sha256(raw).hexdigest()
def get(s):
 r=requests.get(url+s,timeout=20)
 r.raise_for_status()
 return r
meta=get('api/demo-list').json()['items']
prior={x['文件名']:x for x in read('云端复测1219/01标准包.csv')}
def download(x):
 raw=get(x['proof']).content
 assert sha(raw)==prior[x['file']]['SHA-256']
 Image.open(io.BytesIO(raw)).verify()
 return raw
with ThreadPoolExecutor(5) as pool: images=list(pool.map(download,meta))
records=[]
def add(i,name,raw,v,h,source,author,link,producer='',pid='',note=''):
 (out/dirs[i]/name).write_bytes(raw)
 records.append(dict(group=dirs[i],name=name,vis=v,imp=h,source=source,author=author,link=link,producer=producer,pid=pid,note=note,sha=sha(raw)))
for i,ids in enumerate([[1,4,19,17],list(range(1,21))]):
 for j,n in enumerate(ids,1):
  x=meta[n-1];f=x['file'];raw=images[n-1];ref=prior[f]
  name=f"{'AB'[i]}{j:02}-墨检样本{n:02}"+Path(f).suffix
  add(i,name,raw,x['expect_visible'],x['expect_implicit'],x['source'],x['author'],requests.Request('GET',url+x['proof']).prepare().url,ref['内容生产者'],ref['生产编号'],'自建模拟样图，非平台原件')
src=Path('筛选演示20张')
for k,n in enumerate([1,2,5,6,19,14,20,18],1):
 x=read(src/'来源和复测.csv')[n-1]
 raw=(src/'批量上传'/x['文件']).read_bytes()
 assert sha(raw)==x['SHA256']
 name=f"C{k:02}-"+x['文件'][3:]
 add(2,name,raw,False,False,x['来源类型']+' · '+x['模型或图库'],x['模型或图库'],x['出处'].split(' ')[0],note='先前实测未检出两类标识，非独立标签真值。'+x['出处'].split(' ')[-1] if ' ' in x['出处'] else '摄影图库样本，先前实测未检出两类标识。')
add(3,'D01-损坏文件.jpg',b'Invalid JPEG for Mojian manual test. No executable content.',None,None,'墨检异常测试','测试占位文件','',note='预期单独报错，不应阻断 D02')
x=meta[1]
add(3,'D02-墨检样本02.png',images[1],True,True,x['source'],x['author'],url+x['proof'],note='应正常完成')
(out/'来源与答案.json').write_text(json.dumps(records,ensure_ascii=False,indent=1),'utf8')
shutil.copyfile('作品/mixed/CDLA-Permissive-2.0.txt',out/'CDLA-Permissive-2.0.txt')
shutil.copyfile('云端前端1219/web/mobile.png',out/'手机扫码.png')
print('Ready',len(records))

