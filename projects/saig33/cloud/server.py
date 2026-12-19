"""Anonymous event sessions, rolling budgets and explicitly requested encrypted card hosting."""
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json, os, re, secrets, sqlite3
from pathlib import Path
from threading import BoundedSemaphore, Lock
from time import time
from urllib.request import build_opener, HTTPRedirectHandler
import illustrate, quick

ORIGIN='https://projects.wuduoyi.cn'
ENDPOINT='https://llm.markyin.com/v1/chat/completions'
MODEL='qwen3.8-flash'
STATE=Path(os.environ.get('STATE_DIRECTORY','/var/lib/saig33-letter'))
LIMITS={'letter':(1200,3600,24,60),'picture':(200,86400,5,300),'store':(400,86400,5,3600)}
SLOTS={'letter':BoundedSemaphore(10),'picture':BoundedSemaphore(5),'store':BoundedSemaphore(3)}
MAX_BLOB=4*1024*1024
PREFIX='/saig33/api/'
sessions={}
mutex=Lock()

def db():
    return sqlite3.connect(STATE/'event.sqlite',timeout=5,isolation_level=None)

def init():
    with closing(db()) as c:
        c.executescript("""
          CREATE TABLE IF NOT EXISTS usage(id TEXT PRIMARY KEY, kind TEXT, owner TEXT, at REAL, pending INTEGER);
          CREATE INDEX IF NOT EXISTS usage_time ON usage(kind,at);
          CREATE TABLE IF NOT EXISTS cards(id TEXT PRIMARY KEY, revoke TEXT, body BLOB);
        """)

def issue():
    now=time()
    with mutex:
        for k in [k for k,v in sessions.items() if v<=now]:
            sessions.pop(k)
        if len(sessions)>=4096:return None
        token=secrets.token_urlsafe(32)
        sessions[token]=now+3600
        return token

def reserve(kind,owner):
    maximum,period,each,span=LIMITS[kind]
    now=time()
    with closing(db()) as c:
        c.execute('BEGIN IMMEDIATE')
        c.execute('DELETE FROM usage WHERE at<=? OR (pending=1 AND at<=?)',(now-86400,now-300))
        total,mine=c.execute('SELECT count(*),count(CASE WHEN owner=? AND at>? THEN 1 END) FROM usage WHERE kind=? AND at>?',
            (owner,now-span,kind,now-period)).fetchone()
        if total>=maximum or mine>=each:return None
        ticket=secrets.token_hex(16)
        c.execute('INSERT INTO usage VALUES (?,?,?,?,1)',(ticket,kind,owner,now))
        c.commit()
        return ticket

def finish(ticket,success):
    with closing(db()) as c:
        if success:c.execute('UPDATE usage SET pending=0 WHERE id=?',(ticket,))
        else:c.execute('DELETE FROM usage WHERE id=?',(ticket,))

def store_card(body):
    # Opaque ciphertext only. The fragment key and the writer's passphrase never arrive here.
    if not 100<=len(body)<=MAX_BLOB:raise ValueError()
    tag=secrets.token_urlsafe(16)
    revoke=secrets.token_urlsafe(32)
    with closing(db()) as c:
        c.execute('BEGIN IMMEDIATE')
        if c.execute('SELECT coalesce(sum(length(body)),0) FROM cards').fetchone()[0]+len(body)>4*1024**3:
            raise OverflowError()
        c.execute('INSERT INTO cards VALUES (?,?,?)',(tag,revoke,body))
        c.commit()
    return {'id':tag,'revoke':revoke}

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):return None

