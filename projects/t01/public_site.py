"""限时访客工作区。按浏览器分库，反代只转发 /t01-10/。"""
import secrets
import os
import time
import threading
import tempfile
from http.cookies import SimpleCookie, CookieError
from types import SimpleNamespace
from server import Handler, DeskServer, Desk, Invalid

lock = threading.Lock()
rooms = {}
root = tempfile.TemporaryDirectory()
origin = os.environ.get('SITE_ORIGIN','https://projects.wuduoyi.cn')
prefix = os.environ.get('SITE_PREFIX','')


def lease(sid, create):
    with lock:
        now = time.monotonic()
        for key, (last, _, folder) in list(rooms.items()):
            if now-last > 7200:
                rooms.pop(key)
                folder.cleanup()
        if sid not in rooms:
            if not create:
                raise Invalid("体验已到期，请刷新页面",403)
            if len(rooms)>=150:
                raise Invalid("同时使用人数较多，请稍后再试",503)
            sid = secrets.token_hex(24)
            folder = tempfile.TemporaryDirectory(dir=root.name)
            desk = Desk(folder.name)
            desk.seed()
            app = SimpleNamespace(desk=desk, require_code=False, links=[],
                        token=secrets.token_hex(24),hosts={'127.0.0.1:19840'})
        else:
            _, app, folder = rooms[sid]
        rooms[sid] = now, app, folder
        return sid, app


class Visitor(Handler):
    def end_headers(self):
        self.send_header("X-Robots-Tag","noindex, noarchive")
        if getattr(self,"issue",None):
            self.send_header("Set-Cookie","ja10="+self.issue+"; Path="+prefix+"/t01-10/; HttpOnly; Secure; SameSite=Lax")
        super().end_headers()

    def send(self,obj,code=200,mime="application/json; charset=utf-8",extra=None):
        if isinstance(obj,bytes) and mime.startswith(('text/javascript','text/html')):
            obj=(obj.decode().replace("'/api/","'/t01-10/api/").replace("'/t01-10/","'"+prefix+"/t01-10/")
                .replace("本机演练","独立体验").replace("本机连接中断，请检查启动窗口","连接中断，请刷新重试")
                .replace('同意在本机保存演练副本。','同意上传到本站临时体验库，禁止提交私人图片。')
                .replace('操作仅写入本地台账。页面间通知并定时同步，不连接外部服务。','仅用模拟数据。页面同步至本站临时库，连续两小时无访问或重启后清除。')
                .replace('本机连接已断开','站点连接已断开').replace('请从电脑总台','请从总台')
                .replace('本机模式','独立体验模式').encode())
        return super().send(obj,code,mime,extra)

    def dispatch(self):
        self.issue=None
        if self.headers.get('Origin',origin)!=origin:
            raise Invalid('请从作品入口访问',403)
        if self.headers.get('Sec-Fetch-Site')=='cross-site' and self.command=='GET' and self.path.startswith('/t01-10/') and self.headers.get('Sec-Fetch-Mode')=='navigate':
            del self.headers['Sec-Fetch-Site']
        if 'Origin' in self.headers:
            del self.headers['Origin']
        cookie=SimpleCookie()
        try:
            cookie.load(self.headers.get('Cookie',''))
        except CookieError:
            pass
        key=cookie['ja10'].value if 'ja10' in cookie else ''
        if self.path.startswith('/t01-10/api/'):
            self.path=self.path[len('/t01-10'):]
        elif self.path.startswith('/t01-10/?'):
            self.path='/t01-10/'
        original=self.server
        try:
            sid,self.server=lease(key,self.command=='GET' and self.path in ('/t01-10/','/api/session'))
            if key!=sid:self.issue=sid
            if self.command=='POST' and self.path=='/api/events' and (self.server.desk.path.stat().st_size>12*1024*1024 or len(self.server.desk.board())>=150):
                raise Invalid('临时体验库已满，请使用新的浏览器会话',413)
            return super().dispatch()
        finally:
            self.server=original
    def do_HEAD(self):
        self.command='GET'
        self.do_GET()

DeskServer(('127.0.0.1',19840),Visitor).serve_forever()
