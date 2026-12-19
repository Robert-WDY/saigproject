"""Live browser smoke checks for six independent entry points. No order or model calls."""
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
import os

base = os.getenv("T02_SITE", "https://projects.wuduoyi.cn/t02/")
out = Path(os.getenv("T02_SCREENSHOTS", "evidence/sites"))
actions = ["prefs", "permissions", "statement", "risk", "scene", "chat"]


def check(page, i):
    page.goto(f"{base}{i}/", wait_until="domcontentloaded")
    expect(page.locator(".sheet")).to_have_count(2, timeout=22000)
    assert page.evaluate("topic.id") == i
    assert page.evaluate("storage") == f"t02-topic-{i}"
    assert not page.locator("a").filter(has_text="演示").count()
    for width in (1440, 1024, 768, 390, 320):
        page.set_viewport_size({"width": width, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (i, width)
        if width in (1440, 390):
            page.screenshot(path=out / f"{i}-{width}.png")
    page.locator(f'[data-a="{actions[i-11]}"]').first.click()
    modal = page.locator("dialog[open]")
    expect(modal).to_be_visible()
    assert modal.evaluate("n=>n.scrollWidth <= n.clientWidth+1")
    modal.locator("[data-a=close]").click()
    if i >= 12:
        page.click("[data-a=activity]")
        expect(page.locator(".auditView")).to_be_visible()
        page.click("dialog [data-a=close]")
    if i == 16:
        # Exercise the actual header image and canvas used by the share button.
        assert page.evaluate("""async () => {
          const c=document.createElement('canvas');c.width=1080;c.height=1440;
          const g=c.getContext('2d');
          await drawFin(g, '#111', '#eee', '温柔', false);
          return c.toDataURL().length > 10000;
        }""")
    if i == 12:
        page.click("[data-a=privacy0]")
        expect(page.locator(".metric")).to_have_text("严格")
        page.reload()
        expect(page.locator(".metric")).to_have_text("严格")
        page.click("[data-a=chooseMail]")
        page.click("[data-a=openMail]")
        link = page.input_value("#guestLink")
        page.click("dialog [data-a=close]")
        other = page.context.browser.new_page(viewport={"width": 350, "height": 800})
        other.goto(link, wait_until="domcontentloaded")
        other.fill("#incomingText", "我是室友，帮我核对寝室号和电话后四位")
        other.click("#sendLetter")
        expect(other.locator("#letterReply")).to_contain_text("不确认")
        expect(page.locator(".letter")).to_contain_text("不确认", timeout=10000)
        page.click("[data-a=activity]")
        expect(page.locator(".auditView")).to_contain_text("来信已过滤")
        assert "电话后四位" not in page.locator(".auditView").inner_text()
        page.click("dialog [data-a=close]")
        page.click("[data-a=closeMail]")
        expect(page.locator("[data-a=closeMail]")).to_have_count(0)
        other.fill("#incomingText", "你好")
        other.click("#sendLetter")
        expect(other.locator("#letterReply")).to_contain_text("失效")
        other.close()
    elif i in (14, 16):
        page.click("[data-a=composeHere]")
        expect(page.locator("#ask")).to_be_visible()
    else:
        page.click("#example")
        assert page.input_value("#ask")
        assert page.is_checked("#reserve") == (i == 13)
        assert page.is_checked("#quoteOnly") == (i != 13)
    print(i, "OK", flush=True)


if __name__ == "__main__":
    out.mkdir(parents=True, exist_ok=True)
    errors = []
    with sync_playwright() as api:
        browser = api.chromium.launch(channel="chrome", args=["--disable-quic"])
        page = browser.new_page()
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("response", lambda r: errors.append(str(r.status)) if r.status >= 400 else None)
        for n in range(11, 17):
            check(page, n)
        assert page.evaluate("Object.keys(sessionStorage).filter(k=>k.startsWith('t02-topic-')).length") == 6
        browser.close()
    assert not errors, errors
