"""Build just the public site. Usage: python saig34/build_web.py [--publish]"""
from pathlib import Path
import shutil
import hashlib
import sys
import subprocess
import qrcode

base=Path(__file__).resolve().parent
home='https://projects.wuduoyi.cn/yixi34/'
out=base/'www'
out.mkdir(exist_ok=True)
def source(name):
    return (base/name).read_text(encoding='utf8')

qr=qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_Q,box_size=10,border=4)
qr.add_data(home)
qr.make(fit=True)
qr.make_image(fill_color='#103c30',back_color='white').save(base/'手机扫码.png')
shutil.copyfile(base/'手机扫码.png',out/'qr.png')
for name in ['style.css','engine.js','manage.js','views.js','cafe.svg']:
    shutil.copyfile(base/name,out/name)
html=source('index.html')
html=html.replace('<button id="help">操作帮助</button>',f'''<div class="row"><button id="share">手机扫码</button><button id="help">操作帮助</button></div>
<dialog id="qrModal" aria-labelledby="qrTitle"><form method="dialog">
<h2 id="qrTitle">扫码打开一席咖啡</h2>
<img src="qr.png" alt="一席咖啡网页版入口二维码" style="display:block;width:min(100%,320px);margin:auto">
<a href="{home}" style="overflow-wrap:anywhere;color:#105e48">{home}</a>
<p>扫码打开工作台。员工、排班和计时记录仅保存在当前浏览器，不会随二维码分享。</p>
<button class="primary">关闭</button></form></dialog>''')
html=html[:html.index('按语音操作，每次')]+'''点击语音操作后每次说一条指令。浏览器识别可能联网，使用前会询问。若内置浏览器不支持麦克风，可在系统浏览器打开。'''+html[html.index('</p>',html.index('按语音操作，每次')):]
for asset in ['engine.js','app.js','manage.js','views.js','style.css']:
    digest=hashlib.sha256((base/asset).read_bytes()).hexdigest()[:12]
    html=html.replace('"'+asset+'"','"'+asset+'?v='+digest+'"')
(out/'index.html').write_text(html,encoding='utf8')
js=source('app.js')
js=js[:js.index("  if(location.hostname")]+"""  return browserVoice()
}
$('share').onclick=()=>$('qrModal').showModal()
"""+js[js.index("document.querySelector('nav').innerHTML"):]
js=js.replace("!$('guide').open","!$('guide').open&&!$('qrModal').open")
js=js.replace("可用 start.cmd 打开 Windows 本机版。","请改用系统浏览器或点击页面按钮。").replace("或用 start.cmd 启动本机版。","或用系统浏览器打开。")
(out/'app.js').write_text(js,encoding='utf8')
assert {p.name for p in out.iterdir()}=={'app.js','index.html','style.css','engine.js','manage.js','views.js','cafe.svg','qr.png'}
if '--publish' in sys.argv:
    subprocess.run([sys.executable,str(base.parent/'deploy/public-projects/publish.py'),'yixi34',str(out),
                    '一席咖啡 · 机器人咖啡厅远程排班',
                    '按个人可用时段自动排班，通过全员周表和每日时间轴核对班次、冲突和空缺。使用虚构员工资料，记录保存在当前浏览器。'],check=True)

