import json, threading, sys, webbrowser
from pathlib import Path
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
import engine

ROOT=Path(__file__).resolve().parent/'web'
TYPES={'/':'text/html','/app.js':'text/javascript','/style.css':'text/css','/art.js':'text/javascript','/samples.json':'application/json'}
PORT=8716
slot=threading.Lock()

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass

    def valid_host(self):
        return self.headers.get('Host') in [f'127.0.0.1:{PORT}',f'localhost:{PORT}']

    def headers_for(self,mime):
        self.send_response(200)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'")
        self.send_header('X-Content-Type-Options','nosniff')
        self.end_headers()

    def do_GET(self):
        if not self.valid_host():return self.send_error(403)
        path=self.path.split('?')[0]
        if path=='/status':
            self.headers_for('application/json')
            self.wfile.write(engine.encode(dict(configured=bool(engine.KEY),model=engine.MODEL,app='saig16')).encode())
        elif path in TYPES:
            p=ROOT/('index.html' if path=='/' else path[1:])
            if not p.is_file():return self.send_error(404)
            self.headers_for(TYPES[path])
            self.wfile.write(p.read_bytes())
        else:self.send_error(404)

    def do_POST(self):
        if (not self.valid_host() or self.path!='/discuss' or self.headers.get('Origin')!='http://'+self.headers['Host']
            or self.headers.get_content_type()!='application/json'):return self.send_error(403)
        def emit(ob):
            self.wfile.write((engine.encode(ob)+'\n').encode())
            self.wfile.flush()
        self.headers_for('application/x-ndjson')
        try:
            size=int(self.headers.get('Content-Length',0))
            if not 0<size<=4096:return emit(dict(error='输入太长，请精简'))
            data=json.loads(self.rfile.read(size))
            if not slot.acquire(False):return emit(dict(error='另一场商量还没结束，请稍后再试'))
            try:emit(dict(diary=engine.dialogue(data,emit)))
            finally:slot.release()
        except ConnectionError:pass
        except engine.Unavailable as e:emit(dict(error=str(e)))
        except (ValueError,TypeError):emit(dict(error='请检查字数，并移除联系方式和密钥。'))
        except Exception:emit(dict(error='这次商量没能完成，请重试。'))

if __name__=='__main__':
    url=f'http://127.0.0.1:{PORT}/'
    httpd=ThreadingHTTPServer(('127.0.0.1',PORT),Handler)
    print('SAIG 16',url,'configured' if engine.KEY else 'samples only',flush=True)
    if '--open' in sys.argv:threading.Timer(.5,webbrowser.open,args=(url,)).start()
    httpd.serve_forever()

