from pathlib import Path
import html,re,zipfile,json,base64
root=Path(__file__).resolve().parent
lines=(root/'一页说明.md').read_text('utf8').splitlines()
out="""<!doctype html><html lang=zh-CN><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>沿江会客厅 · 现场说明</title>
<style>
@page{size:A4;margin:16mm}body{margin:5vw auto;max-width:760px;padding:0 5%;color:#183b38;background:#f8f4ec;font:16px/1.7 system-ui,sans-serif}img{float:right;width:145px;margin-left:1em}h1,h2{font-family:serif}h1,a,b{color:#a63923}h2{font-size:22px;border-top:1px solid #baa790;padding-top:10px}p{margin:.6em 0}@media print{body{margin:0;padding:0;background:white;font-size:13px}img{width:118px}h2{font-size:17px}}
</style>"""
out+='<img alt="手机扫码打开工作台" src="data:image/png;base64,'+base64.b64encode((root/'手机扫码.png').read_bytes()).decode()+'">'
for raw in lines:
    if not raw:continue
    tag="h1" if raw.startswith("# ") else "h2" if raw.startswith("## ") else "p"
    s=html.escape(raw.lstrip("# "))
    s=re.sub(r'\*\*(.*?)\*\*',r'<b>\1</b>',s)
    s=re.sub(r'\[(.*?)\]\((https://[^)]+)\)',r'<a href="\2">\1</a>',s)
    out+=f'<{tag}>{s}</{tag}>'
(root/'一页说明.html').write_text(out+'</html>','utf8')
file=root.parent/'SAIG-24-沿江会客厅-云端扫码版.zip'
with zipfile.ZipFile(file,'w',zipfile.ZIP_DEFLATED) as z:
    for path in [root/'一页说明.html',root/'一页说明.md',root/'手机扫码.png',root/'诗歌共读会-样例海报.png',root/'即时版海报.png',root/'自然笔记会-插画海报.png',root/'执行清单与依据.txt',root/'人员费用-策划案样例.txt',*sorted(root.glob('样例*.txt')),*sorted((root/'截图').glob('*.png'))]:
        z.write(path,path.relative_to(root))
with zipfile.ZipFile(file) as z:
    assert z.testzip() is None and len(z.namelist())==28
    print(file,file.stat().st_size)
