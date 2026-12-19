from pathlib import Path
import json,sys,io
import pymupdf,qrcode
from playwright.sync_api import sync_playwright
from PIL import Image
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'state/saig30-qa'))
import zxingcpp
base='https://projects.wuduoyi.cn/saig30/'
record=json.loads((here/'result.json').read_text('utf8'))
def load(page,url,selector):
    for i in range(4):
        try:
            page.goto(url,timeout=19000)
            page.wait_for_selector(selector,timeout=12000)
            return
        except Exception:
            if i==3:raise
with sync_playwright() as p:
    browser=p.chromium.launch(args=['--no-proxy-server','--disable-quic'])
    page=browser.new_page(viewport={'width':1366,'height':900})
    load(page,base+'guide.html','#start')
    pdf=page.pdf(prefer_css_page_size=True,print_background=True)
    doc=pymupdf.open(stream=pdf,filetype='pdf')
    assert len(doc)==1 and '管理凭证' in doc[0].get_text() and '29' in doc[0].get_text()
    doc[0].get_pixmap().save(here/'screens/guide.png')
    (here/'五分钟演示指南.pdf').write_bytes(pdf)
    load(page,base,'.tile')
    assert page.locator('.tile').count()==5
    load(page,record['url'],'#share')
    assert '¥13' in page.locator('.goods').inner_text()
    assert page.locator('.me').count()==0
    for title,target in [('开店入口',base),('巷口印记',record['url'])]:
        f=here/(title+'二维码.png')
        qrcode.make(target,box_size=16).save(f)
        assert zxingcpp.read_barcode(Image.open(f)).text==target
    print('print, saved shop, 5 samples and two QR codes verified',flush=True)
    for q in ['我想送给妹妹，手头就二十块，江景那张多少钱？','那最多能买几张','我刚才说送给谁的？','有现货吗？']:
        page.locator('#send input').fill(q)
        with page.expect_response('**/api/chat',timeout=45000) as info:page.locator('#send button').click()
        res=info.value.json()
        print(q,res,flush=True)
    load(page,base+'?s=coffee','#share')
    assert page.locator('.me').count()==0
    print('separate shop context verified',flush=True)
