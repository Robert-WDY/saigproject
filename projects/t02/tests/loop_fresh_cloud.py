"""Replays of the final three independent trials. No browser identity or invite is saved."""

from loop_fresh import DINE, ASK, ASK2, SHY
from loop_browser import SITE, OUT, hit, btn, shot, expect, sync_playwright
from proof import verify
import json, sys


def step(p, a, k):
    hit(p, a)
    btn(p, k).wait_for(timeout=43000)


def result(p, title, inputs, **fields):
    data = p.evaluate(
        """()=>({phase:O.phase,kind:O.kind,terms:T,quote:Q,held:O.held,paid:O.paid,returned:O.returned,item:O.item,wire:O.wire,receipts:O.receipts,notifications:O.notifications,events:O.events,checks:O.checks,reason:O.log.at(-1).text,asked:O.asked})"""
    )
    data.update(virtual=True, original=inputs, **fields)
    assert not data["held"]
    for k in ("wire", "receipts", "notifications"):
        assert all(verify(w) for w in data.get(k, []))
    if data["phase"] == "paid":
        assert len(data["events"]) == len(data["notifications"]) and data["paid"] > 0
    assert len(data["wire"]) >= 2
    (OUT / ("fresh-" + title + ".json")).write_text(
        json.dumps(data, ensure_ascii=False, indent=2), "utf8"
    )
    print(
        title,
        data["phase"],
        data["paid"],
        data.get("returned"),
        len(data["wire"]),
        flush=True,
    )
    return data


def drop(p, spot):
    step(p, "near", "photo")
    hit(p, "photo")
    p.select_option("#spot", spot)
    hit(p, "sample")
    hit(p, "drop")
    expect(p.locator("#content")).to_contain_text("等待签收")
    step(p, "switch", "receive")


def food(p):
    p.fill("#ask", DINE)
    step(p, "talk", "actAsPeer")
    t = p.evaluate("T")
    assert (
        "番茄炒蛋盖饭" in t["backup"] and "香菜" in t["avoid"] and "辣" in t["avoid"]
    ), t
    assert (
        t["public"] == dict(site="图书馆", spot="东门")
        and t["budget"] + t["tip"] == 20
        and t["minutes"] == 20
    ), t
    assert p.evaluate("S.balance===10000 && !O.held")
    shot(p, "fresh-diner")
    step(p, "actAsPeer", "yes")
    expect(p.locator("#content")).to_contain_text("番茄炒蛋盖饭")
    assert "东门" not in p.locator("#content").inner_text()
    hit(p, "yes")
    expect(p.locator("#content")).to_contain_text("你已同意")
    step(p, "switch", "agree")
    assert not p.evaluate("O.held")
    hit(p, "agree")
    expect(p.locator("#content")).to_contain_text("担保中")
    step(p, "switch", "useBackup")
    expect(btn(p, "useBackup")).to_contain_text("番茄炒蛋盖饭")
    hit(p, "useBackup")
    assert p.input_value("#item") == t["backup"] and p.input_value("#cost") == "12"
    p.fill("#cost", "12")
    hit(p, "sample")
    shot(p, "fresh-alternative")
    step(p, "buy", "near")
    for state in ["bought", "delivered", "paid"]:
        actual = p.locator("#content .receiptInfo")
        expect(actual.locator("h2")).to_contain_text("番茄炒蛋盖饭")
        expect(actual).to_contain_text("小票实付 12 分")
        assert p.evaluate("P") == state
        if state == "bought":
            drop(p, "约定入口的门外侧")
        elif state == "delivered":
            shot(p, "fresh-delivery")
            step(p, "receive", "star4")
        else:
            shot(p, "fresh-settled")
    data = result(p, "diner", [DINE])
    assert (
        data["item"] == t["backup"]
        and data["paid"] == 1200 + data["quote"]["fee"] * 100
    )
    assert data["returned"] == 500


