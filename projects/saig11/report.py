"""Build a local evidence viewer from captured test results."""

import json
from html import escape as h

from verify import require, root, sha


def load(name):
    return json.loads((root / name).read_text("utf-8-sig"))


summary = load("evidence/summary.json")
for filename, digest in summary["sha256"].items():
    require(sha(root / filename) == digest, "source changed: " + filename)
cases = load("eval/catalog.json")["cases"]
runs = load("evidence/traces.json")
probes = load("evidence/probes.json")
old = load("evidence/probes-before.json")
browser = load("evidence/browser.json")
races = load("evidence/races.json")
module = (root / "evidence/modules.txt").read_text("utf-8-sig")
require("Ran 31 tests" in module and module.strip().endswith("OK"), "module tests")
require(
    summary["passed"] == len(cases) == len(runs) and summary["mismatches"] == 0,
    "catalog results",
)
require(all(x["passed"] for x in probes) and len(probes) == 12, "probe results")
require(len(browser["records"]) == 14 and not browser["errors"], "browser results")
require(len(races) == 10, "race results")
names = {"A": "小禾", "B": "橘子", "C": "阿栗", "D": "小竹"}
ops = {
    "search": "授权询问",
    "offer": "同意报价和见面",
    "confirm": "确认约定",
    "decline": "拒绝",
    "arrive": "到达",
    "reject": "换人",
    "receive": "收餐结算",
    "rate": "评价",
    "cancel": "撤回",
}
states = {
    "draft": "草稿",
    "asking": "寻找中",
    "offered": "待确认",
    "agreed": "已确认",
    "arrived": "已到达",
    "paid": "已结算",
    "done": "已互评",
    "empty": "暂无人接",
    "cancelled": "已撤回",
}
html = [
    """<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>带饭互助单 · 测试记录</title>
<style>
*{box-sizing:border-box}body{font:16px/1.7 "Microsoft YaHei",sans-serif;color:#153e35;background:#f6f6f1;margin:auto;padding:32px 4%;max-width:1190px}a{color:#126652}h1{font-size:clamp(26px,4vw,40px);margin:.3em 0}h2{margin:32px 0 10px}header{background:#124b40;color:white;padding:26px 32px;border-radius:18px}header p{color:#d8efe4;margin:0}main,section{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:16px 0}article,details{background:white;border:1px solid #dbe6db;border-radius:15px;padding:14px 18px;margin-bottom:7px}article strong{display:block;font-size:26px}section{grid-template-columns:repeat(5,1fr)}img{width:100%;height:165px;object-fit:contain;background:#ecefe9;border-radius:10px}section a{text-align:center;text-decoration:none;font-size:14px}summary{cursor:pointer;font-weight:bold}small,code{color:#546e65}code{overflow-wrap:anywhere}span{color:#21674d;font-weight:bold}li{margin:7px 0}.tag{float:right;background:#dbf2da;border-radius:9px;font-weight:normal;padding:0 9px;font-size:14px}.bad{color:#a33313}.note{border-left:4px solid #c9893b;padding:12px;background:#fff4df}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f6f6f1;padding:10px;max-height:330px;overflow:auto}input{width:100%;border-radius:10px;border:1px solid #b3c8bc;font:inherit;padding:10px;margin:5px auto 14px}p{margin:8px 0}ol{padding-left:23px}@media(max-width:720px){main,section{grid-template-columns:1fr 1fr}article,details,header{padding:12px}.tag{float:none;margin-right:8px}body{font-size:14px}}
</style>
<header><small style="color:#d3f0dd">SAIG 11　/　轻量试测 · 合成对话 · 本地执行</small>
<h1>谁能帮我带份饭？</h1><p>三个浏览器会话走完了发单、拒绝、改价、双方确认、到达、结算和互评。第二单撤回后，邀请从接单端消失。</p></header>
<main><article><strong>31 / 31</strong>模块与接口检查</article><article><strong>26 / 26</strong>冻结场景回归</article><article><strong>7 → 12 / 12</strong>追加口语题，修复前后</article><article><strong>10 / 10</strong>并发抢单与重复收餐</article></main>"""
]
html.append(
    f'<p>执行时间 {h(summary["time"][:19].replace("T", " "))}（本机）　Chrome {h(browser["browser"])}　<a href="evidence/summary.json">版本与摘要</a> · <a href="README.md">复跑说明</a></p>'
)
html.append("""<p class="note">21 位虚构同学，4 个本地规则型豚豚。页面、网络请求和余额变化均实际执行。测试输入由作者模拟，未使用真人日志、外部大模型或真实支付。所有题都可见且用于开发，结果不能推算陌生说法的成功率。</p>
<h2>一单如何成交</h2><p>小禾出 4 积分。小竹的最低要求为 8，豚豚没有打扰他。橘子拒绝后，阿栗报价 6。小禾确认见面后仍有 100 积分，拿到餐再确认才变成 94，阿栗变成 106。双方分别给出 5 星和 4 星。</p><section>""")
for item, label in zip(
    browser["screens"],
    ["多轮补齐", "接单人视角", "同意新报价", "拿到餐再结算", "双方已评价"],
    strict=True,
):
    path = "screens/" + item["file"] + ".png"
    html.append(f'<a href="{path}"><img src="{path}" alt="{label}">{label}</a>')
