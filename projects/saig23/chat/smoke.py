"""Live test; calls the configured competition model via the public URL."""
from playwright.sync_api import sync_playwright
import json,os
from pathlib import Path
os.chdir(Path(__file__).parent)
url='https://projects.wuduoyi.cn/jiang-an/'
results=[]
def ask(page,q):
    if not page.is_visible('#q'):page.click('#keyboard')
    page.fill('#q',q)
    with page.expect_response('**/api/chat',timeout=55000) as wait:
        page.click('#send')
    r=wait.value
    assert r.ok,(r.status,q)
    data=r.json()
    page.wait_for_selector('.pending',state='detached')
    ans=[(item['text'],[ref['key'] for ref in item['refs']]) for item in data['parts']]
    results.append([q,ans,data['model']])
    print(q,ans,flush=True)
    assert page.locator('.exchange').last.locator('.reply').count()==1
    return data['session'],str(ans)
with sync_playwright() as pw:
 b=pw.chromium.launch()
 errors=[]
 p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
 p.on('pageerror',lambda e:errors.append(str(e)))
 assert p.goto(url,timeout=55000).ok
 assert p.locator('.entry').count()==10
 p.screenshot(path='手机首页.png')
 p.click('#share')
 assert p.locator('#qr img').evaluate('(i)=>i.naturalWidth')>200
 p.click('#qr .close')
 p.click('#browse')
 p.locator('.play').first.click()
 p.wait_for_function('document.querySelector("audio").currentTime>0')
 sid,ans=ask(p,'这栋房子谁建的呀？')
 assert '巴诺夫' in ans and 'S42' in ans
 p.locator('.cite').first.click()
 assert p.locator('#detail a').get_attribute('href').startswith('https://www.wuhan.gov.cn/')
 p.screenshot(path='核对出处.png')
 p.click('#info .close')
 sid2,ans=ask(p,'那大小巴公怎么分？')
 assert sid==sid2 and '黎黄陂路' in ans
 p.screenshot(path='多轮追问.png')
 p.reload()
 assert p.locator('.exchange').count()==2
 sid3,ans=ask(p,'用一句英文给小孩讲刚才大小的区别')
 assert sid==sid3 and 'D42' in ans
 d=b.new_page(viewport={'width':1360,'height':870})
 d.on('pageerror',lambda e:errors.append(str(e)))
 d.goto('https://projects.wuduoyi.cn/saig/23/')
 d.wait_for_url(url)
 d.screenshot(path='电脑扫码.png')
 sid4,ans=ask(d,'这栋楼是哪年修的？')
 assert sid4!=sid and '巴公房子' not in ans
 ask(d,'就是那个有洪水线的厂子啊')
 assert '平和' in d.locator('.exchange').last.inner_text()
 for w in [320,390,768,1360]:
    d.set_viewport_size(dict(width=w,height=800))
    assert d.evaluate('document.documentElement.scrollWidth<=innerWidth')
 d.on('dialog',lambda dialog:dialog.accept())
 d.click('#new')
 assert d.locator('.exchange').count()==0
 assert not errors,errors
 b.close()
Path('对话实测.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),'utf8')
print('OK')
