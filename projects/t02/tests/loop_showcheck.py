"""Check projection and phone layouts, paging, raw details, offline and online."""

from loop_topics import ROOT, URL
from playwright.sync_api import sync_playwright
import sys


def test():
    online = "public" in sys.argv
    errors = []
    target = URL + "showcase.html" if online else (ROOT / "web/showcase.html").as_uri()
    out = ROOT.parent / "state/t02/judge-view"
    out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as api:
        b = api.chromium.launch(channel="chrome", headless=True)
        for w in (1366, 1024, 390, 320):
            p = b.new_page(viewport=dict(width=w, height=768), locale="zh-CN")
            p.on("pageerror", lambda e: errors.append(str(e)))
            if not online:
                p.on(
                    "request",
                    lambda r: (
                        errors.append(r.url) if r.url.startswith("http") else None
                    ),
                )
            p.goto(target)
            for i in range(1, 6):
                section = p.locator("article:visible")
                assert (
                    section.count() == 1 and section.get_attribute("id") == f"step-{i}"
                )
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (
                    i,
                    w,
                )
                if w >= 1024:
                    assert p.locator("#next").bounding_box()["y"] < 720, (w, i)
                if w in (1366, 390):
                    p.screenshot(path=out / f"archive-{w}-{i}.png")
                section.locator("summary").first.click()
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
                section.locator("summary").first.click()
                if i == 4:
                    section.locator(".branch summary").click()
                    assert "退 20 分 · 放款 0 分" in section.inner_text()
                    assert p.evaluate(
                        "document.documentElement.scrollWidth<=innerWidth"
                    )
                    section.locator(".branch summary").click()
                if i == 2:
                    assert "SendMessage" in section.locator("pre").text_content()
                if i in (1, 3):
                    p.keyboard.press("ArrowRight")
                else:
                    p.click("#next")
            assert p.locator("#step-1").is_visible()
            p.locator("nav a").nth(3).click()
            p.keyboard.press("ArrowLeft")
            assert p.locator("#step-3").is_visible()
            p.close()
            print(w, "OK")
        b.close()
    assert not errors, errors


if __name__ == "__main__":
    test()
