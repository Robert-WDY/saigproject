"""Deterministic checks. Run from the repository root with python -m unittest saig31.test_interview."""
import unittest
from saig31.interview import interview, extract

class InterviewChecks(unittest.IsolatedAsyncioTestCase):
    def test_field_evidence(self):
        cases=[
          ('采购单和入库单老对不上',1,{'1':1}),
          ('我们开餐馆，顾客总问包间能坐几人',1,{'0':3,'1':0}),
          ('一天差不多八十个咨询',2,{'1':0,'2':1}),
          ('我们公司员工150人',2,{}),
          ('每周一百二十张',2,{}),
          ('如果是酒店，能这样做吗？',0,{}),
          ('朋友的工厂要接三个系统',4,{}),
          ('两个',4,{'4':2}),
          ('一百五十张',2,{'2':2}),
          ('ERP里存着',3,{'3':2}),
          ('资料不能上云',5,{'5':0}),
          ('先不接系统',4,{'4':0}),
          ('权限还没确认',5,{'5':2})]
        for q,k,expected in cases:
            with self.subTest(q=q):
                fields=extract(q,k)
                self.assertEqual({i:f['value'] for i,f in fields.items()},expected)
                self.assertTrue(all(f['quote'] in q for f in fields.values()))
    def test_no_fabricated_sector_or_permission(self):
        fields=extract('这批单据要核对',1,{'0':[1,'单据'],'4':[1,'ERP'],'5':[1,'核对']})
        self.assertEqual(list(fields),['1'])
    async def test_core(self):
        data=dict(values=[None]*6,history=[],asked=1)
        async def step(q):
            res=await interview({**data,'values':data['values'][:],'text':q},None,'offline')
            data['asked']=res['asked']
            for k,f in res['updates'].items():data['values'][int(k)]=f['value']
            data['history'].append(dict(q=q,answer=res['reply']))
            return res
        await step('我们开餐馆，顾客总问包间能坐几人')
        self.assertIn('空位',(await step('为什么要问这个？'))['reply'])
        self.assertNotIn('1',(await step('每天八十个咨询'))['updates'])
        await step('Excel表格，不接系统，只能内网')
        self.assertEqual(data['values'],[3,0,1,1,0,0])
        self.assertIn('更正',(await step('说错了，每天只有15个'))['reply'])
        self.assertEqual(data['values'][2],0)
        recalled=await step('我第一轮说了什么？')
        self.assertEqual(recalled['route'],'memory')
        self.assertIn('包间',recalled['reply'])
        self.assertIn('不能承诺',(await step('保证回本吗？'))['reply'])
        self.assertFalse((await step('另一个问题'))['asked'] is not None)
    async def test_fresh_context(self):
        x=await interview(dict(values=[None]*6,text='我第1轮说了什么？',history=[]),None,'offline')
        self.assertNotIn('包间',x['reply'])
