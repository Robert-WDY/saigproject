from pathlib import Path
import re,hashlib,shutil,json,tarfile,subprocess,sys
p=Path('v2/.build')
studio=Path('studio')
site=p/'public'
release=p/'deploy20'
html=(site/'index.html').read_text('utf8')
if 'studio.html' not in html:
 html=html.replace('<a href="guide.pdf"', '<a class="blue" href="studio.html">按需求生图</a><a href="guide.pdf"').replace('</style>',"""header .tools a.blue{background:#162f50;color:white}
 @media(max-width:1120px){header{flex-wrap:wrap}header nav{order:3;width:100%;justify-content:space-between}}
 @media(max-width:550px){header .tools{gap:4px}header .tools a{font-size:12px;padding:8px 6px}header strong{font-size:18px}header{gap:5px;padding:12px 3%}}
 </style>""")
(site/'index.html').write_text(html,'utf8')
shutil.copy(studio/'studio.html',site/'studio.html')
(site/'studio.js').write_text((studio/'studio.js').read_text('utf8').replace('__CATALOG__',(studio/'catalog.json').read_text('utf8')),encoding='utf8')
for i in ['bowl','lift','roe','shop']:shutil.copy(p/(i+'.jpg'),site/(i+'.jpg'))
code=Path('.build/stage20.py').read_text('utf8').replace('69881230','30478980').replace('/saig20.zip','/saig20-v2.zip').replace('f0992c8579663ccff54951b3acefc532974650e332c542a2b1a1655ab07f34ca','e09157b45c27620fa196965f8ece40d7dbfb5bb9cb493e13c30f2f03b104734a').replace('html|jpg','html|js|jpg')
(release/'stage20.py').write_text(code,encoding='utf8')
public=json.loads((release/'meta.json').read_text('utf8'))
public['description']='第 20 题｜门店参考图库、按需求生图、改价菜单、海报和小红书图文。'
(release/'meta.json').write_text(json.dumps(public,ensure_ascii=False),encoding='utf8')
with tarfile.open(p/'web20.tgz','w:gz') as t:
 for f in sorted(site.iterdir()):
  assert f.suffix in {'.html','.jpg','.png','.js'} and f.is_file() and not f.is_symlink()
  if f.suffix in {'.html','.js'}:
   assert not re.search(r'file:///|\\\\Users|sk-[a-zA-Z0-9]{12,}|owner.key|gateway.key|wxid_',f.read_text('utf8'))
  t.add(f,'www/'+f.name)
 for f in release.iterdir():t.add(f,f.name)
cmd=Path('.build/publish20.py').read_text('utf8').replace('69881230','30478980').replace('stat -c %s saig20.zip','stat -c %s saig20-v2.zip').replace('test ! -e /srv/example/www/saig20','test "$(readlink /srv/example/www/saig20)" = "/srv/example/releases/saig20-368ee4d8a1ad/www"')
(p/'publish20.py').write_text(cmd,encoding='utf8')
print('site',(p/'web20.tgz').stat().st_size,hashlib.sha256((site/'index.html').read_bytes()).hexdigest())

