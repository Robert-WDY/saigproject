from build import build,ROOT,pdf
from check import verify
from html import escape as esc
from pathlib import Path
from base64 import b64encode
import webbrowser,sys
def shot(path,side=580,trim=False):
    with pdf.open(path) as d:
        p=d[0];area=p.trimbox if trim else p.rect
        scale=side/max(area.width,area.height)
        raw=p.get_pixmap(matrix=pdf.Matrix(scale,scale),clip=area).tobytes('png')
        return 'data:image/png;base64,'+b64encode(raw).decode()
def gallery(root,records,data):
    cards='';detail='';table='';checks=''
    for i,(row,result) in enumerate(zip(records,data)):
        code,name,w,h,b,mat,quality=row;mat=esc(mat);name=esc(name)
        outfile=root/'成品'/(code+'.pdf')
        img=shot(outfile,900)
        cards+=f'<button class="card" data-item="{i}"><img src="{shot(outfile,370,True)}"><b>{code}　{w:g} × {h:g}</b><small>{mat}</small></button>'
        detail+=f'<article id="p{i}"><img class="proof" src="{img}"><div><small>印前样张　/　{code}</small><h2>{name}</h2><p>成品　 {w:g} × {h:g} mm</p><p>含出血　 {w+2*b:g} × {h+2*b:g} mm</p><p>四边出血　 {b:g} mm</p><p>材质　 {mat}</p><p>画面　 {quality}</p><p>纸张含裁切线和工单信息，交付请保留原尺寸。</p><a href="成品/{code}.pdf">查看印刷 PDF ↗</a></div></article>'
        table+=f'<tr><td>{code}</td><td><a href="稿件/{name}">{name}</a></td><td>{w:g} × {h:g}</td><td>{b:g}</td><td>{mat}</td><td>{quality}</td></tr>'
        ww,hh=result['size_mm'];sheet=result['sheet_mm']
        checks+=f'<tr><td>{code}</td><td>{ww:g} × {hh:g}</td><td>{" / ".join("%g"%v for v in result["bleed_mm"])}</td><td>{sheet[0]:g} × {sheet[1]:g}</td><td>8</td><td><b>通过</b>　<a href="成品/{code}.pdf">{code}.pdf ↗</a></td></tr>'
    html="""<!doctype html><html lang="zh"><meta charset="utf-8"><title>江岸印务 · 本机出稿</title>
<style>
*{box-sizing:border-box}body{background:#f4f3eb;color:#143534;font:16px/1.55 "Microsoft YaHei";margin:0}header{background:#143534;color:white;padding:19px 5%;display:flex;align-items:center}header b{font-size:21px;margin-right:auto}small{display:block;font-size:13px;color:#55686a}main{max-width:1320px;margin:auto;padding:26px 24px}h1,h2{font-size:34px;margin:0 0 16px;letter-spacing:1px}h2{margin:16px 0}p{color:#536166}button{border:none;background:none;color:inherit;font:inherit;cursor:pointer}nav button{padding:9px 22px;border-radius:4px}nav .on{background:#dbf18a;color:#143534}.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:18px}.card{background:#fff;padding:14px;text-align:left;border-radius:6px}.card:hover{outline:2px solid #16594d}.card img{width:100%;height:205px;object-fit:contain;background:#e7ecea;display:block;margin-bottom:12px}table{background:white;border-collapse:collapse;text-align:left;width:100%}td,th{padding:13px 16px;border-bottom:1px solid #e5e6de}th{background:#c9ded5}a{color:#126d59}article{display:grid;grid-template-columns:55% 1fr;align-items:center;gap:36px}article div{padding:30px;background:white}article a{background:#143534;padding:12px 18px;color:white;display:inline-block;text-decoration:none}article p{border-bottom:1px solid #ddd;padding-bottom:10px}.proof{width:100%;height:655px;object-fit:contain;background:#dde3de;padding:18px}section,article{display:none}.show{display:block}article.show{display:grid}
</style>
<header><b>江岸印务　/　PRINT ROOM</b><nav><button>成品</button><button>尺寸表</button><button>单张打样</button><button>预检</button></nav></header><main>"""
    html+=f'<section><h1>本次出稿　{len(records):02} 款</h1><div class="grid">{cards}</div></section><section><h1>输入清单　/　mm</h1><p>将设计稿放入「稿件」目录，更新 <a href="尺寸表.csv">尺寸表.csv</a>，再双击「一键出稿.cmd」。</p><table><tr><th>编号</th><th>源文件</th><th>成品</th><th>每边出血</th><th>材质</th><th>类型</th></tr>{table}</table></section><section><h1>裁切线与工单标注</h1>{detail}</section><section><h1>实测报告　/　mm</h1><p>读取成品 PDF 的裁切框和出血框，检测八条裁切线、编号及材质。<a href="预检.json">查看记录</a></p><table><tr><th>编号</th><th>成品</th><th>左 / 上 / 右 / 下</th><th>整页</th><th>裁切线</th><th>状态与文件</th></tr>{checks}</table></section>'
    html+="""
<script>const el=s=>document.querySelectorAll(s);let current=0;function show(i){for(let kind of ["section","nav button","article"])el(kind).forEach((e,j)=>e.classList.toggle(kind=="nav button"?"on":"show",j==(kind=="article"?current:i)))}
el("nav button").forEach((e,i)=>e.onclick=()=>show(i));el(".card").forEach((e,i)=>e.onclick=()=>{current=i;show(2)});show(0)</script></main></html>"""
    (root/'index.html').write_text(html,'utf8')
if __name__=='__main__':
    rows=build();data=verify(ROOT)
    gallery(ROOT,rows,data)
    if '--no-browser' not in sys.argv:webbrowser.open((ROOT/'index.html').as_uri())
