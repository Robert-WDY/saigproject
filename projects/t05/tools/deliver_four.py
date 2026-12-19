"""Assemble from measured cloud outputs, using only the listed public or synthetic sources."""
import json,shutil,zipfile,hashlib,subprocess,sys,html as h,re
from pathlib import Path
from playwright.sync_api import sync_playwright
import pymupdf as pdf
ROOT=Path(__file__).resolve().parents[1]
tmp=ROOT/'tmp/ab'
src=tmp/'four-cloud'
root=ROOT/'T05-联验增强交付'
single=ROOT/'T05-分题交付'
single.mkdir(exist_ok=True)
names={'27':'报价核算','29':'印前出稿','28':'现场验收','26':'布置方案'}
url='https://projects.wuduoyi.cn/t05/review/studio.html'
data=json.loads((src/'result.json').read_text('utf8'))
def folder(k):return root/(k+'-'+names[k])
def copy(f,out):
 out.parent.mkdir(exist_ok=True,parents=True)
 if f.is_dir():shutil.copytree(f,out,dirs_exist_ok=True)
 else:shutil.copyfile(f,out)
def text(f,body):f.write_text(body.strip()+'\n','utf-8-sig')
for k in names:
 dest=folder(k)
 for f in (src/k).iterdir():
  if f.suffix=='.zip' or f.name in ('按原版式修订.xlsx','M10_lowres_trap.png'):continue
  if re.match(r'[1-5]-.*\.png$',f.name):copy(f,dest/'关键截图'/f.name)
  else:copy(f,dest/f.name)
 assert len(list((dest/'关键截图').glob('*.png')))==5
for f in (tmp/'independent').glob('*.xlsx'):
 copy(f,folder('27')/'独立乱序三表'/f.name)
