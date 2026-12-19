from pathlib import Path
import json,sys,shutil,zipfile
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
out=root/'开放版交付'
audit=out/'自查'
reports=[]
for mode in ('开放访谈','开放选择'):
 p=root/'验收'/(mode+'.json')
 e=json.loads(p.read_text());a=e['body']['r']['agent']
 assert a.get('review','').startswith('AI 已对照')
 assert all('建议改为' not in k['flow'] and '引用无关' not in k['flow'] for k in a['plans'])
 assert len(set(s['url'] for s in a['sources']))>=2
 reports.append(a)
 shutil.copyfile(p,audit/p.name)
seconds=json.loads((root/'验收/开放耗时.json').read_text())['seconds']
checked=json.loads((audit/'引用复查.json').read_text())
assert len(checked)==5
assert all(row['quote_verified'] and row['same_hash'] for e in checked for row in e['checks'])
assert all(checked[i+3]['checks'][0]['hash']==reports[i]['sources'][0]['hash'] for i in range(2))
n=sum(len(e['checks']) for e in checked)
u=len({r['url'] for e in checked for r in e['checks']})
(out/'先看这里.txt').write_text(f"""问策　|　第 31 题　企业 AI 转型快速诊断
在线体验　https://projects.wuduoyi.cn/saig31/
使用说明　https://projects.wuduoyi.cn/saig31/help.html
五分钟演示　https://projects.wuduoyi.cn/saig31/guide.html

从一个真实困扰开始。先删除隐私和商业敏感信息。联网访谈和调研会使用云端模型。可在对话里要求出报告，打开实施方案查看三个备选，点资料编号回到原文。导出 PDF 便于阅读，导出 HTML 可以复制文字并保留检索与访谈记录。报告默认保存在当前浏览器。

样例企业为虚构。三份示范报告由联网生成的快照整理，已编辑措辞和实施建议，非现场生成的原始输出。外部企业案例是厂商自述。材料能证明公开做法存在，不能证明对本企业有效。费用仅为基于示例费率与估计人日的测算。使用前请结合实际人员、资料、权限和成本复核。

完整解压后可打开「离线备用/index.html」查看样例和逐项试算。离线没有 AI 检索。五张关键截图来自线上对话实测。自查目录保留两种入口的实测输出、费率来源与摘录核对结果。演示指南供现场讲解，未录制视频。
""",encoding='utf-8-sig')
log=f"""# 问策开放访谈版自查

2026-12-18　公网静态版本 saig31-9e8416eb99c8，接口协议 open1。

自动化使用虚构输入。在公网浏览器提交两轮双仓库存描述，从打开页面至对话内出现报告耗时 {seconds} 秒，含请求等待，不计真实客户思考时间。继续追问人日含义后仍可见原报告，刷新并从历史重开编号一致。逐项选择另测零售客户咨询并进入对话。原始输出见同目录 JSON。没有覆盖全部行业或真实用户签收。

"""
for mode,a in zip(('对话','逐项'),reports):
 t=a['audit']
 log+=f"## {mode}入口\n\n{a['title']}。检索与筛选用时 {t['seconds']} 秒，发出 {len(t['log'])} 个查询，读取 {t['read']} 份，引用 {len(a['sources'])} 份。{t['reason']}。\n\n"
log+=f"""## 可追溯性

三份示范与两份公网记录共 {n} 条摘录，涉及 {u} 个不同网址。重新取回网页正文或研究摘要，逐条比对摘录及提取文本的 SHA-256。费率另查基准表第 13 页及第 14 页表注。复查仅确认原文与快照，不证明模型理解无误，亦不承诺网站以后仍可访问。每项工时和预留比例是估计，不能视为厂商报价。

## 边界

仅检索指定发布渠道。两轮、六条查询、十二份资料，检索及筛选上限 28 秒。模型未返回可靠结构、相关资料少于两份或请求超时可能无法成稿。实测中曾遇到资料不足和生成校验失败。另以离线测试验证提前停止、硬上限、同一原文重复引用及缺失引用的处理。

浏览器复核三份示范的 PDF 和 HTML 导出、PDF 外链、320 至 1366 像素宽度、亮暗外观、离线试算与样例。PDF 为带链接的图片版，文案查找请用 HTML。现场演示仍需人工完成。
"""
(audit/'验收说明.md').write_text(log,encoding='utf8')
assert len(list((out/'截图').glob('*.png')))==5
assert (audit/'费率核验.json').exists()
zipfileout=root.parent/'SAIG-31-问策-企业AI转型快速诊断.zip'
temp=root/'tmp/saig31-open.zip'
with zipfile.ZipFile(temp,'w',compression=zipfile.ZIP_DEFLATED) as z:
 for folder,pre in [(out,''),(root/'www','离线备用/')]:
  for p in folder.rglob('*'):
   if p.is_file():z.write(p,pre+p.relative_to(folder).as_posix())
with zipfile.ZipFile(temp) as z:
 assert z.testzip() is None
 folder=root/'tmp/check-archive-open'
 z.extractall(folder)
 print(len(z.namelist()),'files,',temp.stat().st_size,'bytes')
with sync_playwright() as w:
 b=w.chromium.launch()
 p=b.new_page(viewport=dict(width=390,height=844))
 for i in range(1,4):
  p.goto((folder/'离线备用/index.html').as_uri()+f'?sample={i}')
  assert p.locator('#openReport .design').count()==3
 b.close()
shutil.copyfile(temp,zipfileout)
print(log)
