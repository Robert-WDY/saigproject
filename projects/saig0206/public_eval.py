"""Offline replay. Only pixel bytes and task number reach the detector."""
from pathlib import Path
import json,sys,hashlib
from engine import Engine,ROOT
catalog=json.loads((ROOT/'public/catalog.json').read_text('utf8'))
def run():
    model=Engine()
    out=ROOT/'public/results.json'
    prior=json.loads(out.read_text('utf8')) if '--resume' in sys.argv and out.exists() else {}
    for n,(i,row) in enumerate(catalog.items()):
        if i in prior:continue
        raw=(ROOT/'public'/(i+'.jpg')).read_bytes()
        assert hashlib.sha256(raw).hexdigest()==row['sha256']
        prior[i]=model.detect(raw,row['mode'])
        if (n+1)%25==0:
            print(n+1,flush=True)
            out.write_text(json.dumps(prior,ensure_ascii=False),encoding='utf8')
    out.write_text(json.dumps(prior,ensure_ascii=False),encoding='utf8')
    print('done',len(prior))
if __name__=='__main__':run()
