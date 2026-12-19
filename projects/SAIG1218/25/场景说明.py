from pathlib import Path
import csv,io,json,shutil,hashlib
base=Path('墨检-场景手测')
rows=json.loads((base/'来源与答案.json').read_text('utf8'))
for key in 'ABCD':
 p=base/'参考记录'/f'{key}-网页导出.csv'
 if not p.exists():continue
 result={x['SHA-256']:x for x in csv.DictReader(p.open(encoding='utf-8-sig'))}
 for r in rows:
  if r['name'][0]!=key or r['vis'] is None:continue
  x=result[r['sha']]
  if (x['显式AI标识']=='有')!=r['vis'] or (x['隐式AI标识']=='有')!=r['imp']:print('DIFF',x['文件名'],x['显式AI标识'],x['隐式AI标识'])
  r['pid']=x['生产编号']
(base/'来源与答案.json').write_text(json.dumps(rows,ensure_ascii=False,indent=1),'utf8')
s=Path('手测说明.py').read_text('utf8').replace('墨检-手动测试','墨检-场景手测').replace("'说明','SHA-256'","'说明','许可或出处备注','源文件指纹','SHA-256'").replace("x['note'],x['sha']","x['note'],x['license'],x['original'],x['sha']")
s=s[:s.index('const tips=')]+"""const tips=[
'<b>先看 4 张。</b> A01 是车底维修场景，A02 是城市烟花，A03 是武汉黄鹤楼实拍，A04 是林地里的龟。文件名说明素材来源，画面和元数据里的标识要另查。<br>先导出一份登记表，再点 A04 → 补标复验。机构填写「墨检演示工作室」，勾选添加可见角标，生成副本并回读，再选「重新导入副本复验」。新增的第 5 张应同时检出两种标识。<br>来源登记可填写「Rapidata · Seedream 3.0 · 5517」。请按实际凭证核实授权，测试勿假设已获许可。A01 可另测追加传播方，核对生产编号是否保留。',
'<b>10 张实拍，10 张 AI 生成。</b>街景、铁路、运动场、超市、室内等细节丰富。重点查看密集文字会不会干扰角标识别。AI 图包含同时补两种标识、仅补隐式和保留原样三种情况。未给实拍图添加 AI 标识。',
'<b>4 组同图对照。</b>每两张一组，依次是原样和经过墨检补标的副本。检查画面角落、生产者和生产编号。比较不同角标位置，以及只在元数据里写入时的效果。',
'<b>2 个文件，请一起导入。</b>D01 是故意构造的无效 JPEG，应单独报错。D02 应继续完成。导出表只含成功项，请在网页队列确认 D01 的错误。',
'<b>程序绘制的 20 张标准图。</b>与网站内置样图同源，包含 PNG、JPEG、WebP 和容易混淆的文字。用于补测只有显式、只有隐式、两者都有和两者均无四类情况，不代表真实摄影或某个平台的生成原件。']
"""+s[s.index('let idx='):]
s=s.replace("'ABCD'[idx]","'ABCDE'[idx]").replace("B　批量验收','C　真实来源','D　异常混传'","B　复杂场景','C　补标对比','D　异常混传','E　程序标准图'")
s=s.replace('A 组取自 B 组，D 组含一张 B 组样图，均不另计独立样本。','实拍与生成类型来自素材库或公开记录，未检出标识不能说明图片是实拍。补标副本由墨检网站生成，不代表生成平台出厂标识。')
s=s.replace('从 A 组开始','从 A 组开始 · 实拍与 AI 生成分开标注').replace('墨检 · 手动测试','墨检 · 场景手测').replace('展开预期与来源','查看答案和出处')
s=s.replace("r.source+(r.producer?' ｜ '+r.producer:'')","r.source+' ｜ '+r.note+(r.producer?' ｜ '+r.producer+' ｜ '+r.pid:'')")
s=s.replace('im.src=file;',"""im.src=file;im.tabIndex=0;im.style.cursor='zoom-in';im.title='放大查看原图'
  im.onclick=()=>{get('large').src=file;get('dialog').showModal()}
  im.onkeydown=e=>{if(e.key==='Enter')im.click()};""")
s=s.replace('<script>','<dialog id=dialog onclick="this.close()"><img id=large alt="点击关闭原图"></dialog><script>')
s=s.replace('</style>',"""#list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}article{display:flex;flex-direction:column;align-items:stretch;gap:8px;border:1px solid #dce3dd;padding:12px;border-radius:14px}article img{width:100%;height:215px;background:#f1f3eb;object-fit:contain}.status{text-align:left;font-size:14px;color:#166455}article a{font-weight:600}dialog{border:0;padding:8px;border-radius:10px}dialog::backdrop{background:#082621bb}#large{width:auto;height:auto;max-height:84vh;max-width:84vw;cursor:zoom-out}small{overflow-wrap:anywhere}@media(max-width:720px){#list{grid-template-columns:1fr}article img{height:180px}}</style>""")
exec(s)

