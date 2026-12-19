"""Offline rendering of the real client in a wide, narrow and 320px simulated browser."""

from judge_rules import ROOT, m, ready
from meal_flow import sync_playwright, SITE, expect


def run():
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        for case in ("idle", "owner", "helper"):
            s = m.start() if case == "idle" else ready(sign=False)
            if case == "helper":
                s["order"]["guestMode"] = True
            if case != "idle":
                s["order"].update(tone="温柔", asked=[s["order"]["peer"]], rounds=[])
            state = m.view(s, "helper" if case == "helper" else "owner")

            def serve(route):
                if route.request.url == SITE.replace("meal.html", "api/meal"):
                    return route.fulfill(json=state)
                asset = route.request.url.split("/")[-1]
                if asset in (
                    "meal.html",
                    "meal.css",
                    "loop.js",
                    "meal.js",
                    "fin.svg",
                    "bank.svg",
                ):
                    return route.fulfill(path=str(ROOT / "web" / asset))
                route.abort()

            p = browser.new_page(viewport=dict(width=1440, height=962), locale="zh-CN")
            p.set_default_timeout(3500)
            p.on("pageerror", lambda x: errors.append(str(x)))
            p.route("**/*", serve)
            p.goto(SITE)
            p.wait_for_selector("#content .card")
            assert not errors, errors
            assert p.locator("#relay").count() == 1, (
                "Missing three-column negotiation view"
            )
            expect(p.locator("#relay")).to_contain_text("A2A")
            for w in (1440, 1152, 1024, 820, 390, 320):
                p.set_viewport_size(dict(width=w, height=962))
                p.evaluate("document.fonts.ready")
                over = p.evaluate(
                    """()=>[...document.querySelectorAll('main, main .card, main .line')].filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>[x.className,x.scrollWidth,x.clientWidth,x.innerText.substring(0,28)])"""
                )
                assert not over and p.evaluate(
                    "document.documentElement.scrollWidth<=innerWidth"
                ), (case, w, over)
                if w >= 1024:
                    assert p.evaluate(
                        """()=>{const [left,middle,right]=['#content','#relay','#aside'].map(s=>document.querySelector(s).getBoundingClientRect());return left.top===right.top&&Math.abs(middle.top-left.top)<1&&[left.x,right.x].sort((a,b)=>a-b)[0]<middle.x&&middle.x<Math.max(left.x,right.x)}"""
                    )
                if w in (1440, 390):
                    p.screenshot(
                        path=str(ROOT / "evidence/loop" / f"layout-{case}-{w}.png"),
                        full_page=True,
                    )
            print("OK", case)
            p.close()
        browser.close()
    assert not errors, errors


if __name__ == "__main__":
    run()
