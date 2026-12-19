"""Two isolated phones open the same permanent table QR."""

from browser import service, click, go, expect, sync_playwright, read_code
from contextlib import nullcontext
import argparse
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("--url")
opt = parser.parse_args()
out = Path("state/t03-build/menu8")
out.mkdir(parents=True, exist_ok=True)
with nullcontext(opt.url) if opt.url else service() as base, sync_playwright() as pw:
    b = pw.chromium.launch()
    o = b.new_page()
    o.goto(base)
    go(o, "links")
    click(o, "quick-table", 3)
    url = read_code(o.locator("dialog .qr"))
    click(o, "close")

    def phone():
        g = b.new_page(viewport=dict(width=390, height=844))
        g.set_default_timeout(15000 if opt.url else 4000)
        g.goto(url)
        click(g, "begin-meal")
        g.locator(".dish-card").first.wait_for()
        return g

    g = phone()
    click(g, "category", "饮品")
    g.wait_for_timeout(350)
    print("after jumping to drinks", g.locator(".dish-card").count())
    click(g, "goto", "home", ".guest-nav")
    click(g, "goto", "menu", ".guest-nav")
    g.locator(".dish-card").first.wait_for()
    g.wait_for_timeout(250)
    print(
        "on return",
        g.locator(".categories .active").inner_text(),
        g.locator(".dish-card").first.inner_text()[:14],
    )
    assert g.locator(".categories .active").inner_text() != "饮品"
    assert g.locator(".dish-card").count() >= 21

    g.screenshot(path=out / "first.png")
    click(g, "category", "饮品")
    g.wait_for_timeout(230)
    expect(g.locator(".categories .active")).to_have_text("饮品")
    g.screenshot(path=out / "drinks.png")
    assert g.locator(".dish-card").count() == 21
    h = phone()
    expect(g.locator("#table-mates")).to_contain_text("2 人同桌点餐", timeout=15000)
    click(h, "increase", root=".dish-card")
    expect(g.locator("#cartBar")).to_contain_text("鱼籽炸酱面 × 1")
    g.get_by_role("button", name="增加绿豆汤", exact=True).click()
    expect(h.locator("#cartBar")).to_contain_text("绿豆汤 × 1")
    h.screenshot(path=out / "together.png")
    for p in (g, h):
        click(p, "checkout")
        expect(p.locator("#seat")).to_have_value("3")
        click(p, "check-bill")
    click(g, "confirm-step")
    expect(g.locator(".guest-order")).to_have_count(1)
    expect(g.locator(".guest-order")).to_contain_text("鱼籽炸酱面")
    expect(g.locator(".guest-order")).to_contain_text("绿豆汤")
    expect(h.locator("dialog[open]")).to_have_count(0)
    expect(h.locator("#cartBar button")).to_be_disabled()
    print("same QR, concurrent checkouts, one order")
    go(o, "menu")
    click(o, "feature-dish", root='.dish-row:has-text("绿豆汤")')
    click(g, "goto", "menu", ".guest-nav")
    expect(g.locator(".best-sellers")).to_contain_text("绿豆汤")
    click(o, "feature-dish", root='.dish-row:has-text("绿豆汤")')
    expect(g.locator(".best-sellers")).not_to_contain_text("绿豆汤")
    print("live featured switch")
    b.close()
