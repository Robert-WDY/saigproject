"""Exercise guides, reports and real examples at phone and desktop widths. No orders are created."""

from loop_topics import ROOT, URL
from playwright.sync_api import sync_playwright
import sys, json


def check(public):
    with sync_playwright() as pw:
        b = pw.chromium.launch(channel="chrome", headless=True)
        tmp = ROOT.parent / "state/t02/page-review"
        tmp.mkdir(exist_ok=True, parents=True)
        report = []
        error = []
        for width in [1360, 768, 390, 320]:
            p = b.new_page(viewport=dict(width=width, height=940), locale="zh-CN")
            p.on("pageerror", lambda x: error.append(str(x)))
            for name in [
                "explain",
                "guide",
                "rules",
                "settlement",
                "diaries",
                "protocol",
            ] + ([] if public else ["full"]):
                if name == "full":
                    dest = (ROOT / "docs/T02-逐题讲解.html").as_uri()
                else:
                    dest = (
                        URL + name + ".html"
                        if public
                        else (ROOT / "web" / (name + ".html")).as_uri()
                    )
                r = p.goto(dest, timeout=30000)
                if public:
                    assert r.status == 200
                assert p.evaluate(
                    "Array.from(document.images).every(x=>x.complete&&x.naturalWidth)"
                ), (name, width)
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (
                    name,
                    width,
                    p.evaluate("document.documentElement.scrollWidth"),
                )
                if name in ("full", "explain"):
                    assert (
                        p.locator(".path a").count() == 6
                        and p.locator(".checks>div").count() == 24
                    )
                    assert p.locator(".shot").count() == (30 if name == "full" else 0)
                    assert p.locator("#trace tr").count() >= 4
                    if width in (1360, 390):
                        p.screenshot(path=tmp / f"{name}-{width}.png")
                    for n in range(11, 17):
                        p.locator(f".path a[href='#q{n}']").click()
                        assert p.locator(f"#q{n}").is_visible()
                        if name == "full":
                            p.locator(f"#q{n} summary").click()
                            assert p.evaluate(
                                "document.documentElement.scrollWidth<=innerWidth"
                            )
                            p.locator(f"#q{n} summary").click()
                    p.locator('nav a[href="#outcomes"]').click()
                    assert p.locator("#outcomes tbody tr").count() == 10
                if name == "diaries":
                    assert p.locator("aside img").count() == 3
                    for n in range(2, 4):
                        p.locator(f"#sample{n} summary").click()
                    assert p.evaluate(
                        "document.documentElement.scrollWidth<=innerWidth"
                    )
                if name == "protocol":
                    assert p.locator("pre").count() >= 3
                report.append([width, name])
            p.close()
        b.close()
        assert not error, error
        print(len(report), "viewports OK")
        if public:
            (ROOT / "evidence/loop/pages.json").write_text(
                json.dumps(
                    dict(scope="public Chrome", pages=report, errors=error), indent=2
                ),
                "utf8",
            )


if __name__ == "__main__":
    check("public" in sys.argv)
