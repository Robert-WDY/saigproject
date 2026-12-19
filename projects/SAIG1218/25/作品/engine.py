import base64,io,re,json,subprocess,threading,unicodedata,zlib,struct,hashlib
from pathlib import Path
from PIL import Image,ImageOps
ROOT=Path(__file__).resolve().parent
lock=threading.Lock()
worker=None

def recognize(im,scale):
    global worker
    b=io.BytesIO()
    scale=min(scale,1800/max(im.size))
    im.resize(tuple(max(1,int(x*scale)) for x in im.size)).save(b,'JPEG',quality=94)
    with lock:
        if worker is None or worker.poll() is not None:
            worker=subprocess.Popen(['powershell.exe','-NoProfile','-ExecutionPolicy','Bypass','-File',str(ROOT/'ocr.ps1')],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
        worker.stdin.write(base64.b64encode(b.getvalue())+b'\n')
        worker.stdin.flush()
        s=worker.stdout.readline()
    if not s or s.startswith(b'ERROR'): raise ValueError('Windows OCR 不可用，请检查中英文识别组件')
    return base64.b64decode(s).decode('utf8')

def ocr(im):
    lines=[]
    for image,scale in [(im,1.0),(ImageOps.autocontrast(im.convert('L')),2),(ImageOps.invert(im.convert('L')),1.4)]:
        t=recognize(image,scale)
        lines.extend(t.splitlines())
        if visible(t):break
    return '\n'.join(dict.fromkeys(lines))

def visible(text):
    for raw in text.splitlines():
        line=unicodedata.normalize('NFKC',raw).upper()
        line=re.sub(r'[^A-Z0-9一-龥]','',line.replace('|','I').replace('丨','I').replace('《','I'))
        if re.search(r'非A[IL1]|非人工智能|不是AI|无AI|NOTAI|NOAI',line):continue
        if re.search(r'(?:A[IL1]|人工智能)(?:辅助)?(?:生成|合成|创作|绘画|绘制|作画|制作|创意生成|创绘|GENERATED|CREATED|ARTWORK)|A[IL1]GC|(?:GENERATED|CREATED)(?:BY|WITH)AI',line):return raw
    return ''

def decode(data):
    im=Image.open(io.BytesIO(data),formats=['PNG','JPEG'])
    if im.format not in ('JPEG','PNG') or im.width*im.height>24000000 or getattr(im,'n_frames',1)>1:
        raise ValueError('支持 2400 万像素以内 PNG / JPEG 静态图')
    im.load()
    return im

def inspect(data):
    im=decode(data)
    picture=ImageOps.exif_transpose(im).convert('RGBA')
    canvas=Image.new('RGB',picture.size,'white')
    canvas.paste(picture,mask=picture.getchannel('A'))
    from detector import assess
    assessment=assess(canvas)
    txt=ocr(canvas)
    return dict(assessment=assessment,text=txt,hit=visible(txt),meta=metadata(data),size=f'{im.width} × {im.height}',fmt=im.format,hash=hashlib.sha256(data).hexdigest())



from xml.sax.saxutils import escape
XMP=b'http://ns.adobe.com/xap/1.0/\0'
def metadata(data):
    im=decode(data)
    blocks=[]
    if im.format=='PNG':
        blocks.extend(str(v) for k,v in im.text.items() if k.lower() in ('aigc','xml:com.adobe.xmp','description','comment'))
    else:
        blocks.extend(b.decode('utf8','ignore') for k,b in im.applist if k in ('APP1','COM'))
    for text in blocks:
        import html
        text=html.unescape(text)
        match=re.search(r'\{\s*"(?:AIGC|Label)"\s*:',text)
        if match:
            try:
                obj=json.JSONDecoder().raw_decode(text[match.start():])[0]
                return obj.get('AIGC',obj)
            except ValueError:pass
    if any('AIGC' in t.upper() for t in blocks) or 'AIGC' in im.info:
        return {'提示':'已有标识线索，需人工核实'}
    return None

def marked(data,who):
    im=decode(data)
    if not 1<=len(who)<=80 or not who.isprintable():raise ValueError('请填写 1–80 字生成服务名称')
    if metadata(data) is not None or b'AIGC' in data or b'c2pa' in data.lower():raise ValueError('检测到现有标识或签名，不覆盖。')
    val=dict(Label='1',ContentProducer=who,ProduceID=hashlib.sha256(data).hexdigest()[:32],ReservedCode1='',ContentPropagator='',PropagateID='',ReservedCode2='')
    body=json.dumps({'AIGC':val},ensure_ascii=False,separators=(',',':'))
    if im.format=='PNG':
        payload=b'iTXtAIGC\0\0\0\0\0'+body.encode()
        chunk=struct.pack('>I',len(payload)-4)+payload+struct.pack('>I',zlib.crc32(payload))
        out=data[:33]+chunk+data[33:]
    else:
        if XMP in data:raise ValueError('文件已有 XMP，保留原文件，请人工核对。')
        packet=XMP+('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:studio="urn:mojian:demo:1.0/"><studio:AIGC>'+escape(body)+'</studio:AIGC></rdf:Description></rdf:RDF></x:xmpmeta>').encode()
        pos=4+int.from_bytes(data[4:6],'big') if data[2:4]==b'\xff\xe0' else 2
        out=data[:pos]+b'\xff\xe1'+struct.pack('>H',len(packet)+2)+packet+data[pos:]
    if metadata(out)!=val:raise ValueError('读回校验失败')
    return out
