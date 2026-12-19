"""Synthetic browser tests for the public meal sandbox. No credentials recorded."""

import json, time, sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "evidence" / "meal" / "integrated"
OUT.mkdir(parents=True, exist_ok=True)
SITE = "https://projects.wuduoyi.cn/t02/meal.html"


def run(auto=False):
    tag = "auto" if auto else "split"
    cases = []

    def shot(p, n):
        p.screenshot(path=str(OUT / (tag + "-" + n + ".png")), full_page=True)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        cases.append(n)
        print(n, flush=True)

    def click(p, k):
        p.locator('[data-a="' + k + '"]').first.click()

    def wait(p, k):
        p.locator('[data-a="' + k + '"]').first.wait_for(timeout=39000)

    errors = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(channel="chrome", headless=True)
        a, b = [
            br.new_page(viewport=dict(width=w, height=860), locale="zh-CN")
            for w in (1320, 390)
        ]
        for p in (a, b):
            p.set_default_timeout(18000)
            p.on("pageerror", lambda ex: errors.append(str(ex)))
        try:
            a.goto(SITE)
            wait(a, "talk")
            if auto:
                click(a, "prefs")
                a.check("#fast")
                click(a, "settings")
                a.wait_for_selector("dialog", state="hidden")
            shot(a, "start")
            a.locator("#ask").fill(
                "想要一份鸡腿饭，没了换青菜炒饭，不辣，餐费最多22分，跑腿4分，半小时内送到六栋。"
            )
            click(a, "talk")
            wait(a, "ticket")
            shot(a, "offer")
            click(a, "ticket")
            a.locator("#guestLink").wait_for()
            link = a.input_value("#guestLink")
            assert link.startswith(SITE + "#guest=")
            click(a, "close")
            b.goto(link)
            wait(b, "yes")
            shot(b, "guest")
            assert (
                "2 层" not in b.locator("#content").inner_text()
                and "6 栋" not in b.locator("#content").inner_text()
            )
            click(b, "yes")
            wait(a, "agree")
            shot(a, "approve")
            click(a, "agree")
            wait(b, "bill")
            assert (
                "2 层" in b.locator("#content").inner_text()
                and "蓝色取餐架" not in b.locator("#content").inner_text()
            )
            click(b, "bill")
            b.fill("#cost", "14.50")
            click(b, "sample")
            click(b, "buy")
            wait(b, "near")
            shot(b, "bought")
            click(b, "near")
            wait(b, "photo")
            assert "蓝色取餐架" in b.locator("#content").inner_text()
            click(b, "photo")
            click(b, "sample")
            click(b, "drop")
            wait(a, "receive")
            shot(a, "delivered")
            if auto:
                a.context.set_offline(True)
                b.context.set_offline(True)
                print("checking unattended payout after 124s", flush=True)
                time.sleep(124)
                a.context.set_offline(False)
                b.context.set_offline(False)
                wait(a, "star4")
                expect(a.locator("#relay")).to_contain_text("按约自动放款")
                shot(a, "released")
            else:
                click(a, "refundForm")
                a.fill("#amount", "2.5")
                click(a, "refund")
                wait(b, "resolve")
                shot(b, "refund")
                click(b, "resolve")
                wait(a, "star4")
                click(a, "star4")
                expect(a.locator("#content")).to_contain_text("已封存")
                assert "小禾给 4" not in b.locator("#content").inner_text()
                click(b, "star5")
                expect(a.locator("#content")).to_contain_text("小禾给 4")
                shot(a, "paid")
                click(a, "diary")
                shot(a, "diary")
                click(a, "wire")
                shot(a, "wire")
                pairs = [json.loads(x) for x in a.locator("pre").all_text_contents()]
                assert len(pairs) >= 2
                (OUT / (tag + "-wire.json")).write_text(
                    json.dumps(pairs, ensure_ascii=False, indent=2), "utf8"
                )
            assert not errors, errors
            (OUT / (tag + "-browser.json")).write_text(
                json.dumps(
                    dict(synthetic_only=True, checks=cases, errors=errors),
                    ensure_ascii=False,
                    indent=2,
                ),
                "utf8",
            )
        except Exception:
            for p in (a, b):
                if not p.is_closed() and not p.locator("#guestLink").count():
                    print(p.locator("body").inner_text()[:580])
            print(errors)
            raise
        finally:
            br.close()


if __name__ == "__main__":
    run("--auto" in sys.argv)
