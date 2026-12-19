"""Exercise real DOM -> POST/SSE -> stored history -> visible evidence. --live spends model quota."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

p = argparse.ArgumentParser()
p.add_argument("out",type=Path)
p.add_argument("--live",action="store_true")
p.add_argument("--url",default="http://127.0.0.1:18765/")
args=p.parse_args()
args.out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as driver:
    browser=driver.chromium.launch()
    for w in [390,1280]:
        page=browser.new_page(viewport={"width":w,"height":900})
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.on("dialog",lambda d:d.accept())
        # Chromium can evict an event-stream response before CDP reads it. Observe a
        # clone while the app consumes the original response, without replaying calls.
        page.add_init_script("""const originalFetch=window.fetch.bind(window);
          window.fetch=async(...args)=>{
            const response=await originalFetch(...args);
            if(response.url.endsWith('/stream'))window.captured=response.clone().text();
            return response;
          };""")
        page.goto(args.url)
        page.wait_for_selector("#samples")
        page.select_option("#mode","local")
        def ask(q):
            page.fill("#input",q)
            with page.expect_response(lambda resp: resp.url.endswith("/stream")) as response:
                page.click("#send")
            r=response.value
            assert r.status==200 and "text/event-stream" in r.headers["content-type"]
            page.wait_for_function("!document.querySelector('#send').disabled && !!window.captured")
            captured=page.evaluate("async()=>{const body=await window.captured;window.captured=null;return body}")
            events=[(b.splitlines()[0][7:],json.loads(b.splitlines()[1][6:]))
                    for b in captured.strip().split("\n\n")]
            assert events[-1][0]=="done",events
            final=events[-1][1]
            assert "".join(v["text"] for k,v in events if k=="delta")==final["answer"]
            bubble=page.locator(".reply").last
            assert bubble.locator(".bubble").text_content()==final["answer"]
            assert bubble.locator("summary").count()==len(final["sources"])
            return final
        ask("以后请叫我小满")
        assert "小满" in ask("我叫什么")["answer"]
        ask("以后改叫我小路")
        row=ask("下午好")
        assert "小路" in row["answer"] and "小满" not in row["answer"]
        page.locator("summary").last.click()
        assert "改叫我小路" in page.locator("details[open]").inner_text()
        page.reload()
        page.wait_for_selector(".reply")
        assert "小路" in page.locator("#facts").inner_text()
        assert page.locator(".reply").last.locator(".bubble").inner_text()==row["answer"]
        page.select_option("#mode","local")
        row=ask("谁盖的巴公房子？")
        assert row["sources"][0]["key"]=="S42"
        page.locator("summary").last.click()
        assert page.locator("details[open] a").last.get_attribute("href")==row["sources"][0]["url"]
        if args.live and w==390:
            page.select_option("#mode","model")
            row=ask("用一句话说说这栋楼原来干嘛用的？")
            (args.out/"browser-live.json").write_text(json.dumps(row,ensure_ascii=False,indent=2),"utf8")
            print(row["route"],row["answer"],flush=True)
            assert row["route"]=="model" and "公寓" in row["answer"]
            page.locator("summary").last.click()
        page.locator(".reply").last.scroll_into_view_if_needed()
        page.screenshot(path=args.out/f"browser-{w}.png",full_page=True)
        page.reload()
        page.wait_for_selector(".reply")
        assert page.locator(".reply").last.locator(".bubble").text_content()==row["answer"]
        page.click("#clear")
        page.wait_for_selector("#samples")
        page.select_option("#mode","local")
        assert "小路" not in ask("我叫什么")["answer"]
        page.click("#clear")
        page.wait_for_selector("#samples")
        assert not errors
        print(w,"DOM + SSE + history + clear OK")
        page.close()
    browser.close()
