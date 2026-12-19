"""Run on a trusted private LAN. All writes go to a fresh temporary database."""
import concurrent.futures
import io
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
import urllib.error
import zxingcpp
from PIL import Image
from playwright.sync_api import sync_playwright
import app

folder = Path(__file__).resolve().parent
proof = folder/'screens'
proof.mkdir(exist_ok=True)
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))


def call(route,body=None,owner=True):
    base = local if owner else guest
    req=urllib.request.Request(base+'/api/'+route,json.dumps(body).encode() if body is not None else None,
                               {'Content-Type':'application/json'})
    try:
        with opener.open(req,timeout=5) as res:
            return res.status,json.load(res)
    except urllib.error.HTTPError as e:
        return e.code, json.load(e)


def api_checks():
    menu=call('menu')[1]
    d=menu[0]
    assert d['price']==1850 and menu[1]['sold']==1
    line=dict(id=d['id'],price=1850,ver=d['ver'],qty=2)
    body=dict(token='b'*32,mode='打包',seat=0,items=[line],total=3700,note='不要葱')
    assert call('list',owner=False)[0]==403 and call('edit',d,False)[0]==403
    assert call('step',{'id':1,'state':0},False)[0]==403
    for bad in [
        dict(total=1), dict(items=[dict(line,price=1)],total=2),
        dict(items=[dict(line,ver=1)]),dict(items=[dict(line,id=2)]),
        dict(items=[line,line]),dict(items=[]),dict(mode='送餐'),dict(seat=100),
        dict(items=[dict(line,qty=-1)]),dict(items=[dict(line,qty=True)]),
        dict(items=[dict(line,qty=1.5)]),dict(note='长'*61)]:
        assert call('order',body|bad,False)[0] in [400,409],bad
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        results=list(pool.map(lambda _:call('order',body,False),range(12)))
    assert all(code==200 and t['total']==3700 for code,t in results)
    assert len(set(t['id'] for _,t in results))==1
    assert call('order',body|dict(note='变更'),False)[0]==409
    assert call('edit',d|dict(price=0))[0]==400
    assert call('edit',d|dict(ver=1))[0]==409
    assert call('edit',d|dict(id=0,name='红茶',category='饮品',price=350))[0]==200
    assert call('edit',d|dict(id=0,name='红茶'))[0]==409
    assert call('step',dict(id=1,state=0))[0]==409
    assert call('track',dict(token='c'*32),False)[0]==404
    print('PASS API: access, input, duplicate concurrent retries, edit conflict, state transitions')


def shot(page,name):
    page.screenshot(path=str(proof/name))


def button(page,name):
    return page.get_by_role('button',name=name,exact=True)


def check_width(page):
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),page.viewport_size


