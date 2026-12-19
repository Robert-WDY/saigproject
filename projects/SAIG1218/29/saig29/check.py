"""Measure final PDFs from the CSV, independently of writer geometry."""
from pathlib import Path
import csv,json,math
import pymupdf as pdf
from PIL import Image
def verify(root,examples=False):
    data=[]
    with (root/'尺寸表.csv').open(encoding='utf-8-sig') as f:rows=list(csv.reader(f))[1:]
    def mm(x):return x*25.4/72
    def near(a,b):return abs(a-b)<.015
    for code,name,w,h,b,material in rows:
        w,h,b=map(float,(w,h,b))
        dest=root/'成品'/(code+'.pdf')
        with pdf.open(dest) as doc:
            assert len(doc)==1
            page=doc[0];T=page.trimbox;B=page.bleedbox;M=page.mediabox
            edge=[mm(abs(a-bv)) for a,bv in zip(T,B)]
            actual=[mm(T.width),mm(T.height),*edge,mm(M.width),mm(M.height)]
            assert all(near(a,v) for a,v in zip(actual,[w,h,b,b,b,b,w+2*b+28,h+2*b+28])),(code,actual)
            text=page.get_text().replace(' ','')
            assert material.replace(' ','') in text and code in text and f'BLEED+{b:g}mm' in text,(code,text)
            marks=[v['items'][0] for v in page.get_drawings() if len(v['items'])==1 and v['items'][0][0]=='l' and near(v['width'],.3)]
            expected=[]
            for x,s in [(T.x0,-1),(T.x1,1)]:
                for y,t in [(T.y0,-1),(T.y1,1)]:
                    for dx,dy in [(s,0),(0,t)]:
                        expected.append([mm(x)+dx*(b+1),mm(y)+dy*(b+1),mm(x)+dx*(b+5),mm(y)+dy*(b+5)])
            for line in expected:
                assert any(all(near(mm(j),k) for j,k in zip([*a,*c],line)) for _,a,c in marks),code
            images=page.get_image_info()
            for image in images:
                bounds=pdf.Rect(image['bbox'])
                assert min(image['width']*72/bounds.width,image['height']*72/bounds.height)>=299.99
            if examples:
                assert not images and all(v[1]!='n/a' for v in page.get_fonts())
                pix=page.get_pixmap(clip=B,alpha=True)
                for q in (.2,.5,.8):
                    x=int(pix.width*q);y=int(pix.height*q)
                    for pt in [(2,y),(pix.width-3,y),(x,2),(x,pix.height-3)]:assert pix.pixel(*pt)[3]>240,(code,pt)
            data.append(dict(id=code,size_mm=[round(v,3) for v in actual[:2]],bleed_mm=[round(v,3) for v in edge],sheet_mm=[round(v,3) for v in actual[-2:]],marks=8,material=material,images=len(images)))
    (root/'预检.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),'utf8')
    print('PASS',len(data),'PDF dimensions, bleed, trim marks and material labels')
    return data
if __name__=='__main__':verify(Path(__file__).resolve().parent,True)
