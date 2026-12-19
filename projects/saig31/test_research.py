"""Run from project root with python saig31/test_research.py."""
import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
from research import prepare,validate,corpus,safe_doc,direction,document,focus
class Evidence(unittest.TestCase):
    def setUp(self):
        self.facts,self.j,self.values=prepare(dict(values=[1,1,1,1,None,0],notes=[
            dict(id='T1',text='匿名零件厂采购单，入库单分批到货。')]))
        docs=[document('Microsoft Learn','收货','https://learn.microsoft.com/zh-cn/'+str(i),'采购订单 收货 数量','证据正文',['实收数量按行核对']) for i in range(3)]
        self.e=corpus(docs)
        self.obj=dict(title='先核对单据',context='检查分批记录',step='对照两份副本',example='分批到货',gate='复核后继续',
             plans=[dict(cite=f'D{i+1}.1',why='对照原始单据',input='两份副本',flow='按行号汇总后人工确认'+str(i),test='人工核对',quote='自行编造',url='https://invalid.invalid') for i in range(3)])
    def run_check(self):return validate(self.obj,self.facts,self.e,self.values)
    def test_turn_relevance(self):
        f,j,v=prepare(dict(values=self.values,notes=[dict(id='T1',text='新人培训'),dict(id='T2',text='采购单分批入库'),dict(id='T3',text='编号不统一')]))
        self.assertNotIn('T1',f)
        from research import targets
        self.assertEqual([t[2] for t in targets(f,j)],['T2','T3','Q2'])
    def test_qa(self):
        self.values[1]=2
        with self.assertRaisesRegex(ValueError,'qa'):self.run_check()
    def test_order(self):
        self.values[1]=4
        self.obj['step']='根据订单号查重'
        with self.assertRaisesRegex(ValueError,'order'):self.run_check()
    def test_weekly(self):
        self.obj['plans'][2]['flow']='尝试人工匹配入库单'
        with self.assertRaisesRegex(ValueError,'weekly'):self.run_check()
    def test_private(self):
        self.assertNotIn('匿名零件厂',self.facts['T1'])
        self.assertNotIn(10,focus([10,19],self.facts,self.j))
    def test_noid(self):
        self.facts['T2']='编号不统一'
        self.assertIn('不自动合并',direction(self.facts,self.j)[1])
    def test_actual_snippet(self):
        result=self.run_check()
        self.assertEqual(result['plans'][0]['quote'],'实收数量按行核对')
        self.assertTrue(result['sources'][0]['url'].startswith('https://learn.microsoft.com/'))
        self.assertEqual(result['plans'][0]['fact'],'T1')
    def test_fake_citation(self):
        self.obj['plans'][0]['cite']='D99.1'
        with self.assertRaises(ValueError):self.run_check()
    def test_single_source(self):
        for p in self.obj['plans']:p['cite']='D1.1'
        with self.assertRaises(ValueError):self.run_check()
    def test_outcome(self):
        self.obj['step']='每月节省五千元'
        with self.assertRaises(ValueError):self.run_check()
    def test_counts_are_not_identifiers(self):
        self.obj['plans'][2]['test']='异常条数应等于单号之和'
        self.assertIn('明细记录数',self.run_check()['plans'][2]['test'])
    def test_no_personal_info(self):
        self.obj['plans'][0]['input']='请提供经办人联系方式'
        with self.assertRaises(ValueError):self.run_check()
    def test_block_domains(self):
        for url in ['https://learn.microsoft.com.fake/zh-cn/x','http://127.0.0.1','https://learn.microsoft.com@invalid.invalid/zh-cn/x','javascript:test','https://learn.microsoft.com/zh-cn/../x']:
            self.assertFalse(safe_doc(url))
if __name__=='__main__':unittest.main()
