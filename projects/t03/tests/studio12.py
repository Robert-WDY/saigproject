"""Owner path reported on 19 Dec. --url uses the actual planning/vision models, never sends or paints."""

import argparse
from pathlib import Path
from contextlib import nullcontext
from browser import service, go, click, expect, sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument("--url")
ap.add_argument("--case", default="第一次怎么找店")
a = ap.parse_args()
out = Path("state/t03-build/ux12")
out.mkdir(exist_ok=True, parents=True)
with nullcontext(a.url) if a.url else service() as base, sync_playwright() as pw:
    b = pw.chromium.launch()
    p = b.new_page(viewport=dict(width=1220, height=920))
    p.set_default_timeout(13000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(base)
    go(p, "media")
    click(p, "paint")
    p.locator("#creative-brief").fill(a.case)
    if a.url:
        click(p, "brief-art")
        p.wait_for_selector(
            "#finalPrompt,#formError:not([hidden]):not(:empty),#paintHint .warm", timeout=95000
        )
        print("stage", p.locator("dialog").inner_text()[-175:])
        assert p.locator("#finalPrompt").count(), "model failed"
        if a.case == "第一次怎么找店":
            assert p.locator('dialog .ad-refs img[src*="front"]').count(), "no real storefront"
            expect(p.locator("#keep-photo")).to_be_checked()
        expect(p.locator("#finalPrompt")).not_to_have_value("", timeout=86000)
        print(
            "headline",
            p.locator("#headline").input_value(),
            "prompt",
            p.locator("#finalPrompt").input_value()[:70],
        )
        path = "storefront" if a.case == "第一次怎么找店" else "promo"
        p.screenshot(path=out / (path + "-desktop.png"))
        p.set_viewport_size({"width": 375, "height": 812})
        p.wait_for_timeout(300)
        assert p.evaluate("document.querySelector('.sheet-main').scrollWidth<=375")
        p.screenshot(path=out / (path + "-mobile.png"))
        click(p, "jump-proof", "promptArea")
        p.screenshot(path=out / (path + "-jump.png"))
        p.locator("#finalPrompt").fill("只保留实拍墙面，标题用暖黄色。")
        p.locator("#title-0").fill("保留手动修改的标题")
        click(p, "focus-word")
    click(p, "close")
    p.wait_for_timeout(400)
    assert p.locator("dialog").is_visible() and "退出" in p.locator("dialog").inner_text(), "silent exit"
    if a.url:
        p.screenshot(path=out / (path + "-guard.png"))
        click(p, "save-exit")
        expect(p.locator("dialog")).not_to_be_visible(timeout=16000)
        p.reload()
        click(p, "drafts")
        click(p, "view-plan", root="dialog")
        expect(p.locator("#finalPrompt")).to_have_value("只保留实拍墙面，标题用暖黄色。")
        expect(p.locator("#title-0")).to_have_value("保留手动修改的标题")
        expect(p.locator("[data-do=focus-word][aria-pressed=true]")).to_have_count(1)
        print("save on exit, reload, prompt + keyword + copy restored")
    assert not errors, errors
    b.close()
