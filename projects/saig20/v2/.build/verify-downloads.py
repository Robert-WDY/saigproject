import subprocess, hashlib, time,json,concurrent.futures
from pathlib import Path
base='https://projects.wuduoyi.cn/saig20/'
tmp=Path('.build')
items=json.loads((tmp/'deploy20/downloads.json').read_text(encoding='utf8'))
items['saig20.zip']=None
def check(k):
 src=Path('交付包')/items[k] if items[k] else Path('SAIG-20-陶仙居.zip')
 expected=src.stat().st_size
 for i in range(4):
  start=expected-256 if k=='saig20.zip' else 0
  p=subprocess.run(['curl.exe','-sSf','--max-time','20','--connect-timeout','9','--range',str(start)+'-'+str(start+255),'-D','-',base+k],capture_output=True)
  if p.returncode==0 and ('/'+str(expected)).encode() in p.stdout and p.stdout.endswith(src.read_bytes()[start:start+256]):return [k,expected,'matched']
  time.sleep(.7)
 raise ValueError((k,p.returncode,p.stderr[:100],p.stdout[:250]))
with concurrent.futures.ThreadPoolExecutor(3) as ex:
 result=list(ex.map(check,items))
print(result)
(tmp/'public-tests.json').write_text(json.dumps(result))

