from PIL import Image
from pathlib import Path
out=Image.new('RGB',(1260,1260),'#ddd')
for i,f in enumerate(sorted(Path('saig20/预览').glob('*.png'))+sorted(Path('saig20/图文').glob('*.png'))):
 im=Image.open(f);im.thumbnail((410,565) if i<3 else (205,325))
 out.paste(im,((i*420,0) if i<3 else ((i-3)%6*210,575+(i-3)//6*330)))
out.save('contact.jpg',quality=92)
