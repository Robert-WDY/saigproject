from smoke import post
from pathlib import Path
import time,json,sys,io
from PIL import Image
for k,brief,ref,style in [('poster','做一张竖版复古版画海报。标题写「趁热拌」，红色与米白色，筷子从右上角挑起鱼籽炸酱面，画面有武汉早晨的烟火气。','lift',2),('menu','生成一张米白底青花蓝的过早菜单，配一碗水彩鱼籽面。面食有鱼籽炸酱面18元一碗、牛肉炸酱面20元一碗；小吃有财鱼烧梅12元一份，豆浆3元一杯。','bowl',1)]:
 if k not in sys.argv:continue
 for attempt in range(5):
  done=next((x for x in post('history')[1]['items'] if x.get('kind')==k and x['brief']==brief and x['status']!='error'),None)
  if done:
   r=202,done
   break
  try:
   r=post('create',brief=brief,ref=ref,style=style,kind=k)
   break
  except Exception:time.sleep(2)
 print(k,r[0])
 if r[0]!=202:break
 for _ in range(85):
  time.sleep(4)
  j=next(i for i in post('history')[1]['items'] if i['id']==r[1]['id'])
  if j['status'] in ('done','error'):break
 print(j)
 Path('.build/'+k+'.json').write_text(json.dumps(j,ensure_ascii=False),'utf8')
 if j['status']=='done':
  data=post('image',id=j['id'])
  print(Image.open(io.BytesIO(data)).size)
  Path('.build/'+k+'.img').write_bytes(data)

