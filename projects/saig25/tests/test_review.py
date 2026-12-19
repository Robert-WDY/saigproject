from pathlib import Path
import sys,unittest
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'backend'))
from review import summarize

class ReviewTests(unittest.TestCase):
    def setUp(self):
        self.row=dict(index=4,source=True,visible=False,implicit=True,rights=False)

    def test_flags(self):
        result=summarize([self.row,dict(self.row,index=7,visible=True,rights=True)])
        self.assertEqual(result['counts'],dict(all=2,source=0,visible=1,implicit=0,rights=1))
        self.assertEqual(result['rows'][0],dict(index=4,flags=['rights','visible']))

    def test_empty(self):
        self.assertEqual(summarize([])['counts']['all'],0)

    def test_reject_unexpected(self):
        for data in [[dict(self.row,name='private')],[self.row,self.row],[dict(self.row,index=-1)],[dict(self.row,rights='true')],None]:
            with self.assertRaises(ValueError):
                summarize(data)
