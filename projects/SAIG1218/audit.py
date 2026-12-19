from team import *
for i in sys.argv[1:]:
 d=root/i
 source='\n'.join(p.name+'\n'+p.read_text('utf8') for p in (d/'合同.md',d/'评测.js',d/'实测.json'))
 source+='\n'+(d/'index.html').read_text('utf8').split('<script>')[-1][:48000]
 msg=ask(i,'评测集审计员','只做静态独立审计。对照合同、程序和现有实测，指出评测集会错误放过的风险，最重要的反例、证据限制、如何补测，区分实际缺陷和未覆盖。不照抄开发者，不臆测未看到的UI。只给中文结论，300字内。',source,'codex')
 (d/'交叉审计.md').write_text(msg,encoding='utf8')

