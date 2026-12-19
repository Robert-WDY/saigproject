"""Walk through the customer mini program with a simulated table and cashier."""

from browser import service, click, expect, closed, read_code, sync_playwright
from pathlib import Path
import argparse, contextlib


def run(base, folder):
    folder.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        o = b.new_page(viewport=dict(width=1380, height=950))
        g = b.new_page(viewport=dict(width=390, height=844))
        errors = []
        for p in (g, o):
            p.set_default_timeout(20000 if base.startswith("https") else 5500)
            p.on("pageerror", lambda err: (errors.append(str(err)), print(err)))
            p.on("console", lambda m: print(m.text[:95]) if m.type in ("error", "warning") else None)
        expect.set_options(timeout=20000 if base.startswith("https") else 6000)

        def shot(n):
            g.wait_for_timeout(230)
            g.screenshot(path=folder / (n + ".png"))
            assert g.evaluate("document.body.scrollWidth<=innerWidth"), n

        try:
            o.goto(base)
            expect(o.locator(".sidebar .connection")).to_have_text("实时同步")
            room = o.url.split("#owner/")[1].split("/")[0]
            g.goto(base + "#guest/" + room + "/web/home")
            expect(g.locator(".store-front")).to_be_visible()
            shot("home")
            click(g, "goto", "account")
            expect(g.locator(".my-shop")).to_be_visible()
            shot("account")
            click(g, "goto", "offers", ".guest-nav")
            click(g, "purchase")
            click(g, "confirm-step")
            closed(g)
            click(g, "goto", "account")
            click(g, "show-code")
            shot("qr")
            assert read_code(g.locator("dialog .qr")) == read_code(g.locator("dialog .voucher-bars"))
            print("coupon Code39 + QR matched")
            click(g, "close")
            g.goto(base + "#guest/" + room + "/web/welcome?seat=8")
            expect(g.locator(".party-box")).to_contain_text("8 号桌")
            click(g, "party-size", "3")
            shot("welcome")
            click(g, "begin-meal")
            expect(g.locator(".dish-card")).to_have_count(21)
            shot("menu")
            click(g, "increase")
            click(g, "increase")
            click(g, "checkout")
            expect(g.locator("#diners")).to_have_value("3")
            g.locator("[data-rice]").first.select_option("1")
            click(g, "check-bill")
            expect(g.locator("dialog")).to_contain_text("鱼籽炸酱粉")
            click(g, "confirm-step")
            expect(g.locator(".guest-order").first).to_contain_text("8 桌 · 3 人")
            expect(o.locator("body")).to_contain_text("8 桌 · 3 人")
            print("table 8, 3 diners, noodles+rice paid, merchant received")
            click(g, "add-course")
            expect(g.locator("body")).to_contain_text("8 桌加菜")
            shot("course")
            assert not errors, errors
        finally:
            g.screenshot(path=folder / "last.png")
            b.close()


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--url")
    p.add_argument("--folder", type=Path, required=True)
    args = p.parse_args()
    with contextlib.nullcontext(args.url) if args.url else service() as base:
        run(base, args.folder)
