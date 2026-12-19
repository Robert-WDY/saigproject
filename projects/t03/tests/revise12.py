"""Live GEO revision + optional owner-uploaded demo photo. No publication or image generation."""

import argparse
from pathlib import Path
from browser import sync_playwright, go, click, expect, closed, fill, ROOT

ap = argparse.ArgumentParser()
ap.add_argument("--url", required=True)
base = ap.parse_args().url
out = Path("state/t03-build/ux12")
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    p = browser.new_page(viewport=dict(width=1220, height=920))
    p.set_default_timeout(14000)
    p.goto(base)
    go(p, "menu")
    row = p.locator(".dish-row").filter(has_text="全料热干面").first
    row.locator("[data-do=dish-edit]").click()
    p.locator("#dishPic").set_input_files(ROOT / "static/dishes/14.webp")
    expect(p.locator("#photoState")).to_contain_text("已压缩")
    click(p, "save-dish")
    closed(p)
    expect(row.locator("img")).to_be_visible()
    go(p, "media")
    click(p, "view-plan", "e2")
    fill(p, **{"title-0": "武汉过早，和朋友分一份烧梅"})
    click(p, "focus-word", "武汉过早")
    click(p, "revise-brief")
    expect(p.locator(".brief-source")).to_contain_text("武汉过早")
    p.locator("#creative-brief").fill("沿用两人分吃的思路，保留虾仁烧梅，面换成全料热干面，写清单点价格。")
    with p.expect_request(lambda r: r.url.endswith("/owner/model")) as req:
        click(p, "brief-art")
    original = req.value.post_data_json["editing"]
    assert original["focus"] == "武汉过早" and original["xhs"]["title"] == "武汉过早，和朋友分一份烧梅"
    p.wait_for_selector("#headline,#formError:not([hidden])", timeout=90000)
    assert p.locator("#headline").count(), p.locator("#formError").inner_text()
    title = p.locator("#headline").input_value()
    text = p.locator("#body-0").input_value()
    print("revision", title, text[:110])
    assert "热干面" in text and "烧梅" in text and "武汉过早" in text
    expect(p.locator("#finalPrompt")).not_to_have_value("", timeout=85000)
    p.locator(".ref-library summary").click()
    selected = p.locator('#refPicker button[aria-pressed=true]:not([data-id="front"])')
    while selected.count():
        selected.first.click()
    photo = p.locator("#refPicker button").filter(has_text="店主上传").first
    photo.click()
    expect(p.locator("#keep-photo")).to_be_checked()
    expect(p.locator("#keep-photo")).to_be_disabled()
    expect(p.locator("#refPreview img[src*='api/photo/']")).to_have_count(1)
    p.locator("#finalPrompt").fill("")
    click(p, "direct-art")
    p.wait_for_function(
        "()=>document.querySelector('#finalPrompt').value||!document.querySelector('#formError').hidden",
        timeout=83000,
    )
    message = p.locator("#finalPrompt").input_value()
    assert message, p.locator("#formError").inner_text()
    assert "标题条" in message
    p.screenshot(path=out / "revise-upload.png")
    click(p, "save-poster-draft")
    closed(p)
    p.reload()
    click(p, "drafts")
    click(p, "view-plan", root="dialog")
    expect(p.locator("#refPreview img[src*='api/photo/']")).to_have_count(1)
    expect(p.locator("#finalPrompt")).to_have_value(message)
    print("real visual model + menu photo + draft recovered", message[:80])
    browser.close()
