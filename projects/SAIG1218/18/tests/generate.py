"""Recreate the available reference fixture for cross-checks."""
import csv, json, subprocess
from decimal import Decimal
data=json.loads(subprocess.check_output(['node','-e',"console.log(JSON.stringify(require('./web/logic').demo('2026-12-18')))"]))
with open('模拟流水-20261218.csv','w',encoding='utf-8-sig',newline='') as f:
 w=csv.writer(f)
 w.writerow(['日期','时间','类别','品名','数量','单位','金额'])
 for r in data:
  w.writerow([r['date'],r['time'],'销售' if r['kind']=='sale' else '进货',r['name'],r['qty'],r['unit'],Decimal(r['cents'])/100])
