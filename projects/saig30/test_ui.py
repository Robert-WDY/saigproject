"""Run against an isolated local SQLite file, or pass the public base URL to smoke test."""

import io
import os
import sqlite3
import sys
import tempfile
import threading
import time
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from PIL import Image
from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "state/saig30-qa"))
import zxingcpp

import market
import server
from server import Handler


@contextmanager
def site():
    if len(sys.argv) > 1:
        yield sys.argv[1]
        return

    class Local(Handler, SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, **kwargs, directory=str(HERE / "www"))

        def do_GET(self):
            if self.path.startswith("/api/picture/"):
                self.path = self.path[4:]
                return Handler.do_GET(self)
            return SimpleHTTPRequestHandler.do_GET(self)

        def do_POST(self):
            assert self.path.startswith("/api/")
            self.path = self.path[4:]
            super().do_POST()

    with tempfile.TemporaryDirectory() as temp:
        market.KEY = None
        server.DB = os.path.join(temp, "market.db")
        server.illustrations.CACHE = Path(temp) / "illustrations.db"
        db = sqlite3.connect(server.DB)
        db.execute("create table shops(id text primary key,owner text,data text,created integer)")
        db.close()
        with ThreadingHTTPServer(("127.0.0.1", 0), Local) as http:
            server.BASE = "http://127.0.0.1:%s/" % http.server_port
            threading.Thread(target=http.serve_forever, daemon=True).start()
            try:
                yield server.BASE
            finally:
                http.shutdown()


def checks(page):
    bad = page.evaluate(
        """()=>[...document.querySelectorAll('body,nav,main,.top,.box,.row,article,.step,.tile,.hero,.bubble,section')].filter(el=>el.scrollWidth>el.clientWidth+2).map(e=>[e.className,e.scrollWidth,e.clientWidth])"""
    )
    assert not bad, (page.url, page.viewport_size, bad)
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")


def snap(page, name):
    folder = HERE / "screens" if live else HERE.parent / "state/saig30-qa"
    page.screenshot(path=folder / (name + ".png"), full_page=True, animations="disabled")


def load(page, url, selector):
    for i in range(3):
        try:
            page.goto(url, wait_until="load", timeout=18000)
            page.wait_for_selector(selector, timeout=15000)
            return
        except Exception:
            if i == 2:
                raise


def ask(page, q, want, *, history=None, lang="en"):
    # Offline browser tests check rendering and storage with a controlled transport.
    # The live run sends every turn to the real agent.
    if not live:

        def respond(route):
            data = route.request.post_data_json
            assert data["q"] == q and len(data["recent"]) <= 6
            result = {"a": "UI fixture", "memory": {"lang": lang, "shop": data["id"]}, "mode": "agent"}
            if history:
                result.update(mode="history", history={"source": "q", "index": history})
            route.fulfill(json=result)

        page.route("**/api/chat", respond, times=1)
        if not history:
            want = ["UI fixture"]
    page.locator("#send input").fill(q)
    old = page.locator(".bubble:not(.me)").count()
    page.locator("#send button").click()
    expect(page.locator("#send button")).to_be_enabled(timeout=60000)
    bubble = page.locator(".bubble:not(.me)").last
    actual = bubble.inner_text()
    print(q, actual, flush=True)
    for word in want:
        assert word in actual, (q, actual, want)
    assert page.locator(".bubble:not(.me)").count() == old + 1
    checks(page)


