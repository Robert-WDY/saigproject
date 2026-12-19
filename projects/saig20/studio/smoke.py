import json,os,requests,time,sys
from pathlib import Path
host='https://projects.wuduoyi.cn'
root=host+'/saig20/api/'
token=(Path(os.environ['LOCALAPPDATA'])/'SAIG20'/'店主码.txt').read_text().strip()
def post(endpoint,auth=token,**body):
 for trial in range(5):
  try:
   r=requests.post(root+endpoint,headers={'Origin':host,'Authorization':'Bearer '+auth},json=body,timeout=30)
   break
  except requests.RequestException:
   if endpoint=='create':raise
   time.sleep(2)
 if endpoint=='image':
  assert r.ok
  return r.content
 return r.status_code,r.json()
if __name__=='__main__':
 print(post('history','wrong'))
 data=post('history')
 print(data[0],len(data[1].get('items',[])))
 if not data[1].get('items'):
  print(post('create',brief='冬日早晨，米白粗布桌面，自然暖光，四十五度拍整碗，画面简洁，让鱼籽和豆角看得清楚。',ref='bowl'))
 for i in range(60):
  job=post('history')[1]['items'][0]
  if i%4==0:print(job['mode'],job['status'])
  if job['status'] in ('done','error'):break
  time.sleep(5)
 print(job['mode'],job['status'])
 if job['status']=='done':
  img=post('image',id=job['id'])
  Path('v2/.build/live.jpg').write_bytes(img)
  print(len(img))
