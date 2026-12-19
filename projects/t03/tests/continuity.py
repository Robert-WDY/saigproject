"""Cross-device pairing, in-progress work, reconnects, refunds and the counter."""

import argparse
import json
from contextlib import nullcontext
import time

from browser import (
    ROOT,
    click,
    closed,
    expect,
    fill,
    go,
    read_code,
    service,
    sync_playwright,
)


def main(url=None):
    remote = bool(url)
    expect.set_options(timeout=16000 if remote else 6500)
    output = ROOT.parent / ("state/t03-build/second-live" if remote else "state/t03-build/second")
    output.mkdir(exist_ok=True, parents=True)
    events = []

    def passed(s):
        print(s, flush=True)
        events.append(s)

    with nullcontext(url) if remote else service() as addr, sync_playwright() as pw:
        b = pw.chromium.launch()
        problems = []

        def create(w=390, h=844):
            ctx = b.new_context(viewport=dict(width=w, height=h), locale="zh-CN")
            ctx.set_default_timeout(20000 if remote else 5500)
            ctx.on("page", lambda p: p.on("pageerror", lambda m: problems.append(str(m))))
            return ctx.new_page()

        o = create(1300, 930)
        o.goto(addr)
        o.wait_for_selector(".work")
        click(o, "entrances")
        with o.expect_popup() as pop:
            click(o, "simulate")
        sample = pop.value
        sample.wait_for_selector(".guest-order")
        assert "demo=1" in sample.url
        # A popup shares its browser context with the opener. Move only the simulated
        # diner's credential into a separate network context for the disconnect test.
        sample_url = sample.url
        demo = sample.evaluate("()=>Object.entries(localStorage).filter(([k])=>k.endsWith('.demo'))")
        sample.close()
        sample = create()
        sample.add_init_script("for(const [k,v] of " + json.dumps(demo) + ")localStorage.setItem(k,v)")
        sample.goto(sample_url)
        sample.wait_for_selector(".guest-order")
        click(o, "close")
        go(o, "links")
        fill(o, tableCode="8")
        click(o, "table-qr")
        url = read_code(o.locator("dialog .qr"))
        click(o, "close")
        assert "seat=8" in url
        g = create(375, 812)
        g.goto(url)
        click(o, "show-qr", "cashier")
        cash = create()
        cash.goto(read_code(o.locator("dialog .qr")))
        cash.wait_for_selector(".register")
        click(o, "close")
        click(o, "show-qr", "kitchen")
        k = create(1150, 850)
        k.goto(read_code(o.locator("dialog .qr")))
        click(o, "close")
        g.wait_for_selector(".guest-app")
        guest_id = g.locator(".brand small").inner_text().split(" · ")[-1]
        click(g, "goto", "account", root=".guest-nav")
        click(g, "join")
        expect(g.locator(".member-card")).to_contain_text("会员")
        expect(g.locator("main")).to_contain_text("未订阅")
        click(g, "profile")
        month = time.localtime().tm_mon
        g.select_option("#birthMonth", f"m{month:02d}")
        g.select_option("#birthDay", "d01")
        click(g, "profile-save")
        closed(g)
        click(g, "consent", "站内信")
        go(o, "members")
        person = o.locator(".member-row").filter(has_text=guest_id)
        expect(person).to_contain_text("可提醒")
        person.locator("input").check()
        click(o, "preview-msg")
        click(g, "consent", "")
        expect(g.locator("main")).to_contain_text("未订阅")
        click(o, "send-msg")
        expect(o.locator("#formError")).to_contain_text("本次未发送")
        click(o, "close")
        click(g, "consent", "站内信")
        expect(person).to_contain_text("通知已开启")
        person.locator("input").check()
        click(o, "preview-msg")
        click(o, "send-msg")
        expect(g.locator("#guestNews .inbox-letter")).to_have_count(1)
        passed("一步入会，独立授权，预览时退订拦截，重新同意后仅进模拟收件箱")
        click(g, "pair")
        click(g, "pair-create")
        code = g.locator(".digits").inner_text()
        click(g, "close")
        second = create()
        second.goto(url.replace("/web/menu", "/elm/account"))
        second_id = second.locator(".brand small").inner_text().split(" · ")[-1]
        click(second, "goto", "offers", root=".guest-nav")
        second.locator(".voucher").filter(has_text="过早尝鲜券").get_by_role("button").click()
        click(second, "confirm-step")
        expect(second.locator(".voucher")).to_have_count(1)
        click(second, "goto", "account", root=".guest-nav")
        click(second, "pair")
        fill(second, pairIn=code)
        click(second, "pair-enter")
        expect(second.locator(".brand small")).to_contain_text(guest_id)
        click(second, "switch-account")
        expect(second.locator(".brand small")).to_contain_text(second_id)
        click(second, "wallet", root=".guest-nav")
        expect(second.locator(".voucher")).to_contain_text("过早尝鲜券")
        click(second, "goto", "account", root=".guest-nav")
        click(second, "switch-account")
        expect(second.locator(".brand small")).to_contain_text(guest_id)
        passed("换设备时保留原账号的券，可切回，两边权益互不合并")
        click(second, "wallet", root=".guest-nav")
        expect(second.locator(".voucher").filter(has_text="生日月")).to_have_count(1)
        expect(second.locator(".voucher").filter(has_text="订阅礼")).to_have_count(1)
        click(g, "wallet", root=".guest-nav")
        g.locator(".voucher").filter(has_text="生日月").locator("[data-do=apply-ticket]").click()
        click(g, "increase")
        click(g, "checkout")
        expect(g.locator("#seat")).to_have_value("8")
        expect(g.locator("#budget")).to_contain_text("¥13")
        click(g, "check-bill")
        click(g, "confirm-step")
        expect(g.locator(".guest-order")).to_contain_text("8 桌")
        expect(second.locator(".voucher")).to_have_count(1)
        expect(second.locator(".voucher")).to_contain_text("订阅礼")
        click(g, "order", root=".guest-order")
        click(g, "amend")
        fill(g, newSeat="12", newNote="换桌了，葱花另放")
        click(g, "confirm-step")
        expect(g.locator("#orderDetail")).to_contain_text("12 桌")
        expect(k.locator(".order-card").filter(has_text="葱花另放")).to_contain_text("12 桌")
        passed("出餐前换桌并改备注，后厨收到修改标识")
        click(g, "refund")
        click(g, "confirm-step")
        expect(second.locator(".voucher").filter(has_text="生日月")).to_have_count(1)
        expect(g.locator(".guest-order")).to_contain_text("已退款")
        passed("跨浏览器账号关联，桌码带入8桌，生日券线上抵扣5元，未制作取消后退券")
        second.locator(".voucher").filter(has_text="生日月").locator("[data-do=show-code]").click()
        second.wait_for_selector(".ticket-code")
        code = read_code(second.locator("dialog .qr"))
        click(cash, "counter-order")
        click(cash, "increase", root=".counter-menu")
        fill(cash, billCode=code, billNote="打包不要葱")
        click(cash, "verify")
        expect(cash.locator("#verification")).to_contain_text("查验通过")
        click(cash, "check-bill")
        click(cash, "confirm-step")
        expect(cash.locator("#orderDetail")).to_contain_text("¥13")
        click(cash, "close")
        expect(cash.locator("main .list-row")).to_have_count(1)
        expect(g.locator(".guest-order").first).to_contain_text("¥13")
        assert not cash.locator("[data-do=refund]").count()
        cash.screenshot(path=str(output / "cashier.png"))
        go(o, "orders")
        order = o.locator(".order-card").filter(has_text="打包不要葱")
        oid = order.get_attribute("data-order")
        click(o, "step", oid)
        click(g, "order", oid)
        expect(g.locator("#orderDetail")).to_have_attribute("data-state", "cooking")
        click(g, "help")
        fill(g, reason="漏写了，麻烦再多一双筷子")
        click(g, "submit-help")
        closed(g)
        expect(o.locator(".order-card").filter(has_text="打包不要葱")).to_contain_text("顾客求助")
        click(o, "order", oid)
        click(o, "resolve-help")
        fill(o, reason="好的，出餐会多放一双")
        click(o, "submit-help")
        closed(o)
        expect(g.locator(".guest-order").first).to_contain_text("多放一双")
        click(o, "step", oid)
        expect(order.locator(".step")).to_have_text("已取餐")
        click(o, "step", oid)
        expect(g.locator(".guest-order").first).to_contain_text("已完成")
        click(g, "goto", "account", root=".guest-nav")
        expect(g.locator(".balance")).to_have_text("13")
        passed("独立收银代点并验券，制作中求助，店主回应，交付后得13分")
        click(g, "goto", "menu", root=".guest-nav")
        click(g, "ask")
        fill(g, askText="15元以内不辣")
        click(g, "ask-go")
        expect(g.locator("#answer")).to_contain_text("番茄鸡蛋面")
        assert "香辣牛肉面" not in g.locator("#answer").inner_text()
        click(g, "add-from-modal")
        click(g, "checkout")
        g.check("#usePoints")
        expect(g.locator("#budget")).to_contain_text("¥12.7")
        click(g, "check-bill")
        click(g, "confirm-step")
        expect(g.locator(".guest-order").first).to_contain_text("¥12.7")
        go(o, "orders")
        item = o.locator(".order-card.new").filter(has_text="番茄鸡蛋面").filter(has_text="12 桌")
        follow = item.get_attribute("data-order")
        click(o, "order", follow)
        click(o, "refund")
        fill(o, reason="已和顾客确认，退单重下")
        click(o, "confirm-step")
        closed(o)
        click(g, "goto", "account", root=".guest-nav")
        expect(g.locator(".balance")).to_have_text("13")
        passed("口味预算推荐、积分抵扣、店主退单后原积分恢复")
        go(o, "today")
        o.context.set_offline(True)
        click(sample, "write", root=".guest-order")
        click(sample, "stars", "1")
        fill(sample, reviewInput="凉透了，少了一份鸡蛋")
        click(sample, "submit-review")
        expect(sample.locator("#orderDetail")).to_contain_text("等待店主回复")
        o.context.set_offline(False)
        o.bring_to_front()
        expect(o.locator("#attention")).to_contain_text("2 条", timeout=15000)
        click(o, "review", root="#attention")
        expect(o.locator("dialog")).to_contain_text("凉透了")
        if not remote:
            # The guest can receive a WebSocket update before the owner sees
            # the HTTP acknowledgement. Do not let it replace a newer form.
            o.evaluate("""() => {const network=window.fetch;window.fetch=async(...args)=>{
                const r=await network(...args);
                if(String(args[0]).endsWith('/reply'))await new Promise(ok=>setTimeout(ok,1250));
                return r;
            }}""")
        click(o, "preview-reply")
        click(o, "confirm-step")
        expect(sample.locator("#orderDetail")).to_contain_text("店主回复")
        click(o, "close")
        passed("店主离线期间顾客投诉，恢复后补收并同步给原订单")
        click(sample, "close")
        # Count Web Audio signals in a headless browser without issuing an
        # operating system notification or changing the user's sound settings.
        o.evaluate("""() => {
            Object.defineProperty(window,'Notification',{value:{permission:'denied'}});
            window.tones=[];
            const begin=OscillatorNode.prototype.start;
            OscillatorNode.prototype.start=function(...args){
                window.tones.push(this.frequency.value);
                return begin.apply(this,args);
            };
        }""")
        click(o, "notify")
        expect(o.locator("[data-do=notify]")).to_have_attribute("aria-pressed", "true")
        assert o.evaluate("window.tones") == [784, 1046]
        o.evaluate("window.tones=[]")
        click(o, "manual")
        fill(o, speech="进了三斤牛肉")
        click(sample, "write", root=".guest-order")
        click(sample, "stars", "1")
        fill(sample, reviewInput="没按备注做，还漏发了小菜")
        click(sample, "submit-review")
        expect(o.locator("#dialogNews")).to_contain_text("新差评")
        assert o.evaluate("window.tones") == [784, 1046]
        passed("禁用桌面通知时，店主记账中仍有页内提醒，新差评触发一次双音铃")
        with o.expect_popup() as popped:
            o.locator("#dialogNews a").click()
        followup = popped.value
        expect(followup.locator("dialog")).to_contain_text("漏发了小菜")
        fill(followup, replyText="抱歉，麻烦电话联系 00000000000")
        click(followup, "preview-reply")
        click(followup, "confirm-step")
        expect(followup.locator("#formError")).to_contain_text("隐私")
        expect(sample.locator("#orderDetail")).to_contain_text("等待店主回复")
        click(followup, "back-step")
        fill(followup, replyText="抱歉，我们会复核配菜和备注。")
        click(followup, "preview-reply")
        click(followup, "confirm-step")
        expect(sample.locator("#orderDetail")).to_contain_text("我们会复核配菜")
        expect(o.locator("#speech")).to_have_value("进了三斤牛肉")
        passed("提醒新窗口直达对应评价，拦截含电话的回复，保留原记账输入")
        for ctx in b.contexts:
            ctx.close()
        b.close()
        assert not problems, problems
    (output / "report.json").write_text(json.dumps(events, ensure_ascii=False, indent=2), "utf8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url")
    main(parser.parse_args().url)
