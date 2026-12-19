"""Opt-in live QA. Uses the public agent gateway and an isolated browser profile."""

import sys
import time

from playwright.sync_api import sync_playwright

BASE = "https://projects.wuduoyi.cn/saig30/"


def ask(page, q):
    start = time.monotonic()
    page.fill("#send input", q)
    with page.expect_response("**/api/chat", timeout=60000) as info:
        page.click("#send button")
    page.wait_for_selector("#send button:enabled", timeout=60000)
    response = info.value.json()
    assert info.value.ok, response.get("error")
    assert response["mode"] in ("agent", "history", "core") and response["core"]=="saig_core"
    text = page.locator(".bubble").last.inner_text()
    assert text.startswith(response["a"])
    print(round(time.monotonic() - start, 1), q, text, response["memory"]["budget"], flush=True)
    return text, response["memory"]


def check(page, key):
    page.goto(BASE + "?s=" + key)
    page.wait_for_selector("#share")
    print(page.title(), page.locator(".goods").inner_text(), flush=True)
    first = "20 元能买啥？"
    second = "36元这么组合礼品"
    a, m = ask(page, first)
    assert m["budget"] == 2000
    page.reload()
    page.wait_for_selector("#share")
    a, m = ask(page, second)
    assert (m["budget"], m["original"]) == (3600, 2000)
    assert "36" in a and "差16" not in a.replace(" ", "")
    a, m = ask(page, "我刚问了什么")
    assert second in a
    a, m = ask(page, "我问了哪些问题，所有的")
    assert first in a and second in a and "我刚问了什么" in a
    page.reload()
    page.wait_for_selector("#share")
    assert second in page.locator(".bubble").last.inner_text()
    a, m = ask(page, "What did I start with and what can I spend now?")
    assert m["lang"] == "en" and "20" in a and "36" in a
    print("Live agent and local history passed", flush=True)


def long_conversation(page):
    page.goto(BASE + "?s=bag")
    page.wait_for_selector("#share")
    for q in [
        "是给两个刚毕业的表妹准备的，她们都留长发，我有三十块",
        "我想带两个扎头发的，加上装硬币的呢？",
        "Oops, I found another ten in my pocket. Is that enough now?",
        "帆布袋38元是吗？",
        "米色能预订吗",
        "你们在哪儿",
        "周末几点收摊呀",
    ]:
        a, m = ask(page, q)
        assert "只有一个了" not in a and "只剩" not in a
    assert m["budget"] == 4000
    page.reload()
    page.wait_for_selector("#share")
    a, m = ask(page, "Who am I buying for and what was the occasion?")
    assert "cousin" in a.lower() and "graduat" in a.lower()
    print("Long conversation passed", flush=True)


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-proxy-server", "--disable-quic"])
        page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True)
        if "--long" in sys.argv:
            long_conversation(page)
        else:
            check(page, sys.argv[1] if len(sys.argv) > 1 else "paper")
        browser.close()
