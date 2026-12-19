"""Create an offline, human-readable view of the saved test results."""
from collections import Counter
from html import escape as esc
from pathlib import Path
import json

folder=Path('delivery')
main=json.loads((folder/'results.json').read_text('utf8'))
more=json.loads((folder/'extra.json').read_text('utf8'))
retry=json.loads((folder/'recheck.json').read_text('utf8'))
offline=json.loads((folder/'offline.json').read_text('utf8'))
html = """<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>巴公房子 · 问答复核</title>
<style>body{max-width:920px;margin:40px auto;padding:0 20px;color:#392822;font:16px/1.7 system-ui;background:#fffcf6}
a,h2{color:#883421}details{padding:14px 0;border-bottom:1px solid #e3d6ca}summary{cursor:pointer;font-weight:600}
small{color:#715c50}p{margin:.6em 0}nav{display:flex;gap:16px;flex-wrap:wrap}a{font-size:14px}button{padding:7px 12px;border-radius:8px;background:#893728;color:white;border:none;cursor:pointer}</style>
<h1>巴公房子 · 问答复核</h1>
<p>2026 年 12 月 18 日。原包比赛接口结果只作历史记录，本轮独立测试只用本地规则。展开可查看回答原文、耗时和出处。自动检查话题命中、回答语言和来源绑定，主测题另查关键词。通过仅表示满足这些检查，仍需人工评估自然度、相关性和资料是否最新。</p>
<p>主测与补充题用于调试。另列新问法的首次运行结果，保留未通过记录。local 表示使用本地匹配，privacy 表示拦截，qwen3.8-flash 表示模型选择资料。</p>
<button onclick="document.querySelectorAll('details').forEach(d=>d.open=!d.open)">展开或收起全部</button>"""
for label,rows in [(name,json.loads((folder/file).read_text("utf8"))) for name,file in [("独立题首测","audit-first.json"),("独立题回归","audit.json"),("新留出首测","holdout-first.json"),("新留出回归","holdout.json")]]+[('原包主测',main[:20]),('补充',main[20:]),('新问法首测',more),('漏答接口复测',retry),('本地规则修订后断网复测',offline)]:
    html+=f'<h2>{label}　{sum(r["ok"] for r in rows)} / {len(rows)}</h2>'
    html+='<p>'+'　'.join(f'{k} × {v}' for k,v in Counter(r['engine'] for r in rows).items())+'</p>'
    for i,r in enumerate(rows,1):
        html+=f'<details><summary>{i:02d}　{"✓" if r["ok"] else "待复核"}　{esc(r["q"])}</summary>'
        html+=f'<small>{r["engine"]}　{r.get("seconds","—")} s　上轮 {" ".join(r.get("previous",[])) or "无"}　期望 {r["expected"]}　实际 {", ".join([p["id"] for p in r["parts"]])}</small>'
        for p in r['parts']:
            html+='<p>'+esc(p[r['lang']])+'</p><nav>'
            for z,e,url in p['refs']:
                if url.startswith('/'):url='../public'+url
                html+=f'<a href="{esc(url)}" target="_blank" rel="noreferrer">{esc(z)}</a>'
            html+='</nav>'
        html+='</details>'
(folder/'问答复核.html').write_text(html+'</html>','utf8')