copy(src/'27/按原版式修订.xlsx',folder('27')/'独立乱序三表/按原版式修订.xlsx')
iw=data['27']['crosscheck']
text(folder('27')/'独立乱序三表/预期.txt','''本组独立造表，编号与默认活动不同，三份表行序各异。用于检查按编号定位和含小数的进位。
一次选择“报价原单.xlsx”“价格表.xlsx”“点位清单.xlsx”，应为零差异，未税 675.97 元，税额 40.56 元，含税 716.53 元。
换报价单为“报价五错.xlsx”，应定位以下五处。
'''+'\n'.join(x[0]+'  '+x[1]+'  '+{'measure':'计价量','price':'未税单价','sub':'行小计','rate':'税率（%）','cap':'人民币大写'}[x[2]]+'   原值 '+x[3]+' → 应为 '+x[4] for x in iw['independent'])+'''
先修复计算项，再逐条确认价格与税率。点“按原版式回写”，对照“按原版式修订.xlsx”，比较数值、合并区域及格式。
用“追加需求.xlsx”替换点位清单，预期提示 ADD-55，未定价。重复编号文件应拒绝并保留已有内容。
''')
copy(src/'journey/同一项目联动.json',root/'联验记录/同一项目联动.json')
copy(src/'result.json',root/'联验记录/公网结果.json')
copy(src/'二维码隔离复测.json',root/'联验记录/二维码隔离复测.json')
copy(tmp/'four-offline/result.json',root/'联验记录/断网结果.json')
copy(src/'journey/新版主背景.pdf',root/'联验记录/5000x2600mm-变更后主背景.pdf')
copy(src/'journey/调整价.xlsx',root/'联验记录/变更价表.xlsx')
copy(src/'journey/三表核查.xlsx',root/'联验记录/变更前报价与清单.xlsx')
copy(ROOT/'demo/seating.jpg',folder('26')/'场地参考照-Jdforrester.jpg')
attr='参考照为 Jdforrester 拍摄的 WikiConference North America 2024 主厅，CC BY 4.0。示意图替换屏幕画面并加标识，照片与测试厅尺寸无关。'
photo='https://commons.wikimedia.org/wiki/File:WikiConference_North_America_2024_-_Main_hall,_empty.jpg'
lic='https://creativecommons.org/licenses/by/4.0/'
text(folder('26')/'输入与标点.txt',f'''A 案例为 14 × 10 × 3.6 m 的会议厅，120 人，预算上限 6,000 元。B 案例为 8 × 5 × 2.8 m 的小厅，30 人，预算 2,500 元。A 与 B 为规定案例，场地 B 的柱心、门宽、数量和单价采用可改的演示值。
原图复测
1. 选 A，上传“A-未标点原图.png”，点击左上与右下主厅内角。图像内参考像素为 (100,100) 和 (700,940)，不含外走廊。
2. 选择“场地参考照-Jdforrester.jpg”，从屏幕左上起顺时针圈四角。参考像素为 (345,188)、(615,186)、(615,341)、(345,343)。
3. 手动输入禁放区 X=0、Y=1、宽=1、深=1，或在原图相应位置点击两个对角。检查 P04 两个位置移动。把两项喷绘单价同时改为 80 后保存，再导出。
4. 另加 X=0、Y=0、宽=10、深=0.3，整段北墙禁放，应提示 P01 冲突并停止出整套方案。确认后移除此区。
样例中的消防口及禁放范围只演示几何检查，实际范围需向场馆索取，不能用于判断合规。
{attr}
来源 {photo}
许可 {lic}
A、B 风格图由 OpenAI ImageGen 生成，并通过本机程序加角标与 XMP 说明。原始测量底图为按用户给定尺寸绘制的测试图。
''')
text(folder('28')/'模拟图说明.txt','''现场/模拟 目录内 P01、P04 为参考图轻微移位的程序合成画面。P02 是红金错版签到墙，P03 是两块蓝色展板；后两张为本轮用 OpenAI ImageGen 新生成的测试图。没有找到用户提到的原始同名附件。
按编号分别提交 P01 到 P04，留下 P05、P06。预期完成、异常、缺项各两处。现场/补测 另有空墙、少底托、部分展板。
跨设备打卡时，负责人从网页或离线版生成手机任务码。扫码需联网打开静态网页，码内含场地代号、尺寸、数量、比对特征与任务标识，不含照片、原稿、价格或项目名称。照片留在手机，需内部传递 JSON 交接。停止接收仅作用于生成码的浏览器。手机任务码请勿公开。
模拟记录不可作为完工或收款证明。导出 HTML/JSON 包含图片，必须通过内部渠道传递。照片存储与页面所在设备和浏览器关联。更换设备时仅接收同一场地、相同位置和设计的交接文件，责任人应重新确认。
''')
text(folder('29')/'运行顺序.txt', '''先打开“印刷/成品PDF”查看十款样稿，另一个“高清换稿”文件是补测输出，不计入十款。
网页上进入 29，选 M10，使用“换稿”选择“印刷/低清与高清/M10_lowres_trap.png”，低于 150 DPI 停止导出。替换为 M10_highres.png 后再导出。
在“印刷/本机Python”文件夹运行 python print_local.py 即可从印刷任务和字形本地重建十份 PDF。换入新图需 Pillow。详见该目录说明。
本轮低清图和高清图按给定尺寸由同一 M10 矢量稿生成。与用户原始同名文件无关。印厂输出前请检查色样与所有特殊工艺，尤其是台卡折后尺寸。
''')
p26=data['26'];p29=data['29'];times=list(data['28']['seconds'].values())
docs={
'27':('用三份表，找出报价里的错漏','5 / 5','独立乱序表定位','6 / 6','混合六处 · 4 项可复算',
[('输入与匹配','进入“报价核算”，点击“选择三表”。可一次选报价、价格、点位三份独立文件，或一个含三张表的 Excel。支持 CSV、XLSX、XLS，按编号匹配，税率写 6 或用 Excel 的 6% 格式。缺少的依据暂取本项目。查看每个文件名与行数后再核查。'),
('金额与税率','用整数表示毫米、百万分之一平方米和分。宽 × 高 × 件数为面积；套、个、批按数量。行小计四舍五入至分，整单未税合计乘税率后再次取分。A 未税 4,694.00 元，0%、3%、6%、13% 含税依次为 4,694.00、4,834.82、4,975.64、5,304.22 元。'),
('实测与分工','10 份 CSV 与 10 份 Excel 的差异数均为 0、1、1、1、1、1、1、5、6、1。独立乱序三表另定位 G5、I3、J4、B7、B10。500 组计价核对 Python Decimal 一致。大写通过 10 个边界，10,050.80 元为人民币壹万零伍拾元捌角整。'),
('隐私与回写','仅在浏览器内存核对原件，离开前导出。未税单价、税率和点位增减须人工确认。原 XLSX 的可写常量单元格可按原版式回写。涉及保护、公式改写或行数变化时，导出修订副本。公式用缓存值核对，须先在 Excel 重算。')],
'导入三表验收 / Excel 下的 8 号文件。定位六处，修复计算项。P04 请确认单价，P07 补入待询价。再切换独立乱序表演示原版式回写。'),
'29':('在本机用 Python 出十款印刷样稿','10 份 · 12 页','M06 和 M08 双面','96 条','裁线逐页测量通过',
[('本地出稿','浏览器内置 MicroPython，批量包包含同一份 print_local.py、矢量任务及字形，桌面 Python 3 可重跑。源稿与换稿都留在本机。M01–M10 默认可编辑 SVG，文字出 PDF 时转路径。新图支持 JPG / PNG，桌面替换图片另需 Pillow。'),
('出血和裁切','纸品和 M10 单边 3 mm，KT、易拉宝、地贴 5 mm，喷绘 30 mm。出血外每边再留 12 mm，裁线距出血外缘 1 mm，长 6 mm。文字标注位于画面外。M01 采用 UserUnit 2，外页 6084 × 3084 mm。M05 底部预留 100 mm。'),
('有效 DPI 分两轴核对','按像素 × 25.4 ÷ 成品毫米取较小值。阈值分 72、100、150、300 DPI。M10_lowres_trap.png 的 400 × 300 px 对应 25.4 DPI，整批拦截。2400 × 1800 px 为 152.4 DPI，可导出。矢量路径无固定位图 DPI。'),
('测量与交接',f'公网载入后批量生成和下载约 {p29["seconds"]:.2f} 秒。两种 Python 各核对 12 页，成品框、出血框、外页与裁线的最大读取误差小于 0.001 mm。RGB 稿须按印厂 ICC 打样。M06 与 A4 对折要求仍需定尺，双面位图替换两面相同。')],
'打开 29，导出原版十款。选 M10，按顺序换低清和高清图。打开 M06 放大查看工艺标注与裁线，对照逐页测量 CSV。'),
'28':('拍照三步，四项结果留给负责人','2 / 6','正面初筛完成','2 异常 · 2 缺项','完成率 33%',
[('拍照与交接','负责人点“生成手机任务码”，手机扫码获取本版尺寸与数量。免登录选点、拍全景、提交。记录含时间与编号，仅限项目内部验收使用。手机导出 JSON，负责人点“接收手机记录”重核。改尺寸后旧码拒收，设备间不自动同步。'),
('四项判定','主物看主体轮廓与画面覆盖。主色调比较有效色相分布。数量用独立区域及间距估计。关键配件检查正面可见的底托轮廓。背面桁架、配重、胶带、文字和结构须现场核实。遮挡、近景、杂乱背景和光线均可能造成误报。'),
('模拟结果',f'390 px 手机视口通过相机文件选择器模拟 P01–P04 提交，用时 {min(times):.2f}–{max(times):.2f} 秒／张，计时不含拍摄。P02 红金错版与蓝色参考不符，P03 检出 2/4 个区域。另测少底托检出 3/4。负责人端刷新后保留 2 / 2 / 2。'),
('权限与局限','示例图为生成素材。系统没有采集实际工地或手机硬件相机数据，结果只反映本次测试集。重拍会替换当前记录，改动点位或设计后旧记录须重新确认。可删除单张或清空全场。导出页含照片，请只在项目内部传递。')],
'先点 P01 手动提交。清理本次演练记录后载入四图，查看 P02 和 P03 的四项结论。刷新并导出进度页。'),
'26':('原图布点，校验尺寸并联动报价','¥4,975.64','A 科技厅 · 6 × 3 m','¥1,781.22','B 小厅 · 3.4 × 2.4 m',
[('场地与效果','输入室内净尺寸、人数、预算、墙宽、门宽、走廊或柱位。上传北向朝上 JPG / PNG，选择主厅西北和东南内角校准。现场照片按左上、右上、右下、左下圈出主背景。程序做透视合成，导出带 AI 示意角标和 XMP。默认 A、B 风格图由 ImageGen 预生成。'),
('边界检查','以西北角为原点，按米布点。主背景宽受主墙及场宽限制，高度预留 0.4 m 为本案假设。A 厅 14 × 10 × 3.6 m，来宾 120 人；B 厅 8 × 5 × 2.8 m，30 人，3 m 高需求自动收至 2.4 m。B 柱位、费用等为演示值。'),
('避让与价格','系统检查门前、通道、柱位及手框禁放区。左侧新增 1 × 1 m 禁放区后两座 P04 自动移开；北墙全封则停止导出。须由场馆核实消防口、核容与实际安全范围。单价复用 27 核算模块，两项喷绘 65 改 80，含税变为 5,414.48 元。'),
('计时与交付',f'页面就绪后 A、B 导出分别耗时 {p26["A_seconds"]:.2f}、{p26["B_seconds"]:.2f} 秒。自动上传参考照与平面图、标点、框禁区、改价并下载约 {p26["input_seconds"]:.2f} 秒。计时不含人工判断、初次加载和预生成场景图。交付提案与点位图、效果示意、清单、报价。')],
'先切 B 看限高，再回 A 上传底图并校准。增加禁放区，保存单价后导出。用同包三表核查 Excel 进入 27。')}

