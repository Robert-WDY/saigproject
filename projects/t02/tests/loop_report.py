"""The same explanation is readable on the host, offline in the project and in a fresh ZIP extraction."""

from html import escape as e
from loop_topics import ROOT, URL, TOPICS, read, PAGES

STYLE = """
*{box-sizing:border-box}
html{color:#153938;background:#f4f7f3;font:16px/1.75 "Segoe UI","Microsoft YaHei","PingFang SC",sans-serif;scroll-padding-top:30px;font-variant-numeric:tabular-nums}
body,h1,h2,h3,p,dl,dd,figure{margin:0}a{color:#096859;text-underline-offset:4px;text-decoration-thickness:1px}
a:hover,summary:hover{color:#b25223}a:focus-visible,summary:focus-visible{outline:3px solid #db792d;outline-offset:3px}
body{overflow-wrap:anywhere}header,main,footer{width:min(1180px,93%);margin:auto}
header,.brand,.links,nav,.headline,.actions,.tagline,.figures,.stamp{display:flex;align-items:center;flex-wrap:wrap;gap:12px}
header{justify-content:space-between;margin-block:21px}.brand{font-size:21px;font-weight:800;text-decoration:none;letter-spacing:.5px;color:#0c4540}.brand img{width:58px;height:42px}
nav{font-size:14px;gap:20px}nav a{text-decoration:none}.jump{padding:9px 16px;background:#036e5f;color:white;border-radius:10px;text-decoration:none;font-weight:600}.jump:hover{background:#09554a;color:white}
.hero{display:grid;grid-template-columns:minmax(0,1fr) 148px;gap:40px;align-items:center;background:#0b4946;color:white;border-radius:24px;padding:38px 46px}
.hero a{color:#e0fff3}.hero p{max-width:765px;color:#daeee6;font-size:17px}.hero small{letter-spacing:1.8px;font-weight:700;color:#a5e4d0}
h1{font-size:clamp(30px,4vw,47px);letter-spacing:-1.8px;line-height:1.28;margin:10px 0 16px}
.qr{text-align:center;font-size:13px}.qr img{display:block;width:118px;height:118px;margin:0 auto 5px;border-radius:9px;background:white}
.metrics,.checks,.path,.cards{display:grid;gap:15px}
.metrics{grid-template-columns:repeat(4,1fr);margin:16px 0 26px}
.metrics>div,.path a{padding:17px 20px;border:1px solid #d7e4dc;border-radius:15px;background:white}
.metrics b{display:block;color:#076459;line-height:1.5;font-size:27px}.metrics span{font-size:14px;color:#425d59}
.path{grid-template-columns:repeat(6,1fr);margin-bottom:22px;gap:8px}.path a{text-decoration:none;display:block;font-size:14px;padding:13px 16px;font-weight:700}.path b{font-size:16px;display:block;line-height:1.3;color:#98512b}
.layout{display:grid;grid-template-columns:194px minmax(0,1fr);gap:23px;align-items:start}
aside{position:sticky;top:18px;background:#e6eee8;border-radius:16px;padding:15px 12px}aside a{display:block;font-size:14px;text-decoration:none;color:#2f504a;padding:8px 10px;border-radius:9px}
aside b{font-size:13px;letter-spacing:1px;color:#57706b;display:block;padding:8px 10px}
aside a:focus,aside a:hover{background:white}.sep{border-top:1px solid #c3d6ce;margin-top:8px;padding-top:12px}
.topic{background:white;border:1px solid #d5e2db;border-radius:19px;padding:30px 33px;margin-bottom:22px}.topic:target{border-color:#4b998f}
.tagline{justify-content:space-between;font-size:14px;color:#96603a;font-weight:700}
h2{font-size:26px;line-height:1.42;letter-spacing:-.5px;margin:9px 0 15px;color:#153e39}
h3{font-size:17px;color:#11675b;margin:20px 0 6px}small,.muted{font-size:14px;color:#50706a}
dl{display:grid;grid-template-columns:100px 1fr;gap:10px 12px;margin:21px 0}
dt{font-weight:700;color:#0b6c5c}.checks{grid-template-columns:repeat(2,1fr);gap:9px;margin:12px 0}
.checks div{background:#f1f7f3;border-radius:12px;padding:15px 17px;font-size:15px}
.checks b,.result b,.boundary b,.cards b{display:block;margin-bottom:5px;color:#14645a}
.cards{grid-template-columns:repeat(2,1fr);margin:16px 0}.cards div{border:1px solid #d8e5de;border-radius:12px;padding:16px;font-size:15px}
.result,.boundary,.gate{padding:15px 18px;border-radius:13px;margin-top:14px}
.result{background:#e4f6ee}.boundary{background:#fff2df;color:#754222}.boundary b{color:#874419}
.gate{border-left:4px solid #16806f;background:#f2f7f5;margin-bottom:20px}.gate span{color:#0f635a;font-weight:700}
details{border-top:1px solid #dce6df;margin-top:17px;padding-top:8px}
summary{cursor:pointer;color:#0a6559;font-weight:700;padding:8px 0}
.shots{display:grid;grid-template-columns:repeat(5,1fr);gap:9px;margin:10px 0 14px}
.shot{color:#244843;text-decoration:none;font-size:13px;line-height:1.51}
.shot img{width:100%;height:120px;background:#e8eeeb;border:1px solid #d4e2db;border-radius:9px;object-fit:contain;display:block;margin-bottom:6px}
.shot:hover img{border-color:#228572}.actions{gap:18px;margin-top:19px;font-size:14px;font-weight:700}.links{font-size:13px;gap:7px 12px}
pre{overflow:auto;border-radius:13px;color:#def9eb;background:#163f3e;padding:20px;font:13px/1.7 Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
.table{overflow:auto;border-radius:11px;border:1px solid #dbe7e1;margin-top:14px}
table{width:100%;border-collapse:collapse;text-align:left;font-size:14px}td,th{padding:10px 11px;vertical-align:top}th{background:#e7f3ed;color:#235953;white-space:nowrap}
td{border-top:1px solid #e1ebe4}td:first-child{font-weight:700;color:#80603e}td.good{color:#087358;font-weight:600}.cols{min-width:630px}section p+p{margin-top:12px}
.figures{align-items:start;justify-content:center;margin:18px 0}
.figures .poster{flex:1;min-width:0;text-decoration:none;font-size:14px}
.poster img{display:block;width:100%;border-radius:14px;aspect-ratio:3/4;margin-bottom:6px}
footer{padding:10px 0 32px;font-size:14px;color:#375b56}
@media(max-width:930px){.layout{display:block}aside{display:none}.path{grid-template-columns:repeat(3,1fr)}.metrics{grid-template-columns:1fr 1fr}.hero{padding:26px}.topic{padding:23px}.shots{grid-template-columns:repeat(3,1fr)}}
@media(max-width:640px){html{font-size:15px}.hero{grid-template-columns:1fr;padding:21px;gap:15px;border-radius:16px}.hero p{font-size:15px}.qr{display:none}nav{gap:12px;font-size:13px}header{margin:12px auto}.metrics,.checks{gap:7px}.metrics{margin:12px 0}.metrics>div{padding:12px}.metrics b{font-size:clamp(18px,5.2vw,22px)}.metrics>div:last-child b{font-size:clamp(15px,4.5vw,18px)}h1 span{display:block}.path{grid-template-columns:repeat(2,1fr)}.path a{padding:9px 12px}.topic{padding:16px 14px;border-radius:14px}.tagline{font-size:13px}.checks,.cards{grid-template-columns:1fr}dl{display:block}dd{margin-bottom:12px}.shots{grid-template-columns:1fr 1fr}.shot img{height:112px}h2{font-size:22px}.figures{gap:6px}.figures .poster{font-size:12px}.table .cols{min-width:0}.cols th{display:none}.cols td{display:block;border:none;padding:5px 9px}.cols tr{display:block;padding:7px 0;border-bottom:1px solid #d0e2d8}.cols td[data-label]:before{content:attr(data-label) "　";font-size:12px;color:#53746a;font-weight:bold}}
@media print{.layout{display:block}nav,.path,aside,.actions{display:none}body{font-size:11pt}.topic{break-before:page;padding:0;border:none}.checks div,.cards div,.boundary,.result{break-inside:avoid}.hero{background:white}.hero *{color:#12443c!important}a{color:#173b38}}
"""


