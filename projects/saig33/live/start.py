"""Single-origin development entry point. Use on a trusted local computer only."""
from pathlib import Path
from urllib.parse import urlsplit
import os
BASE=Path(__file__).resolve().parent
os.environ.setdefault('STATE_DIRECTORY',str(BASE/'.data'))
from backend import server
class LocalHandler(server.Handler):
    def do_GET(self):
        path=urlsplit(self.path).path
        if path in ('/','/saig33'):
            self.send_response(302)
            self.send_header('Location','/saig33/')
            self.end_headers()
            return
        entry={'/saig33/':('index.html','text/html'),'/saig33/index.html':('index.html','text/html'),'/saig33/app.js':('app.js','text/javascript'),'/saig33/style.css':('style.css','text/css')}.get(path)
        if not entry:return super().do_GET()
        content=(BASE/'frontend'/entry[0]).read_bytes()
        self.send_response(200)
        self.send_header('Content-Type',entry[1]+'; charset=utf-8')
        self.send_header('Content-Length',str(len(content)))
        self.send_header('Cache-Control','no-store')
        self.end_headers()
        self.wfile.write(content)
if __name__=='__main__':
    server.init_db()
    print('Mark 印  http://127.0.0.1:19333/saig33/',flush=True)
    server.BoundedServer((server.HOST,server.PORT),LocalHandler).serve_forever()
