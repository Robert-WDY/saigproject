import unittest
from saig31.interview import interview, follow_up, trial_for

class AdviceChecks(unittest.IsolatedAsyncioTestCase):
    async def run_chat(self,*texts):
        history=[]; values=[None]*6; asked=1; rows=[]
        for q in texts:
            row=await interview(dict(values=values[:],asked=asked,text=q,history=history),None,'offline')
            rows.append(row)
            for k,f in row['updates'].items():values[int(k)]=f['value']
            asked=row['asked']
            history.append(dict(q=q,answer=row['reply'],asked=asked,topic=row.get('topic')))
        return rows
    async def test_skip(self):
        rows=await self.run_chat('餐馆客服天天答一样的问题','这个先跳过')
        self.assertNotIn(rows[0]['reply'].splitlines()[-1],rows[1]['reply'])
        self.assertNotIn('？',rows[1]['reply'])
    async def test_goal(self):
        rows=await self.run_chat('零件厂的采购单和入库单老是对不上','先给我方案')
        self.assertNotIn('？',rows[1]['reply'])
    async def test_reason(self):
        rows=await self.run_chat('我们开餐馆，客人总问包间能坐几个人','为什么要问这个？','没有规律，每周不一样')
        questions=[s for row in rows for s in row['reply'].splitlines() if '？' in s]
        self.assertEqual(questions,list(dict.fromkeys(questions)))
    async def test_limits(self):
        rows=await self.run_chat('我们开餐馆，顾客总问包间能坐几人','一天差不多八十个咨询，都是Excel表格，先不接系统，敏感数据不能上云')
        self.assertIn('Excel',rows[1]['reply'])
        self.assertIn('前台',rows[1]['reply'])
        self.assertNotIn('自动回复',rows[1]['reply'])
    async def test_business_repetition(self):
        rows=await self.run_chat('采购单经常重复录入','这个你已经问过了')
        self.assertFalse(rows[0]['stop'])
        self.assertTrue(rows[1]['stop'])
        self.assertNotIn('？',rows[1]['reply'])
    async def test_volume(self):
        rows=await self.run_chat('我们做电商，客服重复回复退货问题','忙的时候有几百条，平时几十条')
        self.assertNotIn('每天大概要处理多少',rows[1]['reply'])
    def test_rephrased_model_question(self):
        values=[1,1,None,None,None,None]
        history=[dict(q='采购单对不上',answer='是分批送货还是漏单？',topic='cause')]
        for proposal in [dict(topic='cause',question='漏单多还是分批多？'),
                         dict(topic='risk',question='是分批送货还是漏单？'),
                         dict(topic='risk',question='一天多少张单？')]:
            self.assertEqual(follow_up(history,'有时候不一样',proposal,1,values),(None,''))
        history.append(dict(q='都有',answer='最怕误判哪种异常？',topic='risk'))
        self.assertEqual(follow_up(history,'说不准',{},1,values),(None,''))
    def test_user_quote_must_exist(self):
        t=dict(anchor='反复核单',title='试用一批旧记录',step='找原始编号',example='少货转为待核',gate='核实是否漏报')
        self.assertIsNone(trial_for(dict(trial=t),[],'我们准备改善培训'))
        self.assertEqual(trial_for(dict(trial=t),[dict(q='我们得反复核单')],'有什么办法')['turn'],1)
        arrow=trial_for(dict(trial=dict(t,example='甲单 -> 等待复核')),[],'我们得反复核单')
        self.assertEqual(arrow['example'],'甲单 → 等待复核')
        for invented in ['依据2024年最新布局图','依据：12月18日预订表','今日已订满']:
            self.assertIsNone(trial_for(dict(trial=dict(t,example=invented)),[],'我们得反复核单'))
        t['gate']='保证收益翻倍'
        self.assertIsNone(trial_for(dict(trial=t),[],'我们得反复核单'))

    def test_no_numeric_outcome(self):
        from saig31.interview import usable
        for claim in ['预计每月节约五千块','每月省两万','效率提高三倍','预计每天少花两小时','每周可节 省 8 小时','年销售额可增长三成','包你两周收回成本','ROI 300%','省一半人力','将成本压降至原来的六成']:
            with self.subTest(claim=claim):
                self.assertFalse(usable(claim))
                t=dict(anchor='核对单据',title='试做一批',step='按批次对比',example='漏行需要复核',gate=claim)
                self.assertIsNone(trial_for(dict(trial=t),[],'核对单据'))
        for detail in ['用20张单据回放','采购单100件，实收96件，差4件','每周记录复核用时','用五份错单测漏报']:
            self.assertTrue(usable(detail))
    async def test_no_numeric_outcome_reply(self):
        for text in ['每月能省两万吗？','能保证效率提高三倍吗？','先给我方案，能回本吗？']:
            rows=await self.run_chat('采购单对不上',text)
            self.assertIn('不能承诺',rows[1]['reply'])
            self.assertIsNone(rows[1]['trial'])
            self.assertNotIn('？',rows[1]['reply'])

    async def test_unclear_handoff(self):
        rows=await self.run_chat('团队在客户交接时老漏掉一些事情。','主要是报价之后，销售换人，跟进的日期就没人记得了。','别再问了')
        self.assertIn('交接',rows[0]['reply'])
        self.assertIn('？',rows[0]['reply'])
        self.assertEqual(rows[1]['updates']['1']['value'],3)
        self.assertTrue(rows[2]['stop'])
        self.assertNotIn('？',rows[2]['reply'])
        values=[None]*6
        self.assertEqual(follow_up([],'还有些事总会遗漏',dict(topic='none'),None,values)[0],'cause')
    def test_dates(self):
        t=dict(anchor='跟进日期',title='交接核对',step='强制补录下次联系日期',example='换人后补录日期',gate='所有跟进日期无空白项')
        self.assertIsNone(trial_for(dict(trial=t),[],'跟进日期缺失'))
        t.update(step='核实已有约定，未约定日期标为待确认',gate='不得自行填写日期')
        self.assertIsNotNone(trial_for(dict(trial=t),[],'跟进日期缺失'))

    async def test_probe_before_cases(self):
        for text,word in [('采购单和入库单对不上，常常分批到货','编号'),('餐馆客人总问包间能坐几人','空位'),('新人总把没校对的稿发给客户','校对'),('销售跟进总遗漏','报价'),('做周报很耗时','汇总')]:
            rows=await self.run_chat(text,'先看案例')
            first=rows[0]
            self.assertIn(word,first['reply'])
            self.assertEqual(first['reply'].count('？'),1)
            self.assertGreaterEqual(len(first['choices']),2)
            self.assertIsNone(first['trial'])
            self.assertFalse(rows[1]['choices'])
            self.assertNotIn('？',rows[1]['reply'])
    async def test_probe_once(self):
        head='采购单和入库单对不上，常常分批到货'
        rows=await self.run_chat(head,'只有订单号和物料编码','都有')
        self.assertEqual(sum(len(row['choices'])>0 for row in rows),1)
        self.assertNotIn('？',rows[1]['reply'])
        for text in [head+'，先给我方案',head+'，订单号和行号都有，资料在ERP，先不接系统']:
            self.assertFalse((await self.run_chat(text))[0]['choices'])
