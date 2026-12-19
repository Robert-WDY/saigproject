from pathlib import Path
import sys,hashlib,wave,json
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
import server
name=sys.argv[1]
source=root/(name+'.json')
rows=[]
for n,(sentence,t,money) in enumerate(json.loads(source.read_text('utf-8-sig')),1):
 f=root/'tests'/f'{name}{n}.wav'
 with wave.open(str(f)) as w:
  assert (w.getframerate(),w.getnchannels(),w.getsampwidth())==(16000,1,2)
  words=server.transcribe(w.readframes(w.getnframes()))
 rows.append(dict(sentence=sentence,kind='sale' if t=='收入' else 'buy',cents=round(money*100),words=words,sha256=hashlib.sha256(f.read_bytes()).hexdigest()))
(root/'tests'/f'{name}-asr.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),'utf8')