def test_ui():
    with sync_playwright() as p:
        browser=p.chromium.launch(args=['--no-proxy-server'])
        errors=[]
        def page(w,h):
            pg=browser.new_page(viewport={'width':w,'height':h},locale='zh-CN')
            pg.on('pageerror',lambda e:errors.append(str(e)))
            pg.set_default_timeout(5000)
            return pg
        admin=page(1360,950)
        admin.goto(local+'/store')
        admin.locator('#seat').fill('8')
        admin.locator('#qr svg').wait_for()
        pixels=admin.locator('#qr').screenshot()
        start=time.monotonic()
        url=zxingcpp.read_barcode(Image.open(io.BytesIO(pixels))).text
        assert url==guest+'/?table=8',url
        kitchen=page(1360,850)
        kitchen.goto(local+'/kitchen')
        kitchen.get_by_text('暂无待接单订单').wait_for()
        g=page(390,844)
        # Measure a new decode with both the kitchen and guest browser running.
        start=time.monotonic()
        g.goto(zxingcpp.read_barcode(Image.open(io.BytesIO(pixels))).text)
        button(g,'添加鱼籽炸酱面').click()
        button(g,'核对订单 ›').click()
        assert g.locator('#send').inner_text()=='确认下单 · ¥18'
        g.locator('#note').fill('少葱，酱另放')
        submit=time.monotonic()
        g.locator('#send').click()
        kitchen.get_by_text('#001',exact=True).wait_for()
        received=time.monotonic()
        print(f'PASS QR decoded to kitchen display {received-start:.3f}s, submit click to display {received-submit:.3f}s')
        assert received-start <60
        ticket=kitchen.locator('.order').first.inner_text()
        assert all(s in ticket for s in ['堂食','桌8','少葱，酱另放','¥18'])
        g.get_by_text('#001',exact=True).wait_for()
        button(kitchen,'接单制作').click()
        g.get_by_text('制作中',exact=True).wait_for()
        button(g,'返回菜单').click()
        g.goto(url)
        g.locator('#menu article').first.wait_for()
        shot(g,'01-菜单.png')
        g.locator('#ask').click()
        button(g,'15元以内的面').click()
        assert g.locator('#matches h3').all_inner_texts()==['葱油拌面','番茄鸡蛋面']
        shot(g,'02-问菜单.png')
        for query in ['花生过敏','不吃牛肉','不喜欢鸡蛋','不要葱','不能吃鱼籽']:
            g.locator('#q').fill(query)
            button(g,'问问').click()
            assert not g.locator('#matches h3').count(),query
        g.locator('#q').fill('十五块以内有什么面')
        button(g,'问问').click()
        assert g.locator('#matches h3').all_inner_texts()==['葱油拌面','番茄鸡蛋面']
        assert g.locator('#read').is_visible()
        button(g,'不吃辣').click()
        assert '香辣牛肉面' not in g.locator('#matches').inner_text()
        g.locator('#matches [aria-label="添加番茄鸡蛋面"]').click()
        button(g,'关闭').click()
        button(g,'打包').click()
        button(g,'小菜').click()
        button(g,'添加卤鸡蛋').click()
        button(g,'核对订单 ›').click()
        g.locator('#note').fill('请分开装')
        shot(g,'03-核对.png')
        assert '¥17' in g.locator('#send').inner_text()
        g.locator('#send').click()
        kitchen.get_by_text('#002',exact=True).wait_for()
        assert '打包' in kitchen.locator('.order').first.inner_text()
        assert '¥17' in kitchen.locator('.order').first.inner_text()
        shot(kitchen,'04-后厨.png')
        button(kitchen,'通知取餐').click()
        kitchen.locator('#columns section').last.get_by_text('#001').wait_for()
        button(g,'返回菜单').click()
        button(g,'全部').click()
        button(g,'添加鱼籽炸酱面').click()
        button(g,'添加番茄鸡蛋面').click()
        button(g,'核对订单 ›').click()
        admin.locator('[data-edit="1"]').click()
        admin.locator('[name=price]').fill('18.50')
        start=time.monotonic()
        button(admin,'保存菜品').click()
        g.locator('#send').filter(has_text='32.50').wait_for()
        print(f'PASS live price {time.monotonic()-start:.3f}s')
        start=time.monotonic()
        admin.locator('[data-sold="2"]').click()
        g.locator('#send').filter(has_text='18.50').wait_for()
        print(f'PASS live stock {time.monotonic()-start:.3f}s')
        assert '已售罄' in g.locator('#body').inner_text()
        assert kitchen.locator('#columns section').last.locator('.due strong').inner_text()=='¥18'
        admin.locator('#toast').wait_for(state='hidden')
        shot(admin,'05-店主.png')
        button(g,'返回菜单').click()
        button(g,'大字版').click()
        for width in [320,360,390,430,768,1024,1440]:
            g.set_viewport_size({'width':width,'height':840})
            check_width(g)
            button(g,'核对订单 ›').click()
            check_width(g)
            button(g,'返回菜单').click()
        g.set_viewport_size({'width':390,'height':844})
        g.locator('#ask').click()
        button(g,'15元以内的面').click()
        assert g.locator('#matches h3').all_inner_texts()==['葱油拌面']
        button(g,'关闭').click()
        # Drop a successful order response, retry its original body, then check for duplicates.
        before=len(call('list')[1])
        def lost(route):
            res=route.fetch()
            assert res.ok
            route.abort('failed')
        g.route('**/api/order',lost,times=1)
        button(g,'核对订单 ›').click()
        g.locator('#send').click()
        g.get_by_text('#003',exact=True).wait_for()
        assert len(call('list')[1])==before+1
        assert call('list')[1][0]['total']==1850
        print('PASS lost response retry, 18.50 exact order amount')
        assert not errors,errors
        browser.close()
        print('PASS dine-in, takeaway, price snapshots, voice button present, 7 viewport widths')


if __name__=='__main__':
    ip=app.lan()
    assert ip!='127.0.0.1','Connect to private Wi-Fi before testing'
    with socket.socket() as sock:
        sock.bind(('',0))
        port=sock.getsockname()[1]
    local=f'http://127.0.0.1:{port}'
    guest=f'http://{ip}:{port}'
    with tempfile.TemporaryDirectory() as tmp:
        args=([sys.argv[1]] if len(sys.argv)>1 else [sys.executable,str(folder/'app.py')])+['--port',str(port),'--db',str(Path(tmp)/'demo.db')]
        def start_server():
            proc=subprocess.Popen(args)
            for _ in range(70):
                try:
                    if call('menu')[0]==200:return proc
                except OSError:
                    time.sleep(.12)
            proc.kill()
            raise RuntimeError('Cannot start service')
        def stop_server(proc):
            if os.name=='nt' and len(sys.argv)>1:
                # A one-file executable has a bootloader parent and a server child.
                subprocess.run(['taskkill.exe','/PID',str(proc.pid),'/T','/F'],check=True,stdout=subprocess.DEVNULL)
            else:
                proc.terminate()
            proc.wait()
        proc=start_server()
        try:
            test_ui()
            api_checks()
        finally:
            stop_server(proc)
        proc=start_server()
        try:
            assert len(call('list')[1])==4 and len(call('menu')[1])==8
            print('PASS persistence across restart')
        finally:
            stop_server(proc)
