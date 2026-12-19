import os, socket, sys, time, threading, subprocess
from pathlib import Path
import uvicorn
from playwright.sync_api import sync_playwright
import pymupdf as pdf
os.environ['SAIG_ENABLE_MODEL']='0'
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0))
    os.environ['TEST_BASE']='http://127.0.0.1:'+str(sock.getsockname()[1])
    srv=uvicorn.Server(uvicorn.Config('app:app',access_log=False,log_level='error'))
    thread=threading.Thread(target=srv.run,kwargs={'sockets':[sock]},daemon=True)
    thread.start()
    try:
        for _ in range(60):
            if srv.started:break
            time.sleep(.1)
        assert srv.started
        subprocess.run([sys.executable,'browser_check.py'],check=True)
    finally:
        srv.should_exit=True
        thread.join(timeout=5)
with sync_playwright() as p:
    browser=p.chromium.launch()
    page=browser.new_page(offline=True)
    page.goto(Path('delivery/说明.html').resolve().as_uri())
    content=page.pdf(path='delivery/一页说明.pdf',prefer_css_page_size=True,print_background=True)
    doc=pdf.open(stream=content,filetype='pdf')
    print('A4 pages',len(doc),doc[0].rect)
    assert len(doc)==1 and abs(doc[0].rect.height-842)<2
    browser.close()
