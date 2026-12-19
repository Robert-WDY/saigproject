"""Produce a self-contained HTML planning review. All screenshots use the synthetic order tests."""
from pathlib import Path
import sys,base64,html,re,json
from decimal import Decimal
from urllib.parse import unquote
ROOT=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(ROOT),str(ROOT/"tmp/doc-tools")]
from markdown_it import MarkdownIt
from studio import bill,changes,revise,budget_options,make_project,ROOT_CASES,fmt
DOC=ROOT/"docs"
OUT=ROOT/"产品规划与市场调研.html"
MD=MarkdownIt("commonmark",{"html":False}).enable("table")
ESC=html.escape
def embed(name,alt):
    raw=(ROOT/"evidence"/(name+".png")).read_bytes()
    return f'<img loading="lazy" alt="{ESC(alt)}" src="data:image/png;base64,{base64.b64encode(raw).decode()}">'
def render(name,prefix):
    txt=(DOC/name).read_text("utf-8")
    body=MD.render(txt)
    def address(m):
        href=unquote(m[1])
        if href.startswith("https://") or href.startswith("http://"):
            return 'target="_blank" rel="noreferrer noopener" href="'+m[1]+'"'
        anchors={"市场调研-产品工作流.md":"research","实施与验证记录.md":"validation",
                 **{"题面/"+str(k)+".md":"case"+str(k) for k in range(26,30)}}
        assert href in anchors,href
        return 'href="#'+anchors[href]+'"'
    body=re.sub('href="([^"]+)"',address,body)
    body=body.replace("<h1>",'<h2 class="chapterTitle">').replace("</h1>","</h2>")
    body=body.replace("<table>",'<div class="overflow"><table>').replace("</table>","</table></div>")
    ids=iter(range(1,30))
    return re.sub("<h2>",lambda _:f'<h2 id="{prefix}{next(ids)}">',body)
def simulation():
    j=make_project(ROOT_CASES["market"])
    extra=revise(j,dict(j["info"],count=16))
    choices=budget_options(extra)
    scenarios=[("原单 12 摊",j,"运费含在本单内，核对全部 15 个点位。"),
               ("加到 16 摊",extra,"超过预算，先和客户谈可选条件。没有确认之前不发生产包。"),
               ("16 摊 · 自理运输",choices[0]["job"],"客户自行安排并负担车辆、运输与装卸。此数不能代表客户最终总支出。"),
               ("14 摊 · 包运输",choices[1]["job"],"运输仍在清单内。原 12 摊已全数制作时，增加 B13-P、B14-P 两张台卡。")]
    controls=[];content=[]
    for idx,(label,job,note) in enumerate(scenarios):
        b=bill(job);dx=changes(j,job)
        left=Decimal(b["left"])
        state="预算超出" if left<0 else "预算剩余"
        controls.append(f'<label><input type="radio" name="choice" value="{idx}"'+(" checked" if idx==1 else "")+f'><span>{label}</span></label>')
        content.append(f'''<div class="result r{idx}">
          <div class="amounts"><div><small>含税报价</small><b>¥ {fmt(b["gross"])}</b></div>
          <div class="{"over" if left<0 else ""}"><small>{state}</small><b>¥ {fmt(abs(left))}</b></div>
          <div><small>点位 / 新增台卡</small><b>{len(job["points"])} / {len(dx["prints"])}</b></div></div>
          <p>{note}</p></div>''')
    return '<div class="options">'+"".join(controls)+'</div>'+"".join(content)
