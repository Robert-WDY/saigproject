from pathlib import Path
import base64
d=Path(__file__).parent
s=(d/'模板.html').read_text('utf8')
for i in [0,1]:
 name=str(i)+'.jpg'
 s=s.replace("photo:'"+name+"'","photo:'data:image/jpeg;base64,"+base64.b64encode((d/name).read_bytes()).decode()+"'")
(d/'index.html').write_text(s,'utf8')
