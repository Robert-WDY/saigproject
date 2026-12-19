"""Run against the local server. --live consumes the competition API quota."""
import json,sys,struct,time
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
url='http://127.0.0.1:8716/'
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page(viewport={'width':1440,'height':950},accept_downloads=True)
    errors=[]
    p.on('pageerror',lambda exc:errors.append(str(exc)))
    p.set_default_timeout(6000)
    def snap(s):
        p.mouse.move(2,2)
        p.wait_for_timeout(190)
        p.screenshot(path=root/'screens'/s,full_page=True)
    p.goto(url)
    p.locator('#look').wait_for()
    assert p.locator('.entry').count()==3
    assert not p.evaluate('document.documentElement.scrollWidth>innerWidth')
    snap('01-日记本.png')
    p.click('#settings')
    p.fill('#memory','喜欢靠窗的座位')
    p.click('[data-value="spark"]')
    snap('02-性格与偏好.png')
    p.click('#save')
    p.reload()
    p.click('#create')
    assert p.input_value('#mine')=='spark'
    assert '喜欢靠窗' in p.inner_text('#form')
    p.fill('#topic','请和朋友商量周日下午三点一起去图书馆自习，可以选二楼或三楼，楼层听朋友的。')
    p.fill('#other','周日下午三点没问题，二楼在检修，约在三楼。')
    p.select_option('#peer','cool')
    snap('03-双方委托.png')
    if '--live' in sys.argv:
        now=time.monotonic()
        p.click('#form button')
        p.wait_for_selector('.entry:nth-child(4), #phase.err',state='attached',timeout=300000)
        if p.locator('#phase.err').count():raise RuntimeError(p.inner_text('#phase'))
        live=json.loads(p.evaluate("localStorage.getItem('tt16.diaries')"))[0]
        print(json.dumps(live,ensure_ascii=False),round(time.monotonic()-now,1),'s')
        (root/'tests'/'live.json').write_text(json.dumps(live,ensure_ascii=False,indent=2),'utf8')
        assert '窗' in str(live['turns']) and '三楼' in str(live['turns'])
        p.reload()
        p.click('#continue')
        assert '三楼' in p.inner_text('#prior')
        p.click('#close')
        p.locator('.entry').nth(1).click()
    else:
        p.click('#close')
    p.locator('.para button').last.click()
    assert p.locator('.msg').count()==4 and p.locator('.msg.focus').count()==2
    snap('04-逐段核对原话.png')
    p.click('#back')
    for i in range(3):
        p.locator('.entry').nth(i+int('--live' in sys.argv)).click()
        p.click('#share')
        p.wait_for_selector('#preview')
        p.locator('#preview').evaluate('img=>img.decode()')
        if not i:snap('05-分享预览.png')
        with p.expect_download() as dl:p.click('#download')
        out=root/'samples'/('0%d-%s.png'%(i+1,['东湖骑行','热干面','图书馆'][i]))
        dl.value.save_as(out)
        width,height=struct.unpack('>II',out.read_bytes()[16:24])
        assert width==1080 and height>1100
        print(out.name,width,height)
        p.click('#close')
    for w in [320,390,768,900,1280]:
        p.set_viewport_size({'width':w,'height':820})
        p.reload()
        p.locator('#look').wait_for()
        assert not p.evaluate('document.documentElement.scrollWidth>innerWidth'),w
        for button in ['#settings','#look','#create','#continue','#share']:
            p.click(button)
            p.wait_for_selector('dialog[open]')
            assert p.evaluate('document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth+2'),(w,button)
            p.click('#close')
    assert not errors,errors
    print('Browser checks passed')
    b.close()

