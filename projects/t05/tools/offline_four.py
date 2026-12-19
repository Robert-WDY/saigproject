from pathlib import Path
import re,shutil
d=Path('T05-联验增强交付');d.mkdir(exist_ok=True)
w=Path('web/review')
html=(w/'studio.html').read_text(encoding='utf8').replace('<link rel="stylesheet" href="st.css">','<style>'+(w/'st.css').read_text(encoding='utf8')+'</style>').replace('href="../" id="back"','href="#top" id="back"').replace('/ 项目总览','/ 双场地离线版')
scripts=re.findall('<script defer src="(.*?)"></script>',html)
html=re.sub('<script defer src=".*?"></script>','',html).replace('</body>', ''.join('<script>'+(w/p).read_text('utf8').replace('</script','<\\/script')+'</script>\n' for p in scripts)+'</body>')
(d/'双场地离线工作台.html').write_text(html,'utf8')
lic=d/'组件授权';lic.mkdir(exist_ok=True)
for f in [Path('demo/OFL.txt'),w/'MicroPython-LICENSE.txt',w/'qr-LICENSE.txt',w/'../vendor/SheetJS-LICENSE.txt',w/'vendor/fflate-LICENSE.txt']:shutil.copyfile(f,lic/f.name)
print(len(html),scripts)
