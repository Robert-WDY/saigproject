"""Replay opt-out and the unified notification history with the current two-phone UI."""

from browser import sync_playwright, go, click, expect, closed, fill, service
from contextlib import nullcontext
from pathlib import Path
import argparse

arg = argparse.ArgumentParser()
arg.add_argument("--url")
args = arg.parse_args()
out = Path("state/t03-build/ux12")
out.mkdir(exist_ok=True, parents=True)
with nullcontext(args.url) if args.url else service() as addr, sync_playwright() as pw:
    browser = pw.chromium.launch()
    owner = browser.new_page(viewport=dict(width=1300, height=870))
    owner.goto(addr)
    go(owner, "members")
    expect.set_options(timeout=12000)
    room = owner.url.split("#owner/")[1].split("/")[0]
    guests = [browser.new_page(viewport=dict(width=390, height=844)) for _ in range(2)]
    names = []
    for i, guest in enumerate(guests):
        guest.set_default_timeout(10000)
        guest.goto(addr + f"#guest/{room}/web/account?phone={i + 1}")
        click(guest, "join")
        click(guest, "consent", "站内信")
        names.append(guest.locator(".member-card h2").inner_text())
    assert len(set(names)) == 2
    for name in names:
        row = owner.locator(".member-row").filter(has_text=name)
        expect(row).to_contain_text("可提醒")
        row.locator("input").check()
    click(owner, "preview-msg")
    expect(owner.locator(".recipients summary")).to_contain_text("共 2 位 · 站内通知")
    fill(owner, msgText="明早来过早，记得趁热拌。")
    click(guests[0], "consent", "")
    expect(guests[0].locator("main")).to_contain_text("未订阅")
    click(owner, "send-msg")
    expect(owner.locator("#formError")).to_contain_text("本次未发送")
    click(owner, "close")
    click(guests[0], "consent", "站内信")
    for name in names:
        row = owner.locator(".member-row").filter(has_text=name)
        expect(row).to_contain_text("可提醒")
        row.locator("input").check()
    click(owner, "preview-msg")
    expect(owner.locator(".recipients summary")).to_contain_text("共 2 位 · 站内通知")
    fill(owner, msgText="明早来过早，记得趁热拌。")
    click(owner, "send-msg")
    closed(owner)
    for guest in guests:
        expect(guest.locator("#guestNews .inbox-letter")).to_contain_text("趁热拌")
        expect(
            guest.locator("#guestNews [data-do=wallet], .sms-preview, .my-shop [data-do=reorder]")
        ).to_have_count(0)
        expect(guest.locator("#guestNews [data-do=consent]")).to_have_count(1)
        guest.reload()
        expect(guest.locator("#guestNews .inbox-letter")).to_contain_text("趁热拌")
    assert names == ["食客021", "食客022"], names
    repeat = owner.locator(".member-row").filter(has_text=names[0])
    expect(repeat).to_contain_text("可重复测试")
    expect(owner.locator(".member-row").filter(has_text=names[1]).locator("input")).to_be_disabled()
    repeat.locator("input").check()
    click(owner, "preview-msg")
    fill(owner, msgText="第二次测试，明早见。")
    click(owner, "send-msg")
    closed(owner)
    expect(guests[0].locator("#guestNews .inbox-letter")).to_contain_text("第二次测试")
    expect(guests[1].locator("#guestNews")).not_to_contain_text("第二次测试")
    guests[1].screenshot(path=out / "inbox.png")
    click(owner, "member-section", "history")
    expect(owner.locator(".send-log article")).to_have_count(3)
    print(
        "two isolated phones, unsubscribe after preview aborts whole batch, one inbox per guest, correct history"
    )
    browser.close()
