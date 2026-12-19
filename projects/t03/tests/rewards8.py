from browser import service, click, go, expect, sync_playwright, read_code, closed
from contextlib import nullcontext
from pathlib import Path
import argparse

parser = argparse.ArgumentParser()
parser.add_argument("--url")
a = parser.parse_args()
out = Path("state/t03-build/rewards8")
out.mkdir(parents=True, exist_ok=True)
with nullcontext(a.url) if a.url else service() as base, sync_playwright() as pw:
    b = pw.chromium.launch()
    o = b.new_page()
    g = b.new_page(viewport=dict(width=390, height=844))
    for p in [o, g]:
        p.set_default_timeout(15000 if a.url else 5000)
    expect.set_options(timeout=15000 if a.url else 5000)
    o.goto(base)
    go(o, "links")
    click(o, "quick-table", 6)
    g.goto(read_code(o.locator("dialog .qr")))
    click(o, "close")
    go(o, "orders")
    click(g, "begin-meal")

    def order(name):
        for _ in range(5):
            g.get_by_role("button", name="增加" + name, exact=True).click()
        click(g, "checkout")
        click(g, "check-bill")
        expect(g.locator("dialog")).to_contain_text("交付后可集 5 章" if name != "绿豆汤" else "不参与集章")
        click(g, "confirm-step")
        expect(g.locator(".guest-order").first).to_contain_text(name)
        oid = g.locator(".guest-order [data-do=order]").first.get_attribute("data-id")
        for _ in range(3):
            click(o, "step", oid)
        expect(g.locator(".guest-order").first).to_contain_text("已完成")

    order("绿豆汤")
    click(g, "goto", "menu", ".guest-nav")
    order("鱼籽炸酱面")
    click(g, "goto", "account", ".guest-nav")
    expect(g.locator("#stamps")).to_contain_text("查看集章奖励券")
    click(g, "wallet", root="#stamps")
    expect(g.locator(".voucher")).to_contain_text("集章奖励")
    g.screenshot(path=out / "reward.png")
    go(o, "members")
    click(o, "stamp-lookup")
    o.locator("#stamp-name").fill("021")
    expect(o.locator("#stamp-report")).to_contain_text("本单已集 5 章")
    expect(o.locator("#stamp-report")).to_contain_text("不参与集章")
    o.screenshot(path=out / "owner.png", animations="disabled")
    click(o, "close")
    closed(o)
    print("021 5 drinks excluded, 5 noodles delivered, ticket in wallet, owner can trace both")
    b.close()
