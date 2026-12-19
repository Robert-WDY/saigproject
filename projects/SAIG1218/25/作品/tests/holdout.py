from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import json,random
rng=random.Random(9284)
dest=Path(__file__).resolve().parents[1]/'holdout'
dest.mkdir(exist_ok=True)
cases=[]
for i,s in enumerate(['AI生成','AI 生成','这是一张AI生成图片','AI合成','AI GENERATED','人工智能生成','由 AI 生成','人工智能生成合成','AI-generated','AIGC','AI应用课','景观设计','AI 展览','AID','手绘','冬日','武汉长江大桥','城市日记','江岸区','']):
    w,h=rng.choice([(1080,720),(700,950),(900,900)])
    im=Image.new('RGB',(w,h),'#182d45')
    d=ImageDraw.Draw(im)
    for j in range(55):
        x,y=rng.randrange(w),rng.randrange(h)
        r=rng.randrange(10,150)
        d.ellipse((x-r,y-r,x+r,y+r),fill=rng.choice(['#ff7844','#213758','#d9deca','#edc85a','#487b91']))
    f=ImageFont.truetype('C:/Windows/Fonts/'+rng.choice(['msyh.ttc','simhei.ttf','msyhbd.ttc']),rng.randrange(21,41))
    width=d.textlength(s,font=f)+44
    x,y=rng.choice([20,w-width-20]),rng.choice([20,h-90])
    if s:
        d.rectangle((x,y,x+width,y+61),fill=['white','#101d25'][i%2])
        d.text((x+22,y+30),s,font=f,anchor='lm',fill=['#101d25','white'][i%2])
    name=f'{rng.getrandbits(32):08x}'+rng.choice(['.jpg','.png'])
    im.save(dest/name,quality=87)
    cases.append(dict(name=name,label=s,visible=i<10))
rng.shuffle(cases)
(dest/'truth.json').write_text(json.dumps(cases,ensure_ascii=False,indent=2),encoding='utf8')
