"""Viewport, navigation, form and rendered QR checks. Uses a disposable local store."""

import io
import json

from browser import service, sync_playwright, ROOT, click
import pymupdf
import zxingcpp
from PIL import Image


def check():
    results, errors = [], []
    out = ROOT.parent / "state/t03-build/layout"
    out.mkdir(exist_ok=True, parents=True)
    with service() as base, sync_playwright() as pw:
        b = pw.chromium.launch()
        c = b.new_context(viewport=dict(width=1280, height=940), reduced_motion="reduce")
        p = c.new_page()
        p.set_default_timeout(4200)
        p.on("pageerror", lambda exc: errors.append(str(exc)))
        p.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        p.goto(base)
        p.locator(".work").wait_for()
        room = p.url.split("/")[-2]
        go = lambda url: p.evaluate("(h)=>location.hash=h", url)

        def size(role, tab, large):
            title = f"{role}-{tab}-{p.viewport_size['width']}{'-large' if large else ''}"
            p.wait_for_timeout(55)
            problem = p.evaluate("""()=>{
              const els=['.panel','.guest-nav','.bottom','.work','.sheet-main','.head','.guest-top','body','.register-actions','.guest-order','.order-card','.btn','.dish-card','.voucher','.bars','.stock-row','.stats','.compact','.nav-item'];
              return [...document.querySelectorAll(els.join(','))].filter(x=>x.clientWidth>0 && x.scrollWidth>x.clientWidth+2).map(x=>[x.id||x.className,x.clientWidth,x.scrollWidth,x.innerText.slice(0,30)]).slice(0,4);
            }""")
            results.append([title, problem])
            if problem:
                print(title, problem, flush=True)
            if (
                problem
                or (p.viewport_size["width"] == 375 and not large)
                or (p.viewport_size["width"] == 320 and large and tab in ("menu", "today"))
            ):
                p.screenshot(path=str(out / (title + ".png")))

        for width, height, large in [
            (320, 640, True),
            (375, 812, False),
            (390, 844, True),
            (768, 1024, False),
            (844, 390, False),
            (1024, 768, False),
            (1440, 900, False),
        ]:
            p.set_viewport_size(dict(width=width, height=height))
            p.evaluate('(v)=>localStorage.setItem("t03.large",v)', "1" if large else "0")
            p.reload()
            p.locator(".work").wait_for()
            assert p.evaluate("document.body.classList.contains('large')") == large
            for tab in [
                "today",
                "orders",
                "deals",
                "reviews",
                "stock",
                "menu",
                "book",
                "members",
                "media",
                "links",
            ]:
                go(f"owner/{room}/{tab}")
                p.locator("body[data-role=owner] .work").wait_for()
                size("owner", tab, large)
            for tab in ["menu", "orders", "wallet", "account", "offers"]:
                go(f"guest/{room}/web/{tab}")
                p.locator("body[data-role=guest] .guest-app").wait_for()
                size("guest", tab, large)
            click(p, "purchase")
            size("guest", "buy", large)
            click(p, "close")
            go(f"owner/{room}/today")
            click(p, "cashier")
            size("owner", "cashier", large)
            click(p, "close")
            click(p, "entrances")
            size("owner", "entrances", large)
            click(p, "close")
        p.set_viewport_size(dict(width=1280, height=900))
        go(f"owner/{room}/media")
        click(p, "media-tab", "menu")
        for action in ["print-menu"]:
            click(p, action)
            p.wait_for_timeout(350)
            pdf = p.pdf(format="A4", print_background=True, prefer_css_page_size=True)
            (out / (action + ".pdf")).write_bytes(pdf)
            doc = pymupdf.open(stream=pdf, filetype="pdf")
            pixmap = doc[0].get_pixmap(matrix=pymupdf.Matrix(1.6, 1.6))
            data = pixmap.tobytes("png")
            (out / (action + ".png")).write_bytes(data)
            qr = zxingcpp.read_barcode(Image.open(io.BytesIO(data)))
            print(
                action,
                len(doc),
                "pages",
                len(doc[0].get_text()),
                "chars",
                bool(qr and qr.text.startswith(base + "#guest/")),
            )
            assert qr and qr.text.startswith(base + "#guest/")
            assert "陶仙居" in doc[0].get_text().replace(" ", "")
            assert len(doc) == 1
            click(p, "close")
        b.close()
    (out / "layout.json").write_text(json.dumps(results, ensure_ascii=False, indent=1), "utf8")
    print(
        "layouts",
        len(results),
        "problems",
        sum(bool(i[1]) for i in results),
        "errors",
        errors,
    )
    assert not errors and not any(r[1] for r in results)


if __name__ == "__main__":
    check()
