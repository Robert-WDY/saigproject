"""Guest journey. Each run gets a new demonstration store and independent guest sessions."""

import argparse
import re
from contextlib import nullcontext
from pathlib import Path
import time

from browser import ROOT, service, read_code, click, closed, expect, sync_playwright


def check(page):
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), "page clips"
    for css in ("#sheet", "#dialogBody", "#chat-stream", "#chat-compose", ".meal-option", ".choice-quote"):
        for el in page.locator(css + ":visible").all():
            assert el.evaluate("el=>el.scrollWidth<=el.clientWidth+2"), (css, el.inner_text()[:80])


def snap(page, label):
    page.wait_for_timeout(280)
    check(page)
    page.screenshot(path=folder / (label + ".png"), animations="disabled")
    print(label, "ok", flush=True)


def ask(page, text, expected="meal"):
    field = page.locator("#speech")
    field.fill(text)
    before = page.locator(".guest-question").count()
    click(page, "ask-go")
    expect(page.locator("#answer[data-intent='" + expected + "']")).to_be_visible(timeout=31500)
    expect(page.locator(".guest-question").last).to_have_text(text)
    assert page.locator(".guest-question").count() > before or before >= 8
    print("reply", page.locator(".assistant-says").last.inner_text()[:150], flush=True)


def run(base, browser):
    errors = []
    owner = browser.new_page(viewport={"width": 1370, "height": 960})
    ctx = browser.new_context(viewport=dict(width=args.width, height=args.height), has_touch=args.width < 760)
    p = ctx.new_page()
    p.set_default_timeout(9000)
    owner.set_default_timeout(14000)
    p.on("pageerror", lambda exc: errors.append(str(exc)))
    p.on(
        "console",
        lambda message: (
            errors.append(message.text[:125])
            if "缺少图标" in message.text or "未连接操作" in message.text
            else None
        ),
    )
    try:
        owner.goto(base)
        expect(owner.locator(".sidebar .connection")).to_have_text("实时同步", timeout=17000)
        click(owner, "entrances")
        click(owner, "show-qr", "web")
        url = read_code(owner.locator("dialog .qr"))
        click(owner, "close")
        p.goto(url.replace("/web/welcome", "/web/home"))
        expect(p.locator(".store-front")).to_be_visible(timeout=12000)
        snap(p, "01-home")
        expect(p.locator(".store-front [data-do=ask]")).to_be_visible(timeout=3200)
        click(p, "ask")
        expect(p.locator("#speech")).to_be_enabled()
        snap(p, "02-welcome")
        p.locator("#speech").fill("两位，免葱")
        click(p, "close")
        closed(p)
        click(p, "ask")
        expect(p.locator("#speech")).to_have_value("两位，免葱")
        p.locator("#speech").fill("")
        click(p, "close")
        p.goto(url)
        p.locator("#tableChoice").select_option("2")
        click(p, "begin-meal")
        expect(p.locator(".dish-card").first).to_be_visible()
        snap(p, "03-menu")
        click(p, "ask")
        expect(p.locator("#speech")).to_be_enabled()
        if args.live or args.url:
            ask(p, "我们两个人赶时间，每人一碗，给两个不同搭配，总共别超过二十元。")
            expect(p.locator("#answer .meal-option")).to_have_count(2)
            first = p.locator(".meal-option").last.locator(".meal-item-name").all_text_contents()
            snap(p, "04-combos")
            ask(p, "就第二套，两碗都免葱，其他照旧。")
            expect(p.locator("#answer .meal-option")).to_have_count(1)
            assert p.locator(".meal-option .meal-item-name").all_text_contents() == first
            snap(p, "05-followup")
            click(p, "use-meal", "0")
            p.locator("#cartForm, [data-do=approve-meal]").first.wait_for(state="visible", timeout=6000)
            if p.locator("[data-do=approve-meal]").count():
                click(p, "approve-meal")
            expect(p.locator("#cartForm")).to_be_visible()
            expect(p.locator("#seat")).to_have_value("2")
            expect(p.locator("#diners")).to_have_value("2")
            assert "葱" in p.locator("#billNote").input_value()
            snap(p, "06-basket")
            click(p, "compare-savings")
            expect(p.locator(".choice-quote").first).to_be_visible()
            snap(p, "07-compare")
            click(p, "meal-back")
            expect(p.locator("#cartForm")).to_be_visible()
            click(p, "check-bill")
            expect(p.locator("#sheet-title")).not_to_have_text("确认餐单")
            snap(p, "08-bill")
            click(owner, "entrances")
            click(owner, "show-qr", "kitchen")
            kitchen = browser.new_page()
            kitchen.goto(read_code(owner.locator("dialog .qr")))
            sent = time.monotonic()
            click(p, "confirm-step")
            receipt = p.locator(".guest-order").first
            expect(receipt).to_be_visible(timeout=10000)
            serial = re.search(r"#\d+", receipt.inner_text())[0]
            card = (
                kitchen.locator(".order-card")
                .filter(has_text=serial)
                .filter(has_text="2 桌")
                .filter(has_text="葱")
            )
            expect(card).to_have_count(1, timeout=12000)
            for name in first:
                expect(card).to_contain_text(name)
            card.screenshot(path=folder / "10-kitchen.png")
            print(
                "kitchen received after confirm",
                round(time.monotonic() - sent, 2),
                card.first.inner_text()[:84],
                flush=True,
            )
            expect(p.locator(".guest-order").first).to_be_visible()
            snap(p, "09-ordered")
        assert not errors, errors
    except Exception:
        p.screenshot(path=folder / "failure.png")
        print(
            "errors",
            errors,
            "dialog",
            p.locator("dialog").inner_text()[-380:] if p.locator("dialog:visible").count() else "-",
            flush=True,
        )
        raise
    finally:
        ctx.close()
        owner.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--url")
    parser.add_argument("--width", type=int, default=390)
    parser.add_argument("--height", type=int, default=844)
    parser.add_argument("--engine", default="chromium")
    parser.add_argument("--folder", default="state/t03-build/meal-ui")
    parser.add_argument("--app", type=Path, default=ROOT)
    parser.add_argument("--exe", type=Path)
    args = parser.parse_args()
    folder = Path(args.folder)
    folder.mkdir(exist_ok=True, parents=True)
    with (
        (
            nullcontext(args.url)
            if args.url
            else service(args.app.resolve(), args.exe.resolve() if args.exe else None)
        ) as base,
        sync_playwright() as pw,
    ):
        with getattr(pw, args.engine).launch() as browser:
            run(base, browser)
