"""Render one fictional public rehearsal with original A2A exchanges and no session credentials."""

from loop_topics import ROOT, OUT, URL
from html import escape as e
import json


def line(a, b):
    return f'<div class="numberline"><span>{e(str(a))}</span><b>{e(str(b))}</b></div>'


def notes(title, data):
    return f'<details><summary>{e(title)}</summary><pre tabindex="0">{e(json.dumps(data, ensure_ascii=False, indent=2))}</pre></details>'


def card(i, tag, title, text, box, note, records):
    return f"""<article id="step-{i}"><div class="hero"><div class="lead"><small>0{i}　/　{tag}</small><h1>{title}</h1><p>{text}</p></div>
    <aside>{box}</aside></div><div class="note">{note}</div>{records}</article>"""


def render():
    data = json.loads((OUT / "stage-order.json").read_text("utf8"))
    assert (
        data["virtual"]
        and data["phase"] == "paid"
        and data["compare"]
        and not data["prelock"]
    )
    events = data["events"]
    assert [x["actor"] for x in events[:2]] == ["helper", "owner"]
    assert [x["kind"] for x in events if x["type"] == "EscrowEvent"] == [
        "lock",
        "adjust",
        "release",
    ]
    context = events[0]["contextId"]
    assert len(data["notifications"]) == len(events)
    for item in data["wire"] + data["receipts"] + data["notifications"]:
        assert item["res"]["result"]["task"]["contextId"] == context
    a, b, c = data["visibility"]
    assert a == "校园公共区" and b == "图书馆" and c == "图书馆 · 东门"
    t = data["terms"]
    q = data["quote"]
    amount = events[2]["amount"] // 100
    paid = data["paid"] // 100
    refund = data["returned"] // 100
    assert (
        paid + refund == amount == 20
        and paid == 12 + q["fee"]
        and "番茄炒蛋" in data["item"]
    )
    calls = data["wire"]
    intro = card(
        1,
        "发单人 · #11",
        "一份午饭，<br>能少问几次？",
        "小禾还在图书馆赶汇报。她不想在群里挨个求人，也不想让代理替她加钱。",
        "<h2>小禾的原话</h2><p>"
        + e(data["original"][0])
        + "</p>"
        + line("实际授权上限", "餐费 17 ＋ 跑腿 3")
        + line("最晚送达", "12:20 · 图书馆东门"),
        "这一单选择了先比价。此时不扣积分，也不打扰同学本人。",
        notes("查看本单解析结果 · 发单人视角", t),
    )
    offers = [
        x
        for x in calls
        if x["res"]["result"]["task"]["status"]["message"]["parts"][-1]["data"].get(
            "action"
        )
        == "offer"
    ]
    quoteLines = ""
    for x in offers:
        reply = x["res"]["result"]["task"]["status"]["message"]["parts"][-1]["data"]
        quoteLines += line(x["agent"], f"{reply['eta']} 分钟 · 跑腿 {reply['fee']} 分")
    second = card(
        2,
        "两边的代理 · #15 / #11",
        "说好条件，<br>还不能出发。",
        "接单方按自己的条件报价。小禾的豚豚检查费用、口味和时限，向主人推荐候选。",
        "<h2>这一轮实际收到的报价</h2>" + quoteLines + line("当前冻结", "0 分"),
        "展开下方协议记录，可以查到两只豚豚各自的请求、回复，以及同一笔单的 contextId。",
        notes(f"协商 · {len(calls)} 次模型往返及结束回执", calls + data["receipts"]),
    )
    second = second.replace(
        "</article>",
        '<p>这一单三位同价，没有还价。想看谈不拢的过程，可另查<a href="explain.html#trace">另一单的还价和拒绝</a>。</p></article>',
    )
    third = card(
        3,
        "双方本人 · #12",
        "先得到同意，<br>再交出位置。",
        "接单人先同意提议，小禾再核对费用和交接。两人都同意后才冻结积分，接单人也只看到当时需要的信息。",
        "<h2>接单人三次看到的地址</h2>"
        + line("收到提议", a)
        + line("双方确认", b)
        + line("快到了", c),
        "两次 accept 分别来自接单人和发单人。第二次授权之后才有 lock 分录。",
        notes("两次本人确认与首次冻结的回执", data["notifications"][:3]),
    )
    changed = json.loads((OUT / "stage-changed.json").read_text("utf8"))
    assert changed["virtual"] and changed["terms"]["backup"] == "不替换"
    assert (
        changed["phase"] == "void"
        and changed["returned"] == 2000
        and changed["paid"] == changed["held"] == 0
    )
    assert (
        changed["text"].split("卖完就算了")[0]
        == data["original"][0].split("没鸡腿饭")[0]
    )
    alternative = (
        '<details class="branch"><summary>评委追问　如果小禾改口说“卖完就算了”呢？</summary>'
        "<p>另开一笔实测，只改最后一句。接单页不再提供「按约换」，接单人选择缺货全退后，系统按原路归还全部积分。</p>"
        + line("允许备选", "退 5 分 · 放款 15 分")
        + line("不允许备选", "退 20 分 · 放款 0 分")
        + '<pre tabindex="0">'
        + e(
            json.dumps(
                {k: changed[k] for k in ("text", "phase", "ledger")},
                ensure_ascii=False,
                indent=2,
            )
        )
        + "</pre></details>"
    )
    fourth = card(
        4,
        "售罄换菜 · #13",
        "鸡腿饭没了，<br>还要再问吗？",
        f"小禾已经同意番茄炒蛋盖饭。接单人按约换菜，上传 12 分的模拟小票。换成其他菜还需另问。",
        "<h2>虚拟积分去了哪里</h2>"
        + line("成交冻结", str(amount) + " 分")
        + line("小票退差", str(refund) + " 分")
        + line("签收放款", f"12 ＋ {q['fee']} ＝ {paid} 分")
        + line("剩余冻结", "0 分"),
        "买到、快到和送达都有记录。送达时仍在担保，找不到饭可以先暂停放款。",
        notes("核对退差、进度和放款回执", data["notifications"][3:8]) + alternative,
    )
    stars = data["stars"]
    outcome = (
        "本单被标记隔离，不计星级。"
        if data["quarantine"]
        else "揭晓后按有效记录计算信用。"
    )
    last = card(
        5,
        "互评与日记 · #14 / #16",
        "花了多少，<br>回头也查得清。",
        f"原定鸡腿饭，实际收到番茄炒蛋盖饭。小禾实付 {paid} 分，退回 {refund} 分。先提交的评价已封存，双方都评完才揭晓。",
        "<h2>本单复盘</h2>"
        + line("实际买到", data["item"])
        + line("小禾给接单人", str(stars["owner"]) + " 星")
        + line("接单人给小禾", str(stars["helper"]) + " 星")
        + "<p>"
        + outcome
        + "</p>",
        '这是一次快速演练。不到一分钟完成也可能触发反刷规则。<a href="rules.html">查看计分和隔离规则</a>　<a href="diaries.html">看其他订单的匿名日记</a>',
        notes(
            "查看本单原始分录与密封互评回执",
            {"ledger": data["ledger"], "reviews": data["notifications"][8:]},
        ),
    )
    menu = "".join(
        f'<a href="#step-{n}">{name}</a>'
        for n, name in enumerate(["说需求", "看协商", "人拍板", "验交付", "查结果"], 1)
    )
    result = f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>五分钟回放 · 一份赶在汇报前的午饭</title><link rel="stylesheet" href="showcase.css"><script defer src="showcase.js"></script>
    <body><header><b><img src="fin.svg" alt="">豚豚互助</b><span>历史回放 · 虚构学生 · 虚拟积分</span><a href="{URL}meal.html?show=1" target="_blank" rel="noopener">切到在线演示 ↗</a></header>
    <nav>{menu}</nav><main>{intro}{second}{third}{fourth}{last}</main>
    <footer><div>同一笔实测记录 · {context[:8]}　/　可用键盘 ← → 翻页　<a href="explain.html">六题讲解</a></div><div class="pager"><button id="prev">← 上一幕</button><span id="number"></span><button id="next">下一幕 →</button></div></footer></body></html>"""
    assert all(
        k not in result.lower()
        for k in (
            "authorization:",
            "bearer ",
            "#guest=",
            "#court=",
            "#pool=",
            "#mediate=",
            "sk-",
        )
    )
    (ROOT / "web/showcase.html").write_text(result, "utf8", newline="\n")


if __name__ == "__main__":
    render()
