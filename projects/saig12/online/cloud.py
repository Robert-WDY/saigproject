import io
import json
import secrets
import threading
import time
from collections import deque
from http.server import ThreadingHTTPServer

import qrcode
from qrcode.image.pure import PyPNGImage
from server import Handler
from live import LiveDesk
from intent import Router
from intake import strict_json

ORIGIN='https://projects.wuduoyi.cn'
PREFIX='/saig12/'
router=Router()
rooms={}
limits={}
mutex=threading.Lock()
slots=threading.BoundedSemaphore(22)

class Room:
    def __init__(self):
        self.desk=LiveDesk(router)
        self.owner=secrets.token_urlsafe(32)
        self.keys={secrets.token_urlsafe(24):p for p in self.desk.peers}
        self.last=time.monotonic()

    def links(self):
        return {v:ORIGIN+PREFIX+'#'+k for k,v in self.keys.items()}

def quota(group,n):
    now=time.monotonic()
    for k in list(limits):
        if now-limits[k][-1]>=60: del limits[k]
    q=limits.setdefault(group,deque())
    while q and now-q[0]>=60:q.popleft()
    if len(q)>=n:return False
    q.append(now)
    return True

class Cloud(Handler):
    def do_GET(self):
        self.answer(404)

    def do_POST(self):
        if (self.path!=PREFIX+'api' or self.headers.get('Origin')!=ORIGIN or
            self.headers.get_content_type()!='application/json' or self.headers.get('Transfer-Encoding')
            or len(self.headers.get_all('Content-Length',[]))!=1):
            return self.answer(403)
        if not slots.acquire(False):return self.answer(429)
        try:
            self.dispatch()
        except (ValueError,TypeError,KeyError,OverflowError,RecursionError):
            self.answer(400)
        finally:
            slots.release()

    def dispatch(self):
        size=int(self.headers['Content-Length'])
        if not 0<size<=1_450_000:return self.answer(413)
        ip=self.headers.get('X-Real-IP','')
        key=self.headers.get('Authorization','').removeprefix('Bearer ')
        new=not key and self.headers.get('X-New-Room')=='yes' and size==2
        with mutex:
            if not quota((ip,'create' if new else 'api'),30 if new else 600):
                return self.answer(429)
            for k in list(rooms):
                if time.monotonic()-rooms[k].last>1800:del rooms[k]
            if new:
                if len(rooms)>=200:return self.answer(503)
                room=Room()
                rooms[room.owner]=room
            else:
                room=next((r for r in rooms.values() if key==r.owner or key in r.keys),None)
        if not room:return self.answer(401)
        data=strict_json(self.rfile.read(size).decode('utf8'))
        if new:return self.answer(200,{'owner':room.owner})
        owner=key==room.owner
        peer=room.keys.get(key)
        d=room.desk
        if type(data)!=dict or type(data.get('op'))!=str:raise ValueError
        op=data.pop('op')
        added=None
        if op!='view':room.last=time.monotonic()
        if op=='send':
            if owner:peer=data.pop('peer')
            if peer not in d.peers or set(data)!={'text','files'}:raise ValueError
            with mutex:
                if not quota((ip,'model'),48) or not quota('total',90):
                    return self.answer(429)
            d.send(peer,data['text'],data['files'])
        elif op=='view' and not data:
            pass
        elif not owner:
            return self.answer(403)
        elif op=='invite' and set(data)=={'peer'}:
            with d.lock:
                link=room.links()[data['peer']]
            buf=io.BytesIO()
            qrcode.make(link,image_factory=PyPNGImage,box_size=8,border=4).save(buf)
            return self.answer(200,buf.getvalue(),'image/png')
        elif op=='add' and set(data)=={'name'}:
            with d.lock:
                added=d.add(data['name'])
                room.keys[secrets.token_urlsafe(24)]=added
        else:
            d.command(op,data)
        with d.lock:
            result=d.view(None if owner else peer)
            if owner:
                result.update(links=room.links(),added=added,model=router.name)
            body=json.dumps(result,ensure_ascii=False).encode()
        self.answer(200,body)

if __name__=='__main__':
    ThreadingHTTPServer(('127.0.0.1',19412),Cloud).serve_forever()
