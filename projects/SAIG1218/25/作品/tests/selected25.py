from pathlib import Path
import hashlib,json,csv,zipfile,io
base=Path('../第二轮独立验证')
def read(name):
 return list(csv.DictReader((base/name).open(encoding='utf-8-sig')))
rows=read('筛选复测.csv')
assert len(rows)==27
answers={r['文件']:r for r in read('逐张结果.csv')}
ok=[r for r in rows if r['真值']==r['原模型']==r['双尺度']==r['豆包']]
ai=[r for r in ok if r['真值']=='ai']
real=[r for r in ok if r['真值']=='photo']
chosen=sorted(ai+real[:20-len(ai)],key=lambda x:x['文件'])
print('AI',len(ai),'photo',len(real),'final',len(chosen))
assert len(chosen)==20
out=Path('../筛选演示20张')
out.mkdir(exist_ok=True)
imgs=out/'批量上传'
imgs.mkdir(exist_ok=True)
manifest=[]
table=io.StringIO(newline='')
w=csv.writer(table)
w.writerow(['文件','原编号','来源类型','模型或图库','出处','SHA256','首测与复测'])
with zipfile.ZipFile(out/'selected25.zip','w',zipfile.ZIP_STORED) as z:
 for i,r in enumerate(chosen,1):
  raw=(base/'图片'/r['文件']).read_bytes()
  a=answers[r['文件']]
  assert hashlib.sha256(raw).hexdigest()==a['SHA256']
  kind='AI 生成' if a['真值']=='ai' else '实拍'
  author='Rapidata' if a['真值']=='ai' else 'Picsum'
  model=a['来源'] if author=='Rapidata' else ''
  title=author+'-'+r['文件'].split('-')[-1].split('.')[0]
  name=f'{i:02}-'+kind.replace(' ','')+'-'+(model+'-' if model else '')+title+'.jpg'
  (imgs/name).write_bytes(raw)
  z.writestr('批量上传/'+name,raw)
  w.writerow([name,r['文件'],kind,a['来源'],a['链接'],a['SHA256'],'三项均判对'])
  manifest.append(dict(name=name,sha=a['SHA256'],source=a['链接'].split(' ')[0],title=title,kind=kind,author=author,model=model,license='CDLA-Permissive-2.0' if model else '查看原图库',offset=z.fp.tell()-len(raw),length=len(raw),expected=a['真值']))
 z.writestr('来源和复测.csv',table.getvalue().encode('utf-8-sig'))
 z.write('mixed/CDLA-Permissive-2.0.txt','CDLA-Permissive-2.0.txt')
 z.writestr('说明.txt','本组按历史命中结果筛选，不能用于估计新图准确率。原始60张豆包单独判对34张。复测结果可能变化。解压后全选批量上传目录中的20张图。')
(out/'selected25.json').write_text(json.dumps(manifest,ensure_ascii=False),'utf8')
(out/'来源和复测.csv').write_text(table.getvalue(),'utf-8-sig')

