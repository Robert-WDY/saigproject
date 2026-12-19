from pathlib import Path
p=Path('tests/browser.cjs')
s=p.read_text('utf8')
s=s.replace(" console.log('audio import 10/10')",r""" console.log('audio import 10/10')
 for(const group of ['blind','holdout','verify','regression']){
  const cases=require('../'+group+'.json')
  let total=0
  for(const [j,[sentence,kind,value]] of cases.entries()){
   await click('type')
   await p.setInputFiles('#audiofile','tests/'+group+(j+1)+'.wav')
   await p.waitForFunction(()=>document.querySelector('#words')?.value)
   const money=await p.inputValue('.money')
   const gotKind=await p.inputValue('.kind')
   const name=await p.inputValue('.name')
   if(group==='verify' && j===5)assert.equal(name,'油')
   if(money===value.toFixed(2)&&gotKind===(kind==='收入'?'sale':'buy')) total++
   else console.log(group,j+1,'mismatch',await p.inputValue('#words'),money)
   await click('close')
  }
  console.log(group,'audio',total,'/',cases.length)
  assert.ok(total>=9)
 }
 await click('type');await fill('#words','晚餐收款八十元')
 assert.ok(await p.isDisabled('[data-act=save]'))
 await click('parse');assert.equal(await p.inputValue('.money'),'80.00');await click('close')
""")
p.write_text(s,'utf8')
p=Path('tests/guide.html')
s=p.read_text('utf8').replace('分别用模拟麦克风和录音导入测试','通过模拟麦克风和录音导入测试').replace('请在保存前核对价格与识别结果。','只报总额按一笔记，不计销量。核对金额再保存，特别留意“元”和“角”。').replace('十句语音自测','十句语音自测 · 更多分组结果见审计')
p.write_text(s,'utf8')
