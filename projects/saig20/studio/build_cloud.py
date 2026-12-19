from pathlib import Path
s=Path('.build/pre-direct.py').read_text('utf8')
s=s.replace('def picture(prompt):','def picture(prompt,size=None):').replace("response_format=\"url\",prompt=prompt)","response_format=\"url\",prompt=prompt,**({'size':size} if size else {}))")
s=s.replace('prompt=prompt),175)', '''prompt=prompt,**({'size':size} if size else {})),175)''')
s=s.replace('def generate(j,ref):',Path('studio/direct_backend.py').read_text('utf8')+'\ndef generate(j,ref):')
s=s.replace("  j['status']='painting';save(j)\n  prompt='参考材料","  if j.get('kind') not in ('poster','menu'):j['status']='painting';save(j)\n  prompt='参考材料")
s=s.replace('  data=picture(prompt)','  data=make_direct(j,ref,scene) if j.get("kind") in ("poster","menu") else picture(prompt)')
s=s.replace("  j['status']='error'\n finally:", """  j['status']='error'
  if str(e).startswith(('菜名','价格','请提供','请去掉')):j['message']=str(e)
 finally:""")
s=s.replace("('matching','painting')","('matching','planning','painting')").replace("now-j['time']>350","now-j['time']>450")
s=s.replace("  style=a.get('style',0)","  kind=a.get('kind','legacy')\n  if kind not in ['poster','menu','legacy']:return self.send({},400)\n  style=a.get('style',0)").replace("not 0<=style<len(styles)","not (-1 if kind!='legacy' else 0)<=style<len(styles)")
s=s.replace("len(brief.strip())<=180","len(brief.strip())<=(1300 if kind=='menu' else 420)").replace('请仅描述本店画面、构图、色彩和光线，限180字。','描述过长或含不适用的内容，请检查需求。')
s=s.replace("'parent':parent,'style':style","'parent':parent,'style':style,'kind':kind")
Path('studio/server.py').write_text(s,encoding='utf8')


