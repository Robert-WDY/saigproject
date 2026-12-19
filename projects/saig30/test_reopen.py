"""A temporary stall controlled by the test browser is removed after the scan test."""

from test_ui import site, sync_playwright, load, checks, ask, snap, expect, io, Image, zxingcpp, HERE, live
from tempfile import TemporaryDirectory


def scan(page):
    page.wait_for_selector("#download[href]")
    url = zxingcpp.read_barcode(Image.open(io.BytesIO(page.locator("canvas").screenshot()))).text
    assert page.locator(".poster input").input_value() == url
    page.click("#close")
    return url


with site() as base, TemporaryDirectory() as profile, sync_playwright() as p:

    def reopen():
        browser = p.chromium.launch_persistent_context(
            profile, args=["--no-proxy-server", "--disable-quic"], viewport={"width": 390, "height": 844}
        )
        page = browser.pages[0]
        page.set_default_timeout(45000)
        load(page, base, ".tile")
        return browser, page

    ctx, page = reopen()
    story = "我的小摊叫小巷试摆。卖江景明信片8元，老街书签12元。在黎黄陂路红砖墙旁，周六下午两点到晚上八点。雨天搬到长廊。可以带宠物。"
    page.fill("#story", story)
    ctx.close()
    ctx, page = reopen()
    assert page.input_value("#story") == story
    page.click("#generate")
    page.wait_for_selector("#edit")
    page.click("#demoPhone")
    page.fill("[name=note]", "")
    page.locator("#unfiled button", has_text="雨天").first.click()
    assert "长廊" in page.input_value("[name=note]")
    page.locator("#unfiled button", has_text="宠物").first.click()
    page.locator(".item input[type=file]").first.set_input_files(str(HERE / "www/market.webp"))
    page.wait_for_selector("#preview .real")
    page.locator("input[type=number]").first.fill("9")
    checks(page)
    if not live:
        snap(page, "draft-photo")
    ctx.close()
    ctx, page = reopen()
    page.click("#resume")
    assert "长廊" in page.input_value("[name=note]")
    assert page.locator("input[type=number]").first.input_value() == "9"
    assert page.locator("#preview .real").evaluate("img=>img.naturalWidth>0")
    print("Recovered draft and image across browser restarts", flush=True)
    page.click("#edit .primary")
    page.wait_for_selector("#updateShop")
    url = page.url
    try:
        page.click("#share")
        assert scan(page) == url
        ctx.close()
        ctx, page = reopen()
        page.click("#shortcuts [data-code]")
        assert scan(page) == url
        phone = p.chromium.launch(args=["--no-proxy-server", "--disable-quic"])
        visitor = phone.new_page(viewport={"width": 375, "height": 812}, is_mobile=True, has_touch=True)
        load(visitor, url, "#share")
        assert visitor.locator(".real").evaluate("img=>img.naturalWidth>0")
        assert visitor.locator("#updateShop").count() == 0
        assert visitor.locator(".goods b").first.inner_text() == "¥9"
        checks(visitor)
        ask(visitor, "雨天去哪里找你？", ["长廊"])
        load(visitor, base, ".past a")
        assert visitor.locator(".past a").first.get_attribute("href") == url[len(base) :]
        load(page, url, "#updateShop")
        page.click("#updateShop")
        page.locator("input[type=number]").first.fill("11")
        page.click("#edit .primary")
        page.wait_for_selector("#updateShop")
        page.click("#share")
        assert scan(page) == url
        visitor.click(".past a")
        visitor.wait_for_selector("#share")
        assert visitor.locator(".goods b").first.inner_text() == "¥11"
        assert visitor.locator(".me").count() == 1
        assert page.locator(".me").count() == 0
        print("Same QR, new price, photo and visitor history, independent owner", flush=True)
        phone.close()
    finally:
        load(page, url, "#updateShop")
        page.click("#mine")
        page.on("dialog", lambda d: d.accept())
        page.click("[data-key]")
        page.wait_for_selector("#story")
        load(page, url, ".status a")
        assert "下架" in page.locator(".status").inner_text()
        print("Test shop removed, old QR inactive", flush=True)
        ctx.close()
