"""A fresh table and a separate shop owner. Check all three photo sizes and stock sync."""

import argparse
from contextlib import nullcontext
from pathlib import Path
from time import perf_counter
from browser import service, click, closed, go, expect, sync_playwright, read_code

parser = argparse.ArgumentParser()
parser.add_argument("--url")
args = parser.parse_args()
out = Path("state/t03-build/frozen10")
out.mkdir(parents=True, exist_ok=True)


def photo(image, path, width):
    expect(image).to_have_attribute("src", "static/" + path + ".webp?v=63")
    assert image.evaluate("async i => {await i.decode();return i.naturalWidth}") == width


with nullcontext(args.url) if args.url else service() as url, sync_playwright() as pw:
    browser = pw.chromium.launch()
    o = browser.new_page()
    o.goto(url)
    go(o, "links")
    click(o, "quick-table", 3)
    link = read_code(o.locator("dialog .qr"))
    click(o, "close")
    go(o, "menu")
    g = browser.new_page(viewport=dict(width=375, height=812), is_mobile=True)
    g.set_default_timeout(12000 if args.url else 4500)
    expect.set_options(timeout=12000 if args.url else 4500)
    g.goto(link)
    click(g, "begin-meal")
    click(g, "category", "速冻外带")
    g.wait_for_timeout(400)
    for i, (flavor, price) in enumerate([("虾仁", 150), ("财鱼", 120), ("香菇", 80)], 20):
        name = f"速冻{flavor}烧梅"
        row = f'.dish-row:has-text("{name}")'
        sel = f'.dish-card:has-text("{name}")'
        dish = g.locator(sel)
        expect(dish).to_contain_text("40 个 / 斤")
        expect(dish).to_contain_text(str(price))
        expect(dish).not_to_contain_text("可集章")
        photo(o.locator(row + " img"), f"thumbs/{i}", 208)
        photo(dish.locator("img"), f"thumbs/{i}", 208)
        dish.locator(".dish-thumb").click()
        click(g, "zoom-dish", root="dialog")
        photo(g.locator("dialog img.large-dish"), f"dishes/{i}", 960)
        click(g, "close")
        if g.locator("dialog").is_visible():
            click(g, "close")
        closed(g)
        print(name, price, "list, zoom, owner OK")
    g.screenshot(path=out / "frozen.png")
    click(o, "feature-dish", root=row)
    photo(g.locator(f'.best-sellers img[alt="{name}"]'), "thumbs/22", 208)
    for i in (20, 21, 22):
        assert (
            g.evaluate(
                """async id => {
          const img=new Image();
          img.src='static/thumbs/cover-'+id+'.webp?v=63';
          await img.decode();return img.naturalWidth;
        }""",
                i,
            )
            == 480
        )
    click(g, "increase", root=sel)
    start = perf_counter()
    click(o, "toggle-dish", root=row)
    expect(dish).to_contain_text("售罄")
    print("sellout ms", round((perf_counter() - start) * 1000))
    expect(g.locator(f'.best-sellers img[alt="{name}"]')).to_have_count(0)
    assert not dish.locator('[data-do="increase"]:enabled').count()
    g.screenshot(path=out / "sold.png")
    click(g, "decrease", root=sel)
    expect(g.locator("#cartBar")).to_contain_text("未选购商品")
    click(o, "toggle-dish", root=row)
    expect(dish.locator('[data-do="increase"]')).to_be_enabled()
    click(g, "increase", root=sel)
    expect(g.locator("#cartBar")).to_contain_text("¥80")
    print("unavailable disappears from recommendations, recovery OK")
    browser.close()