def gallery():
    panels=[]
    steps=[("01-活动总览","活动总览","先看目标、预算和当前版本，往下直接查整单。"),
           ("10-一行联查","点一件物料","同一块台卡能追到位置、计价、稿件和现场依据。"),
           ("04-逐项核对回签单","核对回签","客户传回不同版本时，按物料编号核对。"),
           ("05-印刷画面","准备出稿","按同一版编号核对校样与生产尺寸。"),
           ("08-复核反向导视","发现装反","保留参考、照片和处理意见，退回整改后再验。"),
           ("12-实收差额","收货交接","一张稿可以印四百份，实收数量和安装点数分开计算。"),
           ("14-已有点位表","接手施工","只有点位表时按文字位置派工。整单临时调整班组时，沿用已有编号和有效的验收记录。")]
    for k,(img,label,text) in enumerate(steps):
        panels.append(f'<div class="frame r{k}">'+embed(img,label)+f'<p>{text}</p></div>')
    opts="".join(f'<label><input name="shot" type="radio" value="{k}"'+(" checked" if k==0 else "")+f'><span>{t[1]}</span></label>' for k,t in enumerate(steps))
    return '<section class="gallery"><div class="options">'+opts+'</div>'+"".join(panels)+'</section>'
def build():
    nav=(("top","先看结论"),("demo","订单改动"),("shots","一个网页"),("p1","业务流程"),("p2","市场证据"),("p3","用户输入"),("p4","优先级"),("p5","页面与关联"),("p6","实现与风险"),("p7","试点办法"),("research","同类产品"),("validation","实测边界"),("cases","四份题面"))
    links="".join(f'<a href="#{idx}">{title}</a>' for idx,title in nav)
    logo=(ROOT/"web/logo.svg").read_text("utf-8")
    style=(DOC/"阅读页.css").read_text("utf-8")
    cases=[]
    for i in range(26,30):
        raw=(DOC/f"题面/{i}.md").read_text("utf-8").strip().splitlines()
        cases.append(f'<section id="case{i}"><h3>{ESC(raw[1])}</h3><pre class="case">'+ESC("\n".join([raw[0],*raw[2:]]))+'</pre></section>')
    html_doc=f'''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta name="referrer" content="no-referrer"><title>场记 · T05 产品规划、市场证据和试用边界</title>
 <style>{style}</style></head><body id="top">
 <header><div class="brand">{logo}<b>场记</b><span>活动执行工作台</span></div><div>T05　 /　产品规划与实测</div></header>
 <div class="layout"><nav aria-label="阅读目录"><b>阅读目录</b>{links}</nav>
 <main><section class="intro"><span class="eyebrow">江岸区蜂鸟创意　 · 　活动与空间布置</span>
 <h1>客户想多加四个摊。<br>现在该改哪几件事？</h1>
 <p>先确认来宾和活动目标，再把位置、物料、报价、定稿和验收放进同一张活动订单。每次修改都要说清楚，多少钱，谁跟进，原来做好的还能不能用。</p>
 <div class="priorities"><div><b>回复询价要快</b>先存原话，问清缺项，给可选条件。</div>
 <div><b>花钱前要准</b>查规格与明细，按确认版本制作。</div>
 <div><b>现场要稳</b>拍照有回执，受阻和返工有记录。</div></div>
 <p class="scope">建议先看第一次交接能否直接用。优先级来自题面与公开采购案例的推断，待团队访谈验证。</p></section>
 <section id="demo" class="sim"><div class="simhead"><h2>换一个条件，看整单变化</h2><span>示例预算　¥ 7,200</span></div>
 <p>选一项试算。以下为程序按同一套自拟价表计算的四种结果，不改动工作台。</p>{simulation()}</section>
 <section id="shots"><h2>从一个编号看完一次交付</h2><p>以下是实际运行截图。要体验录入和改版，请在解压目录双击“启动场记.cmd”。</p>{gallery()}</section>
 <article id="plan">{render("T05-产品规划与需求分析.md","p")}</article>
 <article id="research">{render("市场调研-产品工作流.md","ref")}</article>
 <article id="validation">{render("实施与验证记录.md","v")}</article>
 <article id="cases"><h2 class="chapterTitle">附录　四份题面</h2><p>保留原文供核对。调研中的链接由点击者自行访问，阅读页与工作台均不会自动向外上传项目。</p>{"".join(cases)}</article>
 <footer>场记　 /　T05　 · 　2026 年 12 月 18 日　　<a href="#top">回到顶部 ↑</a></footer></main></div></body></html>'''
    OUT.write_text(html_doc,"utf-8")
    print(OUT.name,OUT.stat().st_size)
if __name__=="__main__":build()
