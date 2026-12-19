"""按编号从分包解压至临时目录后复跑，保留原包。需 Windows 和各分包的开发测试依赖。"""
from pathlib import Path
import hashlib, io, json, os, re, subprocess, sys, tempfile, zipfile
from PIL import Image
root=Path(__file__).resolve().parent
tests={23:['verify.py'],24:['复测.py','操作复测.py'],25:['tests/check.py'],26:['复测.py'],27:['tests/decimal_check.py','tests/audit.py'],28:['tests/independent.py'],29:['check.py'],30:['-m unittest test_market'],31:['复测.py'],32:['offline_check.py'],33:['复测.py'],34:['verify.py']}
names=['江岸老街故事讲解','文化活动策划和报名','AIGC 标识与来源登记','活动布置方案','物料报价核算','施工进度和验收打卡','印刷文件生成','市集开店','企业 AI 转型诊断','巴公房子住客助手','十年时间胶囊','咖啡厅排班']
entries={25:'启动.cmd',27:'核价台.html',29:'一键出稿.cmd',30:'启动.cmd',32:'启动住客助手.cmd',34:'start.cmd'}
def src(i):return root.parent/'SAIG-23-听见江岸.zip' if i==23 else root/('24/现场版' if i==24 else str(i))/'交付.zip'
def hashfile(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def verify(i):
 f=src(i)
 result=dict(name=names[i-23],file=Path(os.path.relpath(f,root)).as_posix(),entry=entries.get(i,'index.html'),sha256=hashfile(f),tests=[])
 with zipfile.ZipFile(f) as z,tempfile.TemporaryDirectory() as folder:
  assert not z.testzip()
  shots=set()
  for n in z.namelist():
   assert not Path(n).drive and not Path(n).is_absolute() and '..' not in Path(n).parts
   assert not n.endswith(('.env','.key','.sqlite','.db','.pem'))
   if n.endswith(('.py','.html','.json','.js','.ps1','.md','.txt','.cmd','.csv')):
    assert not re.search(rb'(?i)(sk-[a-z0-9_-]{18,}|Bearer\s+[a-z0-9_.-]{22,}|SAIG-2026-API-Keys|wxid_[a-z0-9_-]{5,})',z.read(n)),n
   if re.match(r'^(截图/|screens/|delivery/\d\d-).*\.png$',n):
    data=z.read(n);Image.open(io.BytesIO(data)).verify();shots.add(hashlib.sha256(data).digest())
  result['screens']=len(shots)
  assert len(shots)==5 and result['entry'] in z.namelist()
  result['guide']=next(n for n in z.namelist() if '一页说明' in n)
  if i==29:assert sum(n.startswith('成品/') and n.endswith('.pdf') for n in z.namelist())==10
  if i==31:assert len({z.read(n) for n in z.namelist() if n.startswith('样例报告')})==3
  if i==26:assert len([n for n in z.namelist() if n.endswith('-提案.html')])==2
  z.extractall(folder)
  for script in tests[i]:
   p=subprocess.run([sys.executable,'-B',*script.split()],cwd=folder,encoding='utf8',errors='replace',stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=150,env={**os.environ,'PYTHONUTF8':'1','PYTHONIOENCODING':'utf8'})
   assert p.returncode==0,(script,p.stdout[-1000:])
   if script=='复测.py' and i!=26:
    r=json.loads((Path(folder)/'实测.json').read_text('utf8'))
    assert r['总数']==r['通过'] and r['文件哈希']==hashlib.sha256(z.read('index.html')).hexdigest(),p.stdout
   print(i,script,p.stdout.strip()[-175:],flush=True)
   result['tests'].append({'run':script,'result':p.stdout.strip()[-1000:]})
 return result
if __name__=='__main__':
 log=root/'23-34复测.json'
 report=json.loads(log.read_text('utf8')) if log.exists() else {}
 for i in (map(int,sys.argv[1:]) if sys.argv[1:] else tests):
  try:report[str(i)]=verify(i)
  except Exception as e:report[str(i)]={'error':str(e)};print(i,'FAIL',str(e)[-950:],flush=True)
  log.write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf8')
 assert all('error' not in r for r in report.values())



