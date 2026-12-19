"""Keep state reads pending while real WebSocket messages arrive. No desktop notifications."""

import argparse
from contextlib import nullcontext
import json
import time
import unicodedata

from browser import ROOT, click, expect, fill, go, read_code, service, sync_playwright


def until(page, predicate):
    end = time.monotonic() + 18
    while not page.evaluate(predicate):
        if time.monotonic() > end:
            raise AssertionError("Did not observe " + predicate)
        page.wait_for_timeout(40)


def hold_reads(page):
    # Fetch the full response first, then keep the old snapshot in flight. Other
    # roles continue making writes while this response waits for explicit release.
    page.evaluate("""() => {
        const original=window.fetch;
        window.slow={held:0,unblocked:0};
        const gate=new Promise(resolve=>window.slow.release=resolve);
        window.fetch=async(...args)=>{
            const response=await original(...args);
            if(String(args[0]).endsWith('/state')){
                ++window.slow.held;
                await gate;
                ++window.slow.unblocked;
            }
            return response;
        };
    }""")


def release(page):
    assert page.evaluate("window.slow.unblocked===0&&window.slow.held>0")
    page.evaluate("window.slow.release()")
    until(page, "window.slow.unblocked>0")


def exercise(url=None):
    output = ROOT.parent / "state/t03-build" / ("direct-public" if url else "direct-local")
    output.mkdir(exist_ok=True, parents=True)
    events = {}
    timings = {}
    errors = []
    with nullcontext(url) if url else service() as base, sync_playwright() as pw:
        b = pw.chromium.launch()
        timeout = 26000 if url else 5400
        expect.set_options(timeout=timeout)

        def open_page(name):
            p = b.new_page(viewport=dict(width=1340, height=902), locale="zh-CN")
            p.set_default_timeout(timeout)
            events[name] = []
            p.on("pageerror", lambda err: errors.append(str(err)))

            def observe(ws):
                def received(msg):
                    data = json.loads(msg)
                    if data.get("arrival"):
                        events[name].append(data["arrival"])

                ws.on("framereceived", received)

            p.on("websocket", observe)
            return p

        o = open_page("owner")
        k = open_page("kitchen")
        guest = open_page("guest")
        cash = open_page("cashier")
        other = open_page("other")
        try:
            o.goto(base)
            expect(o.locator(".sidebar .connection")).to_have_text("实时同步")
            sample = b.new_page()
            sample.set_default_timeout(timeout)
            go(o, "links")
            for p, role in [(guest, "web"), (k, "kitchen"), (cash, "cashier")]:
                click(o, "show-qr", role)
                link = read_code(o.locator("dialog .qr"))
                p.goto(link)
                if role == "web":
                    other.goto(link)
                    for phone in (p, other):
                        phone.locator("#tableChoice").select_option("3")
                        click(phone, "begin-meal")
                    sample.goto(link.replace("/web/welcome", "/mt/landing"))
                    click(sample, "goto", "ratings")
                click(o, "close")
            expect(k.locator(".kitchen .connection")).to_have_text("实时同步")
            for p in [guest, other]:
                expect(p.locator(".dish-card")).to_have_count(21)
            expect(cash.locator(".register")).to_be_visible()
            go(o, "today")
            hold_reads(k)
            click(guest, "increase")
            click(guest, "checkout")
            fill(guest, billNote="酱另装，记得放筷子")
            click(guest, "check-bill")
            expect(guest.locator("dialog")).to_contain_text("模拟支付")
            start = time.monotonic()
            click(guest, "confirm-step")
            card = k.locator(".order-card").filter(has_text="记得放筷子")
            expect(card).to_have_count(1)
            timings["kitchen_ms"] = round(1000 * (time.monotonic() - start))
            expect(card).to_contain_text("3 桌")
            until(k, "window.slow.held>0")
            assert len(events["kitchen"]) == 1
            preview = events["kitchen"][0]
            assert set(preview) == set(
                "id serial created changed mode seat diners channel state note sample prep_ver finished items".split()
            )
            assert all(set(line) == {"id", "name", "qty"} for line in preview["items"])
            assert not any(events[key] for key in ["guest", "other", "cashier", "owner"])
            release(k)
            expect(card).to_have_count(1)
            expect(o.locator(".queue-note")).to_contain_text("最新待接")
            go(o, "orders")
            expect(o.locator(".order-card").filter(has_text="记得放筷子")).to_have_count(1)
            go(o, "today")
            print(
                "整店刷新挂起时后厨先收到唯一餐单，价格、账号和券码均未推送",
                timings,
                flush=True,
            )
            o.evaluate("""() => {
                Object.defineProperty(window,'Notification',{value:{permission:'denied'}});
                window.bells=0;
                const start=OscillatorNode.prototype.start;
                OscillatorNode.prototype.start=function(...args){
                    window.bells++;return start.apply(this,args);
                };
            }""")
            click(o, "notify")
            until(o, "window.bells===2")
            o.evaluate("window.bells=0")
            click(o, "manual")
            fill(o, speech="进了三斤牛肉，一共")
            hold_reads(o)
            for i, text in enumerate(["卤蛋少了一个，请补送", "没按备注做，太辣了"]):
                if i:
                    click(sample, "channel", "elm")
                    click(sample, "goto", "ratings")
                click(sample, "fake-review")
                sample.select_option("#fake-stars", "1")
                fill(sample, **{"fake-text": text})
                start = time.monotonic()
                click(sample, "send-fake")
                expect(o.locator("#attention")).to_contain_text(str(i + 2) + " 条")
                expect(o.locator("#dialogNews")).to_contain_text("新差评")
                timings["review_" + str(i + 1) + "_ms"] = round(1000 * (time.monotonic() - start))
                expect(o.locator("#speech")).to_have_value("进了三斤牛肉，一共")
                expect(
                    sample.locator(".opinion").filter(has_text=unicodedata.normalize("NFKC", text))
                ).to_contain_text("等待店主回复")
                until(o, "window.slow.held>0")
                assert o.evaluate("window.slow.unblocked") == 0
                assert len(events["owner"]) == i + 1
                assert events["owner"][i]["text"] == unicodedata.normalize("NFKC", text)
                assert o.evaluate("window.bells") == 2 * (i + 1)
            assert len(events["kitchen"]) == 1
            assert not any(events[key] for key in ["other", "guest", "cashier"])
            o.screenshot(path=str(output / "held.png"), animations="disabled")
            release(o)
            # The first GET predates the second complaint. Neither item may
            # vanish while the following reconciliation read is under way.
            until(o, "window.slow.unblocked>=2")
            expect(o.locator("#attention")).to_contain_text("3 条")
            expect(o.locator("#speech")).to_have_value("进了三斤牛肉，一共")
            assert o.evaluate("window.bells") == 4
            click(o, "close")
            go(o, "reviews")
            for r in events["owner"]:
                expect(o.locator(".review-row").filter(has_text=r["text"])).to_have_count(1)
            print(
                "两条差评先于整店刷新，延迟的旧快照未冲掉后到评价，记账输入保留且各响一次",
                timings,
                flush=True,
            )
            assert not errors, errors
            (output / "timings.json").write_text(json.dumps(timings, indent=2), "utf8")
        finally:
            for context in b.contexts:
                context.close()
            b.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url")
    exercise(parser.parse_args().url)
