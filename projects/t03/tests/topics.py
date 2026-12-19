"""Use a fresh public simulation. --paint requests one real image generation."""

from browser import click, go, expect, sync_playwright
import argparse
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("--url", required=True)
parser.add_argument("--paint", action="store_true")
a = parser.parse_args()
out = Path("state/t03-build/topics")
out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    b = pw.chromium.launch()
    p = b.new_page(viewport=dict(width=1360, height=960))
    p.set_default_timeout(20000)
    expect.set_options(timeout=20000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(a.url)
    go(p, "media")
    expect(p.locator("[data-do=remake]")).to_have_count(4)
    assert "做一张能买券的海报" not in p.locator("body").inner_text()
    for img in p.locator(".folio-item img").all():
        assert img.evaluate("async i=>{await i.decode();return i.naturalWidth>200}")
    click(p, "media-tab", "report")
    click(p, "impact")

    def waitfor(selector, ms=57000):
        p.wait_for_selector(
            selector
            + ",#formError:not([hidden]),#analysisResult .warm,#paintHint:not(:empty):not(:has(div))",
            timeout=ms,
        )
        if not p.locator(selector).count():
            raise AssertionError(p.locator("dialog").inner_text()[-220:])

    waitfor("[data-do=topic-write]")
    expect(p.locator("[data-do=topic-write]")).to_have_count(2)
    topic = p.locator("#analysisResult section b").last.inner_text()
    p.screenshot(path=out / "weekly.png")
    click(p, "topic-write", 1)
    waitfor("#body-0")
    expect(p.locator("dialog")).to_contain_text(topic)
    assert not p.locator("#share-0").is_checked() and p.locator("#share-1").is_checked()
    assert p.locator("#body-1").input_value()
    expect(p.locator("#painting")).to_have_count(0)
    p.screenshot(path=out / "draft.png")
    click(p, "close")
    p.reload()
    click(p, "media-tab", "posts")
    click(p, "view-plan")
    assert not p.locator("#share-0").is_checked() and p.locator("#share-1").is_checked()
    assert not p.locator("#finalPrompt,.lookbook").count()
    expect(p.locator("dialog")).to_contain_text(topic)
    click(p, "close")
    print("weekly analysis -> selected topic -> draft only, persists", topic)
    click(p, "media-tab", "poster")
    expect(p.locator("[data-do=plan-history]")).to_contain_text("0")
    if a.paint:
        click(p, "remake", 4)
        click(p, "brief-art")
        expect(p.locator("#finalPrompt")).not_to_have_value("", timeout=85000)
        click(p, "create-art")
        waitfor('#painting[src*="api/art/"]', 275000)
        src = p.locator("#painting").get_attribute("src")
        assert p.locator("#painting").evaluate("async img=>{await img.decode();return img.naturalWidth>500}")
        p.screenshot(path=out / "fresh.png")
        click(p, "close")
        p.reload()
        expect(p.locator("[data-do=plan-history]")).to_contain_text("1")
        click(p, "plan-history")
        entry = p.locator("dialog .folio-item")
        expect(entry).to_have_count(1)
        assert entry.locator("img").get_attribute("src") == src + "?small=1"
        entry.click()
        expect(p.locator("#painting")).to_have_attribute("src", src)
        with p.expect_download() as dl:
            click(p, "download-art")
        assert dl.value.path().stat().st_size > 50000
        print("fresh model art, matching poster thumbnail, full-size download after reload")
    assert not errors, errors
    b.close()
