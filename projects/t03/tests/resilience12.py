"""Current two-phone trial, refresh persistence and reconnect during bookkeeping.
Uses throwaway stores. No real messages or desktop notifications.
"""

from contextlib import nullcontext
from browser import click, closed, expect, fill, go, read_code, service, sync_playwright
import argparse


def continuity(b, root, errors):
    op = b.new_context(viewport={"width": 1366, "height": 890})
    guest = b.new_context(viewport={"width": 375, "height": 814})
    o = op.new_page()
    g = guest.new_page()
    op.set_default_timeout(15000 if root.startswith("https") else 6000)
    guest.set_default_timeout(15000 if root.startswith("https") else 6000)
    for p in [o, g]:
        p.on("pageerror", lambda ex: errors.append(str(ex)))
    # Browsers may retain an established WebSocket after emulation switches to offline.
    # Close the actual test connection as well, to mimic losing the Wi-Fi link.
    o.add_init_script("""
    const Base = window.WebSocket;
    window.WebSocket = class extends Base {
      constructor(...args) {
        super(...args);
        addEventListener("offline", () => this.close(), {once:true});
      }
    };
    Object.defineProperty(window,'Notification',{value:{permission:'denied'}});
    window.tones=[];
    if (window.OscillatorNode) {
    const begin=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(...args){
       window.tones.push(this.frequency.value);
       return begin.apply(this,args);
    };
    }
    """)
    o.goto(root)
    live = o.locator(".sidebar .connection")
    expect(live).to_have_text("实时同步")
    click(o, "entrances")
    click(o, "show-qr", "web")
    url = read_code(o.locator("dialog .qr"))
    click(o, "close")
    g.goto(url.replace("/web/welcome", "/mt/landing"))
    click(g, "goto", "ratings")
    click(g, "fake-review")
    g.select_option("#fake-stars", "1")
    fill(g, **{"fake-text": "打包盒盖子没扣紧，汤全洒了。"})
    go(o, "book")
    click(o, "notify")
    audio = o.evaluate("!!(window.AudioContext || window.webkitAudioContext)")
    expected = [784, 1046] if audio else []
    expect(o.locator("[data-do=notify]:visible").first).to_have_attribute(
        "aria-pressed", "true" if audio else "false"
    )
    if not audio:
        expect(o.locator("#toast")).to_contain_text("页内提醒仍然有效")
    assert o.evaluate("window.tones.splice(0)") == expected
    click(o, "manual")
    fill(o, speech="进了三斤牛肉")
    op.set_offline(True)
    expect(live).to_have_text("重连中")
    click(g, "send-fake")
    expect(g.locator("[data-do=remove-review]")).to_have_count(1)
    expect(o.locator("#dialogNews")).not_to_contain_text("新差评")
    op.set_offline(False)
    o.bring_to_front()
    expect(live).to_have_text("实时同步")
    expect(o.locator("#dialogNews")).to_contain_text("新差评")
    expect(o.locator("#speech")).to_have_value("进了三斤牛肉")
    assert o.evaluate("window.tones") == expected
    with o.expect_popup() as arriving:
        o.locator("#dialogNews a").click()
    r = arriving.value
    expect(r.locator("dialog")).to_contain_text("汤全洒了")
    fill(r, replyText="抱歉，请联系 00000000000")
    click(r, "quick-reply")
    expect(r.locator("#formError")).to_contain_text("隐私")
    expect(g.locator("body")).not_to_contain_text("00000000000")
    fill(r, replyText="抱歉让您接到一袋洒掉的汤，我们会逐份复查盒盖。")
    click(r, "quick-reply")
    expect(g.locator("body")).to_contain_text("逐份复查盒盖")
    expect(o.locator("#dialogNews")).not_to_contain_text("新差评")
    expect(o.locator("#speech")).to_have_value("进了三斤牛肉")
    assert o.evaluate("window.tones") == expected
    print(
        "offline review recovered in an open ledger, popup target, privacy guard, live reply and draft intact",
        "one chime" if audio else "no audio API, fallback banner",
        flush=True,
    )
    click(g, "remove-review")
    click(g, "confirm-step")
    expect(g.locator("body")).not_to_contain_text("逐份复查盒盖")
    click(o, "close")
    go(o, "reviews")
    expect(o.locator("body")).not_to_contain_text("汤全洒了")
    print("deleted review leaves both devices", flush=True)
    guest.close()
    op.close()


def paired(b, root, errors):
    ctx = b.new_context(viewport={"width": 1450, "height": 927}, locale="zh-CN")
    ctx.set_default_timeout(15000 if root.startswith("https") else 6000)
    p = ctx.new_page()
    p.on("pageerror", lambda ex: errors.append(str(ex)))

    def frame(key):
        elem = p.locator(f'iframe[name="t03-{key}"]')
        elem.wait_for(state="attached")
        return elem.element_handle().content_frame()

    def side(key):
        p.locator(f"[data-side={key}]").click()
        f = frame(key)
        expect(f.locator("body")).to_be_visible()
        return f

    p.goto(root + "try.html?view=platforms")
    g, h, o = map(frame, ("guest", "second", "owner"))
    expect(o.locator(".connection").first).to_have_text("实时同步")
    g.locator("[data-do=purchase]:enabled").first.click()
    click(g, "confirm-step")
    click(g, "show-code")
    code = g.locator("#shownCode").inner_text()
    click(g, "close")
    click(h, "wallet")
    expect(h.locator("[data-do=show-code]")).to_have_count(0)
    previous = p.url
    p.reload()
    g, h, o = map(frame, ("guest", "second", "owner"))
    assert p.url == previous
    click(g, "wallet")
    click(g, "show-code")
    expect(g.locator("#shownCode")).to_have_text(code)
    click(h, "channel", "elm")
    click(h, "goto", "ratings")
    click(h, "fake-review")
    fill(h, **{"fake-text": "换页时先保留这条未发出的草稿。"})
    for w, hgt in [(320, 658), (390, 844), (810, 982), (970, 800), (1300, 850)]:
        p.set_viewport_size(dict(width=w, height=hgt))
        for key in ("owner", "kitchen", "cashier", "guest", "second"):
            f = side(key)
            if key == "guest":
                expect(f.locator("#shownCode")).to_have_text(code)
            if key == "second":
                expect(f.locator("#fake-text")).to_have_value("换页时先保留这条未发出的草稿。")
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (w, key)
            assert f.evaluate("document.documentElement.scrollWidth<=innerWidth"), (w, key)
        print("resize", w, "5 roles, no horizontal overflow", flush=True)
    click(h, "close")
    closed(h)
    click(h, "wallet")
    expect(h.locator("[data-do=show-code]")).to_have_count(0)
    print(
        "same account keeps voucher after refresh, second phone separate, draft preserved when switching views",
        flush=True,
    )
    ctx.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url")
    parser.add_argument("--engine", default="chromium")
    parser.add_argument("--only", choices=["continuity", "paired"])
    a = parser.parse_args()
    with nullcontext(a.url) if a.url else service() as root, sync_playwright() as pw:
        b = getattr(pw, a.engine).launch()
        errors = []
        expect.set_options(timeout=15000 if a.url else 6000)
        try:
            for fn in (continuity, paired):
                if not a.only or fn.__name__ == a.only:
                    fn(b, root, errors)
            assert not errors, errors
        finally:
            b.close()