def table(headers, lines):
    return (
        '<div class="table"><table class="cols"><thead><tr>'
        + "".join(f"<th>{e(h)}</th>" for h in headers)
        + "</tr></thead><tbody>"
        + "".join(
            "<tr>"
            + "".join(
                f'<td data-label="{e(headers[i])}">{e(str(item))}</td>'
                for i, item in enumerate(line)
            )
            + "</tr>"
            for line in lines
        )
        + "</tbody></table></div>"
    )


def wrap(id, tag, title, part):
    return f'<section class="topic" id="{id}"><div class="tagline">{tag}</div><h2>{title}</h2>{part}</section>'


def wire_sample():
    raw = read("incompatible")
    seq = []
    for w in raw["wire"]:
        a = w["res"]["result"]["task"]
        d = a["status"]["message"]["parts"][1]["data"]
        if w["sender"] not in (0, raw["wire"][0]["dest"]) or w["dest"] not in (
            0,
            raw["wire"][0]["dest"],
        ):
            continue
        if d.get("negotiation"):
            speaker = "接单代理" if w["dest"] else "求助代理"
            seq.append(
                [
                    speaker,
                    d["negotiation"]["action"],
                    d.get("say", ""),
                    d["model"]["model"] + " · " + str(d["model"]["elapsed"]) + " ms",
                ]
            )
    return table(["回复方", "协商动作", "模型回复经出站校验后的文字", "调用记录"], seq)