with sync_playwright() as pw:
 b=pw.chromium.launch();p=b.new_page()
 full=pdf.open()
 for key,(title,a,l1,big,l2,blocks,script) in docs.items():
  html=f'''<!doctype html><meta charset=utf-8><style>
  @page{{size:A4;margin:0}}*{{box-sizing:border-box}}body{{margin:0;padding:54px 56px;font:15.5px/1.68 "Microsoft YaHei",sans-serif;background:#fcfbf6;color:#1b3436;border-top:12px solid #105649}}
  header,footer,.stat{{display:flex;justify-content:space-between;align-items:center}}header,footer,a{{color:#156553;font-size:14px}}h1{{font-size:30px;line-height:1.35;margin:18px 0 20px;letter-spacing:.1px}}h2{{font-size:17px;margin:17px 0 3px;color:#135549}}p{{margin:0}}.stat{{background:#104f44;padding:15px 23px;color:white;border-radius:11px}}.stat div{{width:50%}}.stat div+div{{padding-left:21px;border-left:1px solid #549284}}strong{{display:block;font-size:24px}}small{{font-size:14px;color:#cfe1ce}}
  aside{{margin-top:20px;padding:13px 16px;background:#e8efe5;border-radius:8px}}footer{{margin-top:18px;font-size:12px}}a{{text-decoration:none}} </style>
  <header><b>场记　/　蜂鸟创意　　T05　　#{key}　{names[key]}</b><span>全流程联验　·　操作说明</span></header>
  <h1>{title}</h1><div class="stat"><div><strong>{a}</strong><small>{l1}</small></div><div><strong>{big}</strong><small>{l2}</small></div></div>'''
  html+=''.join(f'<h2>{h}</h2><p>{v}</p>' for h,v in blocks)
  html+=f'<aside><b>5 分钟演示　</b>{script}</aside><footer><a href="{url}#A/{key}">打开云端工作台　↗</a><span>指定案例与模拟数据　/　浏览器本机处理　/　2026.12.19</span></footer>'
  p.set_content(html)
  data=p.pdf(print_background=True,prefer_css_page_size=True)
  doc=pdf.open(stream=data,filetype='pdf')
  print(key,len(doc),p.locator('footer').bounding_box())
  assert len(doc)==1
  doc.save(folder(key)/'一页说明.pdf');full.insert_pdf(doc)
  doc[0].get_pixmap(matrix=pdf.Matrix(.8,.8)).save(Path('tmp/ab')/('doc'+key+'.png'))
 full.save(root/'00-四题验收手册.pdf',garbage=4,deflate=True)
 f=folder("26")/"原图联动/布置提案.html"
 contents=f.read_text('utf8').replace('</article>',f'<small style="display:block;font-size:11px">{attr} <a href="{photo}">照片来源</a>　<a href="{lic}">许可</a></small></article>',1)
 f.write_text(contents,'utf8')
 p.goto(f.resolve().as_uri())
 p.pdf(path=folder("26")/"原图联动-提案.pdf",prefer_css_page_size=True,print_background=True)
 b.close()


