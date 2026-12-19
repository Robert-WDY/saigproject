"""Replay fictional API results, verify each rendered link and independently recalculate costs."""
import sys, math, hashlib, json, html, re, os, asyncio, urllib.request, urllib.parse
from pathlib import Path
from datetime import datetime
import pymupdf
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
os.chdir(root)
sys.path.insert(0,str(root.parent))

out=root/'验收'
out.mkdir(exist_ok=True)
base='https://projects.wuduoyi.cn/saig31/' if '--live' in sys.argv else (root/'www/index.html').as_uri()
cases=[]
def request(i,v,t):cases.append((i,v,t))
request(1,[1,1,2,2,3,0],['我们有新人培训计划。','现在最头疼的是采购订单和入库单分批到货。','编号不统一'])
request(2,[3,0,1,1,0,2],['顾客经常问包间座位够吗，还要确认当晚空位。'])
request(3,[2,3,0,1,0,0],['报价后客户跟进时间没说清楚，交接时不知道找谁。'])
request(4,[0,4,2,1,1,1],['门店周报的明细经常重复，统计时怎么去重？'])
request(5,[2,2,0,0,0,1],['新人常把没校对的版本交给客户。'])
def sha(data):return hashlib.sha256(data).hexdigest()
def load(p):return json.loads(Path(p).read_text(encoding='utf8'))
def cost(d,r):
 _,i,j,v,m,n,b=d
 prep=[[4,2,1,5][m],2*n if n!=4 else 0,[3,1,3][b],[0,1,2,1][v]]
 assert [a[1] for a in r['setup']]==prep
 tasks=[[1,2,1],[2,2,2],[1,2,2],[1,3,1],[2,2,1]]
 rates=round(23589/21.75)
 low=high=0
 sums=[]
 for idx,s in enumerate([[0,0,4],[1,0,4],[2,0,4],[3,3,4],[4,1,0]][j]):
  p=r['plans'][idx]
  days=sum(tasks[s])+(0 if idx else sum(prep))
  ceil=math.ceil(days*1.25)
  assert p['parts']==tasks[s] and (p['days'],p['high'],p['daily'])==(days,ceil,rates)
  low+=days;high+=ceil
  sums.append([days*rates,ceil*rates])
 assert r['total']==dict(days=low,high=high,daily=rates)
 return sums+[[low*rates,high*rates]]
from trace_source_check import check,compact
rows=[];sections=[]
with sync_playwright() as pw:
 browser=pw.chromium.launch()
 page=browser.new_page(accept_downloads=True)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 for idx in range(8):
  if idx<3:
   page.goto(base+'?sample='+str(idx+1))
   page.wait_for_selector('.online.focus')
  else:
   i,v,t=cases[idx-3]
   api=load('验收/联网响应.json')[i-1]
   if i==1:assert [p['fact'] for p in api['plans']]==['T2','T3','Q2'] and 'T1' not in api['used']
   if i==4:assert '订单' not in api['step']
   page.evaluate("""([i,v,t,api])=>{
    reset();turns=t.map(q=>({q,label:'虚构访谈',answer:'验收复放'}));
    const e=snapshot([['采购分批入库','餐厅预订','销售交接','门店周报','交稿带教'][i-1],...v]);
    e.id=e.body.id='QA-0'+i;e.created=e.body.created=api.at;
    withResearch(e.body,api);showReport(e.body.d,-1,e)
   }""",[i,v,t,api])
  e=page.evaluate('current')
  d=e['body']['d'];r=e['body']['r']
  amounts=cost(d,r)
  page.click('[data-act=trace]')
  refs=page.locator('.references a').evaluate_all('l=>l.map(a=>a.href)')
  assert len(refs)==4 and len(set(refs[:3]))>=2 and refs[-1].endswith('#page=13')
  with page.expect_download() as event:page.click('[data-act=ledger]')
  ledger=event.value.path().read_text(encoding='utf8')
  assert '<script' not in ledger and e['id'] in ledger
  linked=page.evaluate("""s=>Array.from(new DOMParser().parseFromString(s,'text/html').links,a=>a.href)""",ledger)
  assert linked==refs,(linked,refs)
  with page.expect_download() as event:page.click('[data-act=pdf]')
  with pymupdf.open(event.value.path()) as pdf:
   assert len(pdf)==5 and [x['uri'] for x in pdf[4].get_links()]==refs
   assert max(x['from'].y1 for x in pdf[4].get_links())<pdf[4].rect.height-25
  page.set_viewport_size(dict(width=320,height=820))
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.set_viewport_size(dict(width=1366,height=900))
  checks=[]
  for k,p in enumerate(r['plans']):
   doc=r['web']['sources'][p['ref']]
   fact=page.evaluate('k=>factText(current.body,k)',p['fact'])
   assert fact and refs[k]==doc['url']
   for txt in [doc['hash'],fact,p['quote'],p['flow'],p['test'],p['why'],p['owner'],doc['query'],p['input']]:
    assert txt in html.unescape(ledger),txt
   checks.append(dict(**doc,quote=p['quote'],claim=p['title'],fact=p['fact'],raw=fact,method=p['flow'],why=p['why'],passage=p.get('passage')))
  for pair in amounts:
   for n in pair:assert f'{n:,}' in ledger
  rows.append(dict(name=d[0],id=e['id'],d=d,amounts=amounts,at=r['web']['at'],checks=checks,pdf_and_html_links=refs))
  sections.append(ledger.split('<main>')[1].split('</main>')[0])
  print(e['id'],d[0],amounts,flush=True)
 assert not errors,errors
 browser.close()
