"""Offline browser check using a real queue, temporary DB and controlled image provider."""

import io
from threading import Event
from unittest.mock import patch

from PIL import Image

from test_ui import checks, expect, live, market, server, site, snap, sync_playwright


def main():
    assert not live, "Run locally without URL arguments"
    started, first, second = Event(), Event(), Event()
    data = io.BytesIO()
    Image.new("RGB", (200, 200), "linen").save(data, "WEBP")

    def delayed(name):
        started.set()
        (first if name == "山茶花书签" else second).wait(45)
        return data.getvalue()

    with (
        site() as url,
        patch.object(market, "KEY", "test"),
        patch.object(server.illustrations, "generate", side_effect=delayed) as provider,
        sync_playwright() as p,
    ):
        b = p.chromium.launch(args=["--no-proxy-server"])
        page = b.new_page(viewport={"width": 390, "height": 844}, is_mobile=True)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        shop = {
            **market.SAMPLES["paper"],
            "items": [
                {"name": n, "price": str(price)}
                for n, price in (("江景明信片", 8), ("山茶花书签", 12), ("棉布笔袋", 19))
            ],
        }
        try:
            result = server.handle("publish", {"confirmed": True, "shop": shop})
            assert started.wait(2)
            page.goto(url + "?s=" + result["id"])
            bar = page.locator("#artProgress progress")
            expect(bar).to_have_attribute("value", "1")
            expect(bar).to_have_attribute("max", "3")
            expect(page.locator('[data-phase="generating"] small')).to_contain_text("生成中")
            expect(page.locator('[data-phase="queued"] small')).to_contain_text("前面还有 1 张")
            page.wait_for_timeout(1200)
            assert " 0秒" not in page.locator('[data-phase="generating"] small').inner_text()
            for theme, width in [("light", 320), ("dark", 390), ("color", 1280)]:
                page.select_option("#theme", theme)
                page.set_viewport_size({"width": width, "height": 844})
                checks(page)
                snap(page, "progress-" + theme)
            page.reload()
            expect(bar).to_have_attribute("value", "1")
            page.fill("#send input", "还没发出去的问题")
            first.set()
            expect(bar).to_have_attribute("value", "2", timeout=9000)
            expect(page.locator(".generated")).to_have_count(1)
            expect(page.locator('[data-phase="generating"]')).to_have_count(1)
            second.set()
            expect(bar).to_have_attribute("value", "3", timeout=9000)
            expect(page.locator("#artProgress")).to_contain_text("全部完成")
            expect(page.locator(".generated")).to_have_count(2)
            expect(page.locator("#send input")).to_have_value("还没发出去的问题")
            page.reload()
            expect(page.locator(".generated")).to_have_count(2)
            expect(page.locator("#artProgress")).to_be_hidden()
            assert provider.call_count == 2
            page.locator(".generated").first.dispatch_event("error")
            expect(page.locator("#artProgress")).to_contain_text("1 张暂用插画")
            expect(page.locator("[data-kind=fallback]")).to_have_count(1)
            provider.side_effect = TimeoutError
            shop["items"][2]["name"] = "入夏茶杯"
            result = server.handle("publish", {"confirmed": True, "shop": shop})
            server.illustrations._pool.submit(lambda: None).result(5)
            page.goto(url + "?s=" + result["id"])
            expect(page.locator("#artProgress")).to_contain_text("1 张暂用插画")
            expect(page.locator("[data-kind=fallback]")).to_contain_text("暂用插画")
            expect(bar).to_be_hidden()
            assert not errors, errors
            print("Queue, real elapsed time, 1/3 -> 2/3 -> 3/3, reload, themes, cache and fallback passed.")
        finally:
            first.set()
            second.set()
            server.illustrations._pool.submit(lambda: None).result(5)
            b.close()


if __name__ == "__main__":
    main()
