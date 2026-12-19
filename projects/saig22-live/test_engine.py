"""Offline guard-rail checks. No search or generation quota used."""
from unittest import TestCase,main
from unittest.mock import patch
import engine

class Checks(TestCase):
    def test_missing_live_results(self):
        with patch.object(engine,'infer',return_value=({'problem':''},[])):
            with self.assertRaisesRegex(ValueError,'实时查询'):
                engine.query('地名')
    def test_nonmatching_citation(self):
        with patch.object(engine,'infer',return_value=({'place':'地点','problem':'','ideas':[{'url':'https://example.org/other'}]*3},[{'results':[{'url':'https://example.org/story'}]}])):
            with self.assertRaisesRegex(ValueError,'未匹配'):
                engine.query('地点')
    def test_missing_image(self):
        with patch.object(engine,'infer',return_value=(b'not a png','')):
            with self.assertRaisesRegex(ValueError,'图像格式'):
                engine.paint('地点',{'feature':'景观','scene':'画面'},'style')
    def test_ambiguous(self):
        with patch.object(engine,'infer',return_value=({'problem':'请补充城市'},[])):
            with self.assertRaisesRegex(ValueError,'补充城市'):
                engine.query('街道')
if __name__=='__main__':main()