samples={
 '27':[('三表验收/Excel/0-正确基准.xlsx','正确基准'),('三表验收/Excel/7-混合五处.xlsx','混合五错'),('三表验收/Excel/8-混合六处.xlsx','混合六错'),('三表验收/预期结果.csv','逐项答案'),('独立乱序三表/预期.txt','乱序表说明')],
 '29':[('印刷/低清与高清/M10_lowres_trap.png','低清测试图'),('印刷/低清与高清/M10_highres.png','高清对照图'),('印刷/成品PDF/M06_导师席台卡_200x100mm_出血3mm_300g白卡纸.pdf','台卡 PDF'),('印刷/本机Python/说明.txt','桌面 Python 用法'),('逐页测量.csv','逐页测量')],
 '28':[('现场/模拟/P02.jpg','P02 红金错版'),('现场/模拟/P03.jpg','P03 仅装两块'),('现场/补测/易拉宝少一个底托.jpg','P04 少底托'),('内部模拟进度.pdf','内部进度 PDF')],
 '26':[('A-提案.pdf','A 科技厅提案'),('B-提案.pdf','B 咖啡厅提案'),('原图联动-提案.pdf','原图标点与透视合成'),('A-未标点原图.png','未标注测试底图'),('输入与标点.txt','坐标和来源')]
}
def landing(keys):
 content='''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>场记 · 蜂鸟创意活动执行</title><style>
 *{box-sizing:border-box}body{margin:0;background:#f5f6f3;color:#1e352f;font:15px/1.65 "Microsoft YaHei",sans-serif}
 main{width:min(1060px,94%);margin:38px auto}section{border-radius:18px;padding:24px;background:white;border:1px solid #d9e4dc;margin-block:15px}h1,h2,p{margin:0 0 10px}h1{font-size:30px}p{color:#516761}small{font-weight:bold;letter-spacing:2px}a{display:inline-block;color:#136353;margin-right:12px;margin-block:4px;text-decoration:underline;text-underline-offset:4px}
 .go{background:#12594b;color:white;padding:9px 14px;border-radius:8px;text-decoration:none}.intro{background:#103f37;color:#fff}.intro p{color:#c3ddd3}.intro a{color:white}.intro .go{color:#15443a;background:#d9f4dc}
 details{margin-top:12px;cursor:pointer}img{max-width:100%;max-height:910px;display:block;margin:14px auto;border:1px solid #dee6e0}nav{padding:9px 0}footer{color:#566b66}</style></head>
 <body><main><section class="intro"><small>T05　/　蜂鸟创意</small><h1>活动执行 · 双场地联验</h1>
 <p>解压后用 Chrome 或 Edge 打开。先进入离线工作台，再从下方选择输入与核对目标。历史单据、设计稿与现场图请只在可信设备上处理。</p>'''
 content+='<a class="go" href="双场地离线工作台.html#A/'+keys[0]+'">开始离线操作</a>'
 if len(keys)>1:content+='<a href="00-四题验收手册.pdf">四题验收手册</a><a href="联验记录/同一项目联动.json">同项目复测记录</a>'
 content+='</section>'
 for k in keys:
  info=docs[k];d=folder(k);path=d.name
  content+=f'<section><small>#{k}　/　{names[k]}</small><h2>{info[0]}</h2><p>{info[-1]}</p><a class="go" href="双场地离线工作台.html#A/{k}">本机运行</a><a href="{url}#A/{k}">打开网页</a><a href="{path}/一页说明.pdf">一页说明</a>'
  if k=='28':content+=f'<a href="{url}#A/28/phone">手机拍照入口</a>'
  if k=='26':content+='<a href="双场地离线工作台.html#B/26">切到场地 B</a>'
  content+='<nav>'
  for f,title in samples[k]:
   assert (d/f).is_file(),f
   content+=f'<a href="{path}/{f}">{title}</a>'
  content+='</nav><details><summary>查看 5 张实测截图</summary>'
  for f in sorted((d/'关键截图').glob('*.png')):content+=f'<p>{f.stem}</p><img loading="lazy" src="{path}/关键截图/{f.name}" alt="{f.stem}">'
  content+='</details></section>'
 return content+'<footer>定制测试案例与模拟素材，仅用于演示。报价须确认口径，印刷须签样，现场须人工复核。网页入口需要网络，离线入口内置全部执行组件。</footer></main></body></html>'
