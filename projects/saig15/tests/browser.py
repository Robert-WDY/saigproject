"""Run with Python 3, Playwright and local Chrome. No server or external URL needed."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, tempfile

root = Path(__file__).resolve().parents[1]
shots = root / 'screens'
shots.mkdir(exist_ok=True)
external, errors = [], []
with sync_playwright() as p, tempfile.TemporaryDirectory() as tmp:
    b = p.chromium.launch(channel='chrome')
    page = b.new_page(viewport=dict(width=1440,height=950), locale="zh-CN",offline=True)
    page.set_default_timeout(4000)
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('request',lambda r: external.append(r.url) if r.url.startswith('http') else None)
    page.goto((root/'index.html').as_uri())
    def shot(i):
        page.mouse.move(1,1)
        page.screenshot(path=shots/f'{i:02}.png',full_page=True)
    def close():
        page.keyboard.press('Escape')
    def body(selector):
        return page.locator(selector).inner_text()
    def fit():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert '已询问 0 位' in body('#summary')
    shot(1)
    page.locator('#picks .person').first.click()
    assert '时间' in body('#dialog') and '比下一位' in body('#dialog')
    shot(2)
    page.click('#content [data-rank]')
    assert page.locator('#content tbody tr').count()>3
    close()
    page.click('#ask')
    assert '本轮无人接单' in body('#picks') and '已询问 3 位' in body('#summary')
    shot(3)
    page.click('#ask')
    assert '已接单' in body('#picks') and '已询问 6 位' in body('#summary')
    page.click('[data-history]')
    assert page.locator('#dialog .person').count()==6
    shot(4)
    close()
    page.click('#ten')
    page.click('#preview')
    page.click('#go')
    assert '模拟达标' in body('#multi') and '1.30' in body('#multi')
    shot(5)
    with page.expect_download() as download:
        page.click('#export')
    fn=Path(tmp)/'batch.json'
    download.value.save_as(fn)
    data=json.loads(fn.read_text(encoding='utf-8'))
    assert data['pass'] and data['stats']['hits']==10 and data['stats']['count']==39
    for i,r in enumerate(data['requests']):
        page.click(f'[data-case="{i}"]')
        sent=[v['agent'] for g in r['rounds'] for v in g]
        assert all(len(g)<=3 for g in r['rounds'])
        assert len(set(sent))==len(sent)==page.locator('#content .person').count()
        assert r['winner'] in body('#dialog')
        close()
    page.click('#new')
    page.click('#clear')
    page.click('#preview')
    assert '恰好 10' in body('#error')
    lines=['09:12 东门帮忙拿书 25分钟','18:10 体育场打球 50分钟','上午8点半 宿舍区借伞 半小时','12:00 食堂带饭 10分钟',
           '在南门等同伴','10:50 教室帮搬椅子','晚上7点图书馆一起复习英语','15:40 去驿站拿包裹 15分钟','13:20 教学楼答疑','16:28 南门拍照']
    page.fill('#lines','\n'.join(lines))
    page.click('#preview')
    page.fill('[aria-label="时长5"]','95')
    page.click('#go')
    assert '第 5 条' in body('#error')
    page.fill('[aria-label="时长5"]','35')
    page.select_option('[aria-label="类型5"]','5')
    page.click('#go')
    print('Additional live-input test',body('.metrics'))
    page.click('[data-case="4"]')
    assert '35 分钟' in body('#content') and '活动搭伴' in body('#content')
    close()
    page.click('#one')
    page.fill('#text','')
    assert page.is_disabled('#ask')
    page.fill('#text','下午3点半 到东门借把伞，约半小时')
    assert page.input_value('#start')=='15:30' and page.input_value('#loc')=='2'
    page.click('#auto')
    assert '已接单' in body('#picks')
    page.select_option('#loc','3')
    assert '已询问 0 位' in body('#summary')
    page.click('#rules')
    assert '35 分' in body('#dialog')
    close()
    page.reload()
    for w,h in [(1366,768),(1024,768),(860,880),(390,844),(320,640)]:
        page.set_viewport_size(dict(width=w,height=h))
        fit()
        if w==390:
            page.screenshot(path=Path(tempfile.gettempdir())/'saig15mobile.png',full_page=True)
        page.click('#auto')
        fit()
        page.click('#ten')
        page.click('#preview')
        fit()
        page.click('#go')
        fit()
        page.click('[data-case="0"]')
        close()
        page.reload()
    assert not errors and not external,(errors,external)
    print('Chrome passed, 5 captures. No HTTP requests or page errors.')
    b.close()
