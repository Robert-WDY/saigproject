from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler
from pathlib import Path
import json
from archive import archive
import threading,subprocess,webbrowser,sys
base=Path(__file__).parent.resolve()
mutex=threading.Lock()
def recognize(sample=None, ready=None):
    cmd=['powershell.exe','-NoProfile','-ExecutionPolicy','Bypass','-File',str(base/'speech.ps1')]
    if sample is not None:
        cmd+=['test',str(sample)]
    with subprocess.Popen(cmd,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
                          creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0)) as proc:
        timeout=threading.Timer(22,proc.kill)
        timeout.start()
        try:
            for line in proc.stdout:
                token=line.strip()
                if token==b'READY':
                    if ready: ready()
                elif token:
                    return int(token)
            return -2
        finally:
            timeout.cancel()
            if proc.poll() is None: proc.kill()
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def reply(self,value,mime):
        self.send_response(200)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Content-Length',str(len(value)))
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(value)
    def do_GET(self):
        name=self.path[1:] or 'index.html'
        mime={'index.html':'text/html','app.js':'text/javascript','engine.js':'text/javascript','manage.js':'text/javascript','views.js':'text/javascript','cafe.svg':'image/svg+xml','style.css':'text/css'}.get(name)
        if not mime:return self.send_error(404)
        self.reply((base/name).read_bytes(),mime)
    def do_POST(self):
        address='127.0.0.1:'+str(self.server.server_port)
        if self.path=='/api/settlements':
            if (self.headers.get('Host')!=address or
                self.headers.get('Origin')!='http://'+address or
                self.headers.get_content_type()!='application/json'):
                return self.send_error(403)
            try:
                size=int(self.headers.get('Content-Length',0))
                if not 0<size<=256000:return self.send_error(413)
                batch=json.loads(self.rfile.read(size))
                result=archive(batch)
            except (ValueError,RecursionError):
                return self.send_error(422)
            return self.reply(json.dumps(result).encode(),'application/json')
        if self.path!='/listen' or self.headers.get('Host')!=address or self.headers.get('Origin')!='http://'+address or self.headers.get('X-Speech')!='once':
            return self.send_error(403)
        if not mutex.acquire(False):return self.send_error(409)
        try:
            self.send_response(200)
            self.send_header('Content-Type','text/plain; charset=utf-8')
            self.send_header('Cache-Control','no-store')
            self.end_headers()
            def ready():
                self.wfile.write(b'READY\n')
                self.wfile.flush()
            try: i=recognize(ready=ready)
            except Exception: i=-2
            self.wfile.write(str(i).encode())
        finally:mutex.release()
def serve(port=18334):
    return ThreadingHTTPServer(('127.0.0.1',port),Handler)
if __name__=='__main__':
    url='http://127.0.0.1:18334/'
    try:
        server=serve()
    except OSError:
        from urllib.request import urlopen
        with urlopen(url,timeout=2) as response:
            if response.read()!=(base/'index.html').read_bytes(): raise
        if '--open' in sys.argv: webbrowser.open(url)
        sys.exit(0)
    print(url,flush=True)
    if '--open' in sys.argv:webbrowser.open(url)
    server.serve_forever()
