from pathlib import Path
import json,shutil
base=Path('墨检-场景手测')
shutil.copyfile('墨检-手动测试/参考记录/B-网页导出.csv',base/'参考记录/E-网页导出.csv')
s=Path('手测打包.py').read_text('utf8').replace('墨检-手动测试','墨检-场景手测').replace('墨检-快速上手4张.zip','墨检-复杂场景20张.zip').replace('A-快速上手4张','B-复杂场景20张').replace("enumerate('ABCD')","enumerate('ABCDE')").replace('Array.from(document.images)','Array.from(document.querySelectorAll("'+ "#list img"+'"))')
s=s.replace('Array.from(document.querySelectorAll("#list img"))',"Array.from(document.querySelectorAll('#list img'))")
s=s.replace(" p.locator('nav button').first.click()",''' p.locator('nav button').nth(1).click()
 p.locator('article img').first.click()
 assert p.locator('dialog').is_visible()
 p.keyboard.press('Escape');p.evaluate('document.activeElement.blur()')
 p.wait_for_function("Array.from(document.querySelectorAll('#list img')).every(im=>im.naturalWidth>0)")
 p.add_style_tag(content="""#list{grid-template-columns:repeat(4,1fr);gap:10px;padding:10px}body{max-width:1280px}article img{height:155px;object-fit:contain}article{padding:6px;font-size:12px}article a{text-decoration:none}""")
 p.locator('#list').screenshot(path=base/'B组图片一览.png')
 p.locator('nav button').first.click()''')
s=s.replace("for f in sorted(sub.rglob('*')):", """if sub!=base:
   z.write(base/'CDLA-Permissive-2.0.txt','资料/CDLA-Permissive-2.0.txt')
   z.write(base/'来源与预期结果.csv','资料/来源与预期结果.csv')
  for f in sorted(sub.rglob('*')):""")
exec(s)


