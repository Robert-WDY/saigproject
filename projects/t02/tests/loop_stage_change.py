"""Start from the public homepage. Check the negative branch and separation between windows."""

from loop_browser import ROOT, SITE, hit, btn, sync_playwright
import json


def run():
    errors = []
    with sync_playwright() as api:
        browser = api.chromium.launch(channel="chrome", headless=True)
        try:
            p = browser.new_page(
                viewport={"width": 1280, "height": 800}, locale="zh-CN"
            )
            p.on("pageerror", lambda e: errors.append(str(e)))
            p.goto(SITE.removesuffix("meal.html"))
            p.wait_for_selector("#ask")
            assert not p.input_value("#ask") and not p.is_checked("#quoteOnly")
            p.fill("#ask", "希望半小时内到")
            with p.expect_popup() as opening:
                p.click("#startShow")
            live = opening.value
            live.on("pageerror", lambda e: errors.append(str(e)))
            live.wait_for_selector("#ask")
            altered = (
                live.input_value("#ask").split("没鸡腿饭")[0]
                + "卖完就算了，别换其他的。"
            )
            live.fill("#ask", altered)
            hit(live, "talk")
            live.locator('[data-a^="pickOne"]').first.wait_for(timeout=47000)
            terms = live.evaluate("T")
            assert (
                terms["backup"] == "不替换"
                and terms["minutes"] == 20
                and terms["tip"] + terms["budget"] == 20
            ), terms
            assert live.evaluate("!O.held && S.balance===10000 && O.wire.length>=2")
            live.locator('[data-a^="pickOne"]').first.click()
            live.locator('#stage [data-a="switch"]').click()
            hit(live, "yes")
            live.locator('#stage [data-a="switch"]').click()
            hit(live, "agree")
            live.locator("#stage").get_by_text("两人同意，积分进入担保").wait_for()
            assert live.evaluate("P==='agreed' && O.held>0")
            live.locator('#stage [data-a="switch"]').click()
            btn(live, "empty").wait_for()
            assert not btn(live, "useBackup").count()
            hit(live, "empty")
            live.locator("#stage").get_by_text("订单已结束").wait_for()
            live.locator('main [data-a="switch"]').first.click()
            btn(live, "clear").wait_for()
            assert live.evaluate("S.role==='owner' && S.balance===10000")
            row = live.evaluate(
                "()=>({terms:T, paid:O.paid, returned:O.returned, held:O.held,balance:S.balance,phase:P,ledger:O.ledger,wireCount:O.wire.length})"
            )
            assert row["paid"] == 0 and row["returned"] > 0 and not row["held"]
            assert p.input_value("#ask") == "希望半小时内到" and p.evaluate(
                "!P && S.balance===10000"
            )
            assert not errors, errors
            row.update(virtual=True, text=altered, ordinaryDraftStillIntact=True)
            print(row, flush=True)
            directory = ROOT.parent / "state/t02/judge-view"
            directory.mkdir(parents=True, exist_ok=True)
            (directory / "changed.json").write_text(
                json.dumps(row, ensure_ascii=False, indent=2), "utf8"
            )
        except Exception:
            for page in p.context.pages:
                print(page.locator("body").inner_text()[:440])
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    run()
