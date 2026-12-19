"""Run offline against the local-only evaluation archive. Read answer keys AFTER capturing output."""
import json,hashlib
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
data=root/'local-eval'
app=root/'核价台.html'
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def read(path):return json.loads(path.read_text('utf8'))
def snapshot():
 return page.evaluate("""() => ({book:xstate.book.map(s=>({...s,rows:s.rows.map(r=>({n:r.n,orig:r.orig,expected:r.expected}))})),delta:xstate.delta})""")
def wait():
 page.wait_for_function('() => !xloading',timeout=20000)
 assert not page.locator('dialog[open]').count(),page.locator('dialog').inner_text()
def load(f,base=False):
 page.set_input_files('#xbase' if base else '#file',f)
 wait()
 return snapshot()
def click(a):
 page.locator(f'[data-action="{a}"]').first.click()
def score(report,gold):
 for name,case in report['results'].items():
  key=name[0]
  if key not in gold:continue
  g=gold[key]
  assert case['source']==g['original_sha256'] and case['modified']==g['changed_sha256']
  expected={(e['sheet'],e['row'],e['field']) for e in g['edits']}
  found={(v['sheet'],v['n'],v.get('f',v['kind'])) for v in case['pair']['delta'] if v['kind']!='linked'}
  direct={r['n'] for s in case['alone']['book'] for r in s['issues'] if r['kind']=='math'}
  gaps={r['n'] for s in case['alone']['book'] for r in s['issues'] if r['kind']=='gap'}
  print(name,'exact',len(expected&found),'extra',len(found-expected),'single arithmetic rows',len(direct&{e[1] for e in expected}),'gap hints',gaps)
  if report is result:
   assert expected==found,(expected,found)
   for t,part in [('original','original'),('alone','mutated')]:
    s=case[t]['book'][0]
    assert len(s['rows'])==g[part]['count']
    assert s['amountSum']==round(100*g[part]['line_total'])
    total=g[part]['qty_times_price_total']
    assert s['sum']==(round(100*total) if total!=None else None)
    if part=='original':assert not s['issues'],s['issues']
result={'app':sha(app),'results':{}}
with sync_playwright() as p:
 b=p.chromium.launch()
 page=b.new_page(offline=True,viewport={'width':1440,'height':1020})
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('request',lambda r: errors.append(r.url) if not r.url.startswith(('file:','blob:')) else None)
 page.goto(app.as_uri())
 for src in sorted((data/'original').glob('*.xlsx')):
  record=result['results'][src.name]={'source':sha(src),'original':load(src)}
  if src.stem=='E':
   table=record['original']['book'][0]
   assert table['sum']==8500000 and table['header']['qty']=='E2' and len(table['rows'])==21
  if src.stem=='F':
   table=record['original']['book'][0]
   assert table['sum']==None and table['amountSum']==None and len(table['rows'])==154
  f=data/'changed'/src.name
  if not f.exists():continue
  record.update(modified=sha(f),alone=load(f),pair=load(src,True))
  assert '5 项' in page.locator('.summary').inner_text()
  if f.stem=='D':
   page.screenshot(path=data/'evidence'/'巡展改错核对.png')
   click('xltoggle');wait()
   assert snapshot()['book'][0]['sum']==15470000
   click('xltoggle');wait()
   assert snapshot()['book'][0]['sum']==14270000
   page.locator('[data-action^=xlrow]').first.click()
   assert page.locator('tr.selected').count()==1
   click('xlitem-0');assert page.locator('dialog[open]').count()
   click('close')
   page.set_viewport_size({'width':390,'height':844})
   assert page.evaluate('document.documentElement.scrollWidth<=390')
   page.set_viewport_size({'width':1440,'height':1020})
 click('xlback')
 assert page.locator('#examples').count()
 assert not errors,errors
 b.close()
assert len(result['results'])==6
out=data/'evidence'/'latest.json'
out.write_text(json.dumps(result,ensure_ascii=False,indent=2),'utf8')
gold={**read(data/'answers'/'holdout.json'),**read(data/'answers'/'finalhold.json')}
for label in ['first','second','independent','latest']:
 print(label)
 score(result if label=='latest' else read(data/'evidence'/(label+'.json')),gold)
print('PASS',sha(out))
