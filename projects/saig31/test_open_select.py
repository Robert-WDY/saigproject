from playwright.sync_api import sync_playwright
import json,time
from pathlib import Path
root=Path(__file__).resolve().parent
with sync_playwright() as w:
 b=w.chromium.launch()
 p=b.new_page(viewport=dict(width=390,height=820))
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto('https://projects.wuduoyi.cn/saig31/?mode=select')
 def act(s):p.locator('[data-act="'+s+'"]').first.click()
 for i in [0,0,1,1,0,1]:act('opt-'+str(i))
 act('anonymous')
 p.fill('#fund','2500')
 started=time.monotonic()
 with p.expect_response('**/api/research',timeout=78000) as e:act('generate')
 if not e.value.ok:print(e.value.text());raise ValueError()
 p.wait_for_selector('#openReport',timeout=8000)
 entry=p.evaluate('current')
 a=entry['body']['r']['agent']
 assert a['review'] and a['fact'].startswith('Q')
 assert entry['body']['fund']['value']==2500 and len(a['plans'])==3
 assert not errors,errors
 print('select',round(time.monotonic()-started,1),a['problem'],a['review'])
 act('askReport')
 assert p.locator('.conversationLog #openReport').count() and p.locator('#talk').count()
 (root/'验收/开放选择.json').write_text(json.dumps(entry,ensure_ascii=False,indent=2))
 b.close()