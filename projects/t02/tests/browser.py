"""Visible controls and separate Chromium contexts only. No stubbed network or injected room state."""

import argparse
import io
import json
from pathlib import Path
import sys
from PIL import Image
from playwright.sync_api import sync_playwright
from client import LOCAL

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parent / "state" / "t02" / "verifylib"))
import zxingcpp


def decode(raw):
    result = zxingcpp.read_barcode(Image.open(io.BytesIO(raw)))
    assert result and result.text
    return result.text


class Walk:
    def __init__(self, browser, base, path):
        self.browser = browser
        self.base = base
        self.path = Path(path)
        self.path.mkdir(exist_ok=True, parents=True)
        self.errors = []
        self.checks = []
        self.pages = []
        self.report = dict(base=base, checks=self.checks, errors=self.errors, views=[])

    def page(self, w=1392, h=975, url=None):
        c = self.browser.new_context(
            viewport=dict(width=w, height=h),
            device_scale_factor=1,
            locale="zh-CN",
            timezone_id="Asia/Shanghai",
            accept_downloads=True,
        )
        p = c.new_page()
        p.set_default_timeout(9500 if self.base == LOCAL else 24000)
        p.on(
            "pageerror",
            lambda exc: self.errors.append(str(exc).split("#join=")[0][:180]),
        )
        p.on(
            "response",
            lambda r: (
                self.errors.append([r.status, r.url.split("#")[0].split("?")[0][-90:]])
                if r.status >= 500
                else None
            ),
        )
        self.pages.append(p)
        p.goto(url or self.base + "?classic", wait_until="domcontentloaded")
        self.wait(p, "#nav button")
        return p

    def snap(self, p, label, full=True):
        p.evaluate("document.fonts.ready")
        p.evaluate(
            "async () => { await Promise.all(Array.from(document.images, i=>i.decode())) }"
        )
        if p.locator("#toast.show").count():
            p.locator("#toast.show").wait_for(state="hidden")
        p.wait_for_timeout(250)
        width = p.evaluate("document.documentElement.scrollWidth")
        vw = p.viewport_size["width"]
        self.report["views"].append([label, vw, width])
        assert width <= vw + 1, (label, vw, width)
        p.screenshot(
            path=str(self.path / (label + ".png")),
            full_page=full,
            animations="disabled",
        )

    def wait(self, p, selector):
        p.locator(selector).first.wait_for(state="visible")

    def seen(self, p, text):
        p.get_by_text(text, exact=False).first.wait_for(state="visible")

    def check(self, text):
        print("OK", text, flush=True)
        self.checks.append(text)

    def click(self, p, cmd):
        sel = f'[data-act="{cmd}"]:visible'
        item = p.locator(sel).first
        item.click()
        p.locator("#loading").wait_for(state="hidden")
        if p.locator("#error").count() and p.locator("#error").inner_text():
            raise AssertionError([cmd, p.locator("#error").inner_text()[:120]])

    def toggle(self, p, *names):
        for n in names:
            p.locator("#" + n).check()

    def invite(self, p, i, w=390):
        self.click(p, f"invite:{i}")
        self.wait(p, ".qr")
        raw = p.locator(".qr").screenshot(animations="disabled")
        link = decode(raw)
        assert link.startswith(self.base + "#join=")
        self.click(p, "close")
        other = self.page(w, 844, link)
        assert "#join=" not in other.url
        assert other.locator('[data-act="roles"]').count() == 0
        self.check("一次邀请二维码本地解码，独立设备只拿到受邀角色 " + str(i))
        return other

    def request(self, p, first=True):
        self.wait(p, "#sentence")
        if first:
            if p.locator("#useModel").count():
                assert not p.is_checked("#useModel")
            self.snap(p, "01-start")
            if p.locator("#useModel").count():
                p.locator("#useModel").check()
        self.click(p, "draft")
        self.wait(p, "#ditem")
        assert p.input_value("#dfee") == "4"
        assert p.input_value("#dplace") == "图书馆门口"
        assert p.input_value("#ditem") == "鸡腿饭（不辣）", p.input_value("#ditem")
        if first:
            self.report["parser"] = p.locator(".bubblebox small").inner_text()
            self.snap(p, "02-card")
        self.click(p, "prepare")
        self.toggle(p, "share", "hold")
        self.click(p, "send")
        self.wait(p, '[data-act="ranking"]')

    def workflow(self):
        p = self.page()
        self.request(p)
        self.seen(p, "代理婉拒")
        self.snap(p, "03-routing")
        self.click(p, "ranking")
        self.snap(p, "04-rank", False)
        self.click(p, "close")
        self.check("一句话拆卡，冻结 4 分，一人被免打扰规则挡下，另两位候选待确认")
        q = self.invite(p, 2)
        self.wait(q, '[data-act="offerForm:2"]')
        self.snap(q, "05-helper")
        self.click(q, "offerForm:2")
        assert q.input_value("#qfee") == "6"
        q.fill("#qtime", "12:20")
        self.toggle(q, "okMeet", "okPrice")
        self.snap(q, "06-consent", False)
        self.click(q, "offer:2")
        self.wait(p, '[data-act="choose:2"]')
        self.snap(p, "07-offer")
        self.click(p, "choose:2")
        self.seen(p, "再冻结 2")
        self.toggle(p, "okMeet", "okPrice")
        self.snap(p, "08-owner", False)
        self.click(p, "confirm:2")
        self.seen(p, "就按这版约定")
        self.wait(q, '[data-act="arriveAsk"]')
        self.check("另一浏览器从 4 分改为 6 分，时间改到 12:20，双边确认后才锁单")
        self.click(p, "tab:protocol")
        self.seen(p, "INPUT_REQUIRED")
        self.snap(p, "09-wire")
        self.click(p, "exportAsk")
        with p.expect_download() as exported:
            self.click(p, "export")
        log = json.loads(exported.value.path().read_text("utf8"))
        assert len(log["wire"]) >= 7 and log["scope"] == "fictional-campus-demo"
        assert not any(
            k in json.dumps(log)
            for k in ("Bearer ", "token", "minFee", "quiet", "prompt", "sessionStorage")
        )
        exported.value.save_as(self.path / "order-wire.json")
        self.click(p, "wire:1")
        self.seen(p, "ROLE_USER")
        self.click(p, "close")
        self.click(p, "card:2")
        self.seen(p, "supportedInterfaces")
        self.click(p, "close")
        self.click(p, "lab")
        self.seen(p, "TASK_STATE_INPUT_REQUIRED")
        self.click(p, "labRevise")
        self.click(p, "labGet")
        self.click(p, "labCancel")
        self.seen(p, "TASK_STATE_CANCELED")
        self.click(p, "close")
        self.click(p, "tab:order")
        self.check("实际 A2A 报文、Agent Card、独立沙盒询问改约查询取消")
        self.click(q, "arriveAsk")
        self.click(q, "arrive")
        self.wait(p, '[data-act="receiveAsk"]')
        self.seen(p, "已冻结 6 积分")
        self.click(p, "receiveAsk")
        self.toggle(p, "received", "release")
        self.click(p, "receive")
        self.wait(p, "#stars")
        self.wait(q, "#stars")
        self.click(p, "star:5")
        self.click(p, "rate")
        self.seen(p, "你的评价已密封")
        self.snap(p, "38-sealed")
        self.wait(q, '[data-act="star:4"]')
        q.reload()
        self.wait(q, "#stars")
        self.click(q, "star:4")
        self.click(q, "rate")
        self.seen(p, "这次互助完成了")
        self.seen(q, "这次互助完成了")
        assert p.locator(".balance strong").inner_text() == "94"
        assert q.locator(".balance strong").inner_text() == "106"
        self.snap(p, "10-done")
        self.snap(q, "11-done-mobile")
        self.click(p, "ledger")
        self.seen(p, "补冻差额")
        self.seen(p, "签收放款")
        self.snap(p, "12-ledger", False)
        self.click(p, "close")
        self.click(p, "credit")
        self.snap(p, "13-credit", False)
        self.click(p, "close")
        self.check("到达仍冻结，签收后结算为 94 与 106，双方互评，信用及担保明细可见")
        self.click(p, "tab:journal")
        self.wait(p, ".journal")
        self.snap(p, "14-diary")
        with p.expect_download() as info:
            self.click(p, "savePoster")
        out = self.path / "15-poster.png"
        info.value.save_as(out)
        with Image.open(out) as img:
            assert img.size == (1080, 1440)
        self.click(p, "policy")
        p.locator('input[value="活泼"]').check()
        self.snap(p, "39-tone", False)
        self.click(p, "savePolicy")
        self.seen(p, "今天的互助小记")
        self.click(p, "tab:order")
        self.click(p, "new")
        self.wait(p, "#sentence")
        assert p.locator(".balance strong").inner_text() == "94"
        self.check("真实事件日记，导出 1080×1440 图片，切换性格，下一单不重置积分")
        self.click(q, "tab:privacy")
        self.click(q, "sample:2")
        self.click(q, "ask")
        self.seen(q, "已拦截")
        self.snap(q, "40-private")
        self.click(q, "sample:3")
        self.click(q, "ask")
        self.click(p, "tab:privacy")
        self.wait(p, ".pick")
        assert p.locator(".pick").count() == 3
        self.snap(p, "16-approvals")
        for kind, answer in [("pay", "no"), ("loc", "no"), ("meet", "yes")]:
            node = p.locator(f'[data-act$=":{kind}:{answer}"]').first
            self.click(p, node.get_attribute("data-act"))
        self.seen(q, "主人同意继续商量见面")
        self.seen(q, "主人拒绝了这次位置")
        self.snap(q, "17-privacy-mobile")
        self.toggle(p, "allowBuilding")
        self.snap(p, "41-single")
        self.click(p, "savePrivacy")
        q.reload()
        self.wait(q, "#nav button")
        self.click(q, "tab:privacy")
        self.click(q, "sample:0")
        self.click(q, "ask")
        self.seen(q, "虚构的 3 栋")
        self.snap(q, "42-approved")
        self.check("跨端套话、分项审批、只同意见面、按人授权楼栋")
        self.click(q, "leaveAsk")
        self.click(q, "leave")
        self.seen(q, "已退出联演")

    def solo(self):
        p = self.page(390, 844)
        self.snap(p, "18-mobile")
        self.request(p, False)
        self.snap(p, "19-mobile-round")
        self.click(p, "switch:2")
        self.click(p, "offerForm:2")
        self.toggle(p, "okMeet", "okPrice")
        self.click(p, "offer:2")
        self.click(p, "switch:0")
        self.click(p, "choose:2")
        self.toggle(p, "okPrice", "okMeet")
        self.click(p, "confirm:2")
        self.click(p, "disputeAsk")
        self.click(p, "dispute")
        self.click(p, "switch:-1")
        self.snap(p, "20-dispute")
        p.select_option("#verdict", "refund")
        self.click(p, "resolveAsk")
        self.toggle(p, "verified")
        self.click(p, "resolve:refund")
        self.click(p, "tab:review")
        self.snap(p, "21-risk")
        self.click(p, "riskInfo:0")
        self.snap(p, "43-case", False)
        self.click(p, "close")
        self.click(p, "riskAsk:0")
        self.click(p, "risk:0")
        self.seen(p, "已放行")
        self.snap(p, "44-release")
        self.click(p, "switch:0")
        self.seen(p, "已退回积分")
        assert p.locator(".balance strong").inner_text() == "100"
        self.click(p, "new")
        self.request(p, False)
        self.click(p, "passAsk:2")
        self.click(p, "pass:2")
        self.click(p, "passAsk:3")
        self.click(p, "pass:3")
        self.click(p, "nextAsk")
        self.click(p, "next")
        self.seen(p, "第 2 轮")
        self.snap(p, "22-next")
        self.click(p, "timeoutAsk")
        self.click(p, "timeout")
        self.seen(p, "超时，积分已退回")
        self.check("单机角色切换，人工争议退款，异常复核，拒绝后扩圈，模拟超时退回")
        for w in (320, 375, 412, 768, 820, 960, 1050, 1200, 1536):
            p.set_viewport_size(dict(width=w, height=950))
            for tab in ("order", "privacy", "journal", "protocol"):
                self.click(p, "tab:" + tab)
                width = p.evaluate("document.documentElement.scrollWidth")
                assert width <= w + 1, (w, tab, width)
        self.check("9 个宽度 × 4 个主页面无整页横向溢出")

    def run(self):
        try:
            self.workflow()
            self.solo()
            assert not self.errors, self.errors
            self.report["passed"] = True
        except Exception:
            self.report["passed"] = False
            for i, p in enumerate(self.pages):
                if not p.is_closed() and p.locator(".qr").count() == 0:
                    print("Page", i, p.locator("body").inner_text()[-440:])
                    p.screenshot(path=str(self.path / f"failure{i}.png"))
            raise
        finally:
            (self.path / "browser.json").write_text(
                json.dumps(self.report, ensure_ascii=False, indent=2), "utf8"
            )


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default=LOCAL)
    ap.add_argument("--output", default=str(ROOT / "evidence" / "local"))
    args = ap.parse_args()
    with sync_playwright() as engine:
        b = engine.chromium.launch(
            channel="chrome",
            headless=True,
            args=[
                "--disable-background-timer-throttling",
                "--disable-backgrounding-occluded-windows",
            ],
        )
        try:
            Walk(b, args.base, args.output).run()
        finally:
            b.close()
