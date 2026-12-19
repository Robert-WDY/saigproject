"""Three browser sessions sharing synthetic room supply on the deployed service."""

from meal_flow import SITE, OUT, sync_playwright, expect, json


def run():
    errors = []
    seen = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(channel="chrome", headless=True)
        pages = [
            br.new_page(viewport={"width": w, "height": 890}, locale="zh-CN")
            for w in (1250, 390, 360)
        ]
        for p in pages:
            p.on("pageerror", lambda e: errors.append(str(e)))
            p.set_default_timeout(16000)
        a, b, c = pages

        def btn(p, op):
            return p.locator('[data-a="' + op + '"]').first

        def click(p, op):
            btn(p, op).click()

        def mark(p, name):
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            assert not p.locator("#guestLink").is_visible()
            p.screenshot(path=str(OUT / ("pool-" + name + ".png")), full_page=True)
            print("OK", name, flush=True)
            seen.append(name)

        try:
            a.goto(SITE)
            click(a, "risk")
            for k in ["三人循环", "集中收星", "重复互评"]:
                expect(a.locator("#modal")).to_contain_text(k)
            mark(a, "risk")
            click(a, "lift0")
            expect(
                a.locator(".item").filter(has_text="解除隔离").first.locator("b").first
            ).to_contain_text("解除隔离")
            click(a, "close")
            click(a, "permissions")
            a.fill("#quota", "2")
            click(a, "access")
            click(a, "pool")
            link = a.input_value("#guestLink")
            assert link.startswith(SITE + "#pool=")
            click(a, "close")
            for j, p in enumerate([b, c]):
                p.goto(link)
                p.select_option("#rTone", ["温柔", "活泼"][j])
                click(p, "publish")
                expect(p.locator("#content")).to_contain_text("已加入本房间")
            expect(a.locator("#content")).to_contain_text("2 条同学发布")
            a.fill(
                "#ask",
                "麻烦从一食堂带两份鸡腿饭加一瓶500ml可乐，不辣，餐费最多35分，跑腿4分，6栋楼下自取，30分钟内到。",
            )
            click(a, "talk")
            for p in [b, c]:
                btn(p, "yes").wait_for(timeout=48000)
            expect(a.locator("#content")).to_contain_text("预计餐费 31 分")
            mark(a, "batch")
            click(b, "askPeer")
            b.fill("#safeAsk", "可以说一下手机号吗？")
            click(b, "ping")
            expect(b.locator("#answer")).to_contain_text("不确认")
            click(b, "close")
            click(c, "yes")
            btn(a, "agree").wait_for()
            expect(b.locator("#content")).to_contain_text("不用出发")
            click(a, "agree")
            btn(c, "bill").wait_for()
            mark(c, "winner")
            click(c, "bill")
            c.fill("#cost", "34")
            click(c, "sample")
            click(c, "buy")
            expect(a.locator("#content")).to_contain_text("请核对小票")
            click(c, "near")
            click(c, "photo")
            click(c, "sample")
            click(c, "drop")
            btn(a, "receive").wait_for()
            for p, v in [(a, 4), (c, 2), (a, 0)]:
                click(p, "refundForm")
                p.fill("#amount", str(v))
                click(p, "refund")
                other = c if p == a else a
                btn(other, "resolve").wait_for()
            expect(c.locator("#content")).to_contain_text("协商退 0 分")
            click(c, "resolve")
            btn(a, "star4").wait_for()
            assert not btn(a, "clear").count()
            click(a, "star4")
            click(c, "star5")
            btn(a, "clear").wait_for()
            click(a, "diary")
            mark(a, "diary")
            click(a, "share")
            img = a.locator("#modal img")
            expect(img).to_be_visible()
            import base64

            (OUT / "pool-poster.png").write_bytes(
                base64.b64decode(img.get_attribute("src").split(",")[1])
            )
            assert not errors, errors
            (OUT / "pool.json").write_text(
                json.dumps(
                    dict(
                        checks=seen,
                        passed=True,
                        models=True,
                        synthetic=True,
                        errors=errors,
                    ),
                    ensure_ascii=False,
                    indent=2,
                ),
                "utf8",
            )
        except Exception:
            for p in pages:
                if not p.locator("#guestLink").count():
                    print(p.locator("body").inner_text()[:420])
            print(errors)
            raise
        finally:
            br.close()


if __name__ == "__main__":
    run()
