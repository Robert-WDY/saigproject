"""Read-only access checks plus isolated local quota/retention tests with fake event data."""
from pathlib import Path
import concurrent.futures, json, secrets, sqlite3, tempfile, time, os
import server
from playwright.sync_api import sync_playwright

with tempfile.TemporaryDirectory() as td:
    server.DB=Path(td)/'test.db'
    server.setup()
    owner=secrets.token_hex(32)
    eid=secrets.token_hex(12)
    end=int(time.time()+2000)
    with sqlite3.connect(server.DB) as db:
        db.execute("insert into events(id,secret,info,start,cap,plan,art) values(?,?,?,?,?,?,?)",
         (eid,server.hashkey(owner),'{}',end,3,'{"copy":"demo","slogan":"test"}','pending'))
    db.close()
    def join(i):
        data=dict(id=eid,nick='alias'+str(i),grant=True,ticket=secrets.token_hex(16))
        try:return server.operate('join',data,'test')['joined']
        except server.Problem as err:
            assert err.code==409
            return False
    with concurrent.futures.ThreadPoolExecutor(10) as pool:
        assert sum(pool.map(join,range(12)))==3
    assert server.operate('read',{'id':eid},'test')['total']==3
    with sqlite3.connect(server.DB) as db:db.execute('update events set start=1')
    db.close()
    server.purge()
    with sqlite3.connect(server.DB) as db:
        for table in ('guests','events'):assert db.execute('select count(*) from '+table).fetchone()[0]==0
    db.close()
    print('local: 12 concurrent submissions, 3 slots, 3 admitted. Cleanup cascades.')
with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--no-proxy-server','--disable-quic'])
    p=browser.new_page(viewport={'width':1366,'height':900})
    p.goto("https://projects.wuduoyi.cn/saig/24/")
    assert p.url==server.HOME
    p.wait_for_selector("#create")
    p.click('#share')
    p.wait_for_selector('dialog[open]')
    p.click('#dismiss')
    p.screenshot(path=Path(__file__).parent/'截图/07-桌面入口.png')
    print('old entry -> cloud desktop OK')
    def post(op,data):
        return p.evaluate("""async ([op,body])=>{
            const r=await fetch("api/"+op,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})
            return [r.status,await r.json()]}""",[op,data])
    def load(s):
        d=json.loads((Path(os.environ['TEMP'])/('saig24-749653-'+s+'.json')).read_text('utf8'))
        if isinstance(d,list):d=d[0]
        return {'id':d['id'],'secret':d['secret']}
    sample=load('final')
    public={'id':sample['id']}
    status,data=post('read',public)
    assert status==200 and not {'members','plan','notes','secret'}.intersection(data)
    assert post('check',{**public,'row':1,'attended':True})[0]==403
    assert post('delete',public)[0]==403
    assert post('read',{**public,'secret':secrets.token_hex(32)})[0]==403
    assert post('join',{**public,'nick':'小苇','ticket':secrets.token_hex(16),'grant':False})[0]==400
    print('public fields, guest denial, invalid owner and consent checked')
    private=post('read',sample)[1]
    if private['total']:
        assert post('join',{**public,'nick':'小苇','ticket':secrets.token_hex(16),'grant':True})[0]==409
        print('duplicate rejected')
    for tag in ('web','test'):
        earlier=load(tag)
        assert earlier['id']!=sample['id']
        if post('read',earlier)[0]==404:continue
        assert post('read',{**public,'secret':earlier['secret']})[0]==403
        assert post('delete',earlier)==[200,{'deleted':True}]
        assert post('read',{'id':earlier['id']})[0]==404
        print('cross-event blocked, prior test removed:',tag)
    browser.close()
