from browser import sync_playwright, go, click, expect
from pathlib import Path
import time, argparse

ap = argparse.ArgumentParser()
ap.add_argument("--url", required=True)
base = ap.parse_args().url
out = Path("state/t03-build/poster-ui")
out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    b = pw.chromium.launch()
    p = b.new_page(viewport=dict(width=1380, height=900))
    p.set_default_timeout(24000)
    expect.set_options(timeout=25000)
    p.on("pageerror", lambda e: print("browser error", str(e)))
    p.goto(base)
    p.locator(".nav-item").first.wait_for()
    go(p, "media")
    click(p, "paint")
    p.locator("#creative-brief").fill("第一次来武汉过早，两人搭配，推荐理由文字海报。")
    start = time.monotonic()
    click(p, "brief-art")
    expect(p.locator("#finalPrompt")).not_to_have_value("", timeout=85000)
    click(p, "create-art")
    p.wait_for_selector(
        '#painting[src*="api/art/"],#formError:not([hidden]),#paintHint:not(:empty)', timeout=260000
    )
    print("elapsed", round(time.monotonic() - start, 1))
    expect(p.locator("#painting")).to_be_visible(timeout=2000)
    p.locator("#painting").screenshot(path=str(out / "poster-view.png"))
    with p.expect_download() as info:
        click(p, "download-art")
    info.value.save_as(out / "poster.png")
    print("poster bytes", (out / "poster.png").stat().st_size)
    b.close()
