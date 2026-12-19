"""Two phones on the same QR, a different table, and the simulated pair."""
import argparse
import time
from contextlib import nullcontext
from pathlib import Path
from browser import click, go, read_code, service, sync_playwright, expect

parser = argparse.ArgumentParser()
parser.add_argument("--url")
parser.add_argument("--webkit", action="store_true")
opt = parser.parse_args()
dest = Path("state/t03-build/whole-table") / ("public" if opt.url else "webkit" if opt.webkit else "local")
dest.mkdir(parents=True, exist_ok=True)
expect.set_options(timeout=12000)
with nullcontext(opt.url) if opt.url else service() as base, sync_playwright() as pw:
    browser = (pw.webkit if opt.webkit else pw.chromium).launch()
    errors = []

    def start(url, width=390):
        p = browser.new_page(viewport=dict(width=width, height=844))
        p.on("pageerror", lambda e: errors.append(str(e)[:160]))
        p.goto(url)
        return p

    def phone(url, width):
        p = start(url, width)
        click(p, "begin-meal")
        p.locator(".dish-card").first.wait_for()
        return p

    def check_width(p):
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        assert p.locator("dialog[open]").evaluate_all("els=>els.every(e=>e.scrollWidth<=e.clientWidth+1)")

    owner = start(base, 1260)
    go(owner, "links")
    click(owner, "quick-table", 3)
    qr = read_code(owner.locator("dialog .qr"))
    click(owner, "close")
    click(owner, "quick-table", 4)
    alt = read_code(owner.locator("dialog .qr"))
    click(owner, "close")
    a, b, other = phone(qr, 390), phone(qr, 320), phone(alt, 375)
    expect(b.locator("#table-mates")).to_contain_text("2 人同桌点餐")
    t0 = time.monotonic()
    a.get_by_role("button", name="增加鱼籽炸酱面", exact=True).click()
    expect(b.locator("#cartBar")).to_contain_text("鱼籽炸酱面 × 1")
    print("first change visible (ms, includes browser click)", round(1000*(time.monotonic()-t0)))
    expect(b.locator("#cartBar")).to_contain_text("¥18")
    expect(other.locator("#cartBar button")).to_be_disabled()
    check_width(b)
    b.screenshot(animations="disabled",path=dest/"bottom.png")
    click(b, "checkout")
    expect(b.locator("#budget")).to_contain_text("¥18")
    a.get_by_role("button", name="增加鱼籽炸酱面", exact=True).click()
    expect(b.locator("#budget")).to_contain_text("¥36")
    click(a, "checkout")
    a.locator("[data-rice]").select_option("1", force=True)
    expect(b.locator("[data-rice]")).to_have_value("1")
    b.locator("#billNote").fill("不放葱蒜")
    expect(a.locator("#billNote")).to_have_value("不放葱蒜")
    check_width(b)
    b.screenshot(animations="disabled",path=dest/"shared.png")
    a.locator("#seat").select_option("4")
    expect(a.locator(".cart-item")).to_have_count(0)
    expect(b.locator("#budget")).to_contain_text("¥36")
    a.locator("#seat").select_option("3")
    expect(a.locator("#budget")).to_contain_text("¥36")
    click(a, "mode", "打包")
    expect(a.locator(".cart-item")).to_have_count(0)
    expect(b.locator("#budget")).to_contain_text("¥36")
    click(a, "mode", "堂食")
    expect(a.locator("#budget")).to_contain_text("¥36")
    click(a, "empty-cart")
    expect(b.locator("#cartBar button")).to_be_disabled()
    expect(b.locator("dialog[open]")).to_have_count(0)
    print("variants, clear, isolation, change table, takeaway OK")
    b.get_by_role("button", name="增加绿豆汤", exact=True).click()
    a.get_by_role("button", name="增加鱼籽炸酱面", exact=True).click()
    for page in [a,b]:
        expect(page.locator("#cartBar")).to_contain_text("¥21")
    click(b, "checkout")
    expect(b.locator("#billNote")).to_have_value("")
    b.locator("#billNote").fill("绿豆汤不要冰")
    expect(a.locator("#cartBar")).to_contain_text("绿豆汤")
    a.reload()
    expect(a.locator("#cartBar")).to_contain_text("¥21")
    click(a, "checkout")
    expect(a.locator("#billNote")).to_have_value("绿豆汤不要冰")
    click(b,"check-bill")
    expect(b.locator("#tableQuote")).to_be_visible()
    a.locator("#billNote").fill("不放葱蒜")
    expect(b.locator("#billNote")).to_have_value("不放葱蒜")
    click(a,"check-bill")
    click(b,"check-bill")
    for page in [a,b]:
        expect(page.locator("[data-do=confirm-step]")).to_contain_text("¥21")
    click(a,"confirm-step")
    expect(a.locator(".guest-order").first).to_contain_text("¥21")
    expect(b.locator("dialog[open]")).to_have_count(0)
    expect(b.locator("#cartBar button")).to_be_disabled()
    expect(b.locator("#table-mates")).to_contain_text("已下单")
    expect(other.locator("#cartBar button")).to_be_disabled()
    b.reload()
    expect(b.locator("#cartBar button")).to_be_disabled()
    expect(b.locator("#table-mates")).to_contain_text("已下单")
    print("reload, shared note, stale quote, simultaneous checkout, paid cleared OK")
    pair = start(base+"try.html", 1730)
    left, right = [pair.frame_locator("iframe[name=t03-"+k+"]") for k in ("guest","second")]
    for f in (left,right):
        click(f,"choose-table")
        f.locator("#tableChoice").select_option("3")
        click(f,"begin-meal")
    expect(left.locator("#table-mates")).to_contain_text("2 人同桌点餐")
    left.get_by_role("button",name="增加鱼籽炸酱面",exact=True).click()
    expect(right.locator("#cartBar")).to_contain_text("鱼籽炸酱面")
    right.get_by_role("button",name="增加全料热干面",exact=True).click()
    expect(left.locator("#cartBar")).to_contain_text("全料热干面")
    click(right,"checkout")
    expect(right.locator(".cart-item")).to_have_count(2)
    expect(right.locator("#budget")).to_contain_text("¥24")
    pair.wait_for_timeout(550)
    pair.screenshot(path=dest/"pair.png", animations="disabled")
    click(left,"checkout")
    for f in (left,right):
        click(f,"check-bill")
        expect(f.locator("[data-do=confirm-step]")).to_contain_text("¥24")
    # Hold both HTTP requests until both customers have pressed pay.
    held, statuses = [], []
    pair.route("**/guest/place",lambda route: held.append(route))
    pair.on("response",lambda res: statuses.append(res.status) if res.url.endswith("/guest/place") else None)
    for f in (left,right):
        click(f,"confirm-step")
    for _ in range(60):
        if len(held)==2:break
        pair.wait_for_timeout(50)
    assert len(held)==2,len(held)
    for route in held:
        route.continue_()
    for _ in range(240):
        if len(statuses)==2:break
        pair.wait_for_timeout(50)
    assert sorted(statuses)==[200,409],statuses
    for f in (left,right):
        expect(f.locator("dialog[open]")).to_have_count(0)
        expect(f.locator("#cartBar [data-do=checkout]")).to_have_count(0)
    assert sum(f.locator(".guest-order").count() for f in (left,right))==1
    print("simultaneous pay, statuses",statuses,"both carts cleared")
    print("paired phones OK",errors)
    assert not errors
    browser.close()
