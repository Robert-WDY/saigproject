from pathlib import Path
from playwright.sync_api import sync_playwright
import tempfile,json,time
root=Path(__file__).parent.resolve()
with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
 b=pw.chromium.launch()
 for n in ('13','16','24','31','33'):
  d=root/n
  ctx=b.new_context(accept_downloads=True)
  p=ctx.new_page();p.set_default_timeout(4000);p.goto((d/'index.html').as_uri())
  def click(s):p.get_by_text(s,exact=True).first.click()
  def dl(s,file):
   with p.expect_download() as result:click(s)
   dest=Path(tmp)/file;result.value.save_as(dest);return dest
  if n=='13':
   q=ctx.new_page();q.goto((d/'index.html').as_uri())
   p.locator('#fee').fill('50');q.locator('#fee').fill('10')
   p.locator('button.primary').click();p.wait_for_selector('text=已冻结')
   q.locator('button.primary').click();q.wait_for_selector('text=已冻结')
   q.reload();assert q.evaluate('held()')==6000 and q.evaluate('db.logs.length')==2
   msg='同源双标签交替发单50+10，刷新后仍冻结60元、两条流水'
  if n=='16':
   click('分享卡');out=dl('下载图片','card.png')
   assert out.read_bytes().startswith(b'\x89PNG') and out.stat().st_size>15000
   msg='分享页下载 PNG 成功，字节 '+str(out.stat().st_size)
  if n=='24':
   click('报名签到');p.locator('#nick').fill('嘉宾99');p.locator('#grant').check();click('报名');p.reload();click('报名签到');assert '嘉宾99' in p.locator('#screen').inner_text()
   click('海报文案');assert dl('下载海报','poster.png').read_bytes().startswith(b'\x89PNG')
   msg='授权后页面刷新保留报名，海报下载确认为 PNG'
  if n=='31':
   click('三家样例')
   for i in range(3):
    with p.expect_download() as result:p.get_by_text('下载',exact=True).nth(i).click()
    dest=d/f'样例报告{i+1}.txt';result.value.save_as(dest)
    s=dest.read_text('utf8');assert '整体' in s and '试点' in s or '抽检' in s
   msg='从页面实际下载3份独立样例报告。'
  if n=='33':
   start=time.monotonic()
   for s in ['正走在江滩','看江风','保持快乐']:
    p.locator('#response').fill(s);click('下一步')
   click('选一张画');click('选这张')
   pwd='test-only-pass-331'
   for id in ('pw','pw2'):p.locator('#'+id).fill(pwd)
   p.locator('#consent').check();out=dl('确认并下载信件','open.html')
   assert '保持快乐' not in out.read_text('utf8')
   p.goto(out.as_uri());p.locator('#pwd').fill('wrong');click('打开信件');p.wait_for_selector('text=口令不正确')
   p.locator('#pwd').fill(pwd);click('打开信件');p.wait_for_selector('text=保持快乐')
   msg='浏览器自动化三问、确认下载、密文无原文、离线开信、错误口令拒绝、正确口令恢复。耗时 %.1f 秒，未测真实写卡。'%(time.monotonic()-start)
  print(n,msg)
  (d/'补测.json').write_text(json.dumps({'浏览器实测':msg},ensure_ascii=False),encoding='utf8')
  ctx.close()
 b.close()
