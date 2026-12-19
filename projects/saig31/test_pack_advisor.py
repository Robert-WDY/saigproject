import os
from pathlib import Path
os.chdir(Path(__file__).resolve().parent)
from pathlib import Path
from zipfile import ZipFile
import tempfile, pymupdf, json
from playwright.sync_api import sync_playwright
with tempfile.TemporaryDirectory() as d,ZipFile('../SAIG-31-问策-企业AI转型快速诊断.zip') as z:
 assert len(z.namelist())==46 and not z.testzip()
 z.extractall(d)
 folder=Path(d)
 pdfs=list(folder.rglob('*.pdf'))
 assert len(pdfs)==6
 for f in pdfs:
  with pymupdf.open(f) as doc:
   assert len(doc)==(5 if f.parent.name=='样例报告' else 1 if f.name.startswith('五分钟') else 2)
   assert all(x['uri'].startswith('https://') for page in doc for x in page.get_links())
   if len(doc)==5:assert len(doc[4].get_links())==4
 with sync_playwright() as pw:
  b=pw.chromium.launch()
  t=b.new_page(viewport={'width':390,'height':844});t.set_default_timeout(6000)
  t.context.set_offline(True)
  t.goto((folder/'自查/逐项溯源验收.html').as_uri())
  assert t.locator('article').count()==24
  base=(folder/'离线备用').as_uri()+'/'
  t.goto(base+'index.html')
  def act(x):t.locator(f'[data-act="{x}"]').first.click()
  for n in [1,1,2,2,3,0]:act('opt-'+str(n))
  act('anonymous')
  t.fill('#fund','3000');act('generate')
  t.wait_for_selector('.advisor')
  assert '16,530' in t.inner_text('.ready') and '先用现成工具' in t.inner_text('.ready')
  act('editBrief');t.fill('#fund','25000');act('generate');t.wait_for_selector('.lead')
  assert '可谈小试点' in t.inner_text('.ready')
  t.reload();t.click('#history');t.wait_for_selector('#stage')
  t.select_option('#stage',label='先用现成工具')
  assert t.locator('.record').count()==1
  with t.expect_download() as ev:act('redownload')
  with pymupdf.open(ev.value.path()) as doc:assert len(doc)==5
  act('reopen');t.wait_for_selector('.lead');act('trace')
  with t.expect_download() as ev:act('ledger')
  assert '16,530' in ev.value.path().read_text(encoding='utf8')
  for i in range(1,4):
   t.goto(base+'index.html?sample='+str(i))
   assert t.locator('.option').count()==3
  b.close()
 print('46 files, 6 PDFs, 24 citations, budget, history, offline, sample reports passed.')