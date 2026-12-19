"""Check same-screen demonstration, role switching, and persistence in a real browser."""

import argparse
from contextlib import nullcontext
from browser import ROOT, click, expect, fill, read_code, service, sync_playwright


def run(url=None, engine="chromium"):
    out = ROOT.parent / "state/t03-build" / (("paired-live-" if url else "paired-") + engine)
    out.mkdir(exist_ok=True, parents=True)
    errors = []
    with nullcontext(url) if url else service() as base, sync_playwright() as pw:
        b = getattr(pw, engine).launch()
        c = b.new_context(viewport={"width": 1536, "height": 948}, locale="zh-CN")
        p = c.new_page()
        p.on("pageerror", lambda err: errors.append(str(err)))
        p.on(
            "console",
            lambda m: (
                errors.append(m.text)
                if m.type == "error" and "Failed to load resource" not in m.text
                else None
            ),
        )
        p.set_default_timeout(22000 if url else 6300)
        expect.set_options(timeout=22000 if url else 6300)

        def side(key):
            p.locator('[data-side="' + key + '"]').click()
            return frame(key)

        def frame(key):
            loc = p.locator('iframe[name="t03-' + key + '"]')
            loc.wait_for(state="attached")
            return loc.element_handle().content_frame()

        def shot(k):
            p.wait_for_timeout(330)
            p.screenshot(
                path=str(out / (k + ".png")),
                animations="disabled",
                style="#toast{display:none!important}",
            )

        try:
            p.goto(base + "try.html")
            owner = frame("owner")
            guest = frame("guest")
            expect(owner.locator(".connection").first).to_have_text("实时同步")
            expect(guest.locator(".voucher")).to_have_count(3)
            assert owner.url.split("#")[1].split("/")[1] == guest.url.split("#")[1].split("/")[1]
            shot("01-trial")
            guest.locator(".voucher").filter(has_text="街坊午餐券").get_by_role("button").click()
            click(guest, "confirm-step")
            expect(guest.locator("h2").first).to_have_text("我的券包")
            click(guest, "channel", "web")
            click(guest, "show-code")
            code = read_code(guest.locator("dialog .qr"))
            cash = side("cashier")
            click(cash, "cashier")
            fill(cash, billGross="18", billCode=code)
            click(cash, "verify")
            expect(cash.locator("#verification")).to_contain_text("查验通过")
            click(cash, "check-bill")
            expect(cash.locator(".total-line")).to_contain_text("¥3")
            click(cash, "confirm-step")
            expect(guest.locator("#sheet-title")).to_have_text("已核销")
            shot("02-used")
            print(
                "同屏顾客美团买券、切门店网页出码、独立收银核销、原券即时变更",
                flush=True,
            )
            sample = side("sample")
            side("owner")
            expect(sample.locator(".brand small")).to_contain_text("小禾体验")
            click(sample, "write", root=".guest-order")
            click(sample, "stars", 1)
            fill(sample, reviewInput="少装了卤蛋，请帮忙看看。")
            click(sample, "submit-review")
            expect(p.locator("#complaints")).to_have_text("2")
            expect(sample.locator("#orderDetail")).to_contain_text("等待店主回复")
            expect(owner.locator("#attention")).to_contain_text("漏送少件")
            shot("03-synchronised")
            click(owner, "review", root="#attention")
            fill(owner, replyText="很抱歉漏装了卤蛋，我们会立即核对清单，和您确认补送。")
            click(owner, "preview-reply")
            click(owner, "confirm-step")
            expect(sample.locator("#orderDetail")).to_contain_text("和您确认补送")
            click(owner, "arrange")
            owner.locator("label.field").filter(has_text="卤鸡蛋").locator("select").select_option("1")
            click(owner, "send-remedy")
            expect(sample.locator("#orderDetail")).to_contain_text("后厨待接")
            k = side("kitchen")
            expect(k.locator(".remedies")).to_contain_text("卤鸡蛋")
            shot("04-kitchen")
            for index, stage in enumerate(["处理中", "已备好", "已交付"]):
                expect(k.locator(".remedies button").first).to_have_text(
                    ["接补单", "已备好", "补单已交付"][index]
                )
                click(k, "remedy-step")
                expect(sample.locator("#orderDetail")).to_contain_text("卤鸡蛋 × 1 · " + stage)
            print("同屏收到顾客差评、店主确认回单、厨房补送、顾客可见进度", flush=True)
            side("owner")
            expect(owner.locator("#orderDetail")).to_contain_text("卤鸡蛋 × 1 · 已交付")
            shot("05-answered")
            for w, h in [(320, 658), (390, 844), (810, 982), (970, 800), (1300, 850)]:
                p.set_viewport_size(dict(width=w, height=h))
                side("sample")
                expect(sample.locator("#orderDetail")).to_be_visible()
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
                if w == 390:
                    shot("06-phone")
                side("owner")
                expect(owner.locator("#orderDetail")).to_be_visible()
                side("guest")
                expect(guest.locator("#sheet-title")).to_have_text("已核销")
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            assert not errors, errors
            print("五种视口可切换顾客、店主、后厨和收银，切回仍是自己的会话", flush=True)
        except Exception:
            shot("debug")
            print("errors", errors, flush=True)
            raise
        finally:
            c.close()
            b.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url")
    parser.add_argument("--engine", default="chromium")
    args = parser.parse_args()
    run(args.url, args.engine)
