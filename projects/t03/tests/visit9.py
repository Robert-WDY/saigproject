from browser import sync_playwright, go, click, expect, closed, fill, service, read_code
from contextlib import nullcontext
from pathlib import Path
import argparse, time

ap = argparse.ArgumentParser()
ap.add_argument("--url")
a = ap.parse_args()
out = Path("state/t03-build/visit9")
out.mkdir(exist_ok=True, parents=True)
with nullcontext(a.url) if a.url else service() as base, sync_playwright() as pw:
    b = pw.chromium.launch()
    o = b.new_page(viewport=dict(width=1340, height=910))
    g = b.new_page(viewport=dict(width=390, height=844))
    errors = []
    for p in (o, g):
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.set_default_timeout(10000)
    expect.set_options(timeout=11500)
    o.goto(base)
    go(o, "links")
    click(o, "quick-table", 4)
    g.goto(read_code(o.locator("dialog .qr")))
    click(o, "close")
    click(g, "begin-meal")
    go(o, "deals")
    try:
        if a.url:
            click(o, "suggest-pack")
            start = time.monotonic()
            click(o, "ask-pack")
            expect(o.locator("[data-do=pick-pack]").first).to_be_visible(timeout=51000)
            print("combo", round(time.monotonic() - start, 2), o.locator("#packIdeas").inner_text()[:295])
            o.screenshot(path=out / "ai.png")
            click(o, "pick-pack")
            expect(o.locator("#dealName")).not_to_have_value("")
            click(o, "close")
        click(o, "new-pack")
        fill(o, dealName="过早好搭档", dealCost="17")
        for name in ["鱼籽炸酱面", "绿豆汤"]:
            o.get_by_label(name + "份数", exact=True).fill("1")
        expect(o.locator("#packSum")).to_contain_text("21")
        click(o, "preview-deal")
        click(o, "confirm-step")
        closed(o)
        g.goto(base + "#guest/" + o.url.split("#owner/")[1].split("/")[0] + "/mt/landing?phone=1")
        deal = g.locator(".voucher").filter(has_text="过早好搭档").first
        expect(deal).to_contain_text("绿豆汤")
        deal.locator("[data-do=purchase]").click()
        click(g, "confirm-step")
        click(g, "channel", "web")
        expect(g.locator("[data-do=apply-ticket]")).to_be_visible()
        click(g, "apply-ticket")
        expect(g.locator("dialog")).to_contain_text("绿豆汤")
        if g.locator("#seat").count():
            g.locator("#seat").select_option("4")
        click(g, "check-bill")
        click(g, "confirm-step")
        order = g.locator(".guest-order").first
        expect(order).to_contain_text("绿豆汤")
        print("issued, bought on mt, auto-filled menu, checked out")
        oid = g.locator(".guest-order [data-do=order]").first.get_attribute("data-id")
        go(o, "orders")
        for _ in range(3):
            click(o, "step", oid)
        expect(order).to_contain_text("已完成")
        click(g, "goto", "account", ".guest-nav")
        expect(g.locator(".my-shop [data-do=reorder]")).to_have_count(0)
        click(g, "auto-notice", "off")
        expect(g.locator("[data-do=auto-notice]")).to_have_text("重新开启")
        go(o, "members")
        click(o, "member-section", "plans")
        click(o, "plan-gift")
        o.locator("#giftKind").select_option("满减券")
        fill(
            o,
            giftName="熟客早点券",
            giftCost=4,
            giftMin=20,
            giftPeriod=4,
            giftAbsent=1,
            giftNote="来尝尝刚出锅的热干面吧",
        )
        click(o, "save-plan")
        expect(o.locator("#giftPreview")).to_contain_text("熟客早点券", timeout=48000)
        click(o, "approve-plan")
        closed(o)
        card = o.locator(".inset").filter(has_text="熟客早点券").first
        expect(card).to_contain_text("发出", timeout=26000)
        print(card.inner_text()[:104])
        click(o, "pause-gift")
        expect(card).to_contain_text("已停止")
        print("subscription, unsubscribe and scheduled send ok", errors)
        assert not errors
    except Exception:
        for p in (g, o):
            print(errors, p.locator("body").inner_text()[-210:])
            p.screenshot(path=out / ("errG.png" if p == g else "errO.png"))
        raise
    finally:
        b.close()
