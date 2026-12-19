"""陶仙居 · 单店局域网点单服务"""
import argparse
import base64
import hashlib
import io
import json
import re
import socket
import sqlite3
import sys
import threading
import time
import webbrowser
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from ipaddress import IPv4Address
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
HOME = Path(sys.executable).parent if getattr(sys, 'frozen', False) else ROOT
SEED = [
    ('鱼籽炸酱面', '面食', '鱼籽、肉酱、黄瓜丝', '酱香', 1800, 'roe'),
    ('番茄鸡蛋面', '面食', '番茄、鸡蛋、青菜', '清淡', 1400, 'tomato'),
    ('香辣牛肉面', '面食', '牛肉、青菜、辣油', '香辣', 2200, 'beef'),
    ('葱油拌面', '面食', '葱油、酱油、焦葱', '葱香', 1200, 'onion'),
    ('爽口拍黄瓜', '小菜', '黄瓜、蒜、香醋', '清爽', 600, 'green'),
    ('卤鸡蛋', '小菜', '鸡蛋、五香卤汁', '咸香', 300, 'egg'),
    ('桂花酸梅汤', '饮品', '乌梅、桂花、冰糖', '酸甜', 500, 'drink')
]


class Invalid(Exception):
    def __init__(self, message, code=400):
        self.code = code
        super().__init__(message)


def check(test, message='请检查输入内容', code=400):
    if not test:
        raise Invalid(message, code)


def clean(value, limit, required=True):
    check(isinstance(value, str) and len(value) <= limit)
    value = value.strip()
    check(value or not required)
    check(all(ch.isprintable() or ch == '　' for ch in value), '请使用单行文字')
    return value


