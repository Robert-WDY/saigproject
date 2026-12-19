"""An owned ticket must not add an unsolicited voucher card to a new conversation."""

import argparse
from contextlib import nullcontext
from pathlib import Path
import time
from browser import click, closed, service, sync_playwright, expect
import dining_eval as api

parser = argparse.ArgumentParser()
parser.add_argument("--url")
parser.add_argument("--live", action="store_true")
parser.add_argument("--engine", default="chromium")
args = parser.parse_args()
out = Path("state/t03-build/intro15")
out.mkdir(parents=True, exist_ok=True)
with nullcontext(args.url) if args.url else service() as base, sync_playwright() as pw:
    api.base = base
    room = api.post("create", dict(sample=True))["shop"]
    b = getattr(pw, args.engine).launch()
    for w in (375, 1280):
        p = b.new_page(viewport=dict(width=w, height=820), reduced_motion="reduce")
        with p.expect_response("**/enter") as r:
            p.goto(base + "#guest/" + room + "/web/home")
        token = r.value.json()["token"]

        def call(action, data=None):
            res = p.request.fetch(
                base + "api/" + room + "/guest/" + action,
                method="GET" if data is None else "POST",
                headers={
                    "Authorization": "Bearer " + token,
                    "X-Request-ID": "intro15_" + str(time.time_ns()),
                },
                data=data,
            )
            assert res.ok, (action, res.status, res.text()[:80])
            return res.json()

        for deal in call("state")["deals"][:3]:
            call("buy", dict(id=deal["id"], ver=deal["ver"], channel="mt"))
        state = call("state")
        assert len(state["tickets"]) == 3
        p.reload()
        click(p, "ask")
        expect(p.locator("#speech")).to_be_enabled()
        expect(p.locator(".diner-intro")).to_be_visible()
        expect(p.locator(".quick-meals [data-do=ask-example]")).to_have_count(4)
        print(
            w, state["user"]["name"], "3 tickets", p.locator(".nearest-ticket").all_inner_texts(), flush=True
        )
        assert not p.locator(
            "#chat-stream .own-coupon,#chat-stream .nearest-ticket,#chat-stream [data-do=meal-wallet]"
        ).count()
        p.screenshot(path=out / f"{args.engine}-{w}.png")
        if (args.live or args.url) and w == 375:
            p.locator("#speech").fill("用户022的点过什么")
            click(p, "ask-go")
            expect(p.locator("#answer")).to_contain_text("本人", timeout=18000)
            print("access", p.locator("#answer").inner_text())
            p.locator("#speech").fill("我手里有哪些券？")
            click(p, "ask-go")
            expect(p.locator(".diner-wallet .own-coupon").first).to_be_visible(timeout=36000)
            print("wallet on request", p.locator(".diner-wallet .own-coupon").count())
        click(p, "close")
        closed(p)
        assert len(call("state")["tickets"]) == 3
        p.close()
    b.close()
