from playwright.sync_api import sync_playwright
from pathlib import Path
from datetime import datetime
import tempfile
wd=Path(__file__).resolve().parent
with sync_playwright() as p, tempfile.TemporaryDirectory() as d:
 b=p.chromium.launch()
 pg=b.new_page(viewport={'width':390,'height':844},offline=True)
 pg.on('dialog',lambda dialog:dialog.accept())
 pg.clock.install(time=datetime(2026,12,18,10,0,0).astimezone())
 pg.goto((wd/'index.html').as_uri())
 def click(x):pg.get_by_role('button',name=x,exact=True).click()
 def body():return pg.locator('body').inner_text()
 def get(x,n):
  with pg.expect_download() as dl:click(x)
  dl.value.save_as(Path(d)/n)
  return (Path(d)/n).read_bytes()
 pg.fill('#n','江岸汉剧讲座')
 pg.fill('#t','2026-12-18T10:31')
 click('生成新活动')
 assert '主讲人' in body() and '采集街角' not in body()
 click('海报文案')
 assert '带一个问题' in body()
 assert get('下载海报','p.png')[16:24]==bytes.fromhex('00000438000005a0')
 click('报名签到')
 pg.fill('#nick','访客825');pg.check('#grant');click('报名')
 assert '访客825' in body() and '小陶' not in body()
 cal=get('保存日程与提醒','s.ics').decode()
 assert '访客825' not in cal and 'TRIGGER:-PT30M' in cal and '江岸汉剧讲座' in cal
 click('10 秒提醒演练')
 pg.clock.fast_forward(11000)
 assert '演练 · 请到' in body()
 pg.reload()
 click('报名签到')
 assert '访客825' in body()
 pg.clock.fast_forward(51000)
 assert '活动即将开始' in body()
 click('签到');click('活动复盘')
 report=get('下载小结','r.txt').decode()
 assert '100.0%' in report and '访客825' not in report
 click('清空名单');pg.reload();click('报名签到')
 assert '访客825' not in body() and '活动即将开始' not in body()
 b.close()
 print('PASS 讲座、PNG、报名、日历、演练、刷新、正式提醒、签到、复盘、清空')
