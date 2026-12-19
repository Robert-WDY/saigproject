"""Replay the public manual with fictional inputs in a fresh browser context."""
from pathlib import Path
import json,time,re,pymupdf
from playwright.sync_api import sync_playwright
base='https://projects.wuduoyi.cn/saig31/'
root=Path(__file__).resolve().parent
evidence={'case':'虚构青禾零件厂','turns':[],'errors':[]}
def act(a):p.locator(f'[data-act="{a}"]').first.click()
def ask(q):
    p.fill('#talk textarea',q)
    with p.expect_response('**/api/dialog',timeout=25000) as ev:p.click('#talk button')
    r=ev.value.json()
    assert ev.value.ok
    p.wait_for_function('n=>turns.length===n',arg=r['turn'])
    evidence['turns'].append(dict(text=q,reply=r['reply'],route=r['route'],topic=r.get('topic'),updates=r['updates']))
    print(evidence['turns'][-1],flush=True)
    return r
def check():
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
def elapsed():return round(time.monotonic()-start,2)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    p=b.new_page(viewport=dict(width=390,height=844))
    p.set_default_navigation_timeout(65000)
    p.set_default_timeout(78000)
    p.on('pageerror',lambda exc:evidence['errors'].append(str(exc)))
    start=time.monotonic()
    p.goto(base+'?mode=chat',wait_until='load')
    assert p.get_by_text('使用说明',exact=True).is_visible()
    evidence['load_s']=elapsed()
    check()
    ask('我们是一家零件厂，采购单和入库单经常对不上，有时是分批到货。')
    assert '编号' in p.inner_text('.say') and not p.locator('#cases').count()
    ask('订单号和行号都有')
    assert p.locator('.caseTabs button').count()==3
    act('quickReport')
    p.wait_for_selector('.online.focus')
    assert '按假设试算' in p.inner_text('.ready')
    check()
    evidence['first_s']=elapsed()
    act('resumeChat')
    ask('每天核对 150 份，资料在 ERP，要对接 3 个系统，只能在内网用。')
    assert p.evaluate('draft.slice(0,6)')==[1,1,2,2,3,0]
    act('quickReport')
    p.wait_for_selector('.online.focus')
    assert '19,530' in p.inner_text('.summary') and '24,955' in p.inner_text('.summary')
    evidence['full_s']=elapsed()
    evidence['lead']=p.inner_text('.lead')
    evidence['reports']=p.evaluate("""()=>allRecords().then(es=>es.map(e=>({id:e.id,hash:e.hash,answers:e.body.answers,plans:e.body.r.plans,search:e.body.r.web})))""")
    check()
    assert p.locator('.option').count()==3
    with p.expect_download() as dl:act('pdf')
    with pymupdf.open(dl.value.path()) as doc:
        evidence['pdf_s']=elapsed()
        evidence['links']=len(doc[-1].get_links())
        assert len(doc)==5 and evidence['links']>=3
    act('editBrief');act('edit-4');act('opt-0');act('generate')
    p.wait_for_selector('.online.focus')
    assert '13,020' in p.inner_text('.summary') and '16,275' in p.inner_text('.summary')
    act('trace')
    assert '先不接系统' in p.inner_text('#trace .delta')
    with p.expect_download() as ev:act('ledger')
    ledger=ev.value.path().read_text(encoding='utf8')
    assert '先不接系统' in ledger and '接 3 个系统' in ledger and p.evaluate('current.body.parent') in ledger
    evidence['reports']=p.evaluate("""()=>allRecords().then(es=>es.map(e=>({id:e.id,parent:e.body.parent,hash:e.hash,answers:e.body.answers,plans:e.body.r.plans,search:e.body.r.web})))""")
    check()
    act('resumeChat')
    r=ask('这些不用再问，先给我方案，能保证每月省两万吗？')
    assert '不能承诺' in r['reply'] and not r['trial'] and '？' not in r['reply']
    questions=[t['topic'] for t in evidence['turns'] if t['topic']]
    assert len(set(questions))==len(questions)<=2
    evidence['questions']=len(questions)
    p.click('#history');p.wait_for_selector('.record')
    assert p.locator('.record').count()==3
    act('reopen')
    assert '13,020' in p.inner_text('.summary')
    with p.expect_popup() as popup:p.get_by_text('使用说明',exact=True).click()
    h=popup.value
    h.wait_for_load_state()
    assert '青禾零件厂' in h.inner_text('main') and h.url==base+'help.html'
    assert h.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not evidence['errors']
    b.close()
print({k:v for k,v in evidence.items() if k not in ['reports','turns']})
(root/'audit-cases.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2),encoding='utf8')
