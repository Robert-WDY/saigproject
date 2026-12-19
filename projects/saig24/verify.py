from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
import os,json,time,zxingcpp,io,sys
root=Path(__file__).resolve().parent
shots=root/"截图"
url=zxingcpp.read_barcode(Image.open(root/"手机扫码.png")).text
assert url=="https://projects.wuduoyi.cn/saig24/"
tmp=Path(os.environ["TEMP"])/"saig24-749653-final.json"
result={"entry":url}
with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--no-proxy-server','--disable-quic'])
    def tab():
        p=browser.new_context(**pw.devices['iPhone 13'],locale='zh-CN',timezone_id='Asia/Shanghai').new_page()
        p.on("pageerror",lambda err:print('error',str(err)))
        p.on("response",lambda r:print('http error',r.status,r.url) if r.status>=400 else None)
        p.set_default_timeout(17000)
        return p
    def load(page,link):
        for n in range(3):
            try:
                r=page.goto(link,timeout=24000)
                assert r.ok
                return
            except Exception as exc:
                if n==2:raise
    def shot(p,name):
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.screenshot(path=shots/(name+'.png'),full_page=True,scale='css')
    p=tab()
    load(p,url)
    p.wait_for_selector('#new')
    print("opened",p.title())
    p.tap('[data-act=preset2]')
    p.fill('#n','江滩落日诗歌共读会（演示）')
    p.fill('#l','12')
    p.fill('#t',p.input_value('#t')[:10]+'T16:30')
    p.locator('h1').tap()
    p.wait_for_timeout(400)
    shot(p,'01-活动工作台')
    if not tmp.exists():
        t=time.time()
        p.tap('#create')
        p.wait_for_function("!!document.querySelector('[data-act=plan]') || !document.querySelector('#create')?.disabled",timeout=120000)
        print(p.inner_text("main"))
        assert p.locator('[data-act=plan]').count()
        print('plan',time.time()-t)
        tmp.write_text(p.evaluate("localStorage.getItem(key)"),encoding="utf8")
    else:
        p.evaluate("d=>localStorage.setItem(key,d)",tmp.read_text(encoding="utf8"))
        p.reload()
        p.tap('[data-act=nav2]')
        p.wait_for_selector('[data-act=plan]')
    result["title"]=p.locator('h1').inner_text()
    assert "诗" in result["title"]
    p.wait_for_timeout(5500)
    shot(p,'02-执行清单')
    p.tap('[data-act=nav3]')
    code=p.locator('.qr')
    code.wait_for()
    link=zxingcpp.read_barcode(Image.open(io.BytesIO(code.screenshot()))).text
    assert link.startswith(url+'#join/') and len(link)==len(url)+30
    print('decoded QR',link)
    q=tab()
    ticketfile=tmp.with_suffix('.ticket')
    if ticketfile.exists():
        q.add_init_script('localStorage.setItem("jiangAn-meet24-cloud-v1-ticket-'+link.split('/')[-1]+'","'+ticketfile.read_text()+'")')
    load(q,link)
    q.wait_for_selector('#nick, .success')
    ticketfile.write_text(q.evaluate('ticket'))
    if q.locator('#nick').count():
        q.fill('#nick','小苇')
        q.check('#grant')
        q.tap('#submit')
    q.wait_for_selector('.success')
    assert '已报名' in q.inner_text('main')
    q.reload()
    q.wait_for_selector('.success')
    assert '小苇' not in q.inner_text('main')
    print('guest ok')
    p.tap('[data-act=nav4]')
    p.wait_for_selector('[data-act^=check]')
    if not p.locator('[data-act^=check]').inner_text().startswith('已签到'):p.tap('[data-act^=check]')
    p.get_by_text('已签到 · 撤销').wait_for()
    print('check-in ok')
    assert '活动提醒' not in q.inner_text('main') and not q.locator('#due').count()
    p.reload()
    p.wait_for_selector('#history')
    p.tap('[data-act=nav4]')
    p.get_by_text('已签到 · 撤销').wait_for()
    shot(p,'04-报名签到')
    shot(q,'06-来宾报名成功')
    p.tap('[data-act=nav5]')
    p.fill('#review','演练记录 · 下次准备大字版诗页，留出更多轮读时间。')
    p.tap('[data-act=review]')
    p.get_by_text('已保存到本场活动').wait_for()
    with p.expect_download() as dl:p.tap('[data-act=summary]')
    body=dl.value.path().read_text('utf8')
    assert '100.0%' in body and '小苇' not in body and '轮读' in body
    shot(p,'05-活动复盘')
    print('review ok')
    p.tap('[data-act=nav3]')
    print('waiting for art')
    p.wait_for_selector('#download',timeout=235000)
    with p.expect_download() as dl:p.tap('#download')
    dl.value.save_as(root/'诗歌共读会-样例海报.png')
    poster=Image.open(root/'诗歌共读会-样例海报.png')
    assert poster.size==(1080,1440)
    assert zxingcpp.read_barcode(poster).text==link
    shot(p,'03-海报文案')
    print('poster ok')
    result.update(guest=link,phone=p.viewport_size,poster=poster.size,checks=['QR','plan','cloud signup','check-in','reload','notes','summary','poster QR'])
    (root/'公网验收.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),'utf8')
    browser.close()
