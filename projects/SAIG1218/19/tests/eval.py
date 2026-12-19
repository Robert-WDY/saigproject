import json, hashlib, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
def digest(f):return hashlib.sha256(f.read_bytes()).hexdigest()
with sync_playwright() as p:
 b=p.chromium.launch()
 t=b.new_page()
 for stage in (['frozen'] if '--first' in sys.argv else ['frozen','pre-holdout','pre-composition','final']):
  html=ROOT/('frozen' if stage=='frozen' else '.')/'index.html'
  if stage.startswith('pre-'):html=ROOT/'frozen'/(stage+'.html')
  t.goto(html.as_uri())
  report={'app':digest(html)}
  for f in [ROOT/'blind.json',ROOT/'tests/challenge.json',ROOT/'tests/regression.json',ROOT/'holdout.json',ROOT/'tests/composition.json',ROOT/'verify.json']:
   if not f.exists() or (stage=='frozen' and f.stem=='regression'):continue
   rows=json.loads(f.read_text('utf-8-sig'))
   assert len(set(r[0] for r in rows))==len(rows)
   data=t.evaluate("""rows=>rows.map(([text,label])=>({text,label,pred:names[core.classify(text)],reply:core.reply(text),topic:analyze(text).topics[0][0],in_sample:samples.some(s=>s[1]===text)}))""",rows)
   failed=[(x['text'],x['label'],x['pred']) for x in data if x['label']!=x['pred']]
   print(stage,f.stem,len(data)-len(failed),len(data),'overlap',sum(x['in_sample'] for x in data),failed)
   report[f.stem]=dict(sha256=digest(f),count=len(rows),correct=len(rows)-len(failed),rows=data)
  if '--save' in sys.argv:(ROOT/'tests'/(stage+'.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf8')
 b.close()



