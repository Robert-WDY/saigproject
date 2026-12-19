"""Automated accessibility smoke checks on isolated local shop pages."""

import json
from browser import ROOT, service, sync_playwright, go, click

here = ROOT.parent / "state/t03-build"
with service() as url, sync_playwright() as pw:
    b = pw.chromium.launch()
    c = b.new_context(
        viewport={"width": 1350, "height": 950},
        reduced_motion="reduce",
        bypass_csp=True,
    )
    p = c.new_page()
    p.goto(url)
    p.wait_for_selector(".work")
    room = p.url.split("/")[-2]
    p.add_script_tag(path=str(here / "node_modules/axe-core/axe.min.js"))
    results = {}

    def test(label):
        p.wait_for_timeout(140)
        data = p.evaluate(
            """async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.impact,v.nodes.map(n=>[n.target,n.failureSummary])])"""
        )
        results[label] = data
        print(label, [(x[0], len(x[-1])) for x in data])

    test("today")
    for k in ["entrances", "cashier"]:
        click(p, k)
        test(k)
        click(p, "close")
    for k in [
        "orders",
        "reviews",
        "menu",
        "book",
        "stock",
        "deals",
        "members",
        "media",
        "links",
    ]:
        go(p, k)
        test(k)
        if k == "media":
            for section in ("posts", "menu", "report"):
                click(p, "media-tab", section)
                test("media-" + section)
    p.set_viewport_size({"width": 390, "height": 844})
    for k in ["menu", "offers", "wallet", "orders", "account"]:
        p.evaluate("(route)=>location.hash=route", f"guest/{room}/web/{k}")
        p.wait_for_selector(".guest-app")
        test("guest-" + k)
        if k == "menu":
            click(p, "ask")
            p.wait_for_selector(".diner-intro")
            test("guest-assistant")
            click(p, "close")
            click(p, "increase")
            click(p, "checkout")
            click(p, "compare-savings")
            p.wait_for_selector(".choice-quote")
            test("guest-compare")
            click(p, "close")
        if k == "wallet":
            click(p, "expiry-options")
            test("guest-expiry")
            click(p, "close")
    (here / "axe.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), "utf8")
    c.close()
    b.close()
    assert not any(results.values()), results
