"""Ephemeral photo inbox. Clients retain their own final inspection records."""
from __future__ import annotations
import base64,io,secrets,threading,time
from PIL import Image
from studio import Reject
from records import require

_LOCK=threading.Lock()
_BOXES={}
_TTL=8*3600

def prune():
    with _LOCK:
        for token in list(_BOXES):
            if _BOXES[token]['until']<=time.time():
                del _BOXES[token]

def handle(action,token,data):
    prune()
    with _LOCK:
        if action=='open':
            require(data.get('site') in ('A','B'),'无效场地')
            require(len(_BOXES)<128,'同步任务已满，请稍后重试',503)
            key=secrets.token_hex(24)
            room=dict(owner=secrets.token_hex(32),site=data['site'],until=int(time.time())+_TTL,
                      photos={},seen={},seq=0)
            _BOXES[key]=room
            return dict(drop=key,owner=room['owner'],until=room['until'])
        if action=='send':
            room=_BOXES.get(token)
            require(room is not None,'任务已关闭或过期，请联系负责人',403)
            spot=data.get('spot')
            require(spot in (['P01','P04','P05'] if room['site']=='B' else [f'P{i:02}' for i in range(1,7)]),'点位不在本场')
            # A phone may lose the response even when the image arrived.
            # Never replay an older shot over a newer one on the same task.
            sid=data.get('submission')
            if sid is not None:
                require(isinstance(sid,str) and len(sid)==32 and all(c in '0123456789abcdef' for c in sid),'提交编号无效')
                if (spot,sid) in room['seen']:
                    return dict(received=True,superseded=room['photos'][spot]['seq']!=room['seen'][spot,sid])
            url=data.get('url','')
            require(isinstance(url,str) and url.startswith('data:image/jpeg;base64,'),'请上传照片')
            try:
                with Image.open(io.BytesIO(base64.b64decode(url[23:],validate=True)),formats=['JPEG']) as im:
                    require(max(im.size)<=1024 and min(im.size)>=20,'请重新拍摄完整画面')
                    buf=io.BytesIO()
                    im.convert('RGB').save(buf,'JPEG',quality=88)
            except (OSError,ValueError,Image.DecompressionBombError):
                raise Reject('无法读取图片')
            jpg='data:image/jpeg;base64,'+base64.b64encode(buf.getvalue()).decode()
            require(sum(len(p['url']) for b in _BOXES.values() for p in b['photos'].values())+len(jpg)<80_000_000,'收件空间已满，请使用文件交接',503)
            room['seq']+=1
            if sid is not None:
                if len(room['seen'])>=1024:
                    room['seen'].pop(next(iter(room['seen'])))
                room['seen'][spot,sid]=room['seq']
            room['photos'][spot]=dict(seq=room['seq'],spot=spot,url=jpg,at=int(time.time()))
            return dict(received=True)
        key=next((k for k,b in _BOXES.items() if secrets.compare_digest(token,b['owner'])),None)
        require(key is not None,'无权接收或任务已到期',403)
        if action=='close':
            del _BOXES[key]
            return dict(closed=True)
        require(action=='read','未找到操作',404)
        room=_BOXES[key]
        after=int(data.get('after',0))
        return dict(seq=room['seq'],items=[p for p in room['photos'].values() if p['seq']>after])
