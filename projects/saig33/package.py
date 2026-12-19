from pathlib import Path
import hashlib,json,zipfile,re,tempfile,sys,subprocess
root=Path(__file__).resolve().parent
target=root.parent/'SAIG-33-Mark印时间胶囊-全模型版.zip'
read=lambda f:(root/f).read_text(encoding='utf8')
sha=hashlib.sha256((root/'index.html').read_bytes()).hexdigest()
reports=['实测.json','服务复测.json','现场复测.json','全链路实测.json','提示实测.json','长文模型实测.json','模型测速后.json','优化首轮测速.json','长文首轮.json','长文第二轮.json','提示第二轮.json','优化第二轮测速.json']
for name in reports:
    doc=json.loads(read(name))
    assert sha==doc.get('文件SHA256',doc.get('SHA256')),name
    for f,h in doc.get('后端',{}).items():
        assert hashlib.sha256((root/'cloud'/f).read_bytes()).hexdigest()==h
screens=sorted((root/'截图').glob('*.png'))
assert len(screens)==5
sources=['src/shell.html']+['src/'+x for x in re.findall(r"\('[A-Z]+','([a-z.-]+)'\)",read('build.py'))]
assert len(sources)>12
with zipfile.ZipFile(target,'w',compression=zipfile.ZIP_DEFLATED) as bundle:
    for name in ['index.html','一页说明.html','现场使用与复核.md','build.py','package.py','model_check.py','model_bench.py','model_live.py','model_hint.py','model_long.py','模型测速前.json','sample.jpg','纪念图示例.png','cloud/check.py','cloud/field.conf','cloud/saig33.caddy','field_check.py','现场短链.png','cloud/server.py','cloud/illustrate.py','cloud/quick.py','手机扫码.png',*reports,*sources,*screens]:
        path=root/name
        bundle.write(path,path.relative_to(root).as_posix())
with zipfile.ZipFile(target) as bundle,tempfile.TemporaryDirectory() as tmp:
    assert bundle.testzip() is None
    bundle.extractall(tmp)
    subprocess.run([sys.executable,'build.py'],cwd=tmp,check=True)
    assert hashlib.sha256((Path(tmp)/'index.html').read_bytes()).hexdigest()==sha
    assert all((Path(tmp)/link).exists() for link in re.findall(r'href="([^"]+)"',read('一页说明.html')) if not link.startswith('https://'))
    print(len(bundle.namelist()),target.name,target.stat().st_size,sha)

