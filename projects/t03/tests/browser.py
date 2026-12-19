"""Exercise the actual rendered UI with different browser sessions. Does not contact real platforms."""

import argparse
import contextlib
import io
import json
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parent / "state/t03-build/test-tools"))
import zxingcpp
from PIL import Image
from playwright.sync_api import sync_playwright, expect, Error as BrowserError

expect.set_options(timeout=6500)


@contextlib.contextmanager
def service(root=ROOT, exe=None):
    with tempfile.TemporaryDirectory() as td:
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        addr = f"http://127.0.0.1:{port}/"
        server = subprocess.Popen(
            [
                str(exe or sys.executable),
                str(root / "server.py"),
                "--port",
                str(port),
                "--db",
                str(Path(td) / "run.db"),
            ],
            cwd=root,
            stdout=subprocess.DEVNULL,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        try:
            for _ in range(100):
                if server.poll() is not None:
                    raise RuntimeError("server exited")
                try:
                    with urlopen(addr, timeout=1) as r:
                        if r.status == 200:
                            break
                except OSError:
                    time.sleep(0.12)
            yield addr
        finally:
            server.terminate()
            server.wait(timeout=10)


def read_code(el):
    for attempt in range(3):
        try:
            png = el.screenshot(animations="disabled")
            break
        except BrowserError as e:
            if "not attached" not in str(e) or attempt == 2:
                raise
            el.page.wait_for_timeout(170)
    qr = zxingcpp.read_barcode(Image.open(io.BytesIO(png)))
    assert qr and qr.text, "二维码未能解码"
    return qr.text


def click(page, action, ident=None, root=""):
    selector = root + ' [data-do="' + action + '"]'
    if ident is not None:
        selector += f'[data-id="{ident}"]'
    el = page.locator(selector + ":visible").first
    el.click()


def go(o, tab):
    o.locator(f'.nav-item[href$="/{tab}"]:visible').first.click()
    o.wait_for_url(f"**/{tab}")
    expect(o.locator(f'.nav-item[href$="/{tab}"]:visible').first).to_have_attribute("aria-current", "page")


def closed(p):
    expect(p.locator("dialog")).not_to_be_visible()


def fill(page, **kwargs):
    for name, value in kwargs.items():
        page.locator("#" + name).fill(str(value))


def run(base, folder, headless=True, mode="chromium"):
    folder.mkdir(parents=True, exist_ok=True)
    remote = base.startswith("https:")
    expect.set_options(timeout=16000 if remote else 6500)
    errors = []
    report = {"checks": []}

    def passed(label, value=True):
        print(label, value, flush=True)
        report["checks"].append([label, value])

    def snap(page, name):
        page.wait_for_timeout(230)
        page.screenshot(
            path=str(folder / (name + ".png")),
            animations="disabled",
            style="#toast {display:none!important}",
        )

    with sync_playwright() as pw:
        browser = getattr(pw, mode).launch(headless=headless)

        def context(w=390, h=844):
            ctx = browser.new_context(
                locale="zh-CN",
                viewport=dict(width=w, height=h),
                timezone_id="Asia/Shanghai",
            )
            ctx.set_default_timeout(20000 if remote else 5800)
            ctx.on("page", lambda p: watch(p))
            return ctx

        def watch(p):
            p.on("pageerror", lambda e: errors.append(str(e)))
            p.on(
                "console",
                lambda m: (
                    errors.append(m.text)
                    if m.type == "error" and "Failed to load resource" not in m.text
                    else None
                ),
            )

        owner_ctx = context(1420, 950)
        guest_ctx = context()
        kitchen_ctx = context(1160, 822)
        o = owner_ctx.new_page()
        w = guest_ctx.new_page()
        m = guest_ctx.new_page()
        el = guest_ctx.new_page()
        k = kitchen_ctx.new_page()
        try:
            o.goto(base)
            expect(o.locator(".sidebar .connection")).to_have_text("实时同步")
            snap(o, "01-店主今日")
            click(o, "entrances")
            snap(o, "02-体验各端")
            click(o, "show-qr", "web")
            web_url = read_code(o.locator("dialog .qr"))
            assert web_url.startswith(base + "#guest/") and "k=" not in web_url
            w.goto(web_url)
            w.locator("#tableChoice").select_option("2")
            click(w, "begin-meal")
            expect(w.locator(".dish-card").first).to_be_visible()
            snap(w, "03-门店点单")
            click(o, "close")
            click(o, "entrances")
            click(o, "show-qr", "kitchen")
            kitchen_url = read_code(o.locator("dialog .qr"))
            assert kitchen_url.startswith(base + "#kitchen/")
            k.goto(kitchen_url)
            expect(k.locator(".kitchen .connection")).to_have_text("实时同步")
            assert "k=" not in k.url
            click(o, "close")
            passed("门店与后厨二维码实解，凭证移出地址栏")
            m.goto(web_url.replace("/web/welcome", "/mt/landing"))
            el.goto(web_url.replace("/web/welcome", "/elm/landing"))
            expect(m.locator(".voucher")).to_have_count(3)
            expect(el.locator(".voucher")).to_have_count(3)
            go(o, "deals")
            click(o, "edit-deal", "")
            fill(
                o,
                dealName="街口午市券",
                dealCost=10,
                dealFace=15,
                dealMin=18,
                dealDays=15,
                dealQty=8,
                dealLimit=2,
            )
            click(o, "preview-deal")
            expect(o.locator("dialog")).to_contain_text("合计 ¥13")
            click(o, "confirm-step")
            expect(m.locator(".voucher").first).to_contain_text("街口午市券")
            expect(el.locator(".voucher").first).to_contain_text("街口午市券")
            d = m.locator(".voucher").first.get_attribute("data-deal")
            snap(m, "04-美团购券")
            click(w, "increase")
            click(w, "checkout")
            fill(w, billNote="酱分开")
            expect(w.locator("#ticketSelect")).not_to_contain_text("街口午市券")
            click(m, "purchase", d)
            click(m, "confirm-step")
            expect(m.locator(".voucher").first).to_contain_text("购券 ¥10")
            expect(w.locator("#ticketSelect")).to_contain_text("街口午市券")
            click(w, "best-ticket")
            expect(w.locator("#budget")).to_contain_text("¥3")
            expect(w.locator("#billNote")).to_have_value("酱分开")
            click(w, "empty-cart")
            passed("已打开的网页结账单也能收到新买的券，抵扣同时保留备注")
            click(w, "wallet", root=".guest-nav")
            expect(w.locator(".voucher").first).to_contain_text("街口午市券")
            click(el, "wallet", root=".shop-tabs")
            expect(el.locator(".voucher").first).to_contain_text("购券 ¥10")
            snap(w, "05-门店券包")
            passed("美团买券，门店和饿了么自动入包")
            click(el, "goto", "landing", root=".shop-tabs")
            click(o, "edit-deal", d)
            fill(o, dealName="午市第二期", dealCost=6, dealFace=12, dealMin=21)
            click(o, "preview-deal")
            click(o, "confirm-step")
            closed(o)
            expect(el.locator(".voucher").first).to_contain_text("午市第二期")
            expect(el.locator(".voucher").first).to_contain_text("¥6 购买")
            expect(w.locator(".voucher").first).to_contain_text("街口午市券")
            snap(el, "06-饿了么新券")
            snap(o, "07-券活动")
            passed("改券同步，已购权益不变")
            click(el, "wallet", root=".shop-tabs")
            click(el, "mini-wallet")
            click(el, "apply-ticket")
            click(el, "increase")
            click(el, "checkout")
            el.select_option("#seat", "2")
            expect(el.locator(".total-line")).to_contain_text("¥3")
            click(w, "show-code")
            code = read_code(w.locator("dialog .qr"))
            assert len(code) == 8
            click(o, "cashier")
            fill(o, billCode=code, billGross=17)
            click(o, "verify")
            expect(o.locator("#verification")).to_contain_text("街口午市券")
            click(o, "check-bill")
            expect(o.locator("#formError")).to_contain_text("还差")
            fill(o, billGross=18)
            click(o, "check-bill")
            expect(o.locator(".total-line")).to_contain_text("¥3")
            snap(o, "09-验券确认")
            click(o, "confirm-step")
            expect(w.locator("#sheet-title")).to_have_text("已核销")
            expect(m.locator(".voucher")).to_have_count(0)
            expect(el.locator("#budget")).to_contain_text("原优惠已移除")
            expect(el.locator(".total-line")).to_contain_text("¥18")
            click(el, "check-bill")
            expect(el.locator("#formError")).to_contain_text("原券已失效")
            click(el, "ack-ticket")
            click(el, "empty-cart")
            passed("异端核销后未提交的结账单暂停，需再次确认金额")
            click(o, "close")
            click(w, "close")
            click(o, "cashier")
            fill(o, billCode=code)
            click(o, "verify")
            expect(o.locator("#formError")).to_contain_text("已核销")
            click(o, "close")
            go(o, "book")
            expect(o.locator(".stats")).to_contain_text("¥10")
            click(o, "book-channel", "mt")
            expect(o.locator("#cashLedger")).to_contain_text("街口午市券")
            expect(o.locator("#cashLedger")).not_to_contain_text("到店收款")
            click(o, "book-channel", "web")
            expect(o.locator("#cashLedger")).to_contain_text("到店收款")
            expect(o.locator("#cashLedger")).not_to_contain_text("街口午市券")
            click(o, "book-channel", "web")
            snap(o, "09b-按收款渠道对账")
            passed("核销少一元拒绝，原价18补3，重复核销拦截")
            m.goto(web_url)
            click(m, "dining", "打包")
            click(m, "begin-meal")
            click(m, "increase")
            m.get_by_role("button", name="增加绿豆汤", exact=True).click()
            click(m, "checkout")
            expect(m.locator("#seat")).not_to_be_visible()
            fill(m, billNote="请把酱分开，少放葱")
            go(o, "menu")
            click(o, "dish-edit", root=".dish-row")
            fill(o, dishPrice=19)
            click(o, "save-dish")
            expect(m.locator("#cartNotice")).to_contain_text("菜单有更新")
            expect(m.locator("#billNote")).to_have_value("请把酱分开，少放葱")
            expect(m.locator("#budget")).to_contain_text("¥22")
            click(m, "check-bill")
            expect(m.locator("dialog")).to_contain_text("模拟支付 ¥22")
            start = time.monotonic()
            click(m, "confirm-step")
            card = k.locator(".order-card").filter(has_text="请把酱分开")
            expect(card).to_be_visible()
            passed(
                "购物车保留备注并重算价格，确认至后厨毫秒",
                round((time.monotonic() - start) * 1000),
            )
            expect(m.locator(".guest-order").first).to_contain_text("¥22")
            oid = card.get_attribute("data-order")
            snap(k, "10-后厨出餐")
            for title in ("接单制作", "出餐", "已取餐"):
                expect(card.locator(".step")).to_have_text(title)
                click(k, "step", oid)
            expect(m.locator(".guest-order").first).to_contain_text("已完成")
            snap(m, "11-已交付")
            go(o, "book")
            click(o, "manual")
            fill(o, speech="进了二十斤面条")
            click(m, "order", oid)
            el.goto(web_url.replace("/web/welcome", "/mt/landing"))
            click(el, "goto", "ratings")
            click(el, "fake-review")
            el.select_option("#fake-stars", "1")
            el.select_option("#fake-order", oid)
            fill(el, **{"fake-text": "面有点凉，绿豆汤还漏装了。"})
            start = time.monotonic()
            click(el, "send-fake")
            expect(o.locator("#dialogNews")).to_contain_text("新差评")
            latency = round((time.monotonic() - start) * 1000)
            expect(o.locator("#speech")).to_have_value("进了二十斤面条")
            passed("美团差评到另一页店主提醒毫秒，输入保持", latency)
            snap(o, "12-记账中收到差评")
            click(o, "close")
            click(o, "review", root="#attention")
            expect(o.locator("dialog")).to_contain_text("绿豆汤还漏装了")
            fill(o, replyText="很抱歉少装了绿豆汤，我们会对照小票核对打包清单。")
            rid = o.locator("dialog [data-do=save-draft]").first.get_attribute("data-id")
            click(o, "save-draft")
            closed(o)
            o.reload()
            expect(o.locator("#attention")).to_contain_text("差评")
            go(o, "reviews")
            click(o, "review", rid)
            expect(o.locator("#replyText")).to_have_value("很抱歉少装了绿豆汤，我们会对照小票核对打包清单。")
            expect(el.locator("body")).not_to_contain_text("很抱歉少装了绿豆汤")
            snap(o, "13-店主确认回复")
            click(o, "quick-reply")
            expect(el.locator("body")).to_contain_text("很抱歉少装了绿豆汤")
            snap(el, "14-评价回复平台")
            go(o, "orders")
            click(o, "orders-tab", "all")
            click(o, "order", oid)
            click(o, "arrange")
            expect(o.locator("dialog")).to_contain_text("绿豆汤")
            o.locator("label.field").filter(has_text="绿豆汤").locator("select").select_option("1")
            click(o, "send-remedy")
            expect(k.locator(".remedies")).to_contain_text("绿豆汤")
            expect(m.locator("#orderDetail")).to_contain_text("后厨待接")
            snap(k, "14b-后厨接补单")
            for step_label, label in zip(["接补单", "已备好", "补单已交付"], ["处理中", "已备好", "已交付"]):
                expect(k.locator(".remedies button").first).to_have_text(step_label)
                click(k, "remedy-step", oid)
                expect(m.locator("#orderDetail")).to_contain_text("绿豆汤 × 1 · " + label)
            expect(k.locator(".remedies")).to_have_count(0)
            snap(m, "14c-绿豆汤已补送")
            passed("店主按原单补送绿豆汤，后厨三步交付，顾客原单显示补送完成")
            click(o, "review", root="#orderDetail")
            click(o, "follow-review")
            o.locator("#pinNote").check()
            fill(o, followNote="已确认打包清单", pinText="出袋核对绿豆汤和餐具")
            click(o, "save-follow")
            expect(k.locator("body")).to_contain_text("出袋核对绿豆汤和餐具")
            passed("草稿刷新仍在，确认前不可见，确认后平台可见，后厨收到跟进")
            click(m, "close")
            go(o, "book")
            click(o, "manual")
            if remote:
                click(o, "sample")
                expect(o.locator("#name0")).to_have_value("鲜面条", timeout=43000)
            else:
                click(o, "add-line")
                o.locator("#kind0").select_option("buy")
                fill(o, name0="鲜面条", qty0="20", unit0="斤", money0="60")
            expect(o.locator("#money0")).to_have_value("60")
            snap(o, "15-语音进货")
            click(o, "pre-ledger")
            click(o, "confirm-step")
            expect(o.locator(".list-row").first).to_contain_text("面条 20斤")
            go(o, "stock")
            expect(o.locator(".stock-row").first).to_contain_text("12.45 kg")
            snap(o, "16-备料联动")
            passed("进货20斤60元，鲜面库存随订单和进货变化")
            assert not errors, errors
            print("browser checks passed")
        except Exception:
            for page, name in [
                (o, "owner"),
                (m, "mt"),
                (w, "web"),
                (k, "kitchen"),
                (el, "elm"),
            ]:
                if not page.is_closed():
                    print(
                        name,
                        page.url.split("#")[0],
                        page.locator("dialog").inner_text()[-190:]
                        if page.locator("dialog").is_visible()
                        else page.locator("body").inner_text()[:120],
                    )
                    snap(page, "debug-" + name)
            print("browser errors", errors)
            raise
        finally:
            for context_to_close in browser.contexts:
                context_to_close.close()
            browser.close()
    (folder / "browser.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), "utf8")
    return report


if __name__ == "__main__":
    arg = argparse.ArgumentParser()
    arg.add_argument("--url")
    arg.add_argument("--folder", type=Path, default=ROOT.parent / "state/t03-build/qa")
    arg.add_argument("--app", type=Path, default=ROOT)
    arg.add_argument("--exe", type=Path)
    arg.add_argument("--engine", default="chromium")
    args = arg.parse_args()
    if args.url:
        run(args.url, args.folder, mode=args.engine)
    else:
        with service(args.app.resolve(), args.exe.resolve() if args.exe else None) as address:
            run(address, args.folder, mode=args.engine)
