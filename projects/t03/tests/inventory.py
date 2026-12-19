"""Hand check points in spoken expense entry with an intentionally misheard material name."""

import argparse
from contextlib import nullcontext
from browser import ROOT, click, closed, expect, fill, go, service, sync_playwright


def check(url):
    directory = ROOT.parent / "state/t03-build" / ("expenses-public" if url else "expenses")
    directory.mkdir(exist_ok=True, parents=True)
    with nullcontext(url) if url else service() as base, sync_playwright() as pw:
        b = pw.chromium.launch()
        p = b.new_page(locale="zh-CN", viewport=dict(width=1300, height=902))
        timeout = 20000 if url else 5800
        p.set_default_timeout(timeout)
        expect.set_options(timeout=timeout)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))

        def stock(weight):
            go(p, "stock")
            expect(p.locator(".stock-row").first).to_contain_text("余 " + weight + " kg")

        def prepare():
            click(p, "manual")
            fill(p, speech="进了二十斤面条，一共花了六十元")
            click(p, "parse")
            expect(p.locator("#qty0")).to_have_value("20")
            fill(p, name0="吞面条")
            click(p, "pre-ledger")
            expect(p.locator("dialog")).to_contain_text("没有匹配到「吞面条」")

        try:
            p.goto(base)
            expect(p.locator(".work")).to_be_visible()
            stock("2.6")
            prepare()
            click(p, "confirm-step")
            expect(p.locator("#formError")).to_contain_text("选择对应食材")
            p.screenshot(path=str(directory / "01-unknown.png"), animations="disabled")
            p.select_option("#whichStock0", label="鲜面条 ＋ 10 kg")
            click(p, "confirm-step")
            expect(p.locator("dialog")).to_contain_text("鲜面条 +10 kg")
            expect(p.locator(".total-line")).to_contain_text("−¥60")
            p.screenshot(path=str(directory / "02-correct.png"), animations="disabled")
            click(p, "confirm-step")
            closed(p)
            expect(p.locator("#cashLedger .list-row").first).to_contain_text("鲜面条 20斤")
            stock("12.6")
            go(p, "book")
            click(p, "correct")
            click(p, "confirm-step")
            closed(p)
            expect(p.locator("#cashLedger .list-row").first).to_contain_text("撤销")
            stock("2.6")
            print("手动纠正识别名称，确认 20 斤入 10 公斤，撤销回到原库存", flush=True)
            prepare()
            p.select_option("#whichStock0", "cash")
            click(p, "confirm-step")
            expect(p.locator("dialog")).to_contain_text("只记收支")
            click(p, "confirm-step")
            closed(p)
            expect(p.locator("#cashLedger .list-row").first).to_contain_text("吞面条 20斤")
            stock("2.6")
            print("选择仅记支出，未误增任何食材", flush=True)
            if not url:
                go(p, "book")
                click(p, "manual")
                p.evaluate("""() => {
                    const original=window.fetch;
                    window.fetch=async(...args)=>{
                        const reply=await original(...args);
                        if(String(args[0]).endsWith('/listen'))await new Promise(done=>setTimeout(done,1400));
                        return reply;
                    };
                }""")
                click(p, "sample")
                expect(p.locator("#voice-status")).to_contain_text("正在识别")
                fill(p, speech="今天卖了两碗面")
                expect(p.locator("#voice-status")).to_contain_text("已保留", timeout=20000)
                expect(p.locator("#speech")).to_have_value("今天卖了两碗面")
                print("异步语音结果不覆盖手打内容", flush=True)
            assert not errors, errors
        except Exception:
            p.screenshot(path=str(directory / "debug.png"), animations="disabled")
            raise
        finally:
            b.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url")
    check(parser.parse_args().url)
