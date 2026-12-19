from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 b=p.chromium.launch()
 t=b.new_page()
 t.goto((root/'tests/guide.html').as_uri())
 t.pdf(path=root/'第19题-一页说明.pdf',format='A4',prefer_css_page_size=True,print_background=True)
 b.close()
