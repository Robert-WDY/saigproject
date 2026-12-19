"""T05 offline press. CPython 3 / MicroPython. No network or external document execution.
Vector jobs require only the standard library. Install Pillow for --replace.
"""
import json
import gc

def num(v):
    if isinstance(v,int):
        return str(v)
    t=('%.7f'%v).rstrip('0').rstrip('.')
    return '0' if t in ('-0','') else t

def ns(*values):
    return ' '.join([num(v) for v in values])

def rgb(color,stroke=False):
    return ns(*[int(color[i:i+2],16)/255 for i in (1,3,5)])+(' RG' if stroke else ' rg')

def vector(path):
    # Strict subset emitted by the design editor and fontTools SVGPathPen.
    for c in 'MLHVQCZ':
        path=path.replace(c,' '+c+' ')
    parts=path.split()
    i=0
    x=y=0
    result=[]
    cmd=''
    while i<len(parts):
        if parts[i] in ('M','L','H','V','Q','C','Z'):
            cmd=parts[i]
            i+=1
        if cmd=='Z':
            result.append('h')
            cmd=''
            continue
        if cmd=='C':
            a=[float(v) for v in parts[i:i+6]]
            result.append(ns(*a)+' c')
            x,y=a[-2:]
            i+=6
        elif cmd=='Q':
            cx,cy,nx,ny=[float(v) for v in parts[i:i+4]]
            result.append(ns((x+2*cx)/3,(y+2*cy)/3,(nx+2*cx)/3,(ny+2*cy)/3,nx,ny)+' c')
            x,y=nx,ny
            i+=4
        elif cmd in ('M','L','H','V'):
            if cmd!='V':
                x=float(parts[i]);i+=1
            if cmd!='H':
                y=float(parts[i]);i+=1
            result.append(ns(x,y)+(' m' if cmd=='M' else ' l'))
            cmd='L' if cmd=='M' else cmd
        else:
            raise ValueError('Invalid vector command')
    return '\n'.join(result)

def outline(text,x,y,size,color,glyphs,cache,limit=None):
    width=sum([glyphs[ch][0] for ch in text])*size/1000
    if limit and width>limit:
        size*=limit/width
    out=[rgb(color)]
    for ch in text:
        advance,path=glyphs[ch]
        if path:
            if ch not in cache:
                cache[ch]=vector(path)
            out.append('q '+ns(size/1000,0,0,size/1000,x,y)+' cm\n'+cache[ch]+'\nf Q')
        x+=advance*size/1000
    return '\n'.join(out)

def preflight(job,pixel=None):
    w,h,b=job['w'],job['h'],job['b']
    if min(w,h,b,job['q'],job['dpi'])<=0 or max(w,h)>30000 or job['sides'] not in (1,2):
        raise ValueError('Invalid size or quantity')
    if not pixel:
        return 'VECTOR'
    px,py=pixel['px'],pixel['py']
    dpi=min(px*25.4/w,py*25.4/h)
    if dpi<job['dpi']:
        raise ValueError('%s  %.2f DPI < %d DPI'%(job['id'],dpi,job['dpi']))
    if abs(px*h-py*w)*200>=py*w:
        raise ValueError('Aspect ratio mismatch')
    if job.get('bottom',0) and not pixel.get('safe'):
        raise ValueError('M05 bottom 100 mm must be confirmed')
    return '%.1f DPI'%dpi

