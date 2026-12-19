"""Deliberately public end-to-end smoke, using a new simulated shop only."""

from browser import click, fill, expect, sync_playwright
import argparse
from pathlib import Path


def run(base, folder):
    folder.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        p = b.new_context(viewport=dict(width=1480, height=900)).new_page()
        p.set_default_timeout(25000)
        expect.set_options(timeout=48000)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("console", lambda m: print(m.text[:95]) if m.type in ("error", "warning") else None)
        try:
            p.goto(base + "try.html")
            g = p.frame_locator("#customer iframe")
            o = p.frame_locator("#counter iframe")
            expect(g.locator(".store-front")).to_be_visible()
            expect(o.locator(".like-ticker")).to_be_visible()
            expect(o.locator(".sidebar .connection")).to_have_text("实时同步")
            g.locator(".cover-photo").evaluate("img=>img.decode()")
            p.screenshot(path=folder / "together.png")
            click(g, "goto", "menu", ".guest-nav")
            click(g, "dictate")
            fill(g, speech="两碗鱼籽炸酱面，一碗换粉不要辣，再要一杯绿豆汤")
            click(g, "spoken")
            expect(g.locator("[data-rice]").first).to_have_value("1")
            expect(g.locator("#selectedLines")).to_contain_text("绿豆汤")
            print("model ordered", g.locator("#billNote").input_value())
            click(g, "close")
            click(o, "manual")
            click(o, "sample")
            expect(o.locator("#money0")).to_have_value("60")
            print("model voice", o.locator("#speech").input_value(), o.locator("#name0").input_value())
            fill(o, speech="今个搞了二十斤面条六十块，房租三百块，临时工八十块，现金收哒五百块。")
            click(o, "parse")
            expect(o.locator("#money3")).to_be_visible()
            assert any(o.locator("#name" + str(i)).input_value() == "现金" for i in range(4))
            print(
                "model ledger",
                [
                    (o.locator("#name" + str(i)).input_value(), o.locator("#money" + str(i)).input_value())
                    for i in range(4)
                ],
            )
            click(o, "close")
            o.locator('.nav-item[href$="/stock"]:visible').first.click()
            click(o, "prepare")
            expect(o.locator("#prepStatus .hint")).to_be_visible()
            print("prep", o.locator("#prepStatus").inner_text())
            o.locator('.nav-item[href$="/reviews"]:visible').first.click()
            click(o, "week-review")
            expect(o.locator("#analysisResult .inset").first).to_be_visible()
            print("review clusters", o.locator("#analysisResult .inset").count())
            click(o, "close")
            u = p.context.new_page()
            u.goto(base + "try.html?view=platforms")
            expect(u.locator(".takeout")).to_be_visible()
            click(u, "channel", "dp")
            click(u, "like-story")
            expect(u.locator(".byline button").first).to_have_attribute("aria-pressed", "true")
            o.locator('.nav-item[href$="/today"]:visible').first.click()
            expect(o.locator(".like-ticker")).to_contain_text("大众点评")
            print("standalone same shop", errors)
            assert not errors
        finally:
            p.screenshot(path=folder / "last.png")
            b.close()


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--url", required=True)
    p.add_argument("--folder", type=Path, required=True)
    args = p.parse_args()
    run(args.url, args.folder)
