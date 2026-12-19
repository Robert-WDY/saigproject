"""Targeted checks of three simulated students' first attempts. No test invitation saved."""

from meal_flow import sync_playwright, expect, ROOT, SITE
import json

OUT = ROOT / "evidence" / "judge"
rain = "外面雨好大，想吃份热的番茄炒蛋盖饭，不要葱，饭钱加跑腿最多18分，12点半前送到6栋一楼大厅行吗？我下楼拿，别放外面。"
library = "我在图书馆东门，想吃番茄鸡蛋盖饭，别放葱，饭钱加跑腿最多17分，25分钟内送到，卖完了就算了。"
supply = "一食堂带鸡腿饭到三教大厅，跑腿4分，十二点半之前到，到了当面交。"


def run(k):
    with sync_playwright() as pw:
        br = pw.chromium.launch(channel="chrome", headless=True)
        a, b = [
            br.new_page(viewport=dict(width=w, height=890), locale="zh-CN")
            for w in (1250, 390)
        ]
        errors = []
        for p in (a, b):
            p.set_default_timeout(22000)
            p.on("pageerror", lambda ex: errors.append(str(ex)))

        def btn(p, op):
            return p.locator('[data-a="' + op + '"]').first

        def click(p, op):
            btn(p, op).click()

        steps = []

        def mark(p, stage):
            assert not p.locator("#guestLink").is_visible()
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
            p.screenshot(path=str(OUT / (k + "-" + stage + ".png")), full_page=True)
            steps.append(stage)
            print(k, stage, flush=True)

        text = dict(rain=rain, library=library, supply=supply)[k]
        if k == "supply":
            b.goto(SITE)
            click(b, "routeForm")
            b.select_option("#toSite", "三教")
            b.fill("#waitMinutes", "3")
            b.fill("#byTime", "8")
            b.fill("#myTip", "1")
            mark(b, "setup")
            click(b, "ride")
            a.goto(b.input_value("#guestLink"))
            expect(a.locator("#content")).to_contain_text("请写明送到三教")
        else:
            a.goto(SITE)
        a.fill("#ask", text)
        click(a, "talk")
        if k != "supply":
            try:
                btn(a, "ticket").wait_for(timeout=37000)
            except Exception:
                print(a.locator("body").inner_text()[:720], errors)
                raise
            click(a, "ticket")
            link = a.input_value("#guestLink")
            click(a, "close")
            b.goto(link)
        btn(b, "yes").wait_for(timeout=44000)
        mark(b, "offer")
        assert (
            "一楼大厅" not in b.locator("#content").inner_text()
            and "三教大厅" not in b.locator("#content").inner_text()
        )
        click(b, "yes")
        btn(a, "agree").wait_for()
        view = a.locator("#content").inner_text()
        print(view[:232])
        if k == "rain":
            assert "一楼大厅" in view and "楼下自取" in view and "葱" in view
        if k == "supply":
            assert "三教" in view and "大厅" in view and "当面交" in view
        if k == "library":
            assert (
                "图书馆" in view
                and "东门" in view
                and "不换菜" in view
                and "议定跑腿" in view
                and "葱" in view
            )
        mark(a, "approval")
        click(a, "agree")
        btn(b, "bill").wait_for()
        assert "一楼大厅" not in b.locator("#content").inner_text()
        if k == "library":
            click(b, "empty")
            expect(a.locator("#content h2").first).to_contain_text("缺货，已退")
            expect(a.locator("#aside")).to_contain_text("100 分")
            mark(a, "refund")
        else:
            click(b, "bill")
            click(b, "sample")
            click(b, "buy")
            click(b, "near")
            btn(b, "photo").wait_for()
            expect(b.locator("#content")).to_contain_text(
                "一楼大厅" if k == "rain" else "大厅"
            )
            mark(b, "near")
            click(b, "photo")
            click(b, "sample")
            click(b, "drop")
            click(a, "receive")
            btn(b, "star4").wait_for()
            mark(b, "paid")
        click(a, "wire")
        pairs = [json.loads(x) for x in a.locator("pre").all_text_contents()]
        assert not any(
            key in json.dumps(pairs, ensure_ascii=False)
            for key in ["一楼大厅", "三教", "图书馆", "电话", "6栋"]
        )
        assert not errors, errors
        (OUT / (k + ".json")).write_text(
            json.dumps(
                dict(text=text, summary=view[:232], steps=steps, wire=pairs),
                ensure_ascii=False,
                indent=2,
            ),
            "utf8",
        )
        br.close()


if __name__ == "__main__":
    import sys

    for k in sys.argv[1:] or ["rain", "library", "supply"]:
        run(k)
