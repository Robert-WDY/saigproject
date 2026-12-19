"""Regression of two independent mobile participants. The script drives both roles."""

from loop_browser import SITE, OUT, hit, btn, shot, expect, sync_playwright
import json, sys
from proof import verify

original = [
    "快上实验课了，能帮我捎份番茄炒蛋盖饭到三教一楼吗？不要香菜，12点25前得拿到，饭钱最多16，跑腿最多3。",
    "我还在上课，谁能顺路帮我从西门驿站拿两件小快递，12点半前送到图书馆南门？一共最多给5分，到了发消息别打电话。",
]


def run(indices):
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel="chrome", headless=True)
        for i in indices:
            a = b.new_page(
                viewport={"width": 390, "height": 844}, is_mobile=True, locale="zh-CN"
            )
            a.set_default_timeout(16000)
            errors = []
            a.on("pageerror", lambda err: errors.append(str(err)))
            try:
                one(a, i)
                assert not errors, errors
            except Exception:
                print(a.locator("body").inner_text()[:790], errors, flush=True)
                raise
            finally:
                a.close()
        b.close()


def one(a, i):
    a.goto(SITE)
    a.fill("#ask", original[i])
    hit(a, "talk")
    btn(a, "actAsPeer").wait_for(timeout=65000)
    expect(btn(a, "actAsPeer")).to_be_in_viewport()
    expect(a.locator("#content")).to_contain_text("不打电话")
    t = a.evaluate("T")
    if i == 0:
        assert (
            t["minutes"] == 25
            and t["tip"] == 3
            and t["budget"] == 16
            and "香菜" in t["avoid"]
        )
        assert "番茄" in t["dish"] and t["public"] == dict(site="三教", spot="一楼")
    else:
        assert (
            t["dish"] == "2件小包裹"
            and t["shop"] == "西门驿站"
            and t["minutes"] == 30
            and t["tip"] == 5
            and t["budget"] == 0
        )
        assert t["public"] == dict(site="图书馆", spot="南门")
    shot(a, "11-quick" + str(i))
    hit(a, "actAsPeer")
    btn(a, "yes").wait_for()
    expect(a.locator("#content")).to_contain_text("不打电话")
    hit(a, "yes")
    expect(a.locator("#content")).to_contain_text("你已同意")
    hit(a, "switch")
    btn(a, "agree").wait_for()
    hit(a, "agree")
    expect(a.locator("#content")).to_contain_text("担保中")
    if i:
        expect(a.locator("#content")).to_contain_text("等待取件")
    hit(a, "switch")
    if i:
        hit(a, "collect")
    else:
        hit(a, "bill")
        a.fill("#cost", "12")
        hit(a, "sample")
        hit(a, "buy")
    hit(a, "near")
    hit(a, "photo")
    a.select_option("#spot", "约定处的前台")
    hit(a, "sample")
    hit(a, "drop")
    expect(a.locator("#content")).to_contain_text("等待签收")
    hit(a, "switch")
    btn(a, "receive").wait_for()
    expect(a.locator("#content")).to_contain_text("站内消息")
    expect(a.locator("#content")).to_contain_text("约定处的前台")
    shot(a, "11-arrived" + str(i))
    amount = a.evaluate("O.held")
    if i:
        hit(a, "receive")
    else:
        hit(a, "chat")
        a.fill("#chattext", "三教一楼我没看见饭，具体放在哪儿了？")
        hit(a, "sendChat")
        expect(a.locator("#reply")).to_contain_text("约定处的前台")
        shot(a, "11-where")
        a.locator("#reply [data-a=locate]").click()
        btn(a, "found").wait_for()
        assert a.evaluate("O.held") == amount and a.evaluate("O.phase") == "issue"
        hit(a, "switch")
        a.select_option("#spot", "取餐架上层")
        hit(a, "hint")
        expect(a.locator("#content")).to_contain_text("对方核对回复")
        expect(a.locator("#content")).to_contain_text("放款已暂停")
        hit(a, "switch")
        btn(a, "found").wait_for()
        expect(a.locator("#content")).to_contain_text("接单人已回复")
        expect(a.locator("#content")).to_contain_text("取餐架上层")
        shot(a, "11-hint")
        hit(a, "found")
    btn(a, "star4").wait_for()
    order = a.evaluate(
        "()=>({phase:O.phase,paid:O.paid,held:O.held,returned:O.returned,terms:T,quote:Q,wire:O.wire,receipts:O.receipts,notifications:O.notifications,events:O.events})"
    )
    assert order["paid"] == amount and not order["held"]
    assert len(order["notifications"]) == len(order["events"])
    assert all(verify(w) for w in order["notifications"])
    stages = [e["stage"] for e in order["events"] if "stage" in e]
    if not i:
        assert stages[-3:] == ["locate", "hint", "found"]
    hit(a, "diary")
    expect(a.locator(".story")).to_contain_text("不打电话")
    if not i:
        expect(a.locator(".story")).to_contain_text("取餐架上层")
    print("UI", i, stages, order["paid"], "OK", flush=True)
    (OUT / ("find" + str(i) + ".json")).write_text(
        json.dumps(order, indent=2, ensure_ascii=False), "utf8"
    )


if __name__ == "__main__":
    run(list(map(int, sys.argv[1:])) or [0, 1])