class Handler(BaseHTTPRequestHandler):
    disable_nagle_algorithm=True
    def log_message(self,*args):pass

    def reply(self,code,data=None):
        binary=isinstance(data,bytes)
        doc=data if binary else json.dumps(data or {},ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type','application/octet-stream' if binary else 'application/json; charset=utf-8')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cache-Control','no-store')
        if code==429:self.send_header('Retry-After','15')
        self.send_header('Content-Length',str(len(doc)))
        self.end_headers()
        self.wfile.write(doc)

    def event(self,payload):
        self.wfile.write(b'data: '+json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode()+b'\n\n')
        self.wfile.flush()

    def do_POST(self):
        self.connection.settimeout(15)
        kind=self.path.removeprefix(PREFIX)
        if self.path!=PREFIX+kind or self.headers.get('Origin')!=ORIGIN:return self.reply(403)
        if kind not in ('session','letter','picture','store','read','remove'):return self.reply(404)
        if self.headers.get_content_type()!=('application/octet-stream' if kind=='store' else 'application/json'):
            return self.reply(415)
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 1<=size<=(MAX_BLOB if kind=='store' else 8192):return self.reply(413)
            if kind in LIMITS:
                owner=self.headers.get('X-Mark-Session','')
                with mutex:valid=sessions.get(owner,0)>time()
                if not valid:return self.reply(401)
            data=self.rfile.read(size)
            if len(data)!=size:return self.reply(400)
            if kind!='store':
                data=json.loads(data)
                if not isinstance(data,dict):return self.reply(400)
            if kind=='session':
                if data!={'start':True}:return self.reply(400)
                token=issue()
                return self.reply(200,{'token':token}) if token else self.reply(429)
            if kind in ('read','remove'):
                tag=data.get('id')
                if not isinstance(tag,str) or not re.fullmatch('[A-Za-z0-9_-]{22}',tag):return self.reply(400)
                with closing(db()) as c:
                    if kind=='read':
                        row=c.execute('SELECT body FROM cards WHERE id=?',(tag,)).fetchone()
                        return self.reply(200,row[0]) if row else self.reply(404)
                    revoke=data.get('revoke')
                    if not isinstance(revoke,str):return self.reply(403)
                    changed=c.execute('DELETE FROM cards WHERE id=? AND revoke=?',(tag,revoke)).rowcount
                    return self.reply(200 if changed else 404)
            if kind=='store':
                if self.headers.get('X-Mark-Consent')!='store':return self.reply(403)
            else:
                if set(data)!={'consent','style','source'} or data['consent'] is not True:return self.reply(403)
                source,style=data['source'],data['style']
                if not isinstance(style,str) or style not in (illustrate.STYLES if kind=='picture' else quick.TASK):
                    return self.reply(400)
                if not isinstance(source,str) or not source.strip() or len(source)>(240 if kind=='picture' else 2300):
                    return self.reply(400)
                source.encode()
        except (ValueError,UnicodeError,RecursionError):return self.reply(400)
        slot=SLOTS[kind]
        if not slot.acquire(timeout=4 if kind=='picture' else 2):return self.reply(429,{'reason':'busy'})
        stream=kind=='letter' and self.headers.get('Accept')=='text/event-stream'
        started=False
        ticket=None
        ok=False
        try:
            ticket=reserve(kind,owner)
            if not ticket:return self.reply(429,{'reason':'quota'})
            if kind=='store':result=store_card(data)
            elif kind=='picture':result={'image':illustrate.generate(source,style,self.server.key,build_opener(NoRedirect()))}
            else:
                args=(source,style,self.server.key,MODEL,ENDPOINT)
                if stream:
                    self.send_response(200)
                    self.send_header('Content-Type','text/event-stream; charset=utf-8')
                    self.send_header('Cache-Control','no-store, no-transform')
                    self.send_header('X-Accel-Buffering','no')
                    self.send_header('Connection','close')
                    self.end_headers()
                    self.close_connection=True
                    started=True
                    result=quick.generate(*args,None,lambda delta:self.event({'delta':delta}))
                    self.event({'result':result})
                else:
                    result=quick.generate(*args,build_opener(NoRedirect()))
            ok=True
        except Exception:
            if started:return self.event({'error':'generation'})
            return self.reply(503 if kind=='store' else 502)
        finally:
            slot.release()
            if ticket:finish(ticket,ok)
        if not stream:return self.reply(200,result)

class Server(ThreadingHTTPServer):
    request_queue_size=80
    def handle_error(self,*args):pass

if __name__=='__main__':
    init()
    with Server(('127.0.0.1',19333),Handler) as srv:
        srv.key=(Path(os.environ['CREDENTIALS_DIRECTORY'])/'letter.key').read_text().strip()
        srv.serve_forever()