def draw(job,glyphs,n,unit,pix,kind):
    w,h,b=job['w'],job['h'],job['b']
    o=12+b
    W,H=w+o*2,h+o*2
    cache={}
    # All draw commands use millimetres, with origin at upper-left corner.
    ops=['q '+ns(unit,0,0,-unit,0,H*unit)+' cm','q '+ns(12,12,w+2*b,h+2*b)+' re W n']
    if pix:
        ops.append('q '+ns(w+2*b,0,0,-(h+2*b),12,H-12)+' cm /Im Do Q')
    else:
        ops.append('1 0 0 1 '+ns(o,o)+' cm')
        for op in job['pages'][n]:
            k,x,y,a,v,c=op
            if k=='rect':
                ops.append(rgb(c)+' '+ns(x,y,a,v)+' re f')
            elif k=='text':
                if y>h-job.get('bottom',0):
                    raise ValueError('Text in bottom safety area')
                ops.append(outline(a,x,y,v,c,glyphs,cache,w-x-w*.04))
            elif k=='path':
                ops.append(rgb(c,True)+' '+num(v)+' w '+vector(a)+' S')
            else:
                raise ValueError('Unknown artwork element')
    ops.append('Q 0 0 0 RG 0.12 w')
    def mark(x,y,X,Y):
        ops.append(ns(x,y)+' m '+ns(X,Y)+' l S')
    for x,dx in ((o,-1),(w+o,1)):
        for y,dy in ((o,-1),(h+o,1)):
            mark(x+dx*(b+1),y,x+dx*(b+7),y)
            mark(x,y+dy*(b+1),x,y+dy*(b+7))
    if job.get('bottom',0):
        yy=H-o-job['bottom']
        mark(2,yy,10,yy);mark(W-2,yy,W-10,yy)
    title='%s  %s   %s x %s mm   出血 %s mm   %s'%(job['id'],job['name'],w,h,b,'背面' if n else '正面')
    note='%s / %s  %s 件  %s'%(job['material'],job['finish'],job['q'],kind)
    size=min(4,w/43)
    ops.append(outline(title,o,7,size,'#162d30',glyphs,cache,w))
    ops.append(outline(note,o,H-4,size,'#162d30',glyphs,cache,w))
    ops.append('Q')
    return '\n'.join(ops).encode()

