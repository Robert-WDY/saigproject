"""Exercise production diary and poster on the same synthetic facts for all three tones."""

import json, base64
from judge_rules import ready, deliver, act, m, ROOT
from meal_flow import sync_playwright, expect, SITE

OUT = ROOT / "evidence" / "judge"


def run():
    rows = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(channel="chrome", headless=True)
        for i, tone in enumerate(m.TONES):
            s = ready()
            s["order"]["tone"] = tone
            deliver(s)
            act(s, "owner", "receive")
            s["settings"]["tone"] = m.TONES[(i + 1) % 3]
            v = m.view(s, "owner")
            v["order"]["item"] = "鸡腿饭 内部备注TEST"
            p = br.new_page(viewport=dict(width=390, height=890))
            p.add_init_script(
                """window.drawn=[];const original=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(...a){window.drawn.push(a[0]);return original.apply(this,a)}"""
            )

            def local(r):
                if r.request.url == SITE.replace("meal.html", "api/meal"):
                    return r.fulfill(json=v)
                asset = r.request.url.split("/")[-1]
                if asset in ("meal.html", "meal.css", "loop.js","meal.js", "fin.svg"):
                    return r.fulfill(path=str(ROOT / "web" / asset))
                r.abort()

            p.route("**/*", local)
            p.goto(SITE)
            p.locator("button[data-a=diary]").first.click()
            diary = p.locator(".story").inner_text()
            assert p.locator(".story section").count()>=4
            assert "17.25" in diary and "7.75" in diary and "已放到约定处" in diary
            p.locator("button[data-a=share]").first.click()
            img = p.locator("#modal img")
            expect(img).to_be_visible()
            lines = p.evaluate("window.drawn")
            assert tone in lines[0] and "鸡腿饭" in lines
            assert "仅用于本题演示，不作商用" in "".join(lines)
            assert p.locator("a[download]").count()==1
            assert not any(
                bad in "".join(lines)
                for bad in [
                    "内部",
                    "TEST",
                    "小禾",
                    "栋",
                    "取餐架",
                    "17.25",
                    "14.25",
                    ":",
                ]
            )
            (OUT / f"tone-{i}.png").write_bytes(
                base64.b64decode(img.get_attribute("src").split(",")[1])
            )
            rows.append(
                dict(
                    tone=tone,
                    updatedPreference=s["settings"]["tone"],
                    diary=diary,
                    poster=lines,
                )
            )
            p.close()
        br.close()
    assert len({r["diary"] for r in rows}) == 3
    (OUT / "tones.json").write_text(
        json.dumps(rows, ensure_ascii=False, indent=2), "utf8"
    )


if __name__ == "__main__":
    run()
