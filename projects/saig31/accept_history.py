"""Validate sources of the live, three-version interview separately from the eight replayed reports."""
from pathlib import Path
import os
os.chdir(Path(__file__).resolve().parent)
from trace_source_check import check
import json, asyncio
from datetime import datetime
def load(name):return json.loads(Path(name).read_text(encoding='utf8'))
data=load('audit-cases.json')
reports=list(reversed(data['reports']))
assert len(reports)==3 and all(reports[i]['parent']==reports[i-1]['id'] for i in [1,2])
rows=[]
for r in reports:
 checks=[]
 for p in r['plans']:
  src=r['search']['sources'][p['ref']]
  key=p['fact']
  fact=data['turns'][int(key[1:])-1]['text'] if key.startswith('T') else r['answers'][int(key[1:])-1]['value']
  checks.append(dict(**src,claim=p['title'],quote=p['quote'],fact=key,raw=fact))
 rows.append(dict(name=r['id'],checks=checks))
asyncio.run(check(rows))
assert all(x['quote_verified'] and x['same_hash'] for r in rows for x in r['checks'])
data['source_validation']=rows
data['checked_at']=datetime.now().astimezone().isoformat(timespec='seconds')
data['revision_note']='虚构企业。第一版缺失条件按假设试算，第二版确认内网和三个接口，第三版改为不接系统。W 为方法参考。第一版第三项引文仅说明订购量和收到量，周报分组另参考该版第二项的聚合方法。'
data['selection_run']=load('result.json')
Path('验收/三版对话复核.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
print('All 9 citations in 3 revisions checked.')