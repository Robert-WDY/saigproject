from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
root=Path(__file__).resolve().parent
out=root/'交付'
files={f.relative_to(out).as_posix():f for f in out.rglob('*') if f.is_file() and f.suffix in ('.txt','.pdf','.png')}
assert len(files)==19 and '问策使用说明.pdf' in files and '自查/验收审计.pdf' in files
assert len([n for n in files if n.startswith('截图/')])==5
assert len([n for n in files if n.startswith('样例报告/')])==3
files['自查/逐项溯源验收.html']=root/'验收'/'逐项溯源验收.html'
files['自查/预算访谈.json']=root/'验收'/'预算访谈.json'
files['自查/手机预算对话.png']=root/'验收'/'advisor-chat.png'
files['自查/手机预算报告.png']=root/'验收'/'advisor-report.png'
files['自查/前版三版对话复核.json']=root/'验收'/'三版对话复核.json'
files['自查/逐项复核数据.json']=root/'验收'/'results.json'
for name in ['app.js','open.js','advisor.js','engine.js','cases.js','dialog.js','brief.js','report.js','research.js','web-samples.js','provenance.js','evidence.js','records.js','pdf.js','style.css','theme.js','theme.css','layers.svg','qr.png','help.html','guide.html','index.html']:
    files['离线备用/'+name]=root/'www'/name
path=root.parent/'SAIG-31-问策-企业AI转型快速诊断.zip'
with ZipFile(path,'w',ZIP_DEFLATED) as zipfile:
    for name,f in sorted(files.items()):
        zipfile.write(f,name)
with ZipFile(path) as zipfile:
    assert not zipfile.testzip() and len(zipfile.namelist())==47
print(path,path.stat().st_size)
