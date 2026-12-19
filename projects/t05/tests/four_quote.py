"""Full local calculation, shuffled third-party-shaped XLSX inputs, roundtrip and no network checks."""
from decimal import Decimal,ROUND_HALF_UP
import random,zipfile,io
from pathlib import Path
from openpyxl import Workbook,load_workbook
from openpyxl.styles import PatternFill, Font, Alignment
from openpyxl.utils import get_column_letter
import json,threading,http.server,time,sys
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
d=ROOT/'tmp/ab/independent'
d.mkdir(parents=True,exist_ok=True)
def put(name,head,data):
 wb=Workbook();ws=wb.active;ws.title='报价单' if name.startswith('报价') else name;ws.append(['江岸 · 文创活动 / '+ws.title]);ws.merge_cells(start_row=1,start_column=1,end_row=1,end_column=len(head))
 ws.append(head)
 for row in data:ws.append(row)
 for j in range(1,len(head)+1):ws.column_dimensions[get_column_letter(j)].width=[21,44,28][j-1] if j<4 else 16
 for row in ws:
  for cell in row:
   if cell.row<=2:
    cell.fill=PatternFill('solid',fgColor='10473D' if cell.row==1 else '216F62');cell.font=Font(name='微软雅黑',size=15 if cell.row==1 else 11,color='FFFFFF',bold=True)
   elif cell.row%2==0:cell.fill=PatternFill('solid',fgColor='F1F6F4')
   if cell.column==1:cell.alignment=Alignment(horizontal='center')
   if head[cell.column-1]=='税率' and cell.row>2 or cell.column==2 and ws.cell(cell.row,1).value=='税率':cell.number_format='0%'
   elif head[cell.column-1] in ('单价','未税单价','未税小计') and cell.row>2:cell.number_format='#,##0.00'
  ws.row_dimensions[row[0].row].height=29 if row[0].row<=2 else 23
 ws.freeze_panes='B3'
 wb.save(d/(name+'.xlsx'))
def samples():
 # Independently computed 1.375 × 1.036 × 2 × 75.80 = 215.9542 -> 215.95.
 points=[['YX09','立式展板','南门','KT板',1.375,1.036,2,'E1'],['B08','运输','主会场','往返',None,None,1,None],['TG2','布标','北厅','喷绘布',2.5,1,1,'E2']]
 prices=[['TG2','布标','㎡',40.01,.06],['YX09','立式展板','㎡',75.80,.06],['B08','运输','批',359.99,.06]]
 net=Decimal('215.95')+Decimal('100.03')+Decimal('359.99')
 print(net)
 assert net==Decimal('675.97') and (net*Decimal('.06')).quantize(Decimal('.01'),rounding=ROUND_HALF_UP)==Decimal('40.56')
 quote=[['B08','运输','往返',None,None,1,1,'批',359.99,359.99],['TG2','布标','喷绘布',2.5,1,1,2.5,'㎡',40.01,100.03],['YX09','立式展板','KT板',1.375,1.036,2,2.849,'㎡',75.80,215.95],['不含税合计',675.97],['税率',.06],['税额',40.56],['含税总价',716.53],['人民币大写','人民币柒佰壹拾陆元伍角叁分']]
 put('点位清单',['编号','名称','位置','工艺','宽m','高m','数量','印件'],points)
 put('价格表',['编号','物料','单位','单价','税率'],prices)
 head=['编号','物料','材质','宽m','高m','件数','计价量','单位','未税单价','未税小计']
 put('报价原单',head,quote)
 quote[2][6]=2.49;quote[0][8]=399.99;quote[1][9]=100.02;quote[4][1]=.03;quote[-1][1]='人民币柒佰壹拾陆元伍角整'
 put('报价五错',head,quote)
 put('追加需求',['编号','名称','位置','工艺','宽m','高m','数量','印件'],points+[['ADD-55','导视箭头','入口','地贴',.4,.2,3,'E3']])
 put('重复编号',['编号','名称','位置','工艺','宽m','高m','数量','印件'],points+points[:1])
