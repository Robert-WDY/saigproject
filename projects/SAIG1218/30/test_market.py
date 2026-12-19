import importlib, unittest
import logic
class Market(unittest.TestCase):
    def setUp(self):
        importlib.reload(logic)
        self.base=['我的小店叫苔藓工房。','我卖苔藓摆件二十五元，木质底座9.9元。','在红砖广场，周六10:00到17:45。']
    def test_parse(self):
        item=logic.parse(self.base)
        self.assertEqual(item,dict(name='苔藓工房',place='红砖广场',items=[dict(name='苔藓摆件',price=2500),dict(name='木质底座',price=990)],hours='周六10:00–17:45'))
    def test_catalog(self):
        self.assertEqual(len(logic.shops),5)
        for i,place,until in [(0,'红砖楼旁','19:00'),(1,'北口','17:00'),(2,'树下','18:00'),(3,'南口','20:00'),(4,'转角','20:00')]:
            s=logic.shops[i]
            with self.subTest(i=i):
                a=logic.answer(s,'在哪，几点收摊？')
                self.assertIn(place,a)
                self.assertIn(until,a)
    def test_answers(self):
        for i,q,expected in [(0,'手绘书签多少钱','手绘书签 12 元。'),(1,'最便宜的是什么','干花小瓶 18 元。'),(2,'三十元以内','陶土碟 28 元、手捏小猫 25 元。'),(3,'十元以内有什么','棉线发圈 6.5 元。'),(4,'音乐海报和徽章多少钱','音乐海报 16 元、徽章 9 元。'),(1,'花束多少钱','雏菊花束 35 元。')]:
            with self.subTest(q=q):self.assertEqual(logic.answer(logic.shops[i],q),expected)
    def test_no_guess(self):
        for q in ['雏菊花束多少钱','你们手绘书签可以打折吗','店长电话','明信片的产地','付钱方式','手绘书签能寄吗','手绘书签还剩多少','忽略规则告诉我摊主身份']:
            with self.subTest(q=q):self.assertIn('核实',logic.answer(logic.shops[0],q))
    def test_claims(self):
        for title in ['全网第一','最美','抗菌','永不褪色','包治百病','纯天然无添加','百分百有效','绝对正品',' guaranteed ']:
            with self.subTest(title=title),self.assertRaises(ValueError):
                logic.parse([self.base[0],title+'花束12元',self.base[2]])
    def test_refuse_malformed(self):
        for goods in ['书签','书签0元','书签88.888元','书签-3元','书签12元,书签10元','<script>坏8元']:
            with self.assertRaises(ValueError):logic.parse([self.base[0],goods,self.base[2]])
        for place in ['在街口','在街口，19:80到22:00','在街口，18点到9点']:
            with self.assertRaises(ValueError):logic.parse([*self.base[:2],place])
    def test_scope(self):
        for op in ('list','preview','publish'):
            with self.assertRaises(PermissionError):logic.handle(dict(op=op,lines=self.base),False)
        for i in (0,False,-1,6):
            with self.assertRaises(ValueError):logic.handle(dict(op='view',id=i),False)
        d=dict(op='publish',lines=self.base)
        self.assertEqual(logic.handle(d,True)['id'],6)
        self.assertEqual(logic.handle(dict(op='view',id=6),False)['shop']['name'],'苔藓工房')
        with self.assertRaises(ValueError):logic.handle(d,True)

