from pathlib import Path
import io,json,zipfile,hashlib,time,sys,csv
from playwright.sync_api import sync_playwright
out=Path('../筛选演示20张')
site='https://projects.wuduoyi.cn/saig/25/'
mode='豆包' if '--ark' in sys.argv else '像素'
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
 p.set_default_timeout(45000)
 errors=[]
 p.on('dialog',lambda d:d.accept())
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(site)
 p.wait_for_selector('#ark:checked')
 if mode=='像素':p.uncheck('#ark')
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.screenshot(path=out/(mode+'-入口.png'))
 if mode=='像素':
  with p.expect_download() as dl:p.click('[href="selected25.zip"]')
  raw=dl.value.path().read_bytes()
  assert raw==(out/'selected25.zip').read_bytes()
  p.set_input_files('#files',sorted((out/'批量上传').glob('*.jpg')))
 else:
  p.click('#selectedTrial')
 p.wait_for_function('items.length===20')
 started=time.time()
 for i in range(20):
  p.wait_for_function('items.filter(x=>x.done).length>='+str(i+1),timeout=145000)
  print(p.inner_text('#selectedScore'),flush=True)
 p.wait_for_selector('#export:enabled')
 data=p.evaluate('items.map(r=>[r.name,r.hash,r.expected,r.assessment?.verdict,r.assessment?.pixel?.verdict,r.assessment?.pixel?.review?.verdict||r.assessment?.review?.verdict,r.err,r.elapsed])')
 assert all(x[1]==hashlib.sha256((out/'批量上传'/x[0]).read_bytes()).hexdigest() for x in data)
 with (out/(mode+'-线上实测.csv')).open('w',encoding='utf-8-sig',newline='') as f:
  w=csv.writer(f);w.writerow(['文件','指纹','来源真值','当前判断','像素对照','双尺度','错误','毫秒']);w.writerows(data)
 p.locator('#selectedPanel').scroll_into_view_if_needed()
 p.screenshot(path=out/(mode+'-线上实测.png'))
 print(time.time()-started,errors)
 assert not errors and p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 b.close()
