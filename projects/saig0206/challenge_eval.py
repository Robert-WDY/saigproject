"""Per-image diagnostic. Keep simulated props separate from unambiguous negatives."""
import hashlib, json
from collections import Counter
from engine import Engine,ROOT
D=ROOT/'challenge'
def run():
    model=Engine()
    rows=json.loads((D/'catalog.json').read_text('utf8'))
    stats=Counter()
    for row in rows:
        blob=(D/row['file']).read_bytes()
        assert hashlib.sha256(blob).hexdigest()==row['sha256']
        r=model.detect(blob,row['mode'])
        row['result']=r
        stats[row['group'],bool(r['items'])]+=1
    (D/'results.json').write_text(json.dumps(rows,ensure_ascii=False),'utf8')
    print(stats,flush=True)
if __name__=='__main__':run()
