"""Check a guest buying an optional discount while already at the payment step."""

import argparse
from contextlib import nullcontext

from browser import ROOT, service, sync_playwright, expect, click, closed, fill, go


def main(url, engine):
    directory = ROOT.parent / "state/t03-build" / ("checkout-" + engine + ("-public" if url else ""))
    directory.mkdir(exist_ok=True, parents=True)
    errors = []
    with nullcontext(url) if url else service() as base, sync_playwright() as pw:
        b = getattr(pw, engine).launch()
        timeout = 25000 if url else 7600
        expect.set_options(timeout=timeout)

        def window(phone=False):
            p = b.new_page(
                locale="zh-CN",
                viewport=({"width": 390, "height": 844} if phone else {"width": 1400, "height": 900}),
                has_touch=phone,
                is_mobile=phone,
            )
            p.set_default_timeout(timeout)
            p.on("pageerror", lambda err: errors.append(str(err)))
            return p

        def shot(page, name):
            page.wait_for_timeout(280)
            page.screenshot(
                path=str(directory / (name + ".png")),
                animations="disabled",
                style="#toast{display:none!important}",
            )

        owner = window()
        guest = window(True)
        try:
            owner.goto(base)
            owner.wait_for_selector(".work")
            room = owner.url.split("#owner/")[1].split("/")[0]
            guest.goto(base + "#guest/" + room + "/web/menu?seat=9")
            go(owner, "book")
            expect(owner.locator("#cashLedger")).to_be_visible()
            baseline = owner.locator(".stats strong").all_text_contents()
            assert len(baseline) == 4
            click(guest, "increase")
            click(guest, "checkout")
            fill(guest, billNote="不要葱，酱分开")
            expect(guest.locator(".at-checkout")).to_contain_text("可省 ¥5.1")
            expect(guest.locator(".at-checkout")).to_contain_text("含购券共付 ¥12.9")
            shot(guest, "01-savings")
            click(guest, "checkout-offer")
            expect(guest.locator("dialog")).to_contain_text("两笔合计¥12.9")
            shot(guest, "02-price")
            go(owner, "menu")
            first = owner.locator(".dish-row").first
            click(owner, "toggle-dish", root=".dish-row")
            expect(first).to_contain_text("恢复")
            click(guest, "confirm-step")
            expect(guest.locator("#formError")).to_contain_text("售罄")
            click(guest, "back-step")
            expect(guest.locator(".cart-item").first).to_contain_text("库存不足")
            expect(guest.locator("#ticketSelect option")).to_have_count(1)
            expect(guest.locator(".at-checkout")).to_have_count(0)
            click(owner, "toggle-dish", root=".dish-row")
            expect(guest.locator(".at-checkout")).to_be_visible()
            print("买券确认时突然售罄，未扣券款，恢复后同一结账页可继续", flush=True)
            click(guest, "checkout-offer")
            click(guest, "confirm-step")
            expect(guest.locator("#ticketSelect")).to_contain_text("街坊午餐券")
            expect(guest.locator("#seat")).to_have_value("9")
            expect(guest.locator("#billNote")).to_have_value("不要葱，酱分开")
            expect(guest.locator(".total-line")).to_contain_text("¥3")
            shot(guest, "03-applied")
            go(owner, "book")
            expect(owner.locator("#cashLedger .list-row").first).to_contain_text("购券")
            expect(owner.locator("#cashLedger .list-row").first).to_contain_text("9.9")
            expect(owner.locator("#byChannel")).to_contain_text("1 张付费券未用")
            click(guest, "check-bill")
            expect(guest.locator("dialog")).to_contain_text("模拟支付 ¥3")
            click(guest, "confirm-step")
            expect(guest.locator(".guest-order")).to_contain_text("9 桌")
            expect(guest.locator(".guest-order")).to_contain_text("¥12.9")
            expect(owner.locator("#cashLedger .list-row").first).to_contain_text("餐费")
            expect(owner.locator("#cashLedger .list-row").first).to_contain_text("¥3")
            expect(owner.locator("#byChannel")).not_to_contain_text("1 张付费券未用")
            print(
                "自选购券 ¥9.9，带回 9 桌和备注，餐单再付 ¥3，售券款和餐费分别入账",
                flush=True,
            )
            click(guest, "order", root=".guest-order")
            expect(guest.locator("#orderDetail")).to_contain_text("购券 ¥9.9 ＋ 本单补款 ¥3，合计 ¥12.9")
            shot(guest, "04-receipt")
            click(guest, "refund")
            click(guest, "confirm-step")
            closed(guest)
            click(guest, "wallet", root=".guest-nav")
            expect(guest.locator(".voucher")).to_contain_text("街坊午餐券")
            click(guest, "return-ticket")
            click(guest, "confirm-step")
            closed(guest)
            expect(owner.locator("#cashLedger .list-row").first).to_contain_text("退券")
            expect(owner.locator(".stats strong")).to_have_text(baseline)
            expect(owner.locator("main")).to_contain_text("本期已退 ¥12.9")
            expect(guest.locator(".voucher")).to_have_count(0)
            print("取消退回原券后可继续退券，四笔收退款之后金额恢复原值", flush=True)
            click(guest, "goto", "menu", root=".guest-nav")
            click(guest, "increase")
            click(guest, "ask")

            def ask(question):
                fill(guest, askText=question)
                click(guest, "ask-go")

            answer = guest.locator("#answer")
            ask("两个人十块以内")
            expect(answer).to_contain_text("至少需要 ¥12")
            expect(answer.locator("button")).to_have_count(0)
            ask("对芝麻过敏，可以吃什么")
            expect(answer).to_contain_text("先向店员核实")
            expect(answer.locator("button")).to_have_count(0)
            ask("三人每人十五元，不要葱")
            expect(answer).to_contain_text("每人不超 ¥15")
            expect(answer).not_to_contain_text("葱油拌面")
            expect(answer).not_to_contain_text("热干面")
            expect(answer).to_contain_text("番茄鸡蛋面 × 1")
            expect(answer).to_contain_text("猪肉炸酱面 × 1")
            expect(answer).to_contain_text("特色酸辣面 × 1")
            expect(answer).to_contain_text("¥35")
            ask("两个人三十元以内不辣")
            expect(answer).to_contain_text("总预算 ¥30")
            expect(answer).to_contain_text("番茄鸡蛋面")
            expect(answer).to_contain_text("葱油拌面")
            expect(answer).to_contain_text("¥26")
            expect(answer).not_to_contain_text("牛肉")
            shot(guest, "05-for-two")
            click(guest, "pick-meal")
            expect(guest.locator("#sheet-title")).to_contain_text("替换")
            click(guest, "close")
            expect(guest.locator(".cart-count")).to_contain_text("1")
            click(guest, "ask")
            click(guest, "ask-example", "两个人三十元以内不辣")
            click(guest, "pick-meal")
            click(guest, "confirm-step")
            expect(guest.locator(".cart-item")).to_have_count(2)
            expect(guest.locator(".total-line")).to_contain_text("¥26")
            expect(guest.locator("#seat")).to_have_value("9")
            print(
                "多人问菜单区分总预算和人均，核对忌口、过敏提示、保留原单、确认替换和桌号",
                flush=True,
            )
            other = window()
            other.goto(base)
            other.wait_for_selector(".work")
            assert room not in other.url
            go(other, "book")
            expect(other.locator("#cashLedger")).not_to_contain_text("退券")
            print("独立浏览器进入另一示例店，看不到上一家收退款记录", flush=True)
            assert not errors, errors
        except Exception:
            for name, p in [("guest", guest), ("owner", owner)]:
                shot(p, "debug-" + name)
            raise
        finally:
            for ctx in b.contexts:
                ctx.close()
            b.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url")
    parser.add_argument("--engine", default="chromium")
    options = parser.parse_args()
    main(options.url, options.engine)