(root/'打开索引.html').write_text(landing(list(names)),'utf8')
text(root/'先读我.txt','''先解压，再双击“打开索引.html”。可先验 27，再验 29、28，最后用 26 串联。四题分别含一页说明和五张关键截图。
离线工作台为自包含 HTML，使用 Chromium 测试，建议用新版 Edge 或 Chrome。公网入口 https://projects.wuduoyi.cn/t05/review/studio.html#A/27 。旧版云端业务项目及其工作区与本地验收项目隔离。
浏览器保留两场的参数与当前设备上的打卡记录。外部表格、上传图纸、场地照、定稿替换只在当前页面内存中使用，切换场地或刷新前请先导出。不得公开内部交接文件。
一笔变更的联动复测
A 厅可用墙宽 5 m、净高 3 m，要求 4 m 高。自动收至 5 × 2.6 m。两种喷绘调至 80 元，税率 3%，合计 4,793.62 元。到 27 导入三表，换入仅将 P01 改成 75 元的价表，确认同步项目，含税 4,726.67 元。29 的 M01 成品框为 5000 × 2600 mm。28 沿用该尺寸。再次缩窄主墙时旧打卡转待复核。
真实边界
这里使用指定样本和新增测试文件。自动化耗时不代表人工录入时间。手机拍照步骤用模拟移动界面与相机文件选择器验证。没有在真实工地部署、印厂试印、完成商务签约或向赛事平台提交。
''')
def pack(zfile,keys):
 allkeys=len(keys)>1
 app='双场地离线工作台.html'
 with zipfile.ZipFile(zfile,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=7) as z:
  for f in sorted(root.rglob('*')):
   if not f.is_file():continue
   rel=f.relative_to(root);head=rel.parts[0]
   if allkeys:z.write(f,rel);continue
   if head=='组件授权' or head==folder(keys[0]).name:z.write(f,rel)
  if not allkeys:
   start=keys[0]
   code=(root/app).read_text('utf8')
   assert "step=Number(location.hash.split('/')[1])||26" in code
   code=code.replace("step=Number(location.hash.split('/')[1])||26","step=Number(location.hash.split('/')[1])||"+start)
   z.writestr(app,code.encode('utf8'));z.writestr('打开索引.html',landing(keys).encode('utf8'))
 with zipfile.ZipFile(zfile) as z:
  assert z.testzip() is None
  print(zfile.name,len(z.namelist()),zfile.stat().st_size)
for k in names:
 pack(single/('T05-'+folder(k).name+'.zip'),[k])
pack(ROOT/'T05-全流程联验增强版.zip',list(names))

