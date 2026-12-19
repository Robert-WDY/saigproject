"""A second isolated shop, simulated checkout to weekly feedback. No real external sends."""

import argparse, contextlib, time
from pathlib import Path
from browser import service, read_code, click, go, closed, fill, expect, sync_playwright, Image, zxingcpp


def test(url, folder):
    folder.mkdir(exist_ok=True, parents=True)
    expect.set_options(timeout=15000)
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        o = b.new_page(viewport={"width": 1350, "height": 940})
        g = b.new_page(viewport={"width": 390, "height": 844})
        h = b.new_page(viewport={"width": 375, "height": 812})
        errors = []
        for p in [o, g, h]:
            p.set_default_timeout(12500)
            p.on("pageerror", lambda e: errors.append(str(e)))

        def snap(page, k):
            page.wait_for_timeout(260)
            page.screenshot(
                path=str(folder / (k + ".png")), animations="disabled", style="#toast{display:none!important}"
            )

        try:
            o.goto(url)
            go(o, "links")
            for seat, page in [(3, g), (8, h)]:
                click(o, "quick-table", seat)
                address = read_code(o.locator("dialog .qr"))
                assert f"seat={seat}" in address
                page.goto(address)
                expect(page.locator(".store-photo")).to_contain_text(str(seat) + " 桌")
                click(o, "close")
            snap(g, "table")
            go(o, "members")
            click(o, "benefit")
            fill(o, goal=2, bonus=3, inactive=3)
            click(o, "save-benefit")
            closed(o)
            click(g, "dictate")
            fill(g, speech="两碗炸酱面，一碗宽面不要辣加个蛋")
            click(g, "spoken")
            expect(g.locator("#seat")).to_have_value("3")
            expect(g.locator("#budget")).to_contain_text("¥39")
            g.select_option("#payMethod", "支付宝")
            snap(g, "cart")
            click(g, "check-bill")
            click(g, "confirm-step")
            expect(g.locator(".guest-order").first).to_contain_text("支付宝")
            click(g, "add-course")
            g.get_by_role("button", name="增加豆奶", exact=True).click()
            click(g, "checkout")
            expect(g.locator("#seat")).to_have_value("3")
            g.select_option("#payMethod", "银行卡")
            click(g, "check-bill")
            click(g, "confirm-step")
            expect(g.locator(".guest-order").first).to_contain_text("加菜 #")
            expect(g.locator(".guest-order").first).to_contain_text("¥3")
            click(h, "increase")
            click(h, "checkout")
            expect(h.locator("#seat")).to_have_value("8")
            click(h, "empty-cart")
            go(o, "orders")
            card = o.locator(".order-card").filter(has_text="一碗宽面")
            expect(card).to_have_count(1)
            oid = card.get_attribute("data-order")
            for _ in range(3):
                click(o, "step", oid)
            expect(g.locator(".guest-order").last).to_contain_text("已完成")
            click(g, "wallet", root=".guest-nav")
            expect(g.locator("main")).to_contain_text("集章奖励")
            click(g, "goto", "account", root=".guest-nav")
            click(g, "join")
            click(g, "consent", "站内信")
            click(g, "consent", "")
            click(g, "consent", "站内信")
            click(g, "wallet", root=".guest-nav")
            expect(g.locator("main")).to_contain_text("订阅礼")
            print("3 桌与 8 桌码、口述转写加购、支付宝和银行卡加菜、交付集章及订阅赠券通过")
            go(o, "reviews")
            for ch, phrase in [("mt", "汤洒了一袋子"), ("elm", "打包漏了一个卤蛋")]:
                click(h, "channel", ch)
                h.wait_for_url("**/" + ch + "/menu*")
                click(h, "platform-reviews")
                click(h, "fake-review")
                fill(h, **{"fake-text": phrase})
                start = time.monotonic()
                click(h, "send-fake")
                expect(o.locator("#reviewRows")).to_contain_text(phrase)
                print(ch, "到店主页面毫秒", round(1000 * (time.monotonic() - start)))
                click(o, "inbox")
                expect(o.locator("dialog")).to_contain_text(phrase)
                o.locator("#inbox-items .divider").filter(has_text=phrase).locator("button").click()
                draft = o.locator("#replyText").input_value()
                click(o, "quick-reply")
                expect(h.locator("#wall-list")).to_contain_text(draft)
                click(h, "close")
            click(o, "week-review")
            expect(o.locator("dialog")).to_contain_text("包装")
            snap(o, "weekly")
            click(o, "close")
            go(o, "media")
            click(o, "media-tab", "menu")
            o.locator("details").filter(has=o.locator("[data-do=compose]")).locator("summary").click()
            click(o, "compose")
            expect(o.locator("#proof")).to_have_attribute("data-ready", "yes")
            snap(o, "studio")
            o.select_option("#styleView", "2")
            expect(o.locator("#proof")).to_have_attribute("data-ready", "yes")
            with o.expect_download() as dl:
                click(o, "save-poster")
            dl.value.save_as(folder / "poster.png")
            qr = zxingcpp.read_barcode(Image.open(folder / "poster.png"))
            assert qr and "#guest/" in qr.text and "k=" not in qr.text
            click(o, "post-now")
            closed(o)
            click(g, "goto", "menu", root=".guest-nav")
            click(g, "feed")
            for index in (0, 1):
                click(g, "feed", index, root="dialog")
                click(g, "read-story")
                expect(g.locator("#article")).to_have_attribute("width", "1080")
                click(g, "like-story")
                expect(g.locator("dialog")).to_contain_text("已喜欢")
                if index == 0:
                    click(g, "feed", 0, root="dialog")
            snap(g, "story")
            click(g, "visit-story")
            expect(o.locator("main")).to_contain_text("累计阅读 1 · 喜欢 1 · 进菜单 1")
            print("双平台评价回写、周分析、双端发图、海报二维码实解及互动统计通过")
            go(o, "book")
            click(o, "period", "7")
            expect(o.locator("main")).to_contain_text("同比")
            snap(o, "report")
            click(o, "manual")
            fill(o, speech="今个搞了二十斤面条六十块，房租三百块，临时工八十块，现金收哒五百块")
            click(o, "parse")
            for i, m in enumerate(["60", "300", "80", "500"]):
                expect(o.locator(f"#money{i}")).to_have_value(m)
            click(o, "pre-ledger")
            click(o, "confirm-step")
            closed(o)
            go(o, "stock")
            click(o, "weather")
            o.select_option("#scenario", "节假日")
            o.select_option("#weather", "下雨")
            fill(o, extra=6)
            click(o, "save-weather")
            expect(o.locator("main")).to_contain_text("预计下雨")
            expect(o.locator("main")).to_contain_text("不隔夜")
            snap(o, "stock")
            print("武汉口语文本拆账、可视化同比、节假日与下雨参考及不隔夜备料通过")
            assert not errors, errors
        except Exception:
            print(errors)
            for name, p in [("owner", o), ("diner", g), ("other", h)]:
                print(
                    name,
                    p.locator("dialog").inner_text()[-200:]
                    if p.locator("dialog").is_visible()
                    else p.url.split("#")[-1].split("/")[-1],
                )
                snap(p, name)
            raise
        finally:
            b.close()


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--url")
    args.add_argument("--folder", type=Path, default=Path("state/t03-build/shift"))
    opt = args.parse_args()
    with contextlib.nullcontext(opt.url) if opt.url else service() as url:
        test(url, opt.folder)