def helper(p, which):
    messages = []
    expect(btn(p, "helpNow")).to_be_in_viewport()
    if which == "helper":
        hit(p, "chat")
        for phrase in [ASK, ASK2]:
            p.fill("#chattext", phrase)
            hit(p, "sendChat")
            expect(p.locator("#reply")).to_contain_text("不用链接")
            messages.append(p.locator("#reply").inner_text())
        p.locator("#reply button").click()
    else:
        hit(p, "helpNow")
    if which == "package":
        p.select_option("#fromShop", "西门驿站")
        p.select_option("#toSite", "图书馆")
    p.fill("#waitMinutes", "8")
    p.fill("#byTime", "15")
    p.fill("#myTip", "15")
    step(p, "board", "backRoute")
    assert not p.locator("button[data-a^=volunteer]").count()
    expect(p.locator("#modal")).to_contain_text("达不到")
    step(p, "backRoute", "board")
    p.fill("#myTip", "2")
    step(p, "board", "volunteer0")
    assert p.locator("button[data-a^=volunteer]").count() == 2
    if which == "helper":
        shot(p, "fresh-board")
    step(p, "volunteer0", "yes")
    expect(p.locator("#identity")).to_contain_text("接单人")
    assert p.evaluate("O.solo && !O.held && S.balance===10000 && Q.fee>=2 && Q.eta>=15")
    if which == "decline":
        before = p.evaluate("S.profile.score")
        step(p, "pass", "clear")
        row = result(
            p, which, [], scoreBefore=before, scoreAfter=p.evaluate("S.roster[0].score")
        )
        assert (
            row["phase"] == "no" and row["scoreAfter"] == before and row["asked"] == [1]
        )
        return
    if which == "helper":
        shot(p, "fresh-help")
    hit(p, "yes")
    expect(p.locator("#content")).to_contain_text("你已同意")
    step(p, "switch", "agree")
    assert p.evaluate("!O.held && S.balance===10000")
    step(p, "agree", "actAsPeer")
    assert p.evaluate("O.held>0")
    if which == "package":
        step(p, "actAsPeer", "collect")
        step(p, "collect", "near")
    else:
        step(p, "actAsPeer", "bill")
        hit(p, "bill")
        hit(p, "sample")
        step(p, "buy", "near")
    expect(p.locator("#clockStage")).to_have_text("距约定送达")
    assert p.evaluate(
        "()=>{let [m,s]=document.getElementById('clock').textContent.split(':').map(Number);return m*60+s <= Q.eta*60 && O.due>O.deadline}"
    )
    if which == "helper":
        shot(p, "fresh-clock")
    drop(p, "取餐架上层")
    expect(p.locator("#clockStage")).to_have_text("距自动放款")
    step(p, "receive", "star4")
    expect(p.locator("#clockStage")).to_have_text("互评剩余")
    expect(btn(p, "viewIncome")).to_be_in_viewport()
    if which == "helper":
        shot(p, "fresh-income")
    row = result(p, which, [ASK, ASK2] if messages else [], messages=messages)
    assert (
        row["asked"] == [1]
        and row["paid"] == (row["quote"]["fee"] + row["quote"]["cost"]) * 100
    )
    assert "minFee" not in json.dumps(row["wire"])
    hit(p, "viewIncome")
    expect(p.locator("#identity")).to_contain_text("接单人")
    assert p.evaluate("S.balance===10000+O.paid")
    if which == "helper":
        shot(p, "fresh-paid")