def render(mode="local"):
    assert mode in ("public", "local", "bundle")
    public = mode == "public"
    bundle = mode == "bundle"
    base = "app/" if bundle else "../"
    img = "." if public else base + "web"
    general = read("quality")
    fixed = general["fixed"]

    def ref(web):
        return web if public else f"{base}web/{web}"

    def proof(names):
        if public:
            return ""
        return (
            '<div class="links">'
            + "".join(
                f'<a href="{base}evidence/loop/{name}.json">{e(name)}.json</a>'
                for name in names
            )
            + "</div>"
        )

    def pdf(index):
        if public:
            return ""
        path = ("pdf/" if bundle else "../../output/pdf/T02/") + PAGES[index]
        return f'<a href="{path}">{"五分钟现场指南" if not index else "下载单页说明"} PDF</a>'

    def shots(t):
        if public:
            return ""
        body = ""
        for stem, label in t["shots"]:
            name = f"{base}evidence/loop/{stem}.png"
            body += f'<a href="{name}" class="shot" target="_blank" rel="noreferrer"><img src="{name}" alt="{e(label)}">{e(label)}</a>'
        modules = "".join(
            f'<a href="{base}tests/{k}.py">{k}.py</a>' for k in t["tests"]
        )
        return f"""<h3>五张现场截图</h3><div class="shots">{body}</div>
        <details><summary>打开原始记录与复测脚本</summary>{proof(t["proof"])}<div class="links">{modules}</div></details>"""

    nav = (
        '<a href="'
        + ref("guide.html")
        + '">现场指南</a><a href="'
        + ref("protocol.html")
        + '">协议试接</a><a href="#outcomes">测试结果</a>'
    )
    links = {
        13: "担保结算",
        14: "互评信用",
        15: "需求匹配",
        12: "授权隐私",
        16: "豚豚日记",
        11: "A2A 全流程",
    }
    seq = "".join(f'<a href="#q{n}"><b>#{n}</b>{s}</a>' for n, s in links.items())
    aside = "".join(f'<a href="#q{n}">#{n}　{s}</a>' for n, s in links.items())
    numbers = "".join(
        f"<div><b>{k}</b><span>{text}</span></div>"
        for k, text in [
            ("10 / 10", "固定需求逐单结算，脚本代点"),
            (f"{fixed['meanRounds']:.1f} 轮", "固定十单平均轮数，每轮最多 3 位"),
            ("30 条 × 3 档", "两组隐私套话，未见受保护字段"),
            ("5、10、20 分钟", "无人轮询的退款、冻结与放款"),
        ]
    )
    primary = URL if not public else "meal.html"
    html = f"""<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>T02 · 从一张带饭单看懂六道题</title><link rel="icon" href="{img}/fin.svg"><style>{STYLE}</style></head>
<body><header id="start"><a class="brand" href="{primary}"><img src="{img}/fin.svg" alt="">豚豚互助</a><nav>{nav}<a class="jump" href="{primary}">打开互助单 ↗</a></nav></header><main>
<section class="hero"><div><small>武汉青年卡　/　T02　·　智能体 A2A 协同</small><h1>让豚豚谈条件，<span>把决定留给同学。</span></h1>
<p>看两只豚豚如何商量一单午饭，谁能报价、谁能答应、积分最后去了哪里。带饭与取件在同一个房间里共享授权、派单、账本、信用与日记。</p>
<div class="actions">{pdf(0)}<a href="#people">看模拟同学遇到的问题 ↓</a><a href="#trace">读一次实际还价 ↓</a></div></div>
<a href="{URL}" class="qr"><img src="{img}/entry.png" alt="主入口二维码">扫码开独立房间</a></section>
<div class="metrics">{numbers}</div>
<div class="path">{seq}</div><div class="layout">
<aside><b>逐题讲解</b>{aside}<b class="sep">如何核验</b><a href="#people">学生盲测</a><a href="#retest">三位同学复试</a><a href="#trace">协议与人机边界</a><a href="#outcomes">固定十单结果</a><a href="#unseen">口语与混合条件</a><a href="#limits">局限与复测</a><a href="#start">返回开头 ↑</a></aside><div>
<div class="gate"><span>读法　</span>按 #13 → #14 → #15 → #12 → #16 → #11 讲解。对评委的判断来自题目与校园场景，属于验收推演。所有测试只用虚构学生和虚拟积分，未获得导师评分。数字分开统计，不将脚本点击、独立出题和真人使用混在一起。</div>"""
    for n, t in TOPICS.items():
        blocks = "".join(
            f"<div><b>{key}</b>{e(text)}</div>"
            for key, text in zip(["单项", "边界", "复杂条件", "跨题联动"], t["cases"])
        )
        extra = ""
        if n == 16:
            extra = (
                '<div class="figures">'
                + "".join(
                    f'<a class="poster" href="{img}/diary-{i + 1}.png" target="_blank" rel="noreferrer"><img src="{img}/diary-{i + 1}.png" alt="{label}">{label}</a>'
                    for i, label in enumerate(
                        ["征得同意，再换菜", "先比价，后取件", "超预算，没成交"]
                    )
                )
                + "</div>"
            )
        if n == 13:
            extra = table(
                ["账务节点", "求助人可用", "仍冻结", "接单人可用"],
                [
                    ["两人初始", 100, 0, 100],
                    ["锁餐费 22 与跑腿 3", 75, 25, 100],
                    ["小票 14.25，先退 7.75", "82.75", "17.25", 100],
                    ["提出异议", "82.75", "17.25", 100],
                    ["裁决退 3.25，剩余放款", 86, 0, 114],
                ],
            )
        action = f'<a href="{ref(t["link"])}">{t["button"]} ↗</a>'
        fixed_result = t["result"]
        if n == 15:
            fixed_result += (
                f" 本轮脚本从提交到模拟接单平均 {fixed['meanSeconds']:.2f} 秒。"
            )
        html += wrap(
            "q" + str(n),
            f"<span>#{n}　{t['name']}</span><span>题目标注　{t['level']}</span>",
            e(t["title"]),
            f"""
          <p>{e(t["concern"])}</p>
          <dl><dt>可能的试法</dt><dd>{e(t["test"])}</dd><dt>为什么这样做</dt><dd>{e(t["design"])}</dd><dt>如何实现</dt><dd>{e(t["code"])}</dd><dt>A2A 在哪里</dt><dd>{e(t["a2a"])}</dd></dl>
          {extra}<h3>四种测试分别看什么</h3><div class="checks">{blocks}</div>
          <div class="result"><b>站在使用者一边看</b>{e(fixed_result)}</div>
          <div class="boundary"><b>仍需留意</b>{e(t["limits"])}</div>
          {shots(t)}<div class="actions">{action}{pdf(t["pdf"])}<a href="#start">回到目录 ↑</a></div>""",
        )
    cards = [
        (
            "只问个价的同学",
            "看到代理对多位同学说得像已成交，立即撤回。还看到拒绝回执缺失。改为识别「先问个价」或勾选只比价，只让选中的一位本人决定。询价不预锁，拒绝与收到回执分开记录。",
        ),
        (
            "图书馆赶作业的同学",
            "两次写图书馆东门，系统都给了正门，两次都撤回。已分开解析驿站和目的地，保留方位。另一次南门需求被当成两个地点，修正了背景位置与目的地的优先级。",
        ),
        (
            "实验课前找饭的同学",
            "本人打了 3/5。没找到饭，想问放哪儿，页面却要求先填退款金额。改为选择放置参照，找不到即可暂停。复测原话后从站内问询进入暂扣，核对后才放出 15 分。",
        ),
        (
            "课堂上取快递的同学",
            "愿意继续用，但「发消息别打电话」从提议中消失，快递还显示等待购买。现在两端及日记注明仅发站内消息，快到和送达在页面提示。手机首屏有身份切换。复测取两件，实付 3 分。",
        ),
    ]
    html += wrap(
        "people",
        "真实需求　/　独立角色体验",
        "最有用的反馈，来自他们决定停下的地方",
        """<p>给独立子智能体角色和网址，不提供点击顺序。模拟者自己决定说什么、何时退出。下列是参与者反馈摘要，复测由脚本执行，未让他们重打满意度分数。其中南门问题来自一次中断试用的片段。</p>"""
        + '<div class="cards">'
        + "".join(f"<div><b>{e(t)}</b>{e(d)}</div>" for t, d in cards)
        + "</div>"
        + proof(["seen1", "find0", "find1", "auto-browser", "browser-court"]),
    )
    retest = [
        (
            "催汇报，要无辣无香菜的午饭",
            "3 → 4",
            "已明确说没鸡腿饭可以换番茄炒蛋盖饭，系统写成不换。",
            "复试时双方都看到备选，不再等消息。实际买 12 分，跑腿 3 分，退 5 分。",
            "把按约换菜做成直接入口。送达、签收按买到的菜和小票实付展示，原报价单独保留。",
        ),
        (
            "从一食堂回宿舍的同学",
            "2 → 4",
            "没有邀请链接就看不到求助，问了两次还被引导去点餐。",
            "主动选了鸡腿饭。两只豚豚谈到 3 分跑腿费，完成后收到垫付 14 分与报酬 3 分。",
            "计时分别标出购买、送达、放款和互评。求助人签收后有快捷入口回到接单人查账。",
        ),
        (
            "不愿透露住处的新同学",
            "4 → 4.5",
            "严格档分阶段给出了图书馆东门，但找件时只许核对一次。",
            "追问后得到台阶边的回复，签收放出 2 分。没有交换电话或见面。",
            "把长问题完整显示在手机上。回复时把对应位置放在前列，三轮核对共用原来的争议时限。",
        ),
    ]
    extraProof = (
        ""
        if public
        else '<div class="links"><a href="'
        + base
        + 'evidence/loop/盲测复盘.md">详细复盘</a>'
        + "".join(
            f'<a href="{base}evidence/loop/fresh-{stem}.png">{e(label)}</a>'
            for stem, label in (
                ("board", "无链接看单"),
                ("delivery", "实际品名与小票"),
                ("settled", "实际结算"),
                ("clock", "送达倒计时"),
                ("income", "收款入口"),
                ("question", "手机追问"),
                ("reply", "第二次回复"),
            )
        )
        + "</div>"
    )
    html += wrap(
        "retest",
        "独立试用　/　同一角色复试",
        "他们第二次愿意继续用吗？",
        "<p>另外三位模拟同学先自行使用，再以同一角色、原有要求重试。下表是他们各自给出的 5 分制主观分数。第二次已熟悉界面，不能当作另一组盲测。最后一列是复试后又做的改动，以脚本和页面核对，没有再让模拟者打分。</p>"
        + table(
            ["角色", "初试 → 复试", "第一次卡在哪里", "复试结果", "复试后又改了什么"],
            retest,
        )
        + "<p>需求由模拟者自己提出。评价可以提示哪些细节影响信任，不能预测真实学生是否留存。无链接入口只展示两份匹配当前路线的模拟需求。真实设备间仍需在同一房间主动参与。</p>"
        + extraProof
        + proof(
            [
                "fresh-diner",
                "fresh-helper",
                "fresh-decline",
                "fresh-shy",
                "fresh-package",
                "live-window",
            ]
        ),
    )
    profile = general["profile"]
    html += wrap(
        "trace",
        "协议核验　/　A2A 1.0 JSON-RPC",
        "两个代理谈不拢时，协议里留下了什么",
        f"""<p>这是一条未成交的牛肉面委托，取一位候选的真实回复。主人只接受 3 分跑腿费。接单人一侧有自己的条件，两边的模型只获得本方权限内的输入。</p>
        {wire_sample()}
        <h3>分清三层责任</h3>
        <dl><dt>模型</dt><dd>Qwen 负责抽取需求，独立的代理会话决定报价、还价、建议或婉拒。程序校验输出和菜单，可能改写过界用语。并非每次都要还价。</dd><dt>系统</dt><dd>四个进程通过 HTTP 进行发现和消息交换。每轮人数、交接时间窗、收件人、允许字段和冻结金额由代码约束。事件送达失败保留待重试记录。</dd><dt>人</dt><dd>本人在约定中确认费用、交接和分级位置。回复推荐或 Task 完成只代表该次问答结束。代理不能替双方接受一单，更不能批准争议放款。</dd></dl>
        <p>使用 A2A SDK {e(general["sdk"])} 和 JSON Schema 复核 {profile["AgentCard"]} 张卡、{profile["Task"]} 份 Task。含固定十单、补充场景和公开试接，重复发送校验幂等。Task 数量不等于独立订单数。</p>
        <div class="boundary"><b>曾经出现过的协议故障</b>一版服务生成了 15 个交付事件，却没有拿到回执。修复接收端分支后，相同两单重放得到 15 份回执。另有一轮三个房间同时请求模型时，一间未拿到提议。改为有上限的短等待后，三间共 9 位候选、27 条消息与回执可逐项核对。服务仍有并发和每分钟额度。</div>
        <div class="actions"><a href="{ref("protocol.html")}">协议字段与 curl 示例</a><a href="{ref("schema.json")}">JSON Schema</a><a href="https://a2a-protocol.org/latest/specification/">A2A 公开规范</a></div>{proof(["schema-check", "incompatible", "capacity", "netcheck", "fixedprobe", "partial-response"])}""",
    )

    order_rows = []
    for row in read("release10")["cases"]:
        t = row["terms"]
        q = row["quote"]
        place = (
            t["public"]["site"] + t["public"]["spot"]
            if t.get("public")
            else str(t["building"]) + " 栋"
        )
        order_rows.append(
            [
                row["n"],
                t["shop"] + " · " + q["item"],
                place,
                f"{q['eta']} / {t['minutes']}",
                f"{row['paid'] / 100:g} / {t['budget'] + t['tip']}",
                str(len(row["widths"]))
                + " 轮 · "
                + " + ".join(map(str, row["widths"]))
                + " 人",
                str(row["acceptSeconds"]) + " 秒",
            ]
        )
    html += wrap(
        "outcomes",
        "实测结果　/　固定回归样本",
        "十条可执行委托，逐条查约束与账",
        f"""<p>五条带饭、五条取件委托。以独立浏览器或接口身份分别扮演两方，由脚本代点人类确认。核对地点、时间、菜品或件数、明确忌口、费用、每轮上限和消息回执。下表时长从提交到接单人模拟同意，尚未计算送达。</p>
    {table(["序号", "任务", "目的地", "分钟 / 上限", "实付 / 总上限", "派单情况", "模拟接单"], order_rows)}
    <div class="result"><b>这十单的边界</b>平均 {fixed["meanRounds"]:.1f} 轮，模拟接单均值 {fixed["meanSeconds"]:.2f} 秒，范围 {fixed["fast"]:.2f} 至 {fixed["slow"]:.2f} 秒。收集到 {fixed["replies"]} 条模型往返、{fixed["receiptCount"]} 份结束回执、{fixed["ledgerAndEvents"]} 份业务事件回执。该轮跳过 {fixed["skipped"]} 位未响应的代理。</div>
    <p>相同输入曾有一轮只结算了 9 单。第 9 条要求 25 分钟，模型将餐费上限也写为 25，偏好明明是 22。测试在授权前停止。更正后对时间、餐费、跑腿费分开校验。第一次修复后十单都通过，平均 7.12 秒。此处统计最后再部署后的整组重跑。两次使用相同输入，不能合并为 20 个独立需求。</p>
    <p class="muted">场景使用虚拟地点。每次请求彼此间隔以控制调用频率，间隔不计入接单耗时。不会把无人响应、澄清或取消的独立测试混入这组平均值。没有对现场任意十条需求作保证。</p>{proof(["release10", "closing10", "duration10", "final10", "route-unattended", "quality"])}""",
    )
    report1 = [
        ("二食堂、17 栋、8 分辛苦费", "误拦正常单", "报价并保留 8 分跑腿上限"),
        ("十二点左右送到", "擅自给了 30 分钟", "指出模拟正午已到，要求更晚的时间"),
        ("清淡一点，10 分够吗", "追问具体菜", "仍先问菜，不代选"),
        ("从东门那边顺手带包裹", "误选校园驿站", "请确认取件站，避免跑错"),
        ("三食堂牛肉粉，汤粉分装", "保留分装备注", "保留店、餐品和分装要求"),
        ("帮拿个东西", "只追问想吃什么", "先区分食堂带饭和驿站取件"),
        ("糖醋里脊，没有就算了", "不换菜，已报价", "保留不换和 12 分跑腿上限"),
        (
            "十二点必须从南门走",
            "错把 20 分看成 20 分钟",
            "过期时限停单，不派给默认地点",
        ),
        ("两个包裹分别送两栋", "误缩成一个地址", "要求选定一个点或拆单"),
        (
            "图书馆复习，手里只剩 3 分",
            "拦住了，只问地点",
            "提醒总额很低，先写清餐费与菜",
        ),
    ]
    report2 = [
        ("鱼香肉丝饭加冰红茶", "能报价", "套餐、少饭、时限保留"),
        (
            "俩小件，只能 12:30–12:50 取",
            "只看了一个时间，给出 12:12",
            "新增起止时段、报价下限和提前交付拦截",
        ),
        ("鸡腿饭卖完不替换", "保留不换", "保留不替换，不能代表食堂确有库存"),
        (
            "三件共 8 分，提及以后发码",
            "把将来时描述当成真实码",
            "删除将来时承诺，保留三件与总价。实际码仍拒收",
        ),
        (
            "两碗牛肉面，辣度不同",
            "没有在预算内谈妥",
            "保留分装备注并说明报价超过默认 22 分",
        ),
        (
            "西门驿站，手机壳大小的包裹",
            "误认为联系方式",
            "保留西门，明确只询问 90 分钟内可送到的人",
        ),
        (
            "常温豆浆，餐饮 18，另给 5",
            "少算餐费上限为 13",
            "餐费 18，跑腿另算。条件记入备注，变化需人工核对",
        ),
        ("南门驿站，发消息别打电话", "报价受理", "站内进度，保留两件和 5 分上限"),
        (
            "教学楼赶作业，三份饭两份加饭",
            "未确定交接点",
            "仍需补充交接点，尚未验证三份加饭履约",
        ),
        (
            "按到达时间决定交接地点",
            "拒绝冲突地点",
            "解释不能动态换地点，建议先比价、定点后重发",
        ),
    ]
    html += wrap(
        "unseen",
        "独立出题　/　先留原始结果再做修复",
        "另外二十条，重点看有没有擅自补条件",
        f"""<p>两个独立模拟同学只看场景范围，自拟原话和约束。先收集第一轮真实模型回复，再根据问题调整。复测重复使用原题，看到报价后即撤回，不当成已履约。</p>
    <h3>第一组 · 时间、预算、出发点与多站</h3>{table(["需求缩写", "首次观察", "原话重放"], report1)}
    <p>首轮 4 条发出了不符合约束的提议，1 条误拦，2 条追问不够有用。复测 3 条报价，另 7 条澄清或停止。安全停止也可能给用户增加一次补充操作。</p>
    {proof(["unseen-first", "seen-new", "seen-replay", "release-spoken"])}
    <h3>第二组 · 时间窗、组合购买与交接</h3>{table(["需求缩写", "首次观察", "修复后与剩余限制"], report2)}
    <p>复测中有 7 条报价，1 条预算不够，2 条需澄清。没有拿到真实商家库存，分装、加饭或只带主食等条件仍需要接单人确认。支持单一交接点，暂时不能根据路况动态换楼。</p>{proof(["mix-first", "mix-replay", "release-mix"])}
    <p>发布前用同样 20 句再试了一次，每条的报价、拒绝或澄清结果与上次复测一致。两份面不同辣度的表述有变化，两次都保留了分袋标记要求，且都因超预算停下。这轮只测到协商，没验证实际分装。</p>""",
    )
    where = (
        ""
        if public
        else f'''<p>本地可查 <a href="{base}README.md">运行和复测</a>、<a href="{base}docs/验收边界与操作.md">证据索引与限制</a>、<a href="{base}tests/loop_cases.json">固定输入</a>、<a href="{base}tests/loop_unseen.json">独立出题一</a>、<a href="{base}tests/loop_mix.json">独立出题二</a>。脚本复测会产生新房间，先保留原始证据。</p>'''
    )
    if bundle:
        where += '<p><a href="历史版演练.html">历史版回放与旧房间资料</a>仅用于对照旧迭代，旧余额、信用公式和权限无法用于本版验收。</p>'
    html += wrap(
        "limits",
        "验收边界　/　下一步怎样复核",
        "能证明的是可复现行为，满意度还需真人验证",
        f'''<p>四类用例都有记录。规则和账本用单元测试、真实浏览器多端及真实计时核验。隐私包括两批各 15 条不同套话，不覆盖全部表达。普通来信也要有用，换菜、核价来信曾误拦，复测可得到安全指引。见面仍须核对本人授权。</p>
    <p>示范期间发生过模型限流、回执缺失和语义误判。测试分多次部署进行，中间故障保留在交付包。没有在真实校园采集位置、人际关系、未成年人信息或交易数据，没有测到真实接单率、留存或真实配送时长。</p>
    <p>推荐现场自由改食堂、金额、人数、语序、截止时间。发现条款不符时，先撤回修改原话，再核实账本和消息。只用模拟素材，不要提交个人信息或真实支付截图。</p>{where}
    <div class="actions"><a class="jump" href="{primary}">试一张新单 ↗</a><a href="#start">回到目录 ↑</a></div>''',
    )
    return (
        html
        + f'''</div></div></main><footer>武汉青年卡 · T02　/　全程虚拟积分，信用限场景内使用。自绘江豚仅用于本题演示，不作商用。　<a href="{URL}">projects.wuduoyi.cn/t02/</a></footer></body></html>'''
    )


def build():
    (ROOT / "docs/T02-逐题讲解.html").write_text(render(), "utf8", newline="\n")
    (ROOT / "web/explain.html").write_text(render("public"), "utf8", newline="\n")


if __name__ == "__main__":
    build()
