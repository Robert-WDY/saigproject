"""Re-read cited sources of the budget conversation. Recompute the price gap."""
from pathlib import Path
import json,asyncio
from trace_source_check import check
root=Path(__file__).resolve().parent
path=root/'验收/预算访谈.json'
d=json.loads(path.read_text(encoding='utf8'))
b=d['report']
r=b['r']
assert b['d'][1:]==[1,1,2,2,3,0] and b['fund']['value']==3000
assert b['fund']['raw']==b['dialog'][3]['q']
assert r['first']['days']==6+1+6+3+2
assert r['first']['days']*1085-3000==16530
assert d['same_cost_after_budget_change']
rows=[dict(name=b['id'],checks=[dict(**r['web']['sources'][p['ref']],quote=p['quote'],claim=p['title'],fact=p['fact']) for p in r['plans']])]
asyncio.run(check(rows))
assert all(x['quote_verified'] and x['same_hash'] for x in rows[0]['checks'])
d['check']=rows[0]
d['note']='公网模拟访谈。首版在线检索。上限改为 25000 元后本机复算，开发估算相同。设计工作室、餐厅使用在线访谈和本机试算。采购案例原文支持订单收货、分组和数量比较，不能代替企业自己的异常分类或配对确认。'
path.write_text(json.dumps(d,ensure_ascii=False,indent=2),encoding='utf8')
print('OK 3 citations and budget gap')