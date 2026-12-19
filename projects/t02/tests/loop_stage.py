"""Five-minute judge route. Use the real T02 API. Only static files are overlaid before release."""

from loop_browser import SITE, hit, btn, sync_playwright, expect, ROOT
from loop_fresh import DINE
import sys
import json

out = ROOT.parent / "state/t02/judge-view"
out.mkdir(exist_ok=True, parents=True)
public = "public" in sys.argv
live = "live" in sys.argv


def check(p, label):
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), label
    p.screenshot(path=out / (label + ".png"))
    print(label, p.locator("#stage").inner_text().replace("\n", " ")[-130:], flush=True)


def order(p):
    def switch_to(op):
        p.locator('#stage [data-a="switch"]').click()
        btn(p, op).wait_for()

    def state(x):
        p.wait_for_function("expected=>P===expected", arg=x, timeout=48000)

    assert p.input_value("#ask") == DINE and p.is_checked("#quoteOnly")
    hit(p, "talk")
    state("compare")
    assert p.evaluate(
        "!O.held && !O.agreed && T.minutes===20 && T.budget+T.tip===20 && O.options.length<=3 && T.backup.includes('番茄炒蛋') && T.public.spot==='东门'"
    )
    check(p, "compare")
    p.click("#seeTalk")
    assert p.locator("#modal details").count() >= 2
    p.locator("#modal summary").first.click()
    expect(p.locator("#modal pre").first).to_contain_text("SendMessage")
    hit(p, "close")
    p.locator('[data-a^="pickOne"]').first.click()
    state("offer")
    switch_to("yes")
    assert "东门" not in p.locator("body").inner_text()
    checks = [p.evaluate("S.address")]
    check(p, "helper")
    hit(p, "yes")
    state("confirm")
    switch_to("agree")
    assert p.evaluate("!O.held")
    check(p, "consent")
    hit(p, "agree")
    state("agreed")
    locked = p.evaluate("O.held")
    assert 0 < locked <= 2000
    switch_to("useBackup")
    checks.append(p.evaluate("S.address"))
    assert "东门" not in p.locator("body").inner_text()
    check(p, "backup")
    hit(p, "useBackup")
    assert p.input_value("#cost") == "12"
    hit(p, "sample")
    hit(p, "buy")
    state("bought")
    hit(p, "near")
    state("near")
    checks.append(p.evaluate("S.address"))
    assert "东门" in checks[-1]
    check(p, "near")
    hit(p, "photo")
    p.select_option("#spot", "约定入口的门外侧")
    hit(p, "sample")
    hit(p, "drop")
    state("delivered")
    switch_to("receive")
    check(p, "receive")
    hit(p, "receive")
    state("paid")
    hit(p, "star4")
    expect(p.locator("#stage")).to_contain_text("封存")
    switch_to("star5")
    assert not p.evaluate("O.stars.owner")
    hit(p, "star5")
    expect(p.locator("#stage")).to_contain_text("揭晓")
    switch_to("risk")
    check(p, "result")
    assert p.evaluate(
        "O.revealed && O.stars.owner===4 && O.stars.helper===5 && O.held===0 && O.item.includes('番茄炒蛋')"
    )
    p.wait_for_function(
        "O.notifications.length===O.events.length && O.events.length>=8"
    )
    data = p.evaluate("""()=>({phase:P,terms:T,quote:Q,paid:O.paid,returned:O.returned,item:O.item,wire:O.wire,
    events:O.events,receipts:O.receipts,notifications:O.notifications,stars:O.stars,quarantine:!!O.quarantine,ledger:O.ledger})""")
    assert (
        data["paid"] + data["returned"] == locked
        and data["paid"] == 1200 + 100 * data["quote"]["fee"]
    )
    data.update(
        visibility=checks, virtual=True, original=[DINE], prelock=False, compare=True
    )
    p.locator('#stage [data-a="diary"]').click()
    expect(p.locator(".story")).to_contain_text("番茄炒蛋")
    check(p, "diary")
    hit(p, "share")
    expect(p.locator("#modal img")).to_be_visible()
    print(
        checks,
        data["paid"],
        data["returned"],
        len(data["wire"]),
        len(data["notifications"]),
        flush=True,
    )
    (out / ("deployed.json" if public else "preview.json")).write_text(
        json.dumps(data, ensure_ascii=False, indent=2), "utf8"
    )


def run():
    errors = []
    with sync_playwright() as api:
        b = api.chromium.launch(channel="chrome", headless=True)
        try:
            for w in [1366, 390, 320] if live else [1366, 390, 320, 768]:
                p = b.new_page(viewport=dict(width=w, height=840), locale="zh-CN")
                p.set_default_timeout(24500)
                p.on("pageerror", lambda exc: errors.append(str(exc)))
                p.on(
                    "response",
                    lambda r: (
                        print("API error", r.status, flush=True)
                        if r.status >= 400
                        else None
                    ),
                )
                p.on(
                    "console",
                    lambda msg: (
                        print(msg.text[:120], flush=True)
                        if msg.type == "error"
                        else None
                    ),
                )
                p.add_init_script(
                    """document.addEventListener('DOMContentLoaded',()=>new MutationObserver(()=>{const n=document.querySelector('#notice');if(n && !n.hidden)console.error(n.textContent)}).observe(document.querySelector('#notice'),{attributes:true,childList:true}))"""
                )
                if not public:
                    for f in [
                        "meal.html",
                        "meal.css",
                        "loop.js",
                        "meal.js",
                        "stage.js",
                        "fin.svg",
                    ]:
                        p.route(
                            "**/t02/" + f + "*",
                            lambda r, request, f=f: r.fulfill(path=ROOT / "web" / f),
                        )
                if not live:
                    p.route("**/api/meal", lambda r: r.abort())
                try:
                    p.goto(SITE + "?show=1")
                    if live:
                        p.wait_for_selector("#ask, #content [data-a='fresh']")
                        if p.locator("#content [data-a='fresh']").count():
                            print(
                                "connection interrupted, using reconnect", w, flush=True
                            )
                            p.locator("#stage a[href='meal.html?show=1']").click()
                        p.wait_for_selector("#ask")
                        check(p, "start" + str(w))
                        if w == 1366 and "views" not in sys.argv:
                            order(p)
                        else:
                            p.locator("#ask").fill("想问一下价格")
                            p.locator("#locateStep").click()
                            assert p.input_value(
                                "#ask"
                            ) == "想问一下价格" and not p.evaluate("P")
                    else:
                        expect(p.locator("#stage")).to_contain_text("实测回放")
                        check(p, "offline" + str(w))
                    assert not errors, errors
                except Exception:
                    print(errors, p.locator("body").inner_text()[:820], flush=True)
                    p.screenshot(path=out / "failed.png")
                    raise
                finally:
                    p.close()
        finally:
            b.close()


if __name__ == "__main__":
    run()
