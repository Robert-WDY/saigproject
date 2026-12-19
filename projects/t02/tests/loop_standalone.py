"""Single-file, read-only handout. All assets for the five scenes are embedded."""

from loop_topics import ROOT, URL
from playwright.sync_api import sync_playwright
import base64, re

web = ROOT / "web"
dest = ROOT.parent / "output" / "T02-评委演示-离线回放.html"


def build():
    page = (web / "showcase.html").read_text("utf8")
    css = (web / "showcase.css").read_text("utf8")
    js = (web / "showcase.js").read_text("utf8")
    fin = (
        "data:image/svg+xml;base64,"
        + base64.b64encode((web / "fin.svg").read_bytes()).decode()
    )
    page = page.replace(
        '<link rel="stylesheet" href="showcase.css">', "<style>" + css + "</style>"
    ).replace('<script defer src="showcase.js"></script>', "")
    page = page.replace('src="fin.svg"', f'src="{fin}"').replace(
        "</body>", "<script>" + js + "</script></body>"
    )
    page = re.sub(
        r'<a href="((?:explain|rules|diaries)\.html[^"]*)">',
        lambda m: '<a target="_blank" rel="noopener" href="' + URL + m[1] + '">在线 · ',
        page,
    )
    dest.parent.mkdir(exist_ok=True, parents=True)
    dest.write_text(page, "utf8", newline="\n")


def test():
    errors = []
    with sync_playwright() as api:
        b = api.chromium.launch(channel="chrome", headless=True)
        for w in (1280, 390, 320):
            p = b.new_page(viewport=dict(width=w, height=768), locale="zh-CN")
            p.on(
                "request",
                lambda r: (
                    errors.append("external dependency")
                    if r.url.startswith("http")
                    else None
                ),
            )
            p.on("pageerror", lambda err: errors.append(str(err)))
            p.goto(dest.as_uri())
            assert p.evaluate("document.querySelector('header img').naturalWidth>0")
            assert p.evaluate(
                "Array.from(document.links).every(a=>a.href.includes('#step-')||a.href.startsWith('https://projects.wuduoyi.cn/t02/'))"
            )
            for i in range(1, 6):
                assert p.locator(f"#step-{i}").is_visible()
                if i == 4:
                    p.locator(".branch summary").click()
                    assert "退 20 分" in p.locator(".branch").inner_text()
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
                p.keyboard.press("ArrowRight")
            p.close()
        b.close()
    assert not errors, errors
    print("Single-file replay checked", dest, dest.stat().st_size)


if __name__ == "__main__":
    build()
    test()
