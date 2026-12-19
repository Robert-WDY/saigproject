"""Test the actual volunteer-first link with two fresh, isolated browser sessions."""

from meal_flow import sync_playwright, expect, OUT, SITE, json


def exercise():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        h, a = [
            browser.new_page(viewport=dict(width=w, height=888)) for w in [390, 1320]
        ]
        checks = []
        errors = []

        def click(p, op):
            p.locator('[data-a="' + op + '"]').first.click(timeout=28000)

        def shot(p, name):
            assert not p.locator("#guestLink").count()
            p.screenshot(path=str(OUT / ("route-" + name + ".png")), full_page=True)
            checks.append(name)
            print(name, flush=True)

        try:
            for p in [h, a]:
                p.on("pageerror", lambda e: errors.append(str(e)))
            h.goto(SITE.removesuffix("meal.html"))
            h.wait_for_url(SITE)
            click(h, "routeForm")
            shot(h, "volunteer")
            click(h, "ride")
            link = h.input_value("#guestLink")
            assert link.startswith(SITE + "#guest=")
            a.goto(link)
            expect(a.locator("#content")).to_contain_text("你已加入同学的路线")
            a.fill(
                "#ask",
                "麻烦从一食堂带一份番茄炒蛋盖饭，6栋楼下自取，跑腿3分，25分钟内到。",
            )
            click(a, "talk")
            expect(h.locator("#content")).to_contain_text("同楼", timeout=35000)
            assert "不用上楼" in h.locator("#content").inner_text()
            shot(h, "before")
            click(h, "yes")
            click(a, "agree")
            click(h, "swap")
            h.fill("#sub", "香菇青菜饭")
            h.fill("#subCost", "12")
            click(h, "sold")
            expect(a.locator("#content")).to_contain_text("香菇青菜饭")
            shot(a, "authorize")
            click(a, "substitute")
            click(h, "bill")
            assert h.input_value("#item") == "香菇青菜饭"
            click(h, "sample")
            click(h, "buy")
            click(h, "near")
            click(h, "photo")
            click(h, "sample")
            click(h, "drop")
            click(a, "receive")
            expect(h.locator("#content")).to_contain_text("已结算")
            expect(h.locator("#aside")).to_contain_text("115 分")
            expect(a.locator("#aside")).to_contain_text("85 分")
            shot(h, "paid")
            assert not errors
            (OUT / "route.json").write_text(
                json.dumps(
                    dict(
                        synthetic_only=True,
                        checks=checks,
                        finalBalances=[85, 115],
                        passed=True,
                    ),
                    ensure_ascii=False,
                    indent=2,
                ),
                "utf8",
            )
        except Exception:
            for p in (h, a):
                if not p.locator("#guestLink").count():
                    print(p.locator("body").inner_text()[:530])
            print(errors)
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    exercise()
