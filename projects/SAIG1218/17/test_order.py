import unittest, importlib
import logic

class Order(unittest.TestCase):
    def setUp(self):
        importlib.reload(logic)
        self.cart=dict(op='order',version=1,mode='堂食',token='a'*32,items=[2,0,0,0,1,0],total=3610)
        self.change=dict(op='edit',id=0,version=1,name='鱼籽炸酱面',price=1580,note='鱼籽酱 · 微辣',sold=False)
    def test_exact_money(self):
        self.assertEqual(logic.handle(self.cart,False)['ticket']['total'],3610)
        for total in [3611,3610.0,-1,0,'3610']:
            with self.assertRaises(ValueError):logic.handle(dict(self.cart,token='b'*32,total=total),False)
    def test_stale_quote(self):
        logic.handle(self.change,True)
        with self.assertRaises(ValueError):logic.handle(self.cart,False)
        with self.assertRaises(ValueError):logic.handle(dict(self.cart,version=2),False)
        self.assertEqual(logic.handle(dict(self.cart,version=2,total=3410),False)['ticket']['total'],3410)
    def test_duplicate(self):
        a=logic.handle(self.cart,False)
        logic.handle(self.change,True)
        self.assertEqual(a,logic.handle(self.cart,False))
        self.assertEqual(len(logic.orders),1)
        self.assertEqual(a['ticket']['lines'][0]['price'],1680)
    def test_sold(self):
        logic.handle(dict(self.change,sold=True),True)
        self.assertIn('售罄',logic.answer('鱼籽炸酱面多少钱'))
        with self.assertRaises(ValueError):logic.handle(dict(self.cart,version=2,total=3410),False)
        self.assertNotIn('鱼籽',logic.answer('推荐'))
    def test_private(self):
        for op in ['edit','kitchen','ready','add']:
            with self.assertRaises(PermissionError):logic.handle(dict(op=op),False)
        self.assertNotIn('orders',logic.handle(dict(op='menu'),False))
    def test_unsafe_copy(self):
        for s in ['最正宗','第 一','改善睡眠','降血糖','增强免疫力','全网销冠','药到病除','调理肠胃']:
            with self.subTest(s=s),self.assertRaises(ValueError): logic.handle(dict(self.change,name=s,version=logic.version),True)
    def test_sets(self):
        for s in ('推荐不辣的面','十五元以内的面','15块以内的面'):
            with self.subTest(s=s):
                a=logic.answer(s)
                self.assertNotIn('鱼籽',a)
                self.assertNotIn('牛肉',a)
                self.assertIn('香菇',a)
        self.assertIn('16.80',logic.answer('鱼籽炸酱面多少钱'))
    def test_quantity(self):
        for v in [True,1.9,0,-2,21]:
            with self.assertRaises(ValueError):logic.handle(dict(self.cart,items=[v,0,0,0,0,0],total=1680*v),False)
    def test_add(self):
        logic.handle(dict(self.change,op='add',name='葱油拌面',price=980),True)
        self.assertIn('9.80',logic.answer('葱油拌面多少钱'))
    def test_not_inventing(self):
        for s in ['牛肉面能治头疼吗','鱼籽炸酱面有花生吗','停车免费吗']:
            self.assertIn('店员',logic.answer(s))