def shy(p):
    hit(p, "prefs")
    p.select_option("#privacy", "严格")
    hit(p, "settings")
    p.wait_for_selector("dialog", state="hidden")
    p.fill("#ask", SHY)
    p.check("#quoteOnly")
    hit(p, "talk")
    pick = p.locator("button[data-a^=pickOne]").first
    pick.wait_for(timeout=45000)
    assert p.evaluate("!O.held && O.compareOnly")
    pick.click()
    step(p, "actAsPeer", "yes")
    stages = [p.evaluate("S.address")]
    assert p.evaluate("O.fit.range && !('same' in O.fit) && !('detour' in O.fit)")
    hit(p, "yes")
    expect(p.locator("#content")).to_contain_text("你已同意")
    step(p, "switch", "agree")
    hit(p, "agree")
    expect(p.locator("#content")).to_contain_text("担保中")
    step(p, "switch", "collect")
    stages.append(p.evaluate("S.address"))
    step(p, "collect", "near")
    step(p, "near", "photo")
    stages.append(p.evaluate("S.address"))
    hit(p, "photo")
    p.select_option("#spot", "面对约定入口的左侧")
    hit(p, "sample")
    hit(p, "drop")
    expect(p.locator("#content")).to_contain_text("等待签收")
    step(p, "switch", "locate")
    step(p, "locate", "found")
    due = p.evaluate("O.due")
    amount = p.evaluate("Q.fee*100")
    assert 0 < amount <= 300
    step(p, "switch", "hint")
    p.select_option("#spot", "面对约定入口的左侧")
    hit(p, "hint")
    btn(p, "hint").wait_for(state="detached")
    expect(p.locator("#content")).to_contain_text("对方核对回复")
    step(p, "switch", "clarify")
    expect(p.locator("#askPoint")).to_contain_text(
        "是在入口外的台阶边、门外，还是门里？"
    )
    assert p.eval_on_selector_all(
        "#askPoint label span",
        "els=>els.length===4&&els.every(x=>x.clientWidth>=x.scrollWidth)",
    )
    p.locator("#askPoint").scroll_into_view_if_needed()
    shot(p, "fresh-question")
    hit(p, "chat")
    p.fill("#chattext", "是台阶边还是门里面？")
    step(p, "sendChat", "recheck_inside")
    shot(p, "fresh-follow")
    hit(p, "recheck_inside")
    expect(p.locator("#content")).to_contain_text("已发站内询问")
    step(p, "switch", "hint")
    expect(p.locator("#content")).to_contain_text("台阶边")
    assert set(p.locator("#spot option").all_text_contents()[1:4]) == {
        "约定入口外的台阶边",
        "约定入口的门内侧",
        "约定入口的门外侧",
    }
    p.select_option("#spot", "约定入口外的台阶边")
    hit(p, "hint")
    btn(p, "hint").wait_for(state="detached")
    expect(p.locator("#content")).to_contain_text("放款已暂停")
    step(p, "switch", "found")
    expect(p.locator("#content")).to_contain_text("约定入口外的台阶边")
    assert p.evaluate("O.due") == due and p.evaluate("O.held===Q.fee*100 && !O.paid")
    shot(p, "fresh-reply")
    step(p, "found", "star4")
    row = result(p, "shy", [SHY, "是台阶边还是门里面？"], stages=stages)
    assert len(row["checks"]) == 2 and row["paid"] == amount
    assert stages == ["校园公共区", "图书馆", "图书馆 · 东门"], stages
    assert "台阶边" not in json.dumps(row["notifications"], ensure_ascii=False)
    hit(p, "switch")
    expect(p.locator("#identity")).to_contain_text("接单人")
    assert p.evaluate("S.address") == "授权已结束"


def run(names):
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel="chrome", headless=True)
        failed = []
        for n in names:
            p = b.new_page(
                viewport={"width": 390, "height": 844}, is_mobile=True, locale="zh-CN"
            )
            p.set_default_timeout(14000)
            errors = []
            p.on("pageerror", lambda x: errors.append(str(x)))
            try:
                p.goto(SITE)
                p.wait_for_selector("#ask")
                if n == "diner":
                    food(p)
                elif n == "shy":
                    shy(p)
                else:
                    helper(p, n)
                assert not errors, errors
            except Exception as exc:
                print(
                    n,
                    str(exc)[:280],
                    p.locator("body").inner_text()[:550],
                    errors,
                    flush=True,
                )
                failed.append(n)
            finally:
                p.close()
        b.close()
        assert not failed, failed


if __name__ == "__main__":
    run(sys.argv[1:] or ["diner", "helper", "shy", "decline", "package"])
