"""Offline acceptance using a separate three-line fixture and five manual UI edits."""
from pathlib import Path
import pymupdf as fitz
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
    browser=p.chromium.launch()
    page=browser.new_page(offline=True, viewport={'width':1440,'height':1000})
    page.set_default_timeout(4000)
    external,errors=[],[]
    page.on('request',lambda r: external.append(r.url) if not r.url.startswith(('file:','blob:')) else None)
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    page.goto((root/'一页说明.html').as_uri())
    for href in page.locator('a').evaluate_all('els=>els.map(e=>e.getAttribute("href"))'):
        assert (root/href).is_file(),href
    pdf=page.pdf(prefer_css_page_size=True,print_background=True)
    with fitz.open(stream=pdf,filetype='pdf') as doc:
        assert len(doc)==1
        assert abs(doc[0].rect.width-595)<2 and abs(doc[0].rect.height-842)<2
        assert '历史报价不得外传' in doc[0].get_text()
    print('PASS A4 one page, privacy notice and local links')
    page.locator('header a').click()
    page.set_input_files('#file',next((root/'samples').glob('07*.json')))
    page.locator('h1',has_text='冬日展台').wait_for()
    assert not page.locator('.issue').count()
    assert all(s in page.locator('.summary').inner_text() for s in ['303.36','20.38','282.98','叁佰零叁元叁角陆分'])
    def click(v):
        page.locator(f'[data-action="{v}"]').last.click()
    def change(v,field,value):
        click('edit-'+v)
        page.fill(f'#editor [name="{field}"]',value)
        page.locator('#editor button.primary').click()
    change('lines-1','times','2')
    change('lines-2','rate','9')
    change('bill-0','tax','20.39')
    change('bill-0','words','叁佰零叁元叁角伍分')
    click('edit-lines-0')
    click('delete')
    for code,terms in [('times',['南厅','彩带','2 → 1']),('rate',['前台','台卡','9 → 0']),('tax',['20.39']),('words',['叁佰零叁元叁角陆分']),('missing',['北厅','展板','12 ㎡'])]:
        msg=page.locator(f'.issue[data-code="{code}"]').inner_text()
        assert all(term in msg for term in terms),msg
    print('PASS UI five direct edits 5/5',page.locator('.issue').evaluate_all('els=>els.map(e=>e.dataset.code)'))
    for code in ['missing','times','rate','tax','words']:
        page.locator(f'.issue[data-code="{code}"] [data-action^=fix]').click()
    assert not page.locator('.issue').count()
    assert '303.36' in page.locator('.total').inner_text()
    bad=next((root/'samples').glob('02*.csv')).read_text(encoding='utf8').replace('"24.5"','"24".5')
    page.set_input_files('#file',{'name':'bad.csv','mimeType':'text/csv','buffer':bad.encode()})
    page.locator('dialog[open]').wait_for()
    assert '导入失败' in page.locator('#modal').inner_text()
    assert '303.36' in page.locator('.total').inner_text()
    assert '冬日展台' in page.locator('h1').inner_text()
    assert not external and not errors,(external,errors)
    print('PASS five repairs, bad CSV retention, zero external requests and page errors')
    browser.close()