def run(p,out):
 js=p.evaluate
 p.locator('nav [data-step="27"]').click()
 assert js('issues().length')==0
 testNet=[];p.on('request',lambda req:testNet.append(req.url[:80]) if req.url.startswith('http') else None)
 rate=p.locator('#rates [name=p0]');rate.fill('80')
 assert '5,414.48' in p.locator('#previewBill').inner_text()
 rate.fill('65')
 p.locator('#allBooks').set_input_files([d/'报价原单.xlsx',d/'价格表.xlsx',d/'点位清单.xlsx'])
 p.wait_for_function('()=>Object.keys(books).length===3')
 assert js('issues()')==[],js('issues()')
 assert js('reconcile().t.gross')==71653
 p.locator('#importQuote').set_input_files(d/'报价五错.xlsx')
 p.wait_for_function('()=>issues().length===5')
 results=js('issues().map(v=>[v.id, referenceOf(v),v.k,v.old,v.want])')
 print(results,flush=True)
 assert {r[1] for r in results}=={'G5','I3','J4','B7','B10'}
 p.click('[data-do=fixAll]')
 assert js('issues().map(i=>i.k)')==['price','rate']
 for _ in range(2):p.locator('[data-do=fix]').first.click()
 assert not js('issues()')
 with p.expect_download() as dl:p.click('[data-do=patchBook]')
 dl.value.save_as(out/'按原版式修订.xlsx')
 wb=load_workbook(out/'按原版式修订.xlsx')
 original=load_workbook(d/'报价原单.xlsx')
 for row in original.active:
  for cell in row:
   new=wb.active[cell.coordinate]
   assert cell.value==new.value,(cell.coordinate,cell.value,new.value)
   assert cell.style_id==new.style_id
 assert str(original.active.merged_cells)==str(wb.active.merged_cells)
 assert zipfile.ZipFile(d/'报价原单.xlsx').read('xl/styles.xml')==zipfile.ZipFile(out/'按原版式修订.xlsx').read('xl/styles.xml')
 p.locator('#importPoint').set_input_files(d/'追加需求.xlsx')
 p.wait_for_function('()=>issues().length===1')
 assert js('issues()[0].id')=='ADD-55';p.click('[data-do=fix]')
 assert 'ADD-55' in p.locator('#pending').inner_text() and js('reconcile().t.gross')==71653
 p.locator('#importPoint').set_input_files(d/'重复编号.xlsx')
 p.wait_for_function("()=>document.querySelector('#msg').textContent.includes('重复')")
 assert js("books.point.items.at(-1).id")=='ADD-55'
 p.click('[data-do=clearBooks][data-kind=all]')
 p.locator('#priceGrid [data-keep="2"]').uncheck()
 assert js('issues()[0].id')=='P03'
 p.click('[data-do=normal]')
 # Decimal half-up comparison, seeded independent parameter sweep.
 rnd=random.Random(271229);cases=[];truth=[]
 for i in range(500):
  w=Decimal(rnd.randrange(10,12000))/1000;h=Decimal(rnd.randrange(10,6000))/1000
  qty=rnd.randrange(1,150);price=Decimal(rnd.randrange(1,25000))/100
  rate=rnd.choice(['0','3','6','13','3.25']);net=(w*h*qty*price*100).quantize(Decimal(1),rounding=ROUND_HALF_UP)
  tax=(net*Decimal(rate)/100).quantize(Decimal(1),rounding=ROUND_HALF_UP)
  cases.append([str(w),str(h),qty,str(price),rate]);truth.append([int(net),int(tax),int(net+tax)])
 assert js("xs=>xs.map(([w,h,q,price,rate])=>{const {net,vat,gross}=calc([billRow({id:'R',unit:'㎡',w,h,q,price})],rate);return [net,vat,gross]})",cases)==truth
 caps={0:'零元整',1:'零元壹分',10:'零元壹角整',101:'壹元零壹分',10000:'壹佰元整',1005080:'壹万零伍拾元捌角整',497564:'肆仟玖佰柒拾伍元陆角肆分',800000:'捌仟元整',10000000101:'壹亿零壹元零壹分',10001000100:'壹亿零壹万零壹元整'}
 assert js("xs=>xs.map(i=>upper(BigInt(i)))",list(caps.keys()))==list(caps.values())
 assert not testNet,testNet
 return {'independent':results,'decimal':500,'upper':len(caps),'style_preserved':True,'added':'ADD-55','uploads':testNet}
if __name__=='__main__':
 samples()
 class H(http.server.SimpleHTTPRequestHandler):
  def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT/'web'),**kw)
  def log_message(self,*a):pass
 s=http.server.ThreadingHTTPServer(('127.0.0.1',0),H)
 threading.Thread(target=s.serve_forever,daemon=True).start()
 with sync_playwright() as pw:
  b=pw.chromium.launch();p=b.new_page();p.set_default_timeout(6000)
  p.on('pageerror',lambda e:print(str(e)[:250],flush=True))
  p.goto(f'http://127.0.0.1:{s.server_port}/review/studio.html')
  print(run(p,d));b.close()
