from browser import sync_playwright, go, click, expect, closed, fill, service
from contextlib import nullcontext
from pathlib import Path
import argparse, time, re

ap = argparse.ArgumentParser()
ap.add_argument("--url")
ap.add_argument("--paint", action="store_true")
args = ap.parse_args()
out = Path("state/t03-build/studio9")
out.mkdir(exist_ok=True, parents=True)
with nullcontext(args.url) if args.url else service() as base, sync_playwright() as pw:
    b = pw.chromium.launch()
    p = b.new_page(viewport=dict(width=1360, height=960))
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.set_default_timeout(11000)
    p.goto(base)
    go(p, "media")
    try:
        click(p, "remake", 3)
        expect(p.locator("dialog .lookbook img")).to_have_count(4)
        expect(p.locator("dialog .ad-refs img")).to_have_attribute("src", re.compile("front"))
        p.wait_for_timeout(420)
        p.screenshot(path=out / "remake.png")
        print("remake opens editor with real storefront")
        if args.url:
            click(p, "brief-art")
            expect(p.locator("#finalPrompt")).not_to_have_value("", timeout=85000)
            print("direction", p.locator("#finalPrompt").input_value()[:95])
            expect(p.locator("#keep-photo")).to_be_checked()
            p.screenshot(path=out / "direction.png")
            if args.paint:
                prompt = "为武汉早餐店设计横幅标题，朱红底色米金书法大字，居中，文字仅有“陶仙居”“早上六点开门”“06:00—13:00”。保留安全边距，不加建筑与人物。"
                fill(p, finalPrompt=prompt)
                start = time.monotonic()
                click(p, "create-art")
                expect(p.locator("dialog")).to_contain_text("生成中", timeout=12000)
                click(p, "close")
                closed(p)
                expect(p.locator(".proof-job")).to_contain_text("生成中")
                p.screenshot(path=out / "pending.png")
                p.reload()
                p.locator('.proof-job,.folio-item[data-id="1"],.folio-item[data-id="2"]').first.wait_for()
                p.wait_for_selector(
                    '.folio-entry [data-do="view-plan"]:not([data-id^="e"]), .proof-job:has-text("未完成")',
                    timeout=245000,
                )
                if p.locator(".proof-job").count():
                    p.locator(".proof-job").first.click()
                    raise ValueError(p.locator("dialog").inner_text()[:280])
                click(p, "plan-history")
                p.locator("dialog .folio-item").first.click()
                expect(p.locator("#painting")).to_be_visible(timeout=30000)
                expect(p.locator("#finalPrompt")).to_have_value(prompt)
                p.locator("#painting").evaluate("el=>el.decode()")
                p.locator("#painting").screenshot(path=out / "finished.png")
                print("saved with exact prompt", round(time.monotonic() - start, 1))
        assert not errors, errors
    except Exception:
        print(errors, p.locator("body").inner_text()[-440:])
        p.screenshot(path=out / "err.png")
        raise
    finally:
        b.close()
