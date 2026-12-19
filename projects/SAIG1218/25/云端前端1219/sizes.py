import sys,io,os,hashlib
from pathlib import Path
from PIL import Image
sys.path.insert(0,str(Path(os.environ['TEMP'])/'mojian25-model-lab/qrlibs'))
import zxingcpp
from playwright.sync_api import sync_playwright
url='https://projects.wuduoyi.cn/saig25/'
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page()
 p.goto(url)
 for f in Path('web').iterdir():
  assert p.request.get(url+f.name).body()==f.read_bytes(),f
 for w in [320,360,414,600,768,900,1024,1280,1440,1920]:
  p.set_viewport_size({'width':w,'height':800})
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
 p.click('#share')
 qr=p.locator('#qrDialog img').screenshot()
 assert zxingcpp.read_barcode(Image.open(io.BytesIO(qr))).text==url
 print('5 assets, 10 widths and QR pass')
 b.close()

