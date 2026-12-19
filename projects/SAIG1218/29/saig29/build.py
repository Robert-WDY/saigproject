from pathlib import Path
import csv, math, re, io, sys, tempfile, os, hashlib
import pymupdf as pdf
from PIL import Image
MM=72/25.4
ROOT=Path(__file__).resolve().parent
HEADER=['编号','设计稿','宽mm','高mm','出血mm','材质']
def read_table(root=ROOT):
    with (root/'尺寸表.csv').open('r',encoding='utf-8-sig',newline='') as stream:
        tab=csv.DictReader(stream)
        if tab.fieldnames!=HEADER: raise ValueError('模板列名或顺序错误')
        seen=set();rows=[]
        for n,r in enumerate(tab,2):
            if None in r or not all(v and v.strip() for v in r.values()): raise ValueError(f'第{n}行字段不完整')
            code,name,w,h,b,material=[v.strip() for v in r.values()]
            if not re.fullmatch('[A-Za-z][A-Za-z0-9_-]{0,19}',code) or code.lower() in seen or re.fullmatch('CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]',code,re.I):raise ValueError('编号非法或重复 '+code)
            seen.add(code.lower())
            w,h,b=map(float,(w,h,b))
            if not (30<=w<=1500 and 30<=h<=1500 and 1<=b<=10): raise ValueError(code+' 尺寸超界')
            if len(material)>26 or any(c in material for c in '\r\n'):raise ValueError(code+' 材质长度或格式错误')
            src=(root/'稿件'/name).resolve()
            if src.parent!=(root/'稿件').resolve() or not src.is_file() or src.name!=name: raise ValueError(code+' 请将设计稿直接放在稿件目录')
            rows.append((code,name,w,h,b,material))
        if not rows:raise ValueError('尺寸表为空')
        return rows
def compose(root,row,dest):
    code,name,w,h,b,mat=row
    margin=14
    bleed=pdf.Rect(margin,margin,margin+w+2*b,margin+h+2*b)*MM
    trim=pdf.Rect(margin+b,margin+b,margin+w+b,margin+h+b)*MM
    out=pdf.open();page=out.new_page(width=(w+2*(b+margin))*MM,height=(h+2*(b+margin))*MM)
    page.set_trimbox(trim);page.set_bleedbox(bleed)
    src=root/'稿件'/name
    def fit(sw,sh):
        aspect=sw/sh;target=bleed.width/bleed.height
        if abs(aspect/target-1)<=.001:return False
        if abs(aspect/(w/h)-1)>.001:raise ValueError(code+' 稿件比例须匹配成品或含出血尺寸')
        return True
    if src.suffix.lower()=='.pdf':
        with pdf.open(src) as art:
            if len(art)!=1 or art.needs_pass: raise ValueError(code+' 仅收未加密单页 PDF')
            pg=art[0]
            if pg.get_image_info() or not pg.get_drawings(): raise ValueError(code+' 仅收纯矢量 PDF，位图请直接用 PNG/JPG')
            crop=fit(pg.rect.width,pg.rect.height)
            area=pg.rect
            if crop:
                factor=min(area.width/bleed.width,area.height/bleed.height)
                dx=(area.width-factor*bleed.width)/2;dy=(area.height-factor*bleed.height)/2
                area=pdf.Rect(dx,dy,area.width-dx,area.height-dy)
            page.show_pdf_page(bleed,art,0,clip=area,keep_proportion=False)
            quality='矢量'+(' · 居中扩边' if crop else '')
    elif src.suffix.lower() in ('.png','.jpg','.jpeg'):
        with Image.open(src) as im:
            if im.mode not in ('RGB','L') or 'transparency' in im.info:raise ValueError('请先平铺透明度，保存 RGB 或灰度')
            crop=fit(im.width,im.height)
            dpi=min(im.width/(w+2*b),im.height/(h+2*b))*25.4
            if dpi<300:raise ValueError(f'{code} 有效分辨率 {dpi:.1f} ppi，低于 300')
            quality=f'{dpi:.1f} ppi'
            if crop:
                from PIL import ImageOps
                dims=(round(dpi*(w+2*b)/25.4),round(dpi*(h+2*b)/25.4))
                result=ImageOps.fit(im,dims,method=Image.Resampling.LANCZOS)
                data=io.BytesIO();result.save(data,'PNG')
                dpi=min(dims[0]/(w+2*b),dims[1]/(h+2*b))*25.4
                if dpi<300:raise ValueError(code+' 裁切后不足 300 ppi')
                quality=f'{dpi:.1f} ppi · 居中扩边'
                page.insert_image(bleed,stream=data.getvalue(),keep_proportion=False)
            else:page.insert_image(bleed,filename=str(src),keep_proportion=False)
    else: raise ValueError('仅支持矢量 PDF 或 JPG、PNG')
    for sx,x in [(-1,trim.x0),(1,trim.x1)]:
        for sy,y in [(-1,trim.y0),(1,trim.y1)]:
            for dx,dy in [(sx,0),(0,sy)]:
                def at(d):return (x+dx*MM*(b+d),y+dy*MM*(b+d))
                page.draw_line(at(1),at(5),color=(0,0,0),width=.3)
    page.insert_font(fontname="labels",fontbuffer=pdf.Font("cjk").buffer)
    page.insert_font(fontname="bold",fontbuffer=pdf.Font("hebo").buffer)
    label=f'{code}   {w:g} x {h:g} mm   BLEED +{b:g} mm'
    width=page.rect.width-12*MM
    page.insert_text((6*MM,6*MM),label,fontname='bold',fontsize=min(9,width/pdf.get_text_length(label,fontname='hebo',fontsize=1)))
    label='材质 '+mat+'  /  '+quality
    page.insert_text((6*MM,page.rect.height-4*MM),label,fontname='labels',fontsize=min(9,width/len(label)))
    out.subset_fonts()
    out.save(dest/(code+'.pdf'),garbage=4,deflate=True);out.close()
    return quality
def build(root=ROOT):
    rows=read_table(root)
    folder=root/'成品';folder.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        records=[]
        for r in rows:records.append((*r,compose(root,r,Path(tmp))))
        for code,*_ in records:os.replace(Path(tmp)/(code+'.pdf'),folder/(code+'.pdf'))
    print(f'完成 {len(rows)} 份，输出到「成品」。请以本次尺寸表为准。')
    return records
if __name__=='__main__':build()
