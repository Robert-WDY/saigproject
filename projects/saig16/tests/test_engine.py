import json,sys,sqlite3,unittest
from pathlib import Path
from unittest.mock import patch
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
import engine
from archive import ContextCore
samples=json.loads((root/'web'/'samples.json').read_text('utf8'))

class Check(unittest.TestCase):
    def replay(self,i=0,change=None,override=None):
        d=samples[i]
        self.calls=[]
        def mock(sysmsg,payload,event):
            self.calls.append((sysmsg,payload))
            if '原话' in payload:
                return override or dict(title=d['title'],lines=[l['text'] for l in d['lines']])
            n=len(payload['本次公开对话'])
            out=dict(say=d['turns'][n]['text'],ready=d['agreed'],accept=d['agreed'])
            if change:change(n,out)
            return out
        return engine.dialogue(dict(d['request'],previous='改约前的私有记忆'),call=mock)

    def test_consistent_voices(self):
        for i in range(3):
            d=self.replay(i)
            for n,t in enumerate(d['turns']):
                voice=d['request']['peer' if t['who'] else 'mine']
                self.assertTrue(engine.voice_ok(t['text'],voice))
                self.assertIn(engine.VOICES[voice],self.calls[n][0])
            self.assertEqual(d['mode'],'summary')
            self.assertEqual(d['agreed'],i==0)
            self.assertEqual([l['refs'] for l in d['lines']],[[1],[2],[3,4]])

    def test_scoped_sources(self):
        with sqlite3.connect(':memory:') as con:
            con.row_factory=sqlite3.Row
            a=ContextCore(con,'a')
            b=ContextCore(con,'b')
            sid=a.add('1','泡泡','三点半')
            self.assertTrue(a.quote_visible(sid,'三点半'))
            self.assertFalse(a.quote_visible(sid,'六点'))
            self.assertFalse(b.quote_visible(sid,'三点半'))
            self.assertEqual(sid,a.add('1','泡泡','三点半'))
            with self.assertRaises(ValueError):a.add('1','泡泡','六点')

    def test_two_private_contexts(self):
        d=self.replay()
        for n,(s,body) in enumerate(self.calls[:4]):
            self.assertEqual(len(body['本次公开对话']),n)
            self.assertEqual(body['我的主人交代'],d['request']['other' if n%2 else 'topic'])
            self.assertEqual('我的主人长期偏好' in body,n%2==0)
            self.assertEqual('改约前的私有记忆' in engine.encode(body),n%2==0)
        self.assertNotIn('改约前的私有记忆',engine.encode(self.calls[-1]))

    def test_disagreement(self):
        self.assertFalse(self.replay(change=lambda n,o:o.update(accept=False))['agreed'])
        self.assertFalse(self.replay(change=lambda n,o:o.update(ready=False))['agreed'])

    def test_invented_time(self):
        d=self.replay(override=dict(title='时间',lines=['周五九点','不对','先等等']))
        self.assertEqual(d['mode'],'excerpt')
        for l,t in zip(d['lines'],d['turns']):
            self.assertIn(t['text'],l['text'])

    def test_false_claim(self):
        d=self.replay(2,override=dict(title='约定',lines=['提议','冲突','说定了']))
        self.assertEqual(d['mode'],'excerpt')

    def test_voice_drift(self):
        with self.assertRaises(engine.Unavailable):
            self.replay(change=lambda n,o:o.update(say='立刻出发！'))

    def test_input_limits(self):
        for obj in [dict(topic=''),dict(peer='fake'),dict(memory='测'*51),dict(other='13800000000')]:
            with self.assertRaises(ValueError):engine.validate(dict(samples[0]['request'],**obj))

    def test_no_key(self):
        with patch.object(engine,'KEY',''):
            with self.assertRaises(engine.Unavailable):engine.dialogue(samples[0]['request'])

if __name__=='__main__':unittest.main()

