from pathlib import Path
import base64
import qrcode

base=Path(__file__).resolve().parent
src=base/'src'
url='https://projects.wuduoyi.cn/saig33/'
qr=qrcode.QRCode(box_size=13,border=4,error_correction=qrcode.constants.ERROR_CORRECT_Q)
qr.add_data(url)
qr.make_image().save(base/'手机扫码.png')
page=(src/'shell.html').read_text(encoding='utf8')
for key,name in [('STYLE','style.css'),('EXTRA','extra.css'),('PAINT','paint.js'),('APP','app.js'),('POSTCARD','postcard.js'),('LETTER','letter.js'),('LETTERSTYLE','letter.css'),('QRCODE','qr.js'),('STUDIO','studio.js'),('GALLERY','gallery.js'),('CHAT','chat.js'),('FAST','fast.js'),('MODELEXAMPLE','model-example.js'),('EXAMPLE','example.js'),('CARD','card.js'),('NFCTEST','nfc-test.js'),('NAVIGATION','navigation.js')]:
    page=page.replace('/*'+key+'*/',(src/name).read_text(encoding='utf8'))
page=page.replace('%%QR%%',base64.b64encode((base/'手机扫码.png').read_bytes()).decode()).replace('%%URL%%',url)
(base/'index.html').write_bytes(page.encode('utf8'))
