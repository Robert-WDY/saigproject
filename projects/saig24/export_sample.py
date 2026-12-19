"""Export via the public UI and verify a returning participant."""
from pathlib import Path
import os,json,datetime
from playwright.sync_api import sync_playwright
from PIL import Image
import zxingcpp
root=Path(__file__).parent
web=json.loads((root/'公网验收.json').read_text('utf8'))
tmp=Path(os.environ['TEMP'])/'saig24-749653-final.json'
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--disable-quic','--no-proxy-server'])
    p=b.new_context(**pw.devices['iPhone 13'],timezone_id='Asia/Shanghai',locale='zh-CN').new_page()
    p.add_init_script("localStorage.setItem('jiangAn-meet24-cloud-v1',"+json.dumps(tmp.read_text('utf8'))+")")
    p.goto(web['entry'])
    p.wait_for_function("!!a")
    p.tap('[data-act=nav2]')
    def download(selector,name):
        with p.expect_download() as dl:p.tap(selector)
        dl.value.save_as(root/name)
    download('[data-act=plan]','样例策划案.txt')
    p.tap('[data-act=nav3]')
    download('[data-act=text]','样例邀请文案.txt')
    p.wait_for_selector('#download')
    download('#download','诗歌共读会-样例海报.png')
    assert zxingcpp.read_barcode(Image.open(root/'诗歌共读会-样例海报.png')).text==web['guest']
    p.screenshot(path=root/'截图/03-海报文案.png',full_page=True,scale='css')
    p.tap('[data-act=nav5]')
    assert '轮读' in p.input_value('#review')
    download('[data-act=summary]','样例活动小结.txt')
    print('final poster decoded, exports ok')
    q=b.new_context(**pw.devices['iPhone 13'],timezone_id='Asia/Shanghai').new_page()
    q.add_init_script('localStorage.setItem("jiangAn-meet24-cloud-v1-ticket-'+web['guest'].split('/')[-1]+'","'+tmp.with_suffix('.ticket').read_text()+'")')
    q.goto(web['guest'])
    q.wait_for_selector('.success')
    assert not q.locator('[data-act=calendar],#due').count()
    b.close()