count=asyncio.run(check(rows))
link=rows[0]['pdf_and_html_links'][-1]
price=urllib.request.urlopen(link.split('#')[0],timeout=25).read()
with pymupdf.open(stream=price,filetype='pdf') as pdf:
 text=compact(pdf[12].get_text()).replace(',','')
 assert '23589' in text[text.index('武汉'):text.index('武汉')+80] and '21.75' in pdf[13].get_text()
when=datetime.now().astimezone().isoformat(timespec='seconds')
info=dict(checked=when,base=base,rate_url=link,rate_pdf_sha256=sha(price),reports=rows)
(out/'results.json').write_text(json.dumps(info,ensure_ascii=False,indent=2),encoding='utf8')
print('unique',count,'hash',sum(x['same_hash'] for r in rows for x in r['checks']),'matched',sum(x['quote_verified'] for r in rows for x in r['checks']),sha(price))
assert all(x['quote_verified'] for row in rows for x in row['checks'])

assert all(x['same_hash'] for row in rows for x in row['checks'])
assert sha(price)=='d60b11171bc5366adadd61b169a1a3720c1796f53e58099c9a1b406554f5ea93'
reviews=load('验收/复核意见.json')
review='<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>问策 · 逐项溯源验收</title>'+ledger[ledger.index('<style>'):ledger.index('</style>')]+"""
summary{cursor:pointer;line-height:1.6;font-size:18px;font-weight:650;padding:16px 0}
details{border-bottom:1px solid #999}section{margin:18px 0 40px}ol{padding-left:22px}li{margin:9px 0}
header{background:#171717;color:white;padding:20px 24px}header p{color:#ddd}h1{font-size:25px}h2{font-size:21px}
aside{background:#f5f5f5;padding:15px}td,th{text-align:left;padding:.35em;border-bottom:1px solid #ddd}
table{width:100%;border-collapse:collapse;font-size:14px}small{display:block}
</style><main><header>问策　/　第 31 题<h1>逐项溯源验收</h1>
<p>8 份虚构访谈报告　·　24 条建议　·　32 组预算区间</p></header>"""
review+=f'<p>核对时间　{when}　<a href="{base}">打开问策</a></p><p>已重新读取 {count} 份不同来源。24 处摘录在对应原文中均可找到，提取正文的 SHA-256 均相符。8 份网页、下载清单、PDF 第 5 页的 32 个链接逐项一致。每份 3 个试点及总额已另用 Python 复算。</p>'
review+='<p>前 3 份为站内样例快照，后 5 份为验收期间服务器对虚构输入的检索响应，在公开页面复放后下载核对。复放编号 QA 仅供定位。另做了在线点选与对话流程测试。以下复核意见为技术自查，未获企业或评委签字。</p>'
review+='<aside><b>怎样看证据</b><p>Q 是条件，T 是对话轮次，W 是当次在线原文。外部资料通常只支持一个操作。各项复核意见单独说明边界，推导和示例不能替代企业记录。报价、实际效果和实施可行性仍需验证。</p>'
review+=f'<a href="{link}">R6 费率原表</a>　PDF 第 13 页武汉行，下一页列折算天数。<small>原文件 SHA-256　{sha(price)}</small></aside>'
review+='<h2>验收中发现的问题</h2><p>修复了跨主题错引、周报内容错位、问答变成检查单和未提供订单却使用订单号的问题。采购案例第 1 轮为新人培训，已排除，分别引用第 2 轮采购和第 3 轮编号问题。增加转人工、知识检索等针对性检索。</p><p>调试期间周报、餐厅各出现过一次校验拒绝，重试后获得可复查的报告。下列记录只统计成功生成的选定快照，不能据此推算服务成功率。历史报告保留当时版本，来源后续可能变化。</p>'
review+='<h2>展开核对每个试点</h2>'
for row,body,notes in zip(rows,sections,reviews,strict=True):
 assert len(notes)==3
 a,b=row['amounts'][-1]
 review+=f'<details><summary>{html.escape(row["name"])}　·　三项合计 ¥{a:,}–{b:,}</summary><section><aside><b>本次复核意见</b><ol>'
 for x,note in zip(row['checks'],notes):
  review+=f'<li><b>{x["claim"]}</b>　{x["fact"]} + W{row["pdf_and_html_links"].index(x["url"])+1}<br>{html.escape(note)}</li>'
 review+='</ol></aside>'+body+'</section></details>'
review+='</main>'
(out/'逐项溯源验收.html').write_text('<!doctype html><html lang="zh-CN">'+review+'</html>',encoding='utf8')
