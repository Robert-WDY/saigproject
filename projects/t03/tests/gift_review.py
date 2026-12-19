"""Real UI and transactional schedule flow. Offline fixture replaces only the model."""
from browser import sync_playwright, go, click, expect, closed, fill, ROOT
from contextlib import contextmanager
from pathlib import Path
import sys, argparse, tempfile, threading, asyncio
from aiohttp import web

@contextmanager
def fixture():
    sys.path.insert(0, str(ROOT))
    import server, intelligence
    class TestModel:
        async def run(self, task, data):
            if task == "recall":
                return dict(text="有空来吃碗热面吧。",model="fixture",elapsed=1)
            assert task == "gift_review"
            ok = "免费" not in data["preview"]
            return intelligence.validate(task, dict(approved=ok, text="券额一致" if ok else "不能承诺免费"), data) | dict(model="fixture", elapsed=1)
    loop = asyncio.new_event_loop()
    with tempfile.TemporaryDirectory() as td:
        async def start():
            app = server.application(Path(td)/"shop.db")
            app["model"] = TestModel()
            runner = web.AppRunner(app)
            await runner.setup()
            site = web.TCPSite(runner, "127.0.0.1",0)
            await site.start()
            return runner,runner.addresses[0][1]
        runner, port = loop.run_until_complete(start())
        thread = threading.Thread(target=loop.run_forever,daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{port}/"
        finally:
            loop.call_soon_threadsafe(loop.stop)
            thread.join()
            loop.run_until_complete(runner.cleanup())
            loop.close()

def check(url):
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        page=b.new_page(viewport=dict(width=1366,height=820))
        page.set_default_timeout(12000)
        errors=[]
        page.on("pageerror",lambda err:errors.append(str(err)))
        page.goto(url)
        go(page,"members")
        click(page,"member-section","plans")
        click(page,"plan-gift")
        box=page.locator("#giftNote")
        click(page,"draft-gift")
        expect(box).not_to_have_value("",timeout=50000)
        page.locator("#giftKind").select_option("满减券")
        fill(page, giftName="免费吃面券", giftCost=3, giftMin=15, giftAbsent=1, giftPeriod=7,
             giftNote="本周免费送两碗牛肉面，进店不用花钱。")
        click(page,"save-plan")
        expect(page.locator("#giftStatus")).to_contain_text("审核未通过",timeout=50000)
        expect(page.locator("[data-do=approve-plan]")).to_have_count(0)
        print("blocked",page.locator("#giftStatus").inner_text(),flush=True)
        fill(page,giftName="街坊回店礼",giftNote="有空来吃碗热面吧。")
        click(page,"save-plan")
        expect(page.locator("#giftPreview")).to_contain_text("¥3.00",timeout=50000)
        click(page,"edit-gift")
        expect(box).to_have_value("有空来吃碗热面吧。")
        expect(page.locator("[data-do=approve-plan]")).to_have_count(0)
        page.set_viewport_size(dict(width=360,height=740))
        fill(page,giftCost=4)
        click(page,"save-plan")
        preview=page.locator("#giftPreview")
        expect(preview).to_contain_text("¥4.00",timeout=50000)
        text=preview.inner_text()
        assert "¥15.00" in text and "¥3.00" not in text
        assert page.locator("dialog").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
        click(page,"approve-plan")
        closed(page)
        card=page.locator(".inset").filter(has_text="街坊回店礼").first
        expect(card).to_contain_text("发出",timeout=32000)
        click(page,"pause-gift")
        expect(card).to_contain_text("已停止")
        print("approved and paused",text,card.inner_text()[:125],flush=True)
        assert not errors,errors
        b.close()

if __name__ == "__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("--url")
    args=ap.parse_args()
    if args.url:
        check(args.url)
    else:
        with fixture() as url:
            check(url)
