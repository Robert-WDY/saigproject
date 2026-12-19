"""Reproducible user journeys for consent-based dispatch, time windows and share images."""

from __future__ import annotations
import argparse, json
from playwright.sync_api import sync_playwright
from browser import Walk, ROOT, decode
from client import LOCAL, CLOUD


class Journeys(Walk):
    def local_mode(self, p):
        if p.locator("#useModel").count():
            p.locator("#useModel").uncheck()

    def tone(self, p, tone):
        self.click(p, "policy")
        p.locator('input[value="' + tone + '"]').check()
        self.click(p, "savePolicy")

    def journal(self, p, tag, tone):
        self.click(p, "tab:journal")
        self.wait(p, ".journal")
        assert tone + "口吻" in p.locator("main").inner_text()
        self.snap(p, tag + "-diary")
        with p.expect_download() as info:
            self.click(p, "savePoster")
        info.value.save_as(self.path / (tag + "-poster.png"))
        self.click(p, "tab:order")

    def delegated(self):
        p = self.page()
        self.click(p, "example:3")
        self.local_mode(p)
        self.click(p, "draft")
        self.wait(p, "#ditem")
        assert not p.input_value("#ditem") and not p.input_value("#dfee")
        self.snap(p, "23-ask")
        p.fill("#ditem", "鸡腿饭（不辣）")
        p.fill("#sentence", "12:30 前送到图书馆门口，给 4 积分")
        self.click(p, "draft")
        assert p.input_value("#ditem") == "鸡腿饭（不辣）"
        self.click(p, "prepare")
        self.toggle(p, "oneAtATime")
        p.fill("#ceiling", "6")
        self.toggle(p, "hold", "share")
        self.snap(p, "24-delegate", False)
        self.click(p, "send")
        self.seen(p, "暂不打扰")
        assert p.locator('[data-act="switch:2"]').count() == 0
        self.snap(p, "25-spare")
        self.click(p, "switch:3")
        self.click(p, "declineAsk:3")
        self.click(p, "decline:3")
        self.seen(p, "你已婉拒，不用出发")
        self.click(p, "switch:0")
        self.wait(p, '[data-act="switch:2"]')
        self.seen(p, "本人婉拒")
        assert p.locator(".balance strong").inner_text() == "96"
        self.snap(p, "26-promote")
        self.click(p, "tab:protocol")
        self.seen(p, "转问本人")
        self.snap(p, "27-agent-priority")
        self.click(p, "tab:order")
        self.click(p, "switch:2")
        self.click(p, "offerForm:2")
        self.toggle(p, "okPrice", "okMeet")
        p.fill("#qtime", "12:23")
        assert (
            not p.locator("#okPrice").is_checked()
            and not p.locator("#okMeet").is_checked()
        )
        self.toggle(p, "okPrice", "okMeet")
        self.click(p, "offer:2")
        self.click(p, "switch:0")
        self.click(p, "revise:2")
        p.fill("#qtime", "12:25")
        self.toggle(p, "shareAgain")
        self.click(p, "sendRevise:2")
        self.seen(p, "尚未承诺")
        assert p.locator('[data-act="choose:2"]').count() == 0
        self.click(p, "switch:2")
        self.click(p, "offerForm:2")
        assert p.input_value("#qtime") == "12:25"
        self.toggle(p, "okPrice", "okMeet")
        self.click(p, "offer:2")
        self.click(p, "switch:0")
        self.click(p, "choose:2")
        self.toggle(p, "okPrice", "okMeet")
        self.snap(p, "34-same-version", False)
        self.click(p, "confirm:2")
        self.seen(p, "就按这版约定")
        self.click(p, "switch:2")
        self.click(p, "arriveAsk")
        self.click(p, "arrive")
        self.click(p, "switch:0")
        self.snap(p, "35-arrived")
        self.click(p, "receiveAsk")
        self.toggle(p, "received", "release")
        self.click(p, "receive")
        self.click(p, "star:5")
        self.click(p, "rate")
        self.click(p, "switch:2")
        self.click(p, "star:4")
        self.click(p, "rate")
        self.click(p, "switch:0")
        self.snap(p, "36-reviewed")
        self.click(p, "ledger")
        self.snap(p, "37-accounts", False)
        self.click(p, "close")
        self.click(p, "tab:protocol")
        self.click(p, "exportAsk")
        with p.expect_download() as info:
            self.click(p, "export")
        raw = json.loads(info.value.path().read_text("utf8"))
        actions = [r["purpose"] for r in raw["wire"]]
        assert (
            actions.count("probe") == 3
            and actions.count("invite") == 2
            and actions.count("ack") == 1
        )
        assert actions.count("revise") == 1 and actions.count("rate") == 2
        info.value.save_as(self.path / "delegated-wire.json")
        self.click(p, "tab:order")
        self.journal(p, "28-warm", "温柔")
        self.check(
            "多轮补卡保留手填信息，3 个豚豚先比较，1 人婉拒后才转问下位，改约清空同意，6 分签收后互评"
        )

    def flower(self):
        p = self.page()
        self.local_mode(p)
        self.click(p, "example:4")
        self.click(p, "draft")
        self.wait(p, "#dready")
        assert p.input_value("#dready") == "12:20"
        assert (
            p.input_value("#dtime") == "12:40"
            and p.input_value("#ditem") == "一束向日葵（请勿挤压）"
        )
        assert p.is_checked("#dpre")
        self.snap(p, "45-ready")
        self.click(p, "prepare")
        self.toggle(p, "hold", "share")
        self.click(p, "send")
        self.wait(p, '[data-act="switch:20"]')
        q = self.invite(p, 9)
        self.click(q, "offerForm:9")
        for k, v in [("collect", "12:00"), ("meet", "12:15"), ("wait", "3")]:
            q.fill("#q" + k, v)
        self.toggle(q, "okPrice", "okMeet")
        q.locator('[data-act="offer:9"]').click()
        self.seen(q, "到得太早")
        self.snap(q, "46-too-early", False)
        q.fill("#qcollect", "12:21")
        q.fill("#qmeet", "12:36")
        self.toggle(q, "okPrice", "okMeet")
        self.click(q, "offer:9")
        self.seen(q, "等小禾确认这版提议")
        self.wait(p, '[data-act="choose:9"]')
        self.click(p, "switch:20")
        self.click(p, "offerForm:20")
        p.fill("#qcollect", "12:23")
        p.fill("#qmeet", "12:37")
        p.fill("#qwait", "3")
        self.toggle(p, "okPrice", "okMeet")
        self.click(p, "offer:20")
        self.click(p, "switch:0")
        self.seen(p, "有 2 份提议")
        self.snap(p, "47-offers")
        self.click(p, "choose:20")
        self.toggle(p, "okPrice", "okMeet")
        self.click(p, "confirm:20")
        self.seen(p, "就按这版约定")
        self.seen(q, "这次邀请已结束，不用出发")
        self.seen(q, "不影响你的互助信用")
        hidden = q.locator("main").inner_text()
        assert (
            "麦子" not in hidden
            and "向日葵" not in hidden
            and "12:37" not in hidden.split("收到的邀请")[-1]
        )
        self.snap(q, "48-closed")
        self.click(p, "switch:20")
        self.click(p, "collectAsk")
        self.toggle(p, "collected", "noAdvance")
        self.click(p, "collect")
        self.click(p, "arriveAsk")
        self.click(p, "arrive")
        self.click(p, "switch:0")
        self.seen(p, "已冻结 9 积分")
        self.click(p, "receiveAsk")
        self.toggle(p, "received", "release")
        self.click(p, "receive")
        self.click(p, "star:5")
        self.click(p, "rate")
        self.click(p, "switch:20")
        self.click(p, "star:5")
        self.click(p, "rate")
        self.click(p, "switch:0")
        self.click(p, "ledger")
        self.snap(p, "49-flower-settled", False)
        self.click(p, "close")
        assert p.locator(".balance strong").inner_text() == "91"
        q.reload()
        self.seen(q, "这次邀请已结束，不用出发")
        assert q.locator(".balance strong").inner_text() == "100"
        self.check(
            "备好时间拦截过早取件，两人提议择一，未选者获知不用出发，无他人订单信息"
        )

    def pickup(self, success):
        p = self.page(390, 844) if success else self.page()
        self.tone(p, "活泼" if success else "爽快")
        self.local_mode(p)
        self.click(p, "example:2")
        self.click(p, "draft")
        for field, value in dict(
            dby="20:00",
            dafter="20:25",
            dtime="20:40",
            dshop="蓝鲸打印店",
            dsource="东门",
            dplace="活动中心门口",
            dfee="8",
        ).items():
            assert p.input_value("#" + field) == value, (
                field,
                p.input_value("#" + field),
            )
        if success:
            self.snap(p, "29-two-stops")
        self.click(p, "prepare")
        self.toggle(p, "hold", "share")
        self.click(p, "send")
        self.click(p, "switch:11")
        self.click(p, "offerForm:11")
        p.fill("#qcollect", "19:53")
        p.fill("#qmeet", "20:30")
        p.fill("#qwait", "5")
        self.toggle(p, "okPrice", "okMeet")
        self.click(p, "offer:11")
        self.click(p, "switch:0")
        self.click(p, "choose:11")
        self.seen(p, "最多等 5 分钟")
        self.toggle(p, "okPrice", "okMeet")
        if not success:
            self.snap(p, "30-both-agree", False)
        self.click(p, "confirm:11")
        self.click(p, "switch:11")
        self.wait(p, '[data-act="collectAsk"]')
        assert not p.locator('[data-act="arriveAsk"]').count()
        if success:
            self.click(p, "collectAsk")
            self.toggle(p, "collected", "noAdvance")
            self.click(p, "collect")
            self.seen(p, "已报告取件")
            self.click(p, "arriveAsk")
            self.click(p, "arrive")
            self.click(p, "switch:0")
            self.click(p, "receiveAsk")
            self.toggle(p, "received", "release")
            self.click(p, "receive")
            self.journal(p, "31-lively", "活泼")
            self.check("打印店双时间与最长等待参与签约，取件、报到、签收均分开确认")
        else:
            self.click(p, "pickupFail")
            self.click(p, "pickupStop")
            self.seen(p, "人工调解")
            self.click(p, "switch:-1")
            self.snap(p, "32-failed")
            p.select_option("#verdict", "refund")
            self.click(p, "resolveAsk")
            self.toggle(p, "verified")
            self.click(p, "resolve:refund")
            self.click(p, "switch:0")
            self.seen(p, "已退回积分")
            self.journal(p, "33-direct", "爽快")
            self.check("店内需补款时停下，调解员退款，日记没有编造签收")

    def docs(self):
        for w, h, label in [(1370, 990, "wide"), (360, 780, "phone")]:
            p = self.browser.new_page(viewport={"width": w, "height": h})
            for name in ("guide", "protocol", "rules", "settlement"):
                res = p.goto(self.base + name + ".html")
                assert res.status == 200
                assert p.locator("h1").count() == 1
                self.snap(p, "doc-" + name + "-" + label)
                if w == 1370 and name == "guide":
                    assert (
                        decode(p.locator('img[src="entry.png"]').screenshot()) == CLOUD
                    )
            p.close()
        self.check("指南、协议、规则页桌面与手机布局，现场指南二维码解码")

    def run(self):
        try:
            self.docs()
            self.delegated()
            self.pickup(True)
            self.pickup(False)
            self.flower()
            assert not self.errors
            self.report["passed"] = True
        except Exception:
            self.report["passed"] = False
            p = self.pages[-1] if self.pages else None
            if p and not p.locator(".qr").count():
                print(p.locator("body").inner_text()[-600:])
                p.screenshot(path=str(self.path / "interrupted.png"))
            raise
        finally:
            (self.path / "scenarios.json").write_text(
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
            Journeys(b, args.base, args.output).run()
        finally:
            b.close()
