"""Build a local, self-contained, read-only inspector using redacted diagnostics."""
import json,sys,html
from pathlib import Path
def make(summary,traffic):
    s=summary
    labels={'session':'创建匿名会话','reply':'追问','drafts':'整理信稿','picture':'生成配图','store':'托管加密包','read':'读取加密包','remove':'撤销托管'}
    rows=[]
    for path,code,ms,action in traffic:
        if path not in {'session','letter','picture','store','read','remove'}:continue
        if action not in ('','drafts','reply'):continue
        mark='已撤销' if path=='read' and code==404 else '完成' if code==200 else '请核对'
        rows.append(f'<tr><td>{len(rows)+1:02}</td><td>{labels.get(action or path,"模型调用")}</td><td><code>POST　/api/{path}</code></td><td><em>{int(code)}</em>　{mark}</td><td>{int(ms):,} ms</td></tr>')
    stat=''
    for title,n,limit,unit in [('文本请求',s['llm'],2500,'次'),('图像请求',s['img'],160,'张'),('密文存储',s['size']/1048576,2048,'MiB')]:
        stat+=f'<div class="unit"><small>{title}</small><h2>{n:,.2f}</h2><span>上限 {limit:,} {unit}</span><progress value="{n}" max="{limit}"></progress></div>'.replace('.00</h2>','</h2>')
    doc="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mark 印 · 后台巡检</title>
<style>
*{box-sizing:border-box}body{max-width:1230px;margin:auto;padding:28px 46px;background:#f6f4ef;color:#24241f;font:17px/1.55 "Microsoft YaHei",sans-serif}
header,nav,.flex{display:flex;justify-content:space-between;align-items:center;gap:16px}header{border-bottom:1px solid #c9c6bc;padding-bottom:18px}
b{font:700 26px Georgia,serif}b:before{content:"印";font:bold 21px serif;background:#96382a;color:white;padding:4px 6px;margin-right:14px;border-radius:4px}
small,span{color:#68675f;font-size:16px}button{border:0;color:#53534b;background:none;padding:9px 20px;font:inherit;cursor:pointer;border-radius:6px}button.on{background:#252a27;color:white}
h1{font:600 34px "SimSun";margin:24px 0 15px}h2{font:normal 46px Georgia;margin:15px 0 0}em{font-style:normal;color:#176149;font-weight:bold}
.unit,.panel{background:#fffefa;border:1px solid #dedbd0;border-radius:10px;padding:21px 26px;flex:1}.unit{border-top:3px solid #742e24}.panel{margin-top:21px}.panel div{padding:9px 0}
progress{display:block;margin-top:19px;width:100%;height:8px;accent-color:#8b3727}table{border-collapse:collapse;width:100%;background:#fffefa;font-size:16px}th,td{text-align:left;padding:6px 18px;border-bottom:1px solid #e4e0d6}th{background:#e7e4db}td:last-child,th:last-child{text-align:right}code{font-size:16px}footer{margin-top:14px;color:#736e63;font-size:14px}@media(max-width:800px){body{padding:15px}header,.flex{flex-wrap:wrap}.unit{min-width:160px}section{overflow:auto}}
</style>
<header><b>Mark 印　/　后台巡检</b><nav><button id="status" class="on">服务概览</button><button id="calls">演示请求</button></nav><span>只读快照 · 北京时间</span></header>
<section id="home"><div class="flex"><h1>模型与存储</h1><span>采集于　@TIME</span></div>
<div class="flex">@STATS</div><div class="panel"><div class="flex"><strong>Python 接口服务</strong><em>@OK</em></div>
<div class="flex"><strong>模型网关凭据</strong><em>@AI</em></div><div class="flex"><strong>SQLite · cards</strong><span>共 @COUNT 份密文　/　写入时清理超过 30 天的记录</span></div></div>
<footer>模型计数按北京时间自然日汇总，存储为现有密文大小之和。只读取汇总值，不展示个人信息。</footer></section>
<section id="trace" hidden><div class="flex"><h1>本次演示的请求</h1><span>浏览器实录　/　虚构测试信</span></div>
<table><thead><tr><th>顺序</th><th>操作</th><th>接口</th><th>响应</th><th>首字节</th></tr></thead><tbody>@ROWS</tbody></table>
<footer>只保留接口名、操作类型、响应状态和耗时。删除后再次读取返回 404，符合预期。</footer></section>
<script>for(let b of document.querySelectorAll('button'))b.onclick=()=>{let active=b.id==='status';document.getElementById('home').hidden=!active;document.getElementById('trace').hidden=active;for(let a of document.querySelectorAll('button'))a.classList.toggle('on',a===b)}</script></html>"""
    return doc.replace('@STATS',stat).replace('@OK','健康检查通过' if s['online'] else '请求异常').replace('@AI','已配置' if s['configured'] else '未配置').replace('@COUNT',str(int(s['cards']))).replace('@TIME',html.escape(s['time'])).replace('@ROWS',''.join(rows))
if __name__=='__main__':
    read=lambda name:json.loads(Path(name).read_text(encoding='utf-8-sig'))
    Path(sys.argv[3]).write_text(make(read(sys.argv[1]),read(sys.argv[2])),encoding='utf8')
