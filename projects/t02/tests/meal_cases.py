"""Freeze only explicitly selected, synthetic regression messages, never live user orders."""

from pathlib import Path
import json, re, sys
from html import escape
from proof import verify

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from campus import NAMES

DATA = ROOT / "evidence" / "meal"


def cards(rows, actions):
    assert len({verify(w) for w in rows}) == 1
    body = []
    for n, w in enumerate(rows, 1):
        assert w["req"]["params"]["message"]["role"] == "ROLE_USER"
        reply = w["res"]["result"]["task"]["status"]["message"]["parts"][1]["data"]
        assert reply["action"] == actions[n - 1]
        meta = reply["model"]
        assert meta["tokens"] > 0 and meta["model"].startswith("qwen")
        title = {
            "offer": "报价",
            "decline": "婉拒",
            "counter": "还价",
            "recommend": "建议主人确认",
        }[reply["action"]]
        raw = json.dumps(w, ensure_ascii=False, indent=2)
        assert not re.search(
            r'(?i)authorization|bearer |"(?:guest|password|ticket|token|secret|cookie)"\s*:|#guest=|sk-[\w-]{10,}',
            raw,
        )
        body.append(f"""<div class="item"><div class="line"><b>{n}　{NAMES[w["dest"]]}的豚豚 · {title}</b><span class="tag">{meta["elapsed"] / 1000:.1f} 秒</span></div>
    <p class="tint">{escape(reply["say"])}</p>
    <small>请求由{NAMES[w["sender"]]}的豚豚发出 · {escape(meta["model"])} · {meta["tokens"]} tokens · 调用标识 {escape(meta["trace"])}</small>
    <details><summary>查看第 {n} 对 A2A 请求和回执</summary><pre>{escape(raw)}</pre></details></div>""")
    assert len(rows) == len(actions)
    return "".join(body)


def build():
    d = json.loads((DATA / "retest-3.json").read_bytes())["order"]
    assert d["id"] == "6d86f6c8-2f34-4448-883d-0d310f61779c"
    assert d["phase"] == "no" and d["held"] == 0
    f = cards(d["wire"], ["offer", "counter", "decline", "decline"])
    rows = json.loads((DATA / "split-wire.json").read_bytes())
    assert (
        rows[0]["req"]["params"]["message"]["parts"][0]["data"]["brief"]["shop"]
        == "一食堂"
    )
    g = cards(rows, ["offer", "recommend"])
    assert json.loads((DATA / "split-browser.json").read_bytes())["errors"] == []
    result = f"""<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">
 <title>豚豚互助 · 两次模型协商</title><link rel="stylesheet" href="meal.css"><link rel="icon" href="fin.svg"></head>
 <body><header><div><a class="logo" href="https://projects.wuduoyi.cn/t02/meal.html"><img src="fin.svg" alt="">豚豚互助</a><nav><a href="#counter">还价未成</a><a href="#refund">成交后退差</a><a href="protocol.html">协议说明</a></nav></div></header>
 <main><section>
 <div class="card flush"><div class="hero"><img src="fin.svg" alt=""><small>云端留档 · 只读回放</small><h1>多一分，也要问主人</h1><p>带饭人想要 4 分，小禾最多给 3 分。豚豚有权还价，没权替她加钱。</p></div>
 <div class="pad"><b>第一次试用暴露的两个问题</b><p>一位模拟学生 12:30 开会，12:20 前就要拿到饭。早期版本混淆了两个时间，还对超出预算的提议说了“接受”。底层挡住了成交。</p><small>下方是修正后的复测。明确交接时间优先，模型给出的建议还要经过限额检查。</small></div></div>
 <article class="card" id="counter"><h2>01　没谈成，也没扣钱</h2><p>{escape(d["ask"])}</p>{f}<p class="note">此次从询问到结束约 {d["log"][-1]["at"] - d["log"][0]["at"]} 秒。没有提醒不合适的同学本人，没有冻结积分。单次记录不代表平均用时。此轮对话直接提到了报价底线。现版会隐藏含个人底线的表述，另列本轮实际报价。</p></article>
 <article class="card" id="refund"><h2>02　谈成以后，谁能动积分？</h2><p>另一场双端测试中，求助人要一份不辣鸡腿饭，缺货可换青菜炒饭。以下是两只豚豚在成交前的实际往来。</p>{g}
 <h3>两人操作 · 服务端记账</h3><div class="item"><b>双方分别点头</b><p>餐费上限 22 分，跑腿费 3 分，先锁 25 分。大模型不能动账。</p></div>
 <div class="item"><b>按模拟小票退差</b><p>带饭人填了 14.50 分，退回 7.50 分。送达留证时仍有 17.50 分待结算。</p></div>
 <div class="item"><b>双方同意部分退款</b><p>求助人提出退 2.50 分后，自动放款暂停。带饭人同意，最终收到 15 分。双方余额分别为 85 和 115 分。</p></div></article></section>
 <aside><div class="card"><h3>自己试一次</h3><p>按自己的口味说一句话。想两个人试，用另一台设备扫本单的专属码。</p><a href="https://projects.wuduoyi.cn/t02/meal.html">打开在线带饭 →</a></div>
 <div class="card"><h3>怎么看报文</h3><p>展开任一条，req 是请求，res 是对方发回的结果。每笔协商共用 contextId。模型给出的提议放在回复的 data 里。</p><small>每次使用会有不同的模型输出。这两段只读记录来自实际服务上的虚构演练。请求与回执已用 Python A2A SDK 核对格式。调用标识是本系统生成的摘要，并非供应商凭证。</small></div></aside></main>
 <footer>虚构校园 · 模拟角色和积分 · 无真实支付或配送</footer></body></html>"""
    (ROOT / "web/meal-cases.html").write_text(result, encoding="utf8")
    print("Verified and rendered", len(d["wire"]) + len(rows), "messages")


if __name__ == "__main__":
    build()
