from pathlib import Path
from playwright.sync_api import sync_playwright
d=Path(__file__).resolve().parent
out=d/'output'/'pdf'
out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as engine:
 browser=engine.chromium.launch()
 tab=browser.new_page(offline=True)
 for file in d.glob('*-提案.html'):
  tab.goto(file.as_uri())
  tab.evaluate("async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()))}")
  footer='<div style="width:100%;margin:0 13mm;font:9px Arial;color:#446562;display:flex;justify-content:space-between"><span>STUDIO 26　 /　 '+file.stem.split('-')[0]+'</span><span><span class="pageNumber"></span>　 /　 <span class="totalPages"></span></span></div>'
  tab.pdf(path=out/(file.stem+'.pdf'),print_background=True,prefer_css_page_size=True,display_header_footer=True,header_template='<span></span>',footer_template=footer)
 browser.close()
