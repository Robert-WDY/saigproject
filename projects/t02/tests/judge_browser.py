"""Three browser contexts, real deployed meal agents, fictional lunch and receipts."""

import json, base64
from meal_flow import sync_playwright, expect, SITE, ROOT

OUT = ROOT / "evidence" / "judge"


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        a, b, c = [
            browser.new_page(viewport=dict(width=w, height=900), locale="zh-CN")
            for w in (1240, 390, 390)
        ]
        errors = []
        for p in [a, b, c]:
            p.set_default_timeout(17000)
            p.on("pageerror", lambda e: errors.append(str(e)))

        def btn(p, name):
            return p.locator(f'[data-a="{name}"]').first

        def click(p, name):
            btn(p, name).click()

        def shot(p, name):
            assert not p.locator("#guestLink").is_visible()
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            p.screenshot(path=str(OUT / (name + ".png")), full_page=True)
            print(name, flush=True)

        a.goto(SITE)
        click(a, "prefs")
        a.select_option("#tone", "活泼")
        click(a, "settings")
        a.wait_for_selector("dialog", state="hidden")
        expect(a.locator("#content")).to_contain_text("社牛话痨型")
        a.fill(
            "#ask",
            "麻烦一食堂带份鸡腿饭，餐费最多22分，跑腿4分，半小时送到6栋楼下，不用见面。",
        )
        click(a, "talk")
        try:
            btn(a, "ticket").wait_for(timeout=37000)
        except Exception:
            print(a.locator("body").inner_text()[:730], errors)
            raise
        click(a, "ticket")
        link = a.input_value("#guestLink")
        click(a, "close")
        b.goto(link)
        click(b, "yes")
        click(a, "agree")
        click(b, "bill")
        b.fill("#cost", "14.25")
        click(b, "sample")
        click(b, "buy")
        click(b, "near")
        click(b, "photo")
        click(b, "sample")
        click(b, "drop")
        btn(a, "receive").wait_for()
        expect(a.locator(".arrival[role=status]")).to_contain_text("站内消息 · 已送达")
        expect(a.locator("#content")).to_contain_text("放置参照")
        expect(a.locator("#content")).to_contain_text("取餐架中层")
        expect(a.get_by_role("button", name="没找到，先暂停放款")).to_be_visible()
        click(a, "refundForm")
        a.fill("#amount", "3")
        click(a, "refund")
        btn(b, "resolve").wait_for()
        for p in [a, b]:
            btn(p, "consentReview").wait_for(state="attached")
            p.locator("summary").filter(has_text="请第三人").first.click()
            click(p, "consentReview")
            expect(btn(p, "consentReview")).to_have_count(0)
            if p == a:
                expect(btn(a, "inviteAdvisor")).to_have_count(0)
                b.wait_for_timeout(2100)
        btn(a, "inviteAdvisor").wait_for(state="attached")
        a.locator("summary").filter(has_text="请第三人").first.click()
        click(a, "inviteAdvisor")
        link = a.input_value("#guestLink")
        click(a, "close")
        c.goto(link)
        c.fill("#suggested", "2")
        body = c.locator("#content").inner_text()
        assert "14.25" in body and not any(
            x in body for x in ["小禾", "6 栋", "取餐架", "鸡腿饭", "模拟小票"]
        )
        shot(c, "advisor")
        click(c, "advise")
        expect(c.locator("#content")).to_contain_text("建议已送达")
        for p in [a, b]:
            expect(p.locator("#content")).to_contain_text(
                "调解人建议退 2 分", timeout=7500
            )
            expect(p.locator("#content")).to_contain_text("协商退 3 分")
        shot(b, "advice")
        click(b, "refundForm")
        b.fill("#amount", "2")
        click(b, "refund")
        click(a, "resolve")
        btn(b, "star4").wait_for()
        click(a, "star4")
        click(b, "star5")
        btn(a, "clear").wait_for()
        click(a, "diary")
        diary = a.locator(".story").inner_text()
        assert (
            "已放到约定处" in diary and "午饭小队" in diary and "调解人建议" in diary
        ), diary
        shot(a, "diary")
        click(a, "share")
        img = a.locator("#modal img")
        (OUT / "poster.png").write_bytes(
            base64.b64decode(img.get_attribute("src").split(",")[1])
        )
        click(a, "close")
        click(a, "wire")
        wires = [json.loads(x) for x in a.locator("pre").all_text_contents()]
        assert any(
            w["req"]["params"]["message"]["parts"][0]["data"]["action"] == "close"
            for w in wires
        )
        shot(a, "wire")
        assert not errors, errors
        (OUT / "mediated.json").write_text(
            json.dumps(
                dict(
                    checks=[
                        "双端同意",
                        "仅脱敏摘要",
                        "建议不改价",
                        "反提后对方确认",
                        "双盲揭晓",
                        "日记和回执",
                    ],
                    diary=diary,
                    wire=wires,
                ),
                ensure_ascii=False,
                indent=2,
            ),
            "utf8",
        )
        browser.close()


if __name__ == "__main__":
    run()
