"""Isolated behavior checks. No gateway requests or public writes."""
from pathlib import Path
import tempfile,time,secrets,unittest
from unittest.mock import patch
import server,models

class EventTest(unittest.TestCase):
 def setUp(self):
    folder=tempfile.TemporaryDirectory()
    self.addCleanup(folder.cleanup)
    self.prev=server.DB
    self.addCleanup(setattr,server,'DB',self.prev)
    server.DB=Path(folder.name)/'sandbox.sqlite'
    server.setup()
    self.args=dict(name='测试',time=int(time.time()*1000)+600000,place='集合点',limit=12,secret=secrets.token_hex(32))
 def op(self,action,**more):
    return server.operate(action,dict(self.auth,**more),'local')
 def create(self):
    self.args.update(duration=60,budget=0,requirements='不用扩音器',reference='场地协议第2页',organizer='甲方')
    def fake(data):
        self.assertNotIn('场地协议',str(data))
        self.assertEqual(data['流程'][-1],'55–60 分钟')
        return dict(slogan='短句',copy='正文',staff=[['工作人员',1,0]],steps=[['志愿者','准备']]*6)
    with patch.object(models,'plan',fake), patch.object(server.POOL,'submit'):
        out=server.operate('create',self.args,'local')
    self.auth=dict(id=out['id'],secret=self.args['secret'])
 def test_log(self):
    self.create()
    self.op('task',index=0,revision=0,note='确认单第 3 条',role='策划',task='按清单复核')
    self.op('task',index=0,revision=1,done=True)
    self.op('task',index=0,revision=2,done=False)
    with self.assertRaises(server.Problem):self.op('task',index=0,revision=1,done=True)
    data=self.op('read')
    self.assertEqual(data['plan']['changes']['0'][-1]['note'],'确认单第 3 条')
    self.assertEqual(data['plan']['trace']['budget'],0)
    self.assertEqual(data['plan']['steps'][0],['志愿者','准备'])
    self.assertEqual(data['plan']['changes']['0'][-1]['task'],'按清单复核')
    guest=server.operate('read',dict(id=self.auth['id']),'guest')
    self.assertNotIn('plan',guest)
    self.assertNotIn('协议',str(guest))
    self.assertEqual(guest['duration'],60)
    with self.assertRaises(server.Problem):server.operate('task',dict(id=self.auth['id'],index=1,done=True,revision=0),'guest')
 def test_redraw(self):
    self.create()
    with patch.object(models,'illustrate',return_value=b'test'):server.paint(self.auth['id'],'a')
    first=self.op('read')
    with patch.object(server.POOL,'submit'):self.op('redraw')
    with self.assertRaises(server.Problem):self.op('redraw')
    with patch.object(models,'illustrate',return_value=None):server.paint(self.auth['id'],'a')
    self.assertEqual(self.op('read')['art'],'kept')
    self.assertEqual(self.op('read')['artVersion'],first['artVersion'])
    with patch.object(server.POOL,'submit'):self.op('redraw')
    with patch.object(models,'illustrate',return_value=b'next'):server.paint(self.auth['id'],'a')
    self.assertNotEqual(self.op('read')['artVersion'],first['artVersion'])
 def test_proposal(self):
    self.create()
    self.op('task',index=0,revision=0,note='可追溯')
    d=dict(title="新方案",intro='活动目标',backup='预案',budget=280,staff=[["主持",1,100.50],["志愿者",2,0]],materials=[["纸张",50]],revision=0)
    for key,value in [('staff',[]),('staff',[["讲师",0,2]]),('budget',-1),('materials',[['笔',1.222]])]:
        with self.assertRaises(server.Problem):self.op('proposal',**dict(d,**{key:value}))
    with self.assertRaises(server.Problem):server.operate('proposal',dict(d,id=self.auth['id']),'guest')
    self.op('proposal',**d)
    with self.assertRaises(server.Problem):self.op('proposal',**d)
    p=self.op('read')['plan']
    self.assertEqual(p['changes']['0'][0]['note'],'可追溯')
    self.assertEqual(p['staff'][0][2],100.5)
    self.assertEqual(p['initial']['budget'],0)
    self.assertNotIn('staff',self.op('read',secret=None))
    self.assertNotIn('plan',self.op('read',secret=None))
 def test_input(self):
    for bad in ({'duration':0},{'duration':241},{'budget':-1},{'resources':'a'*181}):
        with self.assertRaises(server.Problem):server.operate('create',dict(self.args,**bad),'local')
    with patch.object(models,'call',return_value={'choices':[{'message':{'content':server.json.dumps(dict(
      intro='简介',slogan='短句',copy='欢迎来到江岸街区，一起体验不同的城市风情。',backup='预案',
      staff=[['讲师',1,150]],materials=[['笔',2]],steps=[['甲','乙']]*6,refs=[['无效','地点','地点']]))}}]}):
        p=models.plan({'简报':{'地点':'集合点'}})
        self.assertEqual(p['refs'],[['地点'],[],[],[],[],[]])
if __name__=='__main__':unittest.main()
