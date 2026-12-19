from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile, json,sys
d=Path(__file__).resolve().parents[1]
out=Path(tempfile.gettempdir())/'s26-proof'
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch()
 pg=b.new_page(offline=True,viewport={'width':1440,'height':900},locale='zh-CN')
 pg.set_default_timeout(5000)
 errors=[]
 pg.on('pageerror',lambda err:errors.append(str(err)))
 pg.goto((d/'一页说明.html').as_uri())
 pg.evaluate('''()=>{document.querySelector('nav').textContent="解压后打开「五分钟演示.html」，点击开始演示。每步 15 秒，可暂停或跳步。";document.querySelectorAll("a").forEach(a=>{a.removeAttribute("href");a.textContent=a.textContent.replace("↗","")})}''')
 pg.pdf(path=d/'一页说明.pdf',print_background=True,prefer_css_page_size=True)
 pg.goto((d/'五分钟演示.html').as_uri())
 pg.locator('#play').wait_for()
 pg.locator('#play').click()
 pg.wait_for_timeout(450)
 pg.locator('#play').click()
 assert pg.inner_text('#play')=='继续'
 for i in range(20):
  if i:pg.locator('#next').click()
  assert pg.inner_text('#headline').startswith(str(i+1)+' / 20')
  assert pg.locator('.target').count()==1
  if i in [3,4,7,8,9,13,15,16,18]:assert ['6165.00','5823.00','Z5','Z5','效果示意','6063.00','D12','效果示意','5835.00'][[3,4,7,8,9,13,15,16,18].index(i)] in pg.inner_text('#panel')
  if i in [5,7,16]:pg.screenshot(path=out/f't{i}.png')
 pg.locator('#prev').click()
 assert '19 / 20' in pg.inner_text('#headline')
 assert not errors,errors
 pg.goto((d/'index.html').as_uri())
 pg.get_by_role('button',name='＋ 新场地').click()
 pg.fill('#title','场地核验')
 pg.fill('#prompt','发布会48人，16×12米，预算6000元')
 pg.click('#parse')
 pg.set_input_files('#base',d/'成品'/'江城创意发布日-净区底图.png')
 pg.locator('#base[data-ready=yes]').wait_for(state='attached')
 pg.click('#brief .primary')
 assert '5823.00' in pg.inner_text('#panel') and pg.locator('svg image').count()==1
 assert not errors,errors
 print('20 步演示、按钮暂停与前后切换、新建场地、重传净区图通过')
 b.close()

