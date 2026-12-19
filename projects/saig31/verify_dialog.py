"""Browser acceptance against the live Agent with synthetic business statements."""
from pathlib import Path
import json
import pymupdf
from playwright.sync_api import sync_playwright
base='https://projects.wuduoyi.cn/saig31/?mode=chat'
root=Path(__file__).resolve().parent
out=root/'交付'
def act(name):page.locator('[data-act="'+name+'"]').first.click()
results=[]
def send(q):
    page.fill('#talk textarea',q)
    with page.expect_response('**/api/dialog',timeout=25000) as ev:page.click('#talk button')
    obj=ev.value.json()
    assert ev.value.ok,(obj,ev.value.status)
    page.wait_for_function('v=>turns.length===v',arg=obj['turn'])
    result=[q,obj,page.evaluate('draft.slice(0,6)')]
    results.append(result)
    print(result,flush=True)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    return obj,result[-1]
with sync_playwright() as pl:
    browser=pl.chromium.launch()
    page=browser.new_page(viewport={'width':1440,'height':1050})
    page.set_default_timeout(15000)
    page.set_default_navigation_timeout(55000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(base,wait_until='load')
    row,vals=send('我们开餐馆，顾客总问包间能坐几人')
    assert vals[:2]==[3,0] and row['asked'] not in (0,1)
    row,vals=send('为什么要问这个？')
    assert not row['updates']
    row,vals=send('一天差不多八十个咨询，都是Excel表格，先不接系统，敏感数据不能上云')
    assert vals==[3,0,1,1,0,0] and row['asked'] is None
    assert page.evaluate('sources[1].turn')==1
    page.screenshot(path=out/'对话诊断.png')
    row,vals=send('说错了，每天只有15个')
    assert vals==[3,0,0,1,0,0] and '更正' in row['reply']
    row,vals=send('我第1轮说了什么？')
    assert '包间能坐几人' in row['reply'] and row['route']=='memory'
    page.click('.factsheet summary');page.fill('#org','桐叶小馆')
    act('quickReport');act('trace')
    page.wait_for_selector('#trace')
    assert '座位表' in page.locator('.plans').text_content() and '第 1 轮' in page.inner_text('#trace')
    assert '第 4 轮' in page.inner_text('#trace')
    assert page.locator('.references a').count()>=3
    page.locator('.references').screenshot(path=out/'外部参考资料.png')
    with page.expect_download() as file:act('pdf')
    with pymupdf.open(file.value.path()) as doc:
        assert len(doc)==5
        assert all(link['uri'].startswith('https://') for link in doc[4].get_links())
        assert any('csbmk' in link['uri'] for link in doc[4].get_links())
    page.reload(wait_until='load')
    page.click('#history');act('reopen');act('trace')
    assert '回看诊断对话 · 5 轮' in page.inner_text('#trace')
    page.set_viewport_size({'width':390,'height':844})
    page.goto(base,wait_until='load')
    row,vals=send('采购单和入库单总对不上，怎么办？')
    assert vals[0] is None and vals[1]==1 and row['asked']!=1
    if page.locator('.replyChoices').count():send('订单号和行号都有')
    act('quickReport')
    assert '按假设试算' in page.inner_text('.ready')
    assert page.evaluate('draft[0]===null && draft[1]===1')
    act('resumeChat')
    obj,_=send('这个先跳过，先给我方案')
    assert '？' not in obj['reply']
    act('selectMode')
    assert page.evaluate('draft[1]')==1
    act('opt-1');act('chatMode')
    row,vals=send('每天150张，资料放在ERP，只能内网，先不接系统')
    assert vals==[1,1,2,2,0,0]
    page.screenshot(path=root/'mobile-dialog.png',full_page=True)
    assert not errors,errors
    browser.close()
(root/'dialog-result.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