def setup(path):
    with closing(sqlite3.connect(path)) as db, db:
        db.executescript("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS menu (
              id INTEGER PRIMARY KEY, name TEXT UNIQUE, category TEXT, detail TEXT,
              flavor TEXT, price INTEGER, art TEXT, sold INTEGER DEFAULT 0, ver INTEGER DEFAULT 1);
            CREATE TABLE IF NOT EXISTS tickets (
              id INTEGER PRIMARY KEY, token TEXT UNIQUE, request TEXT,
              mode TEXT, seat INTEGER, note TEXT, items TEXT, total INTEGER,
              state INTEGER DEFAULT 0, created INTEGER);
            CREATE TABLE IF NOT EXISTS menu_state (
              singleton INTEGER PRIMARY KEY CHECK(singleton=1), last_id INTEGER, revision INTEGER);
            CREATE TABLE IF NOT EXISTS dish_images (
              digest TEXT PRIMARY KEY, content BLOB NOT NULL);
        """)
        db.execute('BEGIN IMMEDIATE')
        if not db.execute('SELECT 1 FROM menu_state').fetchone():
            if not db.execute("SELECT 1 FROM menu LIMIT 1").fetchone():
                db.executemany('INSERT INTO menu(name,category,detail,flavor,price,art) VALUES(?,?,?,?,?,?)', SEED)
            db.execute('INSERT INTO menu_state SELECT 1, MAX(id), 1 FROM menu')


def snapshot(db):
    if not db.in_transaction:
        db.execute('BEGIN')
    revision = db.execute('SELECT revision FROM menu_state').fetchone()[0]
    return {'revision': revision, 'menu': [dict(r) for r in db.execute('SELECT * FROM menu ORDER BY id')]}


def photo(db_path, path):
    digest = path.removeprefix('/api/photo/')
    check(re.fullmatch('[a-f0-9]{64}',digest), '图片不存在', 404)
    with closing(sqlite3.connect(db_path)) as db:
        row = db.execute('SELECT content FROM dish_images WHERE digest=?',(digest,)).fetchone()
    check(row, '图片不存在', 404)
    return row[0]


def decode_photo(value):
    from PIL import Image
    check(isinstance(value,str) and 0<len(value)<=600000,'图片过大，请重新选择')
    try:
        binary = base64.b64decode(value,validate=True)
        with Image.open(io.BytesIO(binary),formats=['JPEG']) as im:
            check(im.width<=1200 and im.height<=1200,'图片尺寸过大')
            clean_image=im.convert('RGB')
            clean_image.thumbnail((720,720))
            clean_image.info.clear()
            dest=io.BytesIO()
            clean_image.save(dest,'JPEG',quality=85)
            return dest.getvalue()
    except (ValueError, OSError, Image.DecompressionBombError, SyntaxError) as exc:
        raise Invalid('图片无法读取，请换一张图片') from exc


def ticket(row):
    check(row, '未找到该订单', 404)
    result = dict(row)
    result.pop('request')
    result.pop('token')
    result['items'] = json.loads(result['items'])
    return result


def create(db, data):
    token = data.get('token')
    check(isinstance(token, str) and re.fullmatch('[0-9a-f]{32}', token))
    body = json.dumps(data, ensure_ascii=False, sort_keys=True)
    existing = db.execute('SELECT * FROM tickets WHERE token=?', (token,)).fetchone()
    if existing:
        check(existing['request'] == body, '该单已经提交，请查看原订单', 409)
        return ticket(existing)
    mode, seat = data.get('mode'), data.get('seat')
    check(mode in ['堂食', '打包'] and type(seat) is int and 0 <= seat <= 99)
    note = clean(data.get('note', ''), 60, False)
    lines = data.get('items')
    check(isinstance(lines, list) and 1 <= len(lines) <= 40, '请先选菜')
    seen, items, total = set(), [], 0
    for line in lines:
        check(isinstance(line, dict) and all(type(line.get(k)) is int for k in ('id','qty','price','ver')))
        i, q = line['id'], line['qty']
        check(0 < i < 2**31 and i not in seen and 1 <= q <= 20, '数量不正确')
        seen.add(i)
        row = db.execute('SELECT * FROM menu WHERE id=?', (i,)).fetchone()
        check(row and not row['sold'], '有菜品已售罄，请重新选菜', 409)
        check(row['price'] == line['price'] and row['ver'] == line['ver'],
              '菜品或价格有更新，请重新核对', 409)
        total += row['price'] * q
        items.append(dict(name=row['name'], price=row['price'], qty=q))
    check(type(data.get('total')) is int and total == data['total'], '合计已变化，请重新核对', 409)
    db.execute("""INSERT INTO tickets(token,request,mode,seat,note,items,total,created)
                  VALUES(?,?,?,?,?,?,?,?)""",
               (token,body,mode,seat if mode=='堂食' else 0,note,json.dumps(items),total,int(time.time()*1000)))
    return ticket(db.execute('SELECT * FROM tickets WHERE token=?', (token,)).fetchone())


def edit(db, data, image=None):
    i = data.get('id')
    check(type(i) is int and 0 <= i < 2**31)
    old=None
    if i:
        old=db.execute('SELECT art,ver FROM menu WHERE id=?',(i,)).fetchone()
        check(old and type(data.get('ver')) is int and data['ver']==old['ver'],
              '菜品已被修改或删除，请刷新后重试',409)
    if data.get('delete') is True:
        check(old,'请选择要删除的菜品')
        db.execute('DELETE FROM menu WHERE id=?',(i,))
        return
    name = clean(data.get('name'), 20)
    detail = clean(data.get('detail',''),45,False)
    flavor = clean(data.get('flavor',''),8,False)
    category = clean(data.get('category'),12)
    check(category!='全部' and '<' not in category and '>' not in category,'请换一个分类名称')
    price = data.get('price')
    check(type(price) is int and 1 <= price <= 999999, '价格须为 0.01 至 9999.99 元')
    check(type(data.get('sold')) is int and data['sold'] in [0,1])
    base_art='cup' if category in ('饮品','汤羹') else 'plain' if category in ('面食','主食') else 'side'
    art=old['art'] if old else base_art
    if image is not None:
        art=hashlib.sha256(image).hexdigest()
        db.execute('INSERT OR IGNORE INTO dish_images VALUES(?,?)',(art,image))
    elif data.get('removePhoto') is True:
        art=base_art
    fields = (name,category,detail,flavor,price,data['sold'],art)
    if i:
        db.execute("""UPDATE menu SET name=?,category=?,detail=?,flavor=?,price=?,
            sold=?,art=?,ver=ver+1 WHERE id=?""",fields+(i,))
    else:
        db.execute('UPDATE menu_state SET last_id=last_id+1')
        db.execute("""INSERT INTO menu(name,category,detail,flavor,price,sold,art,id)
                     SELECT ?,?,?,?,?,?,?,last_id FROM menu_state""",fields)


def api(db, route, data):
    if route == '/api/menu':
        result=snapshot(db)
        return result if data.get('snapshot') else result['menu']
    if route == '/api/list':
        return [ticket(r) for r in db.execute("""SELECT * FROM tickets WHERE state<2 OR id IN
            (SELECT id FROM tickets WHERE state=2 ORDER BY id DESC LIMIT 50) ORDER BY id DESC""")]
    if route == '/api/archive':
        before = data.get('before', 0)
        table = data.get('seat')
        check(type(before) is int and 0 <= before < 2**63)
        check(table is None or (type(table) is int and 0 <= table <= 99))
        filters, args = [], []
        if before:
            filters.append('id < ?')
            args.append(before)
        if table == 0:
            filters.append("mode='打包'")
        elif table==2:
            filters.append("mode='堂食' AND seat IN (0,2)")
        elif table:
            filters.append('seat=?')
            args.append(table)
        where = ' WHERE '+' AND '.join(filters) if filters else ''
        rows = db.execute('SELECT * FROM tickets'+where+' ORDER BY id DESC LIMIT 21',args).fetchall()
        return {'orders':[ticket(row) for row in rows[:20]],'more':len(rows)>20}
    if route == '/api/track':
        if 'tokens' in data:
            tokens = data['tokens']
            check(isinstance(tokens,list) and 1 <= len(tokens) <= 20)
            check(all(isinstance(t,str) and re.fullmatch('[0-9a-f]{32}',t) for t in tokens))
            # A receipt is only accessible with its original unguessable token.
            slots = {t:i for i,t in enumerate(tokens)}
            marks = ','.join('?' for _ in tokens)
            rows = db.execute(f'SELECT * FROM tickets WHERE token IN ({marks}) ORDER BY id DESC',tokens)
            return [dict(ticket(row),slot=slots[row['token']]) for row in rows]
        token = clean(data.get('token'), 32)
        return ticket(db.execute('SELECT * FROM tickets WHERE token=?', (token,)).fetchone())
    image=decode_photo(data['photo']) if route=='/api/edit' and 'photo' in data else None
    db.execute('BEGIN IMMEDIATE')
    if route == '/api/order':
        return create(db, data)
    if route == '/api/edit':
        edit(db,data,image)
        db.execute('DELETE FROM dish_images WHERE NOT EXISTS (SELECT 1 FROM menu WHERE art=digest)')
        db.execute('UPDATE menu_state SET revision=revision+1')
        return {'ok':True,**snapshot(db)}
    if route == '/api/step':
        i, state = data.get('id'), data.get('state')
        check(type(i) is int and 0 < i < 2**31 and type(state) is int and state in [0,1])
        change = db.execute('UPDATE tickets SET state=state+1 WHERE id=? AND state=?', (i,state))
        check(change.rowcount, '该订单状态已更新', 409)
        return {'ok':True}
    raise Invalid('地址不存在', 404)


def qr_svg(url):
    import qrcode
    qr = qrcode.QRCode(border=4)
    qr.add_data(url)
    m = qr.get_matrix()
    path = ''.join(f'M{x} {y}h1v1h-1z' for y,row in enumerate(m) for x,on in enumerate(row) if on)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {len(m)} {len(m)}" '
            f'shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/>'
            f'<path d="{path}"/></svg>').encode()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, data, mime='application/json', code=200):
        if not isinstance(data, bytes):
            data = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', mime if mime=='image/jpeg' else mime+'; charset=utf-8')
        self.send_header('Cache-Control','private, max-age=300' if mime.startswith('image/') else 'no-store')
        self.send_header('Content-Length',str(len(data)))
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        try:
            self.dispatch()
        except Invalid as e:
            self.reply({'error':str(e)}, code=e.code)
        except sqlite3.IntegrityError:
            self.reply({'error':'菜名重复，请换一个名称'},code=409)
        except (ValueError, OverflowError, RecursionError):
            self.reply({'error':'请检查输入格式'},code=400)
        except sqlite3.Error:
            self.reply({'error':'数据库暂时不可用，请重试'},code=503)

    do_POST = do_GET

    def stream_menu(self):
        self.send_response(200)
        self.send_header('Content-Type','text/event-stream')
        self.send_header('Cache-Control','no-store')
        self.end_headers()
        signal = self.server.menu_changed
        self.connection.settimeout(10)
        version = -1
        try:
            while True:
                with signal:
                    signal.wait_for(lambda: version != self.server.version, timeout=15)
                    new_version = self.server.version
                if version == new_version:
                    payload = b': keepalive\n\n'
                else:
                    with closing(sqlite3.connect(self.server.db)) as db:
                        db.row_factory = sqlite3.Row
                        data = snapshot(db)
                    payload = ('data: '+json.dumps(data)+'\n\n').encode()
                    version = new_version
                self.wfile.write(payload)
                self.wfile.flush()
        except (OSError, sqlite3.Error):
            return

    def dispatch(self):
        path = urlsplit(self.path).path
        post = self.command == 'POST'
        host = self.headers.get('Host','')
        port = self.server.server_port
        local = self.client_address[0]=='127.0.0.1' and host in (f'127.0.0.1:{port}', f'localhost:{port}')
        check(local or host == f'{self.server.ip}:{port}', '请使用点单码上的地址', 403)
        if path in ['/store','/kitchen','/api/list','/api/archive','/api/edit','/api/step','/api/desk','/api/qr']:
            check(local, '请在开店电脑上使用本机入口', 403)
        if path in ['/api/order','/api/edit','/api/step','/api/track','/api/qr','/api/archive']:
            check(post and self.headers.get_content_type()=='application/json', '请求格式错误',405)
            check(self.headers.get('Origin', 'http://'+host) == 'http://'+host, '来源无效',403)
            size = int(self.headers.get('Content-Length','0'))
            check(0 < size <= (655360 if path=='/api/edit' else 16384))
            body = json.loads(self.rfile.read(size))
            check(isinstance(body,dict))
        else:
            check(not post, '请求格式错误',405)
            body = {'snapshot': urlsplit(self.path).query=='v=2'}
        if path.startswith('/api/photo/'):
            return self.reply(photo(self.server.db,path),'image/jpeg')
        if path == '/api/menu-stream':
            return self.stream_menu()
        if path == '/api/desk':
            return self.reply({'base':f'http://{self.server.ip}:{port}/'})
        if path == '/api/qr':
            seat = body.get('seat')
            check(type(seat) is int and 0 <= seat <= 99)
            url = f'http://{self.server.ip}:{port}/' + (f'?table={seat}' if seat else '')
            return self.reply(qr_svg(url),'image/svg+xml')
        if path.startswith('/api/'):
            with closing(sqlite3.connect(self.server.db)) as db, db:
                db.row_factory = sqlite3.Row
                result = api(db, path, body)
            if path == '/api/edit':
                with self.server.menu_changed:
                    self.server.version += 1
                    self.server.menu_changed.notify_all()
            return self.reply(result)
        file = {'/':'index.html','/store':'staff.html','/kitchen':'staff.html'}.get(path,path[1:])
        check(re.fullmatch(r'[a-z]+\.(html|css|js|svg)', file) and (ROOT/'public'/file).is_file(), '地址不存在',404)
        mime = {'html':'text/html','css':'text/css','js':'text/javascript','svg':'image/svg+xml'}
        self.reply((ROOT/'public'/file).read_bytes(),mime[file.split('.')[-1]])


def lan():
    ips = socket.gethostbyname_ex(socket.gethostname())[2]
    valid = [v for v in ips if IPv4Address(v).is_private and not IPv4Address(v).is_link_local and not IPv4Address(v).is_loopback]
    try:
        with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as sock:
            sock.connect(('192.0.2.1',80))  # 只进行本地路由选择
            address = sock.getsockname()[0]
            if address in valid:
                return address
    except OSError:
        pass
    return valid[0] if valid else '127.0.0.1'


def serve(ip, port, db):
    setup(db)
    server = ThreadingHTTPServer(('127.0.0.1' if ip=='127.0.0.1' else '0.0.0.0', port), Handler)
    server.ip, server.db = ip, db
    server.menu_changed = threading.Condition()
    server.version = 0
    return server


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--ip', default=lan())
    parser.add_argument('--port',type=int,default=8717)
    parser.add_argument('--db', default=str(HOME/'store.db'))
    parser.add_argument('--open',action='store_true')
    args = parser.parse_args()
    try:
        httpd = serve(str(IPv4Address(args.ip)), args.port, args.db)
        url = f'http://127.0.0.1:{args.port}/store'
        print(f'陶仙居  |  店主  {url}\n顾客  http://{args.ip}:{args.port}/\n仅用于可信局域网，结束演示请关闭此窗口。',flush=True)
        if args.open or getattr(sys,'frozen',False) and '--db' not in sys.argv:
            webbrowser.open(url)
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    except (OSError,sqlite3.Error) as e:
        print('启动失败，请检查端口是否占用、解压目录是否可写。', e)
        if sys.stdin.isatty():
            input('回车退出')
