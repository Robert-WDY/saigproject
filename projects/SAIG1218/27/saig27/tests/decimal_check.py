"""Independent Python Decimal calculation against JavaScript integer arithmetic."""
import json,random,subprocess
from pathlib import Path
from decimal import Decimal as D, ROUND_HALF_UP
rng=random.Random(271218)
def cents(v):return int((v*100).quantize(D('1'),rounding=ROUND_HALF_UP))
cases=[];gold=[]
for i in range(1200):
 unit=['㎡','米','套'][i%3]
 scale,den=[('m',1),('cm',100),('mm',1000)][i//3%3]
 mode=['未税','含税'][i//9%2]
 r=dict(unit=unit,mode=mode,scale=scale,qty=str(rng.randint(1,10)),times=str(rng.randint(1,5)),
        price=str(D(rng.randint(100,100000))/100),rate=str(rng.choice([0,1,3,5,6,9,13,6.5])),
        w=str(D(rng.randint(10,9000))*den/1000) if unit!='套' else '',
        h=str(D(rng.randint(10,9000))*den/1000) if unit=='㎡' else '')
 quantity=D(r['qty'])*D(r['times'])
 for k in ['w','h']:
  if r[k]:quantity*=D(r[k])/den
 amount=cents(quantity*D(r['price']))
 assert amount>0
 rate=D(r['rate'])/100
 tax=cents(D(amount)/100*rate/(1+rate if mode=='含税' else 1))
 total=amount+(tax if mode=='未税' else 0)
 gold.append([amount,tax,total-tax,total])
 cases.append(r)
code="""const fs=require('fs'),compute=Function(fs.readFileSync('src/engine.js','utf8')+';return compute')();
console.log(JSON.stringify(JSON.parse(fs.readFileSync(0,'utf8')).map(r=>{const v=compute(r);return [v.amount,v.tax,v.net,v.total].map(Number)})))"""
actual=json.loads(subprocess.check_output(['node','-e',code],input=json.dumps(cases).encode(),cwd=Path(__file__).resolve().parents[1]))
assert len(gold)==len(actual)
for i,g in enumerate(gold):assert actual[i]==g,(i,cases[i],g,actual[i])
print('PASS',len(actual),'rows checked against Decimal, seed 271218')
