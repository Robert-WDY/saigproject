"""Isolated guest journeys with a real LLM, real till previews and simulated platform purchases."""

import argparse
from contextlib import nullcontext
import time
from pathlib import Path
from browser import click, closed, service, sync_playwright, expect
import dining_ui as ui
import dining_eval as api


def exercise(base, browser, args):
    api.base = base
    room = api.post("create", dict(sample=True))
    shop = room["shop"]

    def call(role, token, action, body=None):
        headers = {"Authorization": "Bearer " + token, "X-Request-ID": "wallet_test_" + str(time.time_ns())}
        res = guest.request.fetch(
            base + "api/" + shop + "/" + role + "/" + action,
            method="GET" if body is None else "POST",
            headers=headers,
            data=body,
        )
        assert res.ok, (res.status, action, res.text()[:100])
        return res.json().get("answer", res.json())

    def owner(action, body):
        return call("owner", room["token"], action, body)

    url = base + "#guest/" + shop

    def new():
        return browser.new_context(
            viewport=dict(width=args.width, height=args.height), has_touch=args.width < 700
        ).new_page()

    guest = new()
    errors = []
    guest.on("pageerror", lambda exc: errors.append(str(exc)))
    guest.set_default_timeout(10000)
    try:
        with guest.expect_response("**/enter") as response:
            guest.goto(url + "/web/home")
        token = response.value.json()["token"]

        def state():
            return call("guest", token, "state")

        menu = state()["menu"]
        fish = next(d for d in menu if d["name"] == "鱼籽炸酱面")

        def switch(action):
            d = next(v for v in state()["menu"] if v["id"] == fish["id"])
            owner("menu", dict(id=d["id"], ver=d["ver"], action=action))

        click(guest, "ask")
        ui.ask(guest, "一碗鱼籽炸酱面换粉，免蒜，打包。")
        expect(guest.locator(".choice-quote")).to_contain_text("12.9")
        ui.snap(guest, "01-choice")
        click(guest, "use-meal")
        expect(guest.locator(".review-meal")).to_contain_text("9.9")
        assert not state()["tickets"] and not state()["orders"]
        click(guest, "resume-talk")
        switch("sold")
        expect(guest.locator("#meal-stale")).to_contain_text("售罄", timeout=10000)
        expect(guest.locator("[data-do=use-meal]")).to_be_disabled()
        ui.snap(guest, "02-sold")
        switch("resume")
        guest.wait_for_timeout(600)
        click(guest, "meal-retry")
        expect(guest.locator("#answer .meal-option")).to_be_visible(timeout=30000)
        click(guest, "use-meal")
        ui.snap(guest, "03-confirm")
        click(guest, "approve-meal")
        expect(guest.locator("#cartForm")).to_be_visible()
        assert not guest.locator("#seat").count()
        assert "蒜" in guest.locator("#billNote").input_value()
        bought = state()
        assert len(bought["tickets"]) == 1 and not bought["orders"]
        assert bought["tickets"][0]["cost"] == 990
        expect(guest.locator("#budget")).to_contain_text("¥3")
        click(guest, "compare-savings")
        expect(guest.locator(".meal-total")).to_contain_text("本次补款")
        ui.snap(guest, "04-compare")
        guest.locator(".choice-row").filter(has_text="不用券").click()
        expect(guest.locator(".meal-total")).to_contain_text("¥18")
        guest.locator(".choice-row").filter(has_text="已领").first.click()
        expect(guest.locator(".meal-total")).to_contain_text("¥3")
        click(guest, "use-meal")
        expect(guest.locator("#cartForm")).to_be_visible()
        click(guest, "check-bill")
        expect(guest.locator("dialog")).to_contain_text("鱼籽炸酱粉")
        click(guest, "confirm-step")
        expect(guest.locator(".guest-order").first).to_be_visible()
        done = state()
        assert done["orders"][0]["paid"] == 300 and done["tickets"][0]["used_by"]
        print("Sold out, regenerate, paid voucher, takeaway, rice and cash verified", flush=True)
        newdeal = owner(
            "deal",
            dict(
                name="当天过早立减券",
                face=200,
                cost=0,
                minimum=600,
                days=1,
                channels=["web", "mt", "elm"],
                quota=9,
                per=1,
            ),
        )
        mt = guest.context.new_page()
        mt.goto(url + "/mt/landing")
        click(mt, "purchase", newdeal["id"])
        click(mt, "confirm-step")
        closed(mt)
        click(guest, "goto", "home", root=".guest-nav")
        expect(guest.locator(".expiry-note")).to_contain_text("今天到期", timeout=11000)
        ui.snap(guest, "05-reminder")
        other = new()
        other.goto(url + "/web/home")
        expect(other.locator(".store-front")).to_be_visible()
        expect(other.locator(".expiry-note")).to_have_count(0)
        click(other, "ask")
        expect(other.locator("#speech")).to_be_enabled()
        expect(other.locator(".guest-question")).to_have_count(0)
        expect(other.locator(".own-coupon")).to_have_count(0)
        click(guest, "expiry-list")
        expect(guest.locator("dialog")).to_contain_text("当天过早立减券")
        click(guest, "close")
        click(guest, "mute-today")
        expect(guest.locator(".expiry-note")).to_have_count(0)
        click(guest, "wallet", root=".guest-nav")
        click(guest, "expiry-options")
        guest.locator('input[value="-1"]').check()
        click(guest, "save-lead")
        closed(guest)
        expect(guest.locator(".expiry-tools")).to_contain_text("已关闭")
        guest.reload()
        expect(guest.locator(".expiry-tools")).to_contain_text("已关闭")
        click(guest, "expiry-options")
        guest.locator('input[value="0"]').check()
        click(guest, "save-lead")
        closed(guest)
        expect(guest.locator(".expiry-note")).to_contain_text("今天到期")
        ui.snap(guest, "06-wallet")
        click(guest, "ask")
        expect(guest.locator("#speech")).to_be_enabled()
        ui.ask(guest, "请查我自己手里的券，哪张今天到期？", "expiry")
        expect(guest.locator("#answer")).to_contain_text("当天过早立减券")
        ui.snap(guest, "07-ask-due")
        click(guest, "clear-talk")
        click(guest, "confirm-clear")
        expect(guest.locator(".diner-intro")).to_be_visible()
        click(guest, "close")
        click(guest, "ask")
        expect(guest.locator("#speech")).to_be_enabled()
        expect(guest.locator(".guest-question")).to_have_count(0)
        assert not errors, errors
        print("MT > wallet, isolation, dismiss, pause, restore, real expiry and clear passed", flush=True)
    except Exception:
        guest.screenshot(path=ui.folder / "failure.png")
        if guest.locator("dialog:visible").count():
            print(guest.locator("dialog").inner_text()[-290:])
        print("errors", errors)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url")
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--width", type=int, default=360)
    parser.add_argument("--height", type=int, default=780)
    parser.add_argument("--engine", default="chromium")
    parser.add_argument("--folder", default="state/t03-build/wallet13")
    args = parser.parse_args()
    if not (args.live or args.url):
        parser.error("use --live or --url")
    ui.folder = Path(args.folder)
    ui.folder.mkdir(parents=True, exist_ok=True)
    with nullcontext(args.url) if args.url else service() as base, sync_playwright() as pw:
        with getattr(pw, args.engine).launch() as browser:
            exercise(base, browser, args)