def render(job,glyphs,output,pixel=None,pixel_path=None):
    kind=preflight(job,pixel)
    w,h,b=job['w'],job['h'],job['b']
    margin=b+12
    W,H=w+margin*2,h+margin*2
    scale=1
    while max(W,H)*72>14400*25.4*scale:
        scale+=1
    unit=72/(25.4*scale)
    def box(off):
        return '['+ns(off*unit,off*unit,(W-off)*unit,(H-off)*unit)+']'
    pages=job['sides']
    image_id=3+pages*2
    with open(output,'wb') as f:
        offsets=[]
        def put(s):
            f.write(s.encode())
        def begin():
            offsets.append(f.tell())
            put('%d 0 obj\n'%len(offsets))
        f.write(b'%PDF-1.7\n%\xe2\xe3\xcf\xd3\n')
        begin()
        put('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
        begin()
        kids=' '.join(['%d 0 R'%(3+n*2) for n in range(pages)])
        put('<< /Type /Pages /Count %d /Kids [%s] >>\nendobj\n'%(pages,kids))
        resource='/XObject << /Im %d 0 R >>'%image_id if pixel else ''
        for n in range(pages):
            data=draw(job,glyphs,n,unit,pixel,kind)
            begin()
            put('<< /Type /Page /Parent 2 0 R /UserUnit %d /MediaBox %s /TrimBox %s /BleedBox %s '%(scale,box(0),box(margin),box(12)))
            put('/Resources << %s >> /Contents %d 0 R >>\nendobj\n'%(resource,4+n*2))
            begin()
            put('<< /Length %d >>\nstream\n'%len(data))
            f.write(data)
            put('\nendstream\nendobj\n')
            del data
        if pixel:
            begin()
            put('<< /Type /XObject /Subtype /Image /Width %d /Height %d /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length %d >>\nstream\n'%(pixel['width'],pixel['height'],pixel['length']))
            size=0
            with open(pixel_path,'rb') as src:
                while True:
                    chunk=src.read(32768)
                    if not chunk:
                        break
                    f.write(chunk)
                    size+=len(chunk)
            if size!=pixel['length']:
                raise ValueError('Incomplete raster')
            put('\nendstream\nendobj\n')
        begin()
        put('<< /Producer (T05 Python Press) /Title (%s - %s x %s mm - bleed %s mm) >>\nendobj\n'%(job['id'],w,h,b))
        start=f.tell()
        total=len(offsets)+1
        put('xref\n0 %d\n0000000000 65535 f \n'%total)
        for off in offsets:
            put('%010d 00000 n \n'%off)
        put('trailer\n<< /Size %d /Root 1 0 R /Info %d 0 R >>\nstartxref\n%d\n'%(total,total-1,start))
        put('%%EOF\n')
    return kind

def browser_run():
    gc.collect()
    with open('/input.json') as f:
        job=json.load(f)
    render(job,press_glyphs,'/print.pdf',job.get('pixel'),'/rgb.z')
    gc.collect()

def cli():
    import argparse,os,re,sys,zlib,tempfile
    from pathlib import Path
    parser=argparse.ArgumentParser(description='场记本地 Python 印前出稿')
    parser.add_argument('--jobs',default=str(Path(__file__).with_name('jobs.json')))
    parser.add_argument('--out',default='Python印刷结果')
    parser.add_argument('--only')
    parser.add_argument('--replace',nargs=2,metavar=('ID','PNG_OR_JPG'))
    parser.add_argument('--bottom-safe',action='store_true')
    args=parser.parse_args()
    src=Path(args.jobs)
    dataset=json.loads(src.read_text('utf8'))
    dest=Path(args.out)
    ids=[j['id'] for j in dataset['jobs']]
    for req in [args.only,args.replace[0] if args.replace else None]:
        if req is not None and req not in ids:
            parser.error('找不到编号 '+req)
    if args.only and args.replace and args.only!=args.replace[0]:
        parser.error('换稿编号与导出编号不同')
    with tempfile.TemporaryDirectory() as tmp:
        batch=[]
        for job in dataset['jobs']:
            id=job['id']
            if args.only and id!=args.only:
                continue
            if not re.fullmatch('M[0-9]{2}',id) or not re.fullmatch(r'[\w .()（）-]+',job['filename']):
                raise ValueError('非法文件名')
            px=job.get('pixel')
            img_file=src.parent/(id+'.rgb.z')
            if args.replace and id==args.replace[0]:
                from PIL import Image,ImageOps
                with Image.open(args.replace[1]) as im:
                    if im.format not in ('PNG','JPEG'):
                        raise ValueError('仅支持 PNG / JPEG')
                    im=ImageOps.exif_transpose(im)
                    w,h=im.size
                    px={'px':w,'py':h,'safe':args.bottom_safe}
                    preflight(job,px)
                    x=(w*job['b']+job['w']-1)//job['w']
                    y=(h*job['b']+job['h']-1)//job['h']
                    canvas=Image.new('RGB',(w+x*2,h+y*2),'white')
                    rgba=im.convert('RGBA')
                    canvas.paste(rgba,(x,y),rgba)
                    if id!='M01':
                        for side in (0,1):
                            top=y+side*(h-1)
                            canvas.paste(canvas.crop((x,top,x+w,top+1)).resize((w,y)),(x,side*(h+y)))
                            left=x+side*(w-1)
                            canvas.paste(canvas.crop((left,0,left+1,canvas.height)).resize((x,canvas.height)),(side*(w+x),0))
                    packed=zlib.compress(canvas.tobytes(),5)
                    img_file=Path(tmp)/(id+'.rgb.z')
                    img_file.write_bytes(packed)
                    px.update(width=canvas.width,height=canvas.height,length=len(packed))
            pdf=Path(tmp)/(job['filename']+'.pdf')
            print(id,render(job,dataset['glyphs'],str(pdf),px,str(img_file)))
            batch.append(pdf)
        dest.mkdir(parents=True,exist_ok=True)
        for f in batch:
            target=dest/f.name
            target.write_bytes(f.read_bytes())
        print('已在本地生成 %d 份 PDF'%len(batch))

if __name__=='__main__' and not globals().get('_IN_BROWSER'):
    try:
        cli()
    except (ValueError,KeyError,OSError,ImportError) as e:
        import sys
        print('拦截，未发布本批文件 / '+str(e),file=sys.stderr)
        sys.exit(2)
