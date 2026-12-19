"""Local browser regression. Uses only local answers and fresh test sessions."""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:18765/"
out = Path(__file__).resolve().parents[1] / "state"
out.mkdir(exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch()
    for width in [390, 1280]:
        page = browser.new_page(viewport={"width": width, "height": 850})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("dialog", lambda d: d.accept())
        page.goto(url)
        page.wait_for_selector("#samples")
        page.select_option("#mode","local")
        page.screenshot(path=out / f"sample-{width}.png")
        def ask(q, expected):
            page.fill("#input",q)
            page.click("#send")
            page.locator(".reply").last.locator(".meta").wait_for(timeout=4000)
            page.wait_for_function("!document.querySelector('#send').disabled")
            assert expected in page.locator(".reply").last.inner_text(), q
        ask("巴公房子哪年建成的？","1910")
        ask("它和平和打包厂哪座建成更早？","早 5 年")
        page.locator("summary").last.click()
        assert page.locator("details[open] a").count() == 1
        page.screenshot(path=out / f"dialog-{width}.png")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.reload()
        page.wait_for_selector(".reply")
        assert page.locator(".reply").count() == 2
        page.click("#clear")
        page.wait_for_selector("#samples")
        page.select_option("#scene","shop_paper")
        page.wait_for_selector("#welcome h1:has-text('江岸纸间')")
        ask("记住我的预算是20元","20 元")
        ask("我能买什么","老街书签")
        ask("第二个多少钱","12 元")
        page.select_option("#scene","shop_flower")
        page.wait_for_selector("#welcome h1:has-text('阿禾花铺')")
        assert "20 元" not in page.locator("#facts").inner_text()
        page.select_option("#scene","shop_paper")
        page.wait_for_selector(".reply")
        assert "20 元" in page.locator("#facts").inner_text()
        page.click("#clear")
        page.wait_for_selector("#samples")
        assert not errors, errors
        page.close()
        print(width, "ok")
    browser.close()
