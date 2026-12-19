from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from engine import inspect,marked,metadata,ROOT
import json,base64,webbrowser,sys
import re

class Handler(BaseHTTPRequestHandler):
    def allowed(self):
        host=f'127.0.0.1:{self.server.server_port}'
        return self.headers.get('Host')==host and self.headers.get('Origin','http://'+host)=='http://'+host
    def answer(self,data,code=200,mime=None):
        html=isinstance(data,bytes)
        if not html:data=json.dumps(data).encode()
        self.send_response(code)
        self.send_header('Content-Type',mime or ('text/html' if html else 'application/json')+'; charset=utf-8')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Content-Security-Policy',"default-src 'none'; connect-src 'self'; img-src blob: data:; script-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'")
        self.send_header('Cache-Control','no-store')
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if not self.allowed():return self.answer({},403)
        if self.path=='/':return self.answer((ROOT/'index.html').read_bytes())
        if not re.fullmatch(r'/(app\.js|mixed/(?:sources\.json|mixed-20\.zip|CDLA-Permissive-2\.0\.txt|m[0-9]{2}\.(?:jpg|png))|demo/(?:catalog\.csv|test-20\.zip|[0-9]{2}\.(?:jpg|png)))',self.path):
            return self.answer({},404)
        file=ROOT/self.path[1:]
        types={'.txt':'text/plain; charset=utf-8','.json':'application/json','.js':'text/javascript; charset=utf-8','.csv':'text/csv','.zip':'application/zip',
               '.jpg':'image/jpeg','.png':'image/png'}
        if file.is_file():return self.answer(file.read_bytes(),mime=types[file.suffix])
        self.answer({},404)
    def do_POST(self):
        if not self.allowed() or self.headers.get('X-Studio')!='local' or self.path not in ['/check','/write']:
            return self.answer({},403)
        try:
            n=int(self.headers['Content-Length'])
            if not 0<n<=16*1024*1024:raise ValueError('文件超过 16 MB')
            data=self.rfile.read(n)
            if self.path=='/check':return self.answer(inspect(data))
            who=base64.b64decode(self.headers['X-Author']).decode().strip()
            out=marked(data,who)
            return self.answer(dict(bytes=base64.b64encode(out).decode(),meta=metadata(out)))
        except ValueError as exc:self.answer(dict(error=str(exc)[:180]),400)
        except Exception:self.answer(dict(error='文件读取失败，请使用有效的 PNG / JPEG 或检查 Windows OCR。'),400)
    def log_message(self,*args):pass

if __name__=='__main__':
    srv=ThreadingHTTPServer(('127.0.0.1',18725),Handler)
    print('墨检 · http://127.0.0.1:18725/  按 Ctrl+C 结束')
    if '--test' not in sys.argv:webbrowser.open('http://127.0.0.1:18725/')
    srv.serve_forever()
