import sys,json,time
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from engine import ocr,decode,visible
folder=sys.argv[1] if len(sys.argv)>1 else 'samples'
cases=json.loads((root/folder/'truth.json').read_text('utf8'))
start=time.time()
for c in cases:
    t=ocr(decode((root/folder/c['name']).read_bytes()).convert('RGB'))
    c.update(ocr=t,match=visible(t),ok=bool(visible(t))==c['visible'])
    print(c['ok'],c['label'],repr(t),flush=True)
print(sum(c['ok'] for c in cases),'/',len(cases),round(time.time()-start,2),'seconds')
(root/'evidence'/(folder+'.json')).write_text(json.dumps(cases,ensure_ascii=False,indent=2),encoding='utf8')