live = len(sys.argv) > 1
if __name__ == "__main__":
    with site() as base, sync_playwright() as p:
        b = p.chromium.launch(args=["--no-proxy-server", "--disable-quic"])
        errors = []
        page = b.new_page(viewport={"width": 1440, "height": 960}, color_scheme="light")
        page.on("pageerror", lambda err: errors.append(str(err)))
        api = []
        page.on("request", lambda req: api.append(req.url.split("/")[-1]) if "/api/" in req.url else None)
        load(page, base, ".tile")
        snap(page, "home-white")
        page.evaluate(
            "Promise.race([navigator.serviceWorker.ready.then(()=>true),new Promise((_,reject)=>setTimeout(()=>reject(Error('SW timeout')),35000))])"
        )
        page.reload()
        page.wait_for_selector(".tile")
        assert api.count("list") == 1, api
        print(
            "Cache",
            page.evaluate("caches.keys()"),
            page.evaluate("performance.getEntriesByType('resource').filter(r=>r.workerStart>0).length"),
            flush=True,
        )
        assert (
            page.evaluate("performance.getEntriesByType('resource').filter(r=>r.workerStart>0).length") >= 4
        )
        page.emulate_media(color_scheme="dark")
        expect(page.locator("html")).to_have_attribute("data-theme", "dark")
        snap(page, "home-black")
        page.select_option("#theme", "light")
        for path, selector in [
            ("", ".tile"),
            ("help.html", "#faq"),
            ("guide.html", "#reset"),
            ("?s=paper", "#share"),
        ]:
            load(page, base + path, selector)
            expect(page.locator("html")).to_have_attribute("data-theme", "light")
            for width in [320, 360, 375, 390, 412, 600, 768, 864, 960, 1024, 1280, 1440]:
                page.set_viewport_size({"width": width, "height": 850})
                checks(page)
            if path == "help.html":
                snap(page, "help")
            if path == "?s=paper":
                snap(page, "shop-white")
        assert api.count("list") == 1 and "get" not in api, api
        page.select_option("#theme", "dark")
        page.set_viewport_size({"width": 390, "height": 844})
        ask(page, "I have ¥20. How much for two postcards?", ["¥16", "¥4"])
        for q, w in [
            ("Where and when?", ["A03", "8 pm"]),
            ("Do you have any in stock?", ["vendor"]),
            ("卖什么？", ["手账本"]),
            ("能打折吗？", ["确认"]),
            ("周末几点？", ["20:00"]),
            ("Can you write a message?", ["short message"]),
            ("Where are you?", ["A03"]),
        ]:
            ask(page, q, w)
        page.reload()
        page.wait_for_selector("#share")
        expect(page.locator("html")).to_have_attribute("data-theme", "dark")
        ask(page, "What if I add a bookmark?", ["¥28", "¥8", "¥20"])
        if live:
            snap(page, "mobile-english")
        ask(page, "我刚问了什么", ["What if I add a bookmark?"], history=-1, lang="zh")
        ask(page, "我上上句问了啥", ["What if I add a bookmark?"], history=-2, lang="zh")
        ask(page, "What was my first question?", ["I have ¥20. How much for two postcards?"], history=1)
        ask(page, "Where are you?", ["A03"])
        requests = api.count("chat")
        ask(page, "Where are you?", ["A03"])
        assert api.count("chat") == requests + 1
        print("Fresh conversational response", flush=True)
        ask(
            page,
            "把之前我发的全列出来",
            ["1. I have ¥20.", "2. Where and when?", "我刚问了什么"],
            history="all",
            lang="zh",
        )
        page.reload()
        page.wait_for_selector("#share")
        assert "1. I have ¥20." in page.locator(".bubble").last.inner_text()
        ask(page, "我刚说预算多少？", ["20 元", "明信片", "书签"])
        page.select_option("#language", "en")
        ask(page, "几点开？", ["Saturdays"])
        page.locator("#forget").click()
        page.reload()
        page.wait_for_selector("#share")
        assert page.locator(".me").count() == 0
        ask(page, "What was my first question?", ["first"], history=1)
        ask(page, "What was my budget?", ["haven’t"])
        page.locator("#share").click()
        page.wait_for_selector("#download[href]")
        decoded = zxingcpp.read_barcode(Image.open(io.BytesIO(page.locator("canvas").screenshot()))).text
        assert decoded == base + "?s=paper"
        page.locator("#close").click()
        load(page, base + "?s=coffee", "#share")
        assert page.locator(".me").count() == 0
        ask(page, "Can I have the latte hot?", ["hot or iced"])
        load(page, base, ".tile")
        snap(page, "mobile-home-dark")
        if not live:
            start = time.monotonic()
            page.locator("#generate").click()
            page.wait_for_selector("#edit")
            page.locator("#back").click()
            page.locator("#generate").click()
            page.wait_for_selector("#edit")
            assert api.count("draft") == 1
            page.locator("#back").click()
            story = page.locator("#story")
            story.fill(story.input_value().replace("书签12", "书签15"))
            page.locator("#generate").click()
            page.wait_for_selector("#edit")
            assert api.count("draft") == 2
            assert page.locator(".item").nth(1).locator("input[type=number]").input_value() == "15"
            print("Draft reused, price edit invalidated cache", flush=True)
            for w in [320, 390, 768, 864, 1440]:
                page.set_viewport_size({"width": w, "height": 850})
                checks(page)
            page.click("#demoPhone")
            page.locator("#edit .primary").click()
            page.wait_for_selector("#share")
            print("Generated and published locally in", time.monotonic() - start, flush=True)
            url = page.url
            load(page, url, "#share")
            assert api.count("get") >= 2
            page.locator("#mine").click()
            page.on("dialog", lambda d: d.accept())
            page.locator("[data-key]").click()
            page.wait_for_selector("#story")
            load(page, url, ".status a")
            assert "下架" in page.locator(".status").inner_text()
        assert not errors, errors
        b.close()
        print("Browser checks passed", flush=True)
