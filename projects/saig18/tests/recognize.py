import sys,wave,json,time
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
results=[]
for n in range(1,11):
    with wave.open(f'tests/{n}.wav') as f:
        assert (f.getframerate(),f.getnchannels(),f.getsampwidth())==(16000,1,2)
        t=time.time()
        words=server.transcribe(f.readframes(f.getnframes()))
        print(n,words,round(time.time()-t,2))
        results.append(words)
Path('tests/transcripts.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')