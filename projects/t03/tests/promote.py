from browser import expect, click, go, fill, sync_playwright, service, closed
import argparse, time
from contextlib import nullcontext
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("--url")
args = ap.parse_args()
out = Path("state/t03-build/promote")
out.mkdir(exist_ok=True, parents=True)
with nullcontext(args.url) if args.url else service() as base, sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport=dict(width=1410, height=950))
    ctx.set_default_timeout(20000 if args.url else 6000)
    expect.set_options(timeout=18000 if args.url else 6000)
    o = ctx.new_page()
    o.goto(base)
    o.locator(".nav-item").first.wait_for()
    room = o.url.split("#owner/")[1].split("/")[0]
    g = ctx.new_page()
    g.set_viewport_size(dict(width=375, height=832))
    g.goto(base + "#guest/" + room + "/web/welcome?seat=4&phone=1")
    try:
        click(g, "begin-meal")
        click(g, "increase")
        click(g, "checkout")
        expect(g.locator("[data-rice]")).not_to_be_visible()
        click(g, "check-bill")
        click(g, "confirm-step")
        expect(g.locator(".guest-order")).to_be_visible()
        go(o, "orders")
        for text in ["接单制作", "出餐", "已上桌"]:
            card = o.locator(".order-card").filter(has_text="4 桌").last
            card.locator("[data-do=step]").filter(has_text=text).click()
        expect(g.locator(".guest-order").first).to_contain_text("已完成")
        click(g, "channel", "mt")
        click(g, "goto", "ratings")
        click(g, "fake-review")
        g.locator("#fake-order").select_option(
            g.locator('#fake-order option:not([value=""])').first.get_attribute("value")
        )
        msg = "汤汁全洒出来了，面条结成一团，袋子换个结实点的吧。"
        fill(g, **{"fake-text": msg})
        go(o, "reviews")
        click(g, "send-fake")
        row = o.locator(".review-row").filter(has_text="袋子换个结实点")
        row.locator("[data-do=review]").click()
        click(o, "review-order")
        click(o, "review", root="dialog")
        expect(o.locator("#replyText")).to_be_visible()
        if args.url:
            expect(o.locator("#replyText")).not_to_have_value("", timeout=35000)
            text = o.locator("#replyText").input_value()
            start = time.monotonic()
            click(o, "suggest")
            expect(o.locator("#replyText")).not_to_have_value(text, timeout=34000)
            print("regeneration", round(time.monotonic() - start, 1), o.locator("#draftInfo").inner_text())
        else:
            fill(o, replyText="抱歉这次漏汤了，我们会检查打包盒的封口。")
        click(o, "quick-reply")
        expect(g.locator(".opinion").first).to_contain_text("店主回复")
        click(g, "remove-review")
        click(g, "confirm-step")
        expect(row).to_have_count(0)
        print("linked order, reply, deletion ok")
        if args.url:
            go(o, "media")
            click(o, "media-tab", "menu")
            o.locator("details").filter(has=o.locator("[data-do=compose]")).locator("summary").click()
            click(o, "compose")
            expect(o.locator("#caption0")).not_to_have_value("", timeout=43000)
            captions = [o.locator("#caption" + str(i)).input_value() for i in range(2)]
            print(captions)
            click(o, "post-now")
            closed(o)
            click(o, "media-tab", "report")
            for i, channel in enumerate(["xhs", "dp"]):
                click(g, "channel", channel)
                expect(g.locator(".stories article").first).to_contain_text(captions[i])
                click(g, "like-story")
                expect(o.locator(".likes .divider").first).to_contain_text(captions[i])
            print("GEO and cross-platform likes OK")
    except Exception:
        for k, p in [("owner", o), ("guest", g)]:
            p.screenshot(path=str(out / (k + ".png")))
            print(k, p.locator("body").inner_text()[-160:])
        raise
    finally:
        b.close()
