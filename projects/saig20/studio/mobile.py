from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(**pw.devices['iPhone 13'],locale="zh-CN")
 p.goto('https://m.amap.com/detail/index/poiid=B001B0BBCP',wait_until='domcontentloaded',timeout=45000)
 try:p.get_by_text("陶仙居",exact=True).first.wait_for(timeout=13500)
 except Exception:pass
 print(p.url,p.locator('body').inner_text()[:1200])
 print(p.evaluate("[...document.images].filter(e=>e.width>50).map(e=>[e.alt,e.src.slice(0,130)]).slice(0,18)"))
 p.screenshot(path='../.build/mobile-map.png')


