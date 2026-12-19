from pathlib import Path
import zipfile,json,sys,shutil,hashlib
base=Path(__file__).resolve().parent
for i in sys.argv[1:]:
 d=base/i
 r=json.loads((d/'实测.json').read_text('utf8'))
 assert r['通过']==r['总数'] and r['总数']>13 and r['文件哈希']==hashlib.sha256((d/'index.html').read_bytes()).hexdigest()
 assert len(list((d/'截图').glob('*.png')))==5
 assert (d/'一页说明.html').exists() and (d/'审计.md').exists()
 shutil.copy(base/'verify.py',d/'复测.py')
 files=['index.html','一页说明.html','复测.py','审计.md','实测.json','评测.js','评测补充.js','交叉审计.md','演示.js','补测.json','补测.py','部署说明.md','样例报告1.txt','样例报告2.txt','样例报告3.txt']
 with zipfile.ZipFile(d/'交付.zip','w',zipfile.ZIP_DEFLATED) as z:
  for p in [d/f for f in files]+list((d/'截图').glob('*.png')):
   if p.is_file():z.write(p,p.relative_to(d))
 print(i,r['通过'])
