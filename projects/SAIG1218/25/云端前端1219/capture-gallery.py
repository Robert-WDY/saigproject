from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch()
 for mobile in [True,False]:
  p=b.new_page(viewport={'width':390,'height':844} if mobile else {'width':1366,'height':850},is_mobile=mobile,has_touch=mobile)
  posts=[]
  p.on('request',lambda r:posts.append(r.url) if r.method=='POST' else None)
  p.goto('https://projects.wuduoyi.cn/saig25/')
  p.wait_for_selector('.sample')
  for i in range(2):p.locator('.sample').nth(i).click()
  p.reload()
  p.wait_for_selector('#startCheck')
  p.locator('#library').evaluate("el=>el.scrollIntoView({block:'start'})")
  p.locator('.sample img').evaluate_all("imgs=>Promise.all(imgs.map(img=>{img.loading='eager';return img.decode()}))")
  p.screenshot(path=Path('样图库验收')/('06-手机待检.png' if mobile else '02-选图.png'))
  assert not posts and p.evaluate('drafts.length===2')
  p.close()
 b.close()