html.append("""</section><a href="evidence/browser.json">浏览器的 14 次操作</a> · <a href="evidence/races.json">并发回执</a> · <a href="evidence/modules-before.txt">首次失败</a> · <a href="evidence/modules.txt">模块复测</a>
<h2>最初漏掉的说法</h2><p>追加题首次有 5 条字段错误，以下展示各自的原话与修正结果。比较为同题重测。</p>""")
for before, after in zip(old, probes, strict=True):
    if before["passed"]:
        continue
    html.append(
        "<article><b>" + h(before["id"] + "　" + before["trace"][0]["text"]) + "</b>"
    )
    for field, pair in before["mismatch"].items():
        html.append(
            "<p>"
            + {"food": "餐品", "time": "时间", "place": "地点", "fee": "积分"}[field]
            + '　<span class="bad">'
            + h(str(pair[1] or "未识别"))
            + "</span> → <span>"
            + h(str(after["trace"][-1]["card"][field] or "留空追问"))
            + "</span></p>"
        )
    html.append("</article>")
html.append(
    '<a href="evidence/probes.json">全部 12 条追测</a> · <a href="evidence/probes-before.json">首次记录</a>'
)
html.append(f"""<h2>逐条查看回归记录</h2><p>16 个口语解析场景和 10 个流程场景，共 {summary["steps"]} 次操作，其中 {summary["rejected"]} 次按预期被拒绝。流程包含 3 次完整互评、1 次停在结算的测试和 6 个分支。点开可核对原话、结果与原始 JSON。</p>
<input id="filter" placeholder="筛选场景，例如 改价、重复、鸡排饭、F03" aria-label="筛选场景">""")
for c, row in zip(cases, runs, strict=True):
    require(c["id"] == row["id"] and row["verdict"] == "pass", "case mismatch")
    html.append(
        '<details class="case"><summary><span class="tag">通过</span>'
        + h(c["id"] + "　" + c["business_goal"])
        + "</summary><ol>"
    )
    for step in row["trace"]:
        q = step["request"]
        actor = names[step["actor"]]
        if q["op"] == "chat":
            html.append(
                "<li>"
                + actor
                + "　"
                + h(q["text"])
                + "<br><span>豚豚　"
                + h(step["reply"])
                + "</span></li>"
            )
        else:
            text = (
                ops[q["op"]]
                + (" " + str(q["fee"]) + " 积分" if "fee" in q else "")
                + (" " + str(q["stars"]) + " 星" if "stars" in q else "")
            )
            html.append(
                "<li>"
                + actor
                + "　"
                + text
                + "　"
                + ("已拦截　" if step["status"] == 409 else "")
                + "<small>"
                + states[step["response"]["phase"]]
                + " · 小禾余额 "
                + str(step["balances"]["A"])
                + "</small></li>"
            )
    html.append(
        "</ol><details><summary>预期、实际请求、各方余额和消息回执</summary><pre>"
        + h(json.dumps([c["criteria"][0]["oracle"], row], ensure_ascii=False, indent=2))
        + "</pre></details></details>"
    )
html.append("""<h2>证据边界</h2><p>共 7 个任务族、17 个蓝图。116 条判分对照含 26 条原样、64 条改错、26 条缺证，记录与预设判定一致。没有独立双人标注，未对对话自然度或比赛得分作推断。</p>
<a href="evidence/lint.json">结构检查</a> · <a href="evidence/profile.json">口语分布</a> · <a href="eval/catalog.json">案例合同</a> · <a href="evidence/injection.json">判分对照</a> · <a href="协议.md">接入文档</a>
<script>document.getElementById('filter').oninput=e=>document.querySelectorAll('details.case').forEach(el=>el.hidden=!el.textContent.toLowerCase().includes(e.target.value.toLowerCase().trim()))</script></html>""")
(root / "report.html").write_text("\n".join(html), encoding="utf8")
