from pathlib import Path
import json,hashlib,csv,io,base64,requests,shutil,concurrent.futures as cf
from PIL import Image
url='https://projects.wuduoyi.cn/saig25/'
root=Path('墨检-场景手测')
dirs=['A-快速体验4张','B-复杂场景20张','C-补标前后8张','D-异常混传2个','E-程序绘制标准20张']
for d in dirs:(root/d).mkdir(parents=True,exist_ok=True)
cache=Path('场景复测记录')
cache.mkdir(exist_ok=True)
def sha(raw):return hashlib.sha256(raw).hexdigest()
def load(f):return json.loads(Path(f).read_text('utf8'))
pool=load('作品/mixed/sources.json')
pool2=list(csv.DictReader(Path('第二轮独立验证/逐张结果.csv').open(encoding='utf-8-sig')))
titles={3:'纵深城市街巷',7:'木屋与旧自行车',9:'林地爬行的龟',13:'逆光麦田人像',14:'海上栈桥',16:'餐厨空间与家具',17:'车底维修现场',21:'林间小道',22:'葡萄园特写',24:'湖畔长椅',25:'暗室旧冰箱',26:'石墙雕花木门',27:'网球比赛挥拍',29:'海湾城市远景',31:'山城密集屋顶',34:'电脑前的男子',38:'灯塔与马群',40:'超市密集货架',41:'城市烟花文字',42:'逆光花枝',46:'森林铁路',49:'牧场羊群',53:'城市广场喷泉',54:'黑白山脊',58:'金色山谷',59:'熊猫与咖啡'}
def fetch(n):
 if n<0:
  x=pool[-n-1];raw=(Path('作品/mixed')/x['name']).read_bytes()
  assert sha(raw)==x['sha']
  label=x['model'] or x['author']
  return dict(ai=bool(x['model']),raw=raw,title=x['title'],label=label,source=x['author']+' · '+x['version'],link=x['source'],license=x['license'],ext=Path(x['name']).suffix)
 x=pool2[n-1]
 raw=(Path('第二轮独立验证/图片')/x['文件']).read_bytes()
 assert sha(raw)==x['SHA256']
 ai=x['真值']=='ai';code=Path(x['文件']).stem.split('-')[-1]
 name=x['来源']
 label=next((v for k,v in {'seedream':'Seedream 3.0','imagen':'Imagen 4','dalle':'DALL-E 3','halfmoon':'Halfmoon','ideogram':'Ideogram'}.items() if name.startswith(k)),name)
 return dict(ai=ai,raw=raw,title=titles[n],label=label+'-Rapidata'+code if ai else 'Picsum'+code,source='Rapidata · '+name+' · '+code+' '+x['链接'].split(' ')[-1] if ai else 'Picsum 摄影图库 · ID '+code,link=x['链接'].split(' ')[0],license='CDLA-Permissive-2.0' if ai else '来源见摄影图库，使用前核实授权',ext='.jpg')
def create(n,pos):
 x=fetch(n)
 assert x['ai']
 path=cache/f'copy{n}-{pos}.jpg'
 if not path.is_file():
  opts=dict(actor='墨检样本复验（模拟）',label='1',add_visible=pos!='hidden',visible_text='AI生成',visible_pos='br' if pos=='hidden' else pos,note='仅供墨检标识测试')
  r=requests.post(url+'api/mark',headers={'X-Mark-Options':base64.b64encode(json.dumps(opts).encode()).decode()},data=x['raw'],timeout=75)
  r.raise_for_status();result=r.json()
  assert result['fmt']=='JPEG' and result['aigc']['ContentProducer']==opts['actor']
  path.write_bytes(base64.b64decode(result['bytes_b64']))
 return n,pos
a=[(17,'br'),(41,'hidden'),(-4,''),(9,'')]
b=[(-11,''),(40,'tl'),(3,''),(27,'br'),(-6,''),(16,'hidden'),(46,''),(38,'bl'),(-15,''),(53,'tr'),(26,''),(-7,'hidden'),(31,''),(-13,'br'),(-16,''),(34,''),(22,''),(59,''),(-19,''),(-17,'bl')]
c=[(i,j) for i,pos in [(49,'br'),(25,'hidden'),(-5,'tl'),(-18,'tr')] for j in ['',pos]]
with cf.ThreadPoolExecutor(2) as ex:
 for res in ex.map(lambda t:create(*t),[t for t in a+b+c if t[1]]):print(res,flush=True)
records=[]
for idx,group in enumerate([a,b,c]):
 for i,(n,pos) in enumerate(group,1):
  x=fetch(n)
  raw=(cache/f'copy{n}-{pos}.jpg').read_bytes() if pos else x['raw']
  cat='AI生成' if x['ai'] else '实拍'
  label=x['label'].replace('/','-')
  name=f"{'ABC'[idx]}{i:02}-{cat}-{x['title']}-{label}"+(('－补标后' if pos else '－原样') if idx==2 else '')+x['ext']
  (root/dirs[idx]/name).write_bytes(raw)
  records.append(dict(group=dirs[idx],name=name,vis=bool(pos and pos!='hidden'),imp=bool(pos),source=cat+' · '+x['title']+' · '+x['source'],author=label,link=x['link'],producer='墨检样本复验（模拟）' if pos else '',pid='',note='墨检新增模拟标识，非平台原始标识' if pos else '原样保留，来源以公开记录为准',sha=sha(raw),original=sha(x['raw']),license=x['license']))
old=Path('墨检-手动测试')
reg=load(old/'来源与答案.json')
for d in reg:
 if d['group'][0]!='B':continue
 num=int(d['name'][1:3])
 raw=(old/d['group']/d['name']).read_bytes()
 assert sha(raw)==d['sha']
 d.update(name=f'E{num:02}-程序绘制-墨检标准样图{num:02}'+Path(d['name']).suffix,group=dirs[4],license='自建模拟样本',original=sha(raw))
 (root/dirs[4]/d['name']).write_bytes(raw)
 records.append(d)
d1=next(r for r in reg if r['name'].startswith('D01'))
shutil.copyfile(old/d1['group']/d1['name'],root/dirs[3]/d1['name'])
d1.update(group=dirs[3],license='自建模拟样本',original=d1['sha'])
x=fetch(7)
d2=dict(group=dirs[3],name='D02-实拍-木屋与旧自行车-Picsum76.jpg',source=x['source'],author=x['label'],vis=False,imp=False,producer='',pid='',sha=sha(x['raw']),original=sha(x['raw']),link=x['link'],license=x['license'],note='正常摄影样本')
(root/dirs[3]/d2['name']).write_bytes(x['raw'])
records.extend([d1,d2])
records.sort(key=lambda x:x['name'])
(root/'来源与答案.json').write_text(json.dumps(records,ensure_ascii=False,indent=1),'utf8')
for name in ['手机扫码.png','CDLA-Permissive-2.0.txt']:shutil.copyfile(old/name,root/name)
print('READY',len(records))

