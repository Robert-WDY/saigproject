"""Check host/origin rejection. Independently sum the supplied demonstration CSV."""
import csv, decimal
from http.client import HTTPConnection
from collections import defaultdict
def check(method,path,code,**headers):
    c=HTTPConnection('127.0.0.1',18118,timeout=4)
    try:
        c.request(method,path,b'',headers)
        assert c.getresponse().status==code,(method,path,code)
    finally:
        c.close()
check('GET','/',200)
check('GET','/',404,Host='external.invalid')
for path in ('/tests/1.wav','/model/model.int8.onnx','/server.py','/../server.py','/tests/cases.json'):
    check('GET',path,404)
check('POST','/listen',403,Origin='https://external.invalid')
check('POST','/listen',403)
print('Static allowlist, Host, Origin OK')
with open('模拟流水-20261218.csv',encoding='utf-8-sig') as f:
    entries=list(csv.reader(f))[1:]
assert len(entries)==240 and len(set(e[0] for e in entries))==30
for start,expected in [('2026-12-18',[1870,432,117]),('2026-12-14',[8945,2226,560])]:
    sums=defaultdict(int)
    for date,time,kind,name,qty,unit,value in entries:
        if date<start:continue
        sums[kind]+=decimal.Decimal(value)
        if kind=='销售' and unit=='碗':sums['bowls']+=int(qty)
    assert [sums['销售'],sums['进货'],sums['bowls']]==expected
    print(start,expected,'net',sums['销售']-sums['进货'])
print('CSV daily / weekly OK')
