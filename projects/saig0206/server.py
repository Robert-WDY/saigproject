from urllib.parse import unquote
from engine import LABEL,OBJECT
import json, re, sys, threading, webbrowser, http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from engine import Engine, ROOT, Image, ImageOps, io, mark_riders, perf_counter

lock = threading.Lock()

class LocalServer(ThreadingHTTPServer):
    # Accommodate bursts when a gallery or the full comparison page opens.
    request_queue_size=64

class Handler(BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    timeout=30
    def send(self,data,kind='application/json',status=200):
        if not isinstance(data,bytes):
            data=json.dumps(data,ensure_ascii=False).encode()
        if status>=400:self.close_connection=True
        self.send_response(status)
        if self.close_connection:self.send_header('Connection','close')
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.headers.get('Host')!=host: return self.send({},status=403)
        path=unquote(self.path.split('?')[0])
        if path in ('/','/app.js','/style.css','/rules.js','/simulation.js','/interactive.js','/公开图实测.html','/时序演练.html',
                    '/图片署名.html','/增补图片署名.html','/02-一页说明.html','/06-一页说明.html'):
            file=ROOT/(path[1:] or 'index.html')
            self.send(file.read_bytes(),{'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css'}[file.suffix])
        elif re.fullmatch(r'/samples/[a-z]+[0-9]{2}\.png',path) and (ROOT/path[1:]).is_file():
            self.send((ROOT/path[1:]).read_bytes(),'image/png')
        elif re.fullmatch(r'/public/[a-f0-9]{16}\.jpg',path) and (ROOT/path[1:]).is_file():
            self.send((ROOT/path[1:]).read_bytes(),'image/jpeg')
        elif re.fullmatch(r'/challenge/[a-z]+[0-9]{2,3}\.(png|jpg)',path) and (ROOT/path[1:]).is_file():
            self.send((ROOT/path[1:]).read_bytes(),'image/png' if path.endswith('.png') else 'image/jpeg')
        elif path=='/challenge/catalog.json':
            self.send((ROOT/path[1:]).read_bytes())
        elif path in ('/街区规则复测.json','/手部可见子集.json','/实测.json','/上版评分.json','/公开图评分.json','/先读我.md'):
            self.send((ROOT/path[1:]).read_bytes(),'text/plain; charset=utf-8' if path.endswith('.md') else 'application/json')
        elif path=='/library.json':
            self.send((ROOT/'library.json').read_bytes())
        else: self.send({},status=404)

    def do_POST(self):
        if (self.headers.get('Host')!=host or self.headers.get('Origin')!='http://'+host or
            self.path not in ('/02','/06','/assist') or self.headers.get('X-Local')!='1'):
            return self.send({},status=403)
        try:
            length=int(self.headers.get('Content-Length',0))
            if not 0<length<=16*1024**2:
                return self.send({'error':'每张图上限 16 MB'},status=413)
            body=self.rfile.read(length)
            with lock:
                if self.path=='/assist':
                    start=perf_counter()
                    refs=json.loads(self.headers['X-Boxes'])
                    if not isinstance(refs,list) or len(refs)>150:raise ValueError()
                    items=[]
                    for cls,box,skip in refs:
                        if cls not in (0,1,3) or len(box)!=4 or not all(0<=x<=1 for x in box):raise ValueError()
                        if not (box[2]>box[0] and box[3]>box[1]):raise ValueError()
                        items.append(dict(cls=cls,kind=LABEL[cls],label=OBJECT[cls],box=box,skip=bool(skip)))
                    with Image.open(io.BytesIO(body),formats=['JPEG','PNG','WEBP']) as src:
                        if src.width*src.height>24000000:raise ValueError()
                        engine.mobility(ImageOps.exif_transpose(src).convert('RGB'),items)
                    mark_riders(items)
                    result=dict(items=items,ms=round(1000*(perf_counter()-start),1))
                else:
                    result=engine.detect(body,self.path[1:],frame=int(self.headers.get('X-Index',0)),
                        defer=self.headers.get('X-Defer')=='1')
            self.send(result)
        except (ValueError,OSError,ImageError):
            self.send({'error':'请检查图片格式、尺寸和完整性'},status=400)
        except Exception:
            self.send({'error':'推理失败，请换图重试'},status=500)

if __name__=='__main__':
    from PIL.Image import DecompressionBombError as ImageError
    port=int(sys.argv[1]) if len(sys.argv)>1 else 18626
    target='#06' if '06' in sys.argv[2:] else '#02'
    try:
        httpd=LocalServer(('127.0.0.1',port),Handler)
    except OSError:
        conn=http.client.HTTPConnection('127.0.0.1',port,timeout=2)
        conn.request('GET','/rules.js')
        if conn.getresponse().read(65536)==(ROOT/'rules.js').read_bytes():
            webbrowser.open('http://127.0.0.1:'+str(port)+'/'+target)
            sys.exit(0)
        raise
    engine=Engine()
    host='127.0.0.1:'+str(httpd.server_port)
    url='http://'+host+'/'
    print('Local only | Ctrl+C to stop | '+url,flush=True)
    if '--test' not in sys.argv: webbrowser.open(url+target)
    httpd.serve_forever()



