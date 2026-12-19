"""Generate three different factual stories using the live UI, without secrets or real photos."""

from loop_browser import hit, btn, shot, OUT, expect, sync_playwright, SITE
from loop_blind import cases
import json, sys


def story(br, n):
    a = br.new_page(
        viewport=dict(width=1430, height=960), locale="zh-CN", accept_downloads=True
    )
    errors = []
    a.on("pageerror", lambda x: errors.append(str(x)))
    a.set_default_timeout(16000)
    tone = ["温柔", "活泼", "直爽"][n]
    msg = [
        cases[0],
        cases[1],
        "一食堂帮带一份热干面，不要葱，最多给跑腿3分，饭钱10分以内，25分钟内送到6栋楼下。",
    ][n]
    try:
        a.goto(SITE)
        hit(a, "prefs")
        a.select_option("#tone", tone)
        hit(a, "settings")
        a.wait_for_selector("dialog", state="hidden")
        if n == 0:
            hit(a, "scene")
            a.locator("#modal details summary").first.click()
            shot(a, "15-students")
            hit(a, "close")
        if n == 2:
            hit(a, "scene")
            a.fill("#minFee", "5")
            hit(a, "setScene")
            a.wait_for_selector("dialog", state="hidden")
        a.fill("#ask", msg)
        if n == 1:
            a.check("#quoteOnly")
        hit(a, "talk")
        if n == 2:
            btn(a, "clear").wait_for(timeout=125000)
            assert (
                "没有扣分" in a.locator("body").inner_text()
                or "没约成" in a.locator("body").inner_text()
            )
            shot(a, "15-no")
        else:
            if n == 1:
                picker = a.locator("[data-a^=pickOne]").first
                picker.wait_for(timeout=50000)
                expect(a.locator("#content")).to_contain_text("图书馆 · 东门")
                shot(a, "15-prices")
                picker.click()
            btn(a, "switch").wait_for(timeout=50000)
            if n == 0:
                sel = a.locator("#relay details.points summary").first
                sel.click()
                shot(a, "15-rank")
                a.evaluate("scrollTo(0,0)")
                shot(a, "11-match")
            hit(a, "switch")
            hit(a, "yes")
            expect(a.locator("#content")).to_contain_text("已同意这版")
            hit(a, "switch")
            hit(a, "agree")
            expect(a.locator("#content")).to_contain_text("担保中")
            hit(a, "switch")
            if n == 0:
                hit(a, "swap")
                a.fill("#sub", "番茄炒蛋盖饭")
                a.fill("#subCost", "12")
                hit(a, "sold")
                expect(a.locator("#content")).to_contain_text("建议换成")
                hit(a, "switch")
                shot(a, "11-renegotiate")
                hit(a, "substitute")
                expect(a.locator("#content")).to_contain_text("同意替代")
                hit(a, "switch")
                hit(a, "bill")
                a.fill("#cost", "12")
                hit(a, "sample")
                hit(a, "buy")
            else:
                hit(a, "collect")
                expect(a.locator("#content")).to_contain_text("已取件")
                shot(a, "15-parcel")
            hit(a, "near")
            hit(a, "photo")
            hit(a, "sample")
            hit(a, "drop")
            expect(a.locator("#content")).to_contain_text("等待签收")
            hit(a, "switch")
            hit(a, "receive")
            btn(a, "star4").wait_for()
        hit(a, "diary")
        story = a.locator(".story").inner_text()
        assert a.locator(".story section").count() == 5
        if n == 0:
            assert (
                "番茄炒蛋" in story
                and "已征得同意" in story
                and "成交时的约定" in story
                and "鸡腿饭"
                in story.split("02\n询价和还价")[1].split("03\n谁做了决定")[0]
            )
        if n == 1:
            assert "取2件小包裹" in story and "交交接" not in story
        if n == 2:
            assert "没有付款" in story
        assert "回复不可用" not in story and "响应超时" not in story, (
            "incomplete model results"
        )
        if n == 2:
            assert "我还到" in story or "我没推荐" in story
        shot(a, "16-story" + str(n), True)
        with a.expect_download() as dl:
            hit(a, "downloadArt")
        file = dl.value.path()
        dest = OUT / f"diary-{n + 1}.png"
        dest.write_bytes(file.read_bytes())
        assert not errors, errors
        payload = dict(
            tone=tone,
            text=msg,
            entry=story,
            origin="public UI · synthetic order · actual model",
        )
        (OUT / f"diary-{n + 1}.json").write_text(
            json.dumps(payload, ensure_ascii=False, indent=2), "utf8"
        )
        print(tone, story[:138], "OK", flush=True)
    except Exception:
        print(n, a.locator("body").inner_text()[:500], errors)
        raise
    finally:
        a.close()


def run(indices):
    with sync_playwright() as pw:
        br = pw.chromium.launch(channel="chrome", headless=True)
        failed = []
        for n in indices:
            try:
                story(br, n)
            except Exception as ex:
                failed.append(n)
                print(type(ex).__name__, str(ex)[:240], flush=True)
        br.close()
        assert not failed, failed


if __name__ == "__main__":
    run(list(map(int, sys.argv[1:])) or [0, 1, 2])
