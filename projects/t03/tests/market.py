"""Smoke tests in independent guest and operator contexts, against isolated simulated stores."""

import argparse, contextlib, time
from pathlib import Path
from browser import click, go, closed, fill, expect, sync_playwright, service


def run(base, folder):
    folder.mkdir(exist_ok=True, parents=True)
    remote = base.startswith("https")
    expect.set_options(timeout=16000 if remote else 5000)
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        g = b.new_page(viewport=dict(width=390, height=844))
        o = b.new_page(viewport=dict(width=1320, height=860))
        errors = []
        for page in [o, g]:
            page.set_default_timeout(13500 if remote else 5500)
            page.on("pageerror", lambda err: (errors.append(str(err)), print(err)))
            page.on("console", lambda m: print(m.text[:110]) if m.type in ("error", "warning") else None)

        def shot(name):
            g.wait_for_timeout(250)
            g.screenshot(path=folder / (name + ".png"))
            assert g.evaluate("document.body.scrollWidth<=innerWidth"), name

        try:
            o.goto(base)
            expect(o.locator(".sidebar .connection")).to_have_text("实时同步")
            room = o.url.split("#owner/")[1].split("/")[0]
            g.goto(base + "#guest/" + room + "/mt/landing?phone=1")
            expect(g.locator(".shop-tabs")).to_be_visible()
            shot("landing")
            click(g, "goto", "dishes")
            expect(g.locator(".catalog-line")).to_have_count(21)
            assert not g.locator("[data-do=increase],[data-do=pick-meal]").count()
            shot("menu")
            go(o, "menu")
            row = o.locator(".dish-row").filter(has_text="鱼籽炸酱面").first
            dish = g.locator(".catalog-line").filter(has=g.get_by_text("鱼籽炸酱面", exact=True)).first
            row.locator("[data-do=toggle-dish]").click()
            expect(dish).to_contain_text("已售罄")
            row.locator("[data-do=toggle-dish]").click()
            expect(dish).to_contain_text("店内供应")
            row.locator("[data-do=dish-edit]").click()
            fill(o, dishPrice="19")
            click(o, "save-dish")
            closed(o)
            expect(dish).to_contain_text("19")
            click(g, "channel", "elm")
            click(g, "goto", "dishes")
            expect(dish).to_contain_text("19")
            shot("elm")
            click(g, "channel", "xhs")
            expect(g.locator(".stories article").first).to_be_visible()
            shot("xhs")
            go(o, "today")
            post = g.locator(".open-post strong").first.inner_text()
            start = time.monotonic()
            click(g, "like-story")
            expect(o.locator(".like-ticker")).to_contain_text(post)
            expect(g.locator(".byline button").first).to_have_attribute("aria-pressed", "true")
            print(
                "liked with actor", o.locator(".like-ticker").inner_text(), round(time.monotonic() - start, 2)
            )
            click(o, "media-tab", "report", root="main")
            expect(o.locator(".likes .divider").first).to_contain_text(post)
            click(g, "like-story")
            expect(g.locator(".byline button").first).to_have_attribute("aria-pressed", "false")
            click(g, "channel", "dp")
            expect(g.locator(".dianping")).to_be_visible()
            shot("dp")
            click(g, "read-story")
            expect(g.locator("#article")).to_be_visible()
            click(g, "close")
            click(o, "media-tab", "menu")
            o.locator("details").filter(has=o.locator("[data-do=compose]")).locator("summary").click()
            click(o, "compose")
            if remote:
                expect(o.locator("#body0")).not_to_have_value("", timeout=43000)
                print("post", o.locator("#caption0").input_value())
            else:
                expect(o.locator("#copyStatus")).to_contain_text("未连接")
                fill(
                    o,
                    caption0="过早吃拌面",
                    body0="试试这碗鱼籽炸酱面。",
                    caption1="鱼籽炸酱面",
                    body1="来店里过早。",
                )
            title = o.locator("#caption1").input_value()
            click(o, "post-now")
            closed(o)
            expect(g.locator(".open-post strong").first).to_have_text(title)
            print("published", title)
            click(g, "channel", "elm")
            click(g, "goto", "ratings")
            go(o, "reviews")
            click(g, "fake-review")
            fill(g, **{"fake-text": "汤漏到袋子里，筷子也湿了。"})
            start = time.monotonic()
            click(g, "send-fake")
            expect(o.locator("body")).to_contain_text("筷子也湿了")
            print("received", round(time.monotonic() - start, 2))
            closed(g)
            click(o, "review")
            if remote:
                expect(o.locator("#replyText")).not_to_have_value("", timeout=42000)
                print("reply", o.locator("#replyText").input_value())
            else:
                fill(o, replyText="抱歉这次汤洒了，我们会检查封口。")
            click(o, "quick-reply")
            expect(g.locator(".opinion").first).to_contain_text("店主回复")
            shot("reviews")
            print("reply synced")
            for target in ("xhs", "dp", "web", "mt", "elm"):
                g.set_viewport_size(dict(width=330, height=715))
                click(g, "channel", target)
                shot("small-" + target)
            assert not errors, errors
        finally:
            for page, name in [(o, "owner"), (g, "guest")]:
                page.screenshot(path=folder / (name + ".png"))
            b.close()


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--url")
    p.add_argument("--folder", type=Path, required=True)
    args = p.parse_args()
    with contextlib.nullcontext(args.url) if args.url else service() as base:
        run(base, args.folder)
