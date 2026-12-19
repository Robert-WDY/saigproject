"""Explicit live follow-up test, requires a running server and an existing live.json."""
import json,time
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
old=json.loads((root/'live.json').read_text('utf8'))
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page()
    p.goto('http://127.0.0.1:8716/')
    p.evaluate("""d=>{
        localStorage.setItem('tt16.diaries',JSON.stringify([d]))
        localStorage.setItem('tt16.profile', JSON.stringify({mine:d.request.mine,memory:d.request.memory}))
    }""",old)
    p.reload()
    p.click('#continue')
    assert '三楼' in p.inner_text('#prior')
    p.fill('#topic','上次的自习改到周日下午四点，楼层沿用上次商量好的，请跟朋友确认。')
    p.fill('#other','周日下午四点可以，楼层听对方的。')
    t=time.monotonic()
    p.click('#form button')
    p.wait_for_selector('.entry:nth-child(5), #phase.err',state='attached',timeout=300000)
    if p.locator('#phase.err').count():raise RuntimeError(p.inner_text('#phase'))
    latest,prior=json.loads(p.evaluate("localStorage.getItem('tt16.diaries')"))
    print(json.dumps(latest,ensure_ascii=False),round(time.monotonic()-t,1))
    (root/'followup.json').write_text(json.dumps(latest,ensure_ascii=False,indent=2),'utf8')
    assert prior==old
    assert '三楼' not in latest['request']['topic']+latest['request']['other']
    assert '三楼' in latest['turns'][0]['text']
    assert '四点' in latest['turns'][2]['text'] and '三楼' in latest['turns'][2]['text']
    assert latest['agreed'] and '四点' in latest['lines'][-1]['text']
    p.on('dialog',lambda dlg:dlg.accept())
    p.click('#look')
    p.click('#remove')
    p.reload()
    assert json.loads(p.evaluate("localStorage.getItem('tt16.diaries')"))==[old]
    b.close()

