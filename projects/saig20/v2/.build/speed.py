from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,tarfile,subprocess,json
out=Path('fast');out.mkdir(exist_ok=True)
def read(n):return Path('public',n).read_text('utf8')
with sync_playwright() as pw:
 b=pw.chromium.launch()
 p=b.new_page()
 def mini(name,width):
  p.goto(Path('public',name).resolve().as_uri())
  return p.evaluate('''async w=>{let img=document.images[0];await img.decode();let c=document.createElement("canvas");c.width=w;c.height=Math.round(w*img.naturalHeight/img.naturalWidth);let g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(img,0,0,w,c.height);return c.toDataURL("image/webp",.79)}''',width)
 home=read('index.html')
 for i in range(10):
  jpg=f'view{i}.jpg';uri=mini(jpg,510 if i<4 else 370)
  src=uri if i<2 else f'thumb{i}.webp'
  if i>=2:(out/src).write_bytes(base64.b64decode(uri.split(',')[1]))
  home=home.replace(f'src="{jpg}"',f'data-full="{jpg}" src="{src}"')
 home=home.replace("q('dialog img').src=e.src;", """const target=q('dialog img');target.src=e.src;const hd=new Image();hd.onload=()=>{if(target.src===e.src)target.src=hd.src};hd.src=e.dataset.full;""").replace("all('nav button')[1].addEventListener('click',loadEditor)","")
 (out/'index.html').write_text(home,'utf8')
 js=read('studio.js')
 thumbs={i:mini(i+'.jpg',200) for i in ['bowl','lift','roe','shop']}
 js='const thumbs='+json.dumps(thumbs)+';\n'+js.replace('src="\'+r.id+\'.jpg"','src="\'+thumbs[r.id]+\'"')
 (out/'studio.html').write_text(read('studio.html').replace('<script src="studio.js"></script>','<script>'+js+'</script>'),'utf8')
 print([(f.name,f.stat().st_size) for f in out.iterdir()])
with tarfile.open('fast.tgz','w:gz') as t:
 for f in out.iterdir():t.add(f,f.name)
cmd="""set -eu
cd /srv/public-projects
test "$(readlink www/saig20)" = /srv/example/releases/saig20-6f6a909bbd7c/www
d=$(mktemp -d /srv/example/releases/saig20-fast-XXXXXXXX)
chmod 755 "$d"
cp -aL www/saig20 "$d/www"
tar xzf - -C "$d/www"
chmod 644 "$d/www/"{*.html,*.webp}
ln -s "$d/www" "$d/link"
mv -Tf "$d/link" www/saig20
echo "$d"
"""
for i in range(4):
 r=subprocess.run(['ssh','-o','ConnectTimeout=7','isif-admin',cmd],input=Path('fast.tgz').read_bytes())
 if r.returncode!=255:break
