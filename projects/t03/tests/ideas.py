from browser import service, sync_playwright, go, click, expect, closed
from pathlib import Path
from contextlib import nullcontext
import argparse, time

parser = argparse.ArgumentParser()
parser.add_argument("--url")
parser.add_argument("--paint", action="store_true")
opt = parser.parse_args()
out = Path("state/t03-build/ideas")
out.mkdir(exist_ok=True, parents=True)
with nullcontext(opt.url) if opt.url else service() as base, sync_playwright() as pw:
    b = pw.chromium.launch()
    p = b.new_page(viewport=dict(width=1340, height=930))
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(16000 if opt.url else 5000)
    expect.set_options(timeout=16000 if opt.url else 5000)
    p.goto(base)
    p.locator(".nav-item").first.wait_for()
    room = p.url.split("#owner/")[1].split("/")[0]
    go(p, "media")
    expect(p.locator(".folio-item")).to_have_count(4)
    p.screenshot(path=out / "home.png")
    click(p, "view-plan", "e2")
    expect(p.locator("#body-0")).to_have_value(__import__("re").compile("33 元"))
    p.screenshot(path=out / "detail.png")
    title = p.locator("#title-0").input_value()
    click(p, "share-ad")
    closed(p)
    g = b.new_page(viewport=dict(width=390, height=844))
    g.goto(base + "#guest/" + room + "/mt/landing")
    click(g, "channel", "xhs")
    expect(g.locator(".community")).to_contain_text(title)
    click(g, "like-story")
    click(g, "read-story")
    expect(g.locator("dialog")).to_contain_text("33 元")
    g.locator("#article[width]").wait_for()
    click(g, "close")
    click(g, "channel", "dp")
    expect(g.locator(".community")).to_contain_text("单点合计33元")
    expect(p.locator(".likes")).to_contain_text(title)
    print("sample to both platforms, full image, like event ok")
    if opt.url:
        start = time.monotonic()
        click(p, "paint")
        p.locator("#creative-brief").fill(
            "周末两人堂食，鱼籽炸酱面买一送一，活动预告。两碗面配红色大字，标题要买一送一。"
        )
        click(p, "look", "red")
        click(p, "brief-only")
        p.wait_for_selector("#headline,#formError:not([hidden])", timeout=52000)
        if not p.locator("#headline").count():
            raise ValueError(p.locator("#formError").inner_text())
        print(
            "planned",
            p.locator("#headline").input_value(),
            p.locator(".ad-refs").inner_text(),
            round(time.monotonic() - start, 1),
        )
        p.screenshot(path=out / "plan.png")
        if opt.paint:
            click(p, "direct-art")
            expect(p.locator("#finalPrompt")).not_to_have_value("", timeout=50000)
            click(p, "create-art")
            p.wait_for_selector(
                '#painting[src*="api/art/"],#formError:not([hidden]),#paintHint:not(:empty):not(:has(div))',
                timeout=238000,
            )
            assert p.locator("#painting").evaluate("async el=>{await el.decode();return el.naturalWidth>500}")
            print("painted", round(time.monotonic() - start, 1))
            p.screenshot(path=out / "generated.png")
            with p.expect_download() as dl:
                click(p, "download-art")
            dl.value.save_as(out / "generated.png.download")
            print("download", dl.value.suggested_filename)
        click(p, "close")
        p.reload()
        if opt.paint:
            click(p, "plan-history")
            p.locator("dialog .folio-item").first.click()
        else:
            click(p, "drafts")
            p.locator("dialog [data-do=view-plan]").first.click()
            expect(p.locator("#painting")).to_have_count(0)
        if opt.paint:
            expect(p.locator("#painting")).to_have_attribute("src", __import__("re").compile("api/art/"))
        title = p.locator("#title-0").input_value()
        click(p, "share-ad")
        closed(p)
        click(g, "channel", "xhs")
        expect(g.locator(".community")).to_contain_text(title)
        print("history and publishing ok")
    p.set_viewport_size(dict(width=390, height=860))
    p.wait_for_timeout(200)
    assert p.evaluate("document.body.scrollWidth<=innerWidth")
    p.screenshot(path=out / "narrow.png")
    click(p, "view-plan", "e1")
    assert p.evaluate("document.querySelector('.sheet-main').scrollWidth<=innerWidth")
    p.locator("#painting").evaluate("async img=>await img.decode()")
    p.wait_for_timeout(250)
    p.screenshot(path=out / "mobile.png")
    assert not errors, errors
    b.close()
