"""Run in an isolated process. Re-import images, never using reviewed tags or file names for predictions."""
import base64,json,time
import server,clues
from vision import BASE
def run():
    meta=json.loads((BASE/'frames.json').read_text('utf8'))
    import sys
    report=BASE/'proof'/'reimport-sequence.json'
    output=json.loads(report.read_text('utf8')) if '--resume' in sys.argv and report.is_file() else []
    for d in meta:
        if not d['path'].startswith('sequence/'): continue
        if any(r['path']==d['path'] for r in output):continue
        start=time.perf_counter()
        item=server.add(dict(image=base64.b64encode((BASE/d['path']).read_bytes()).decode(),camera=d['camera'],time=d['time']))
        r=server.live[-1]
        output.append(dict(path=d['path'],camera=item['camera'],time=item['time'],fields=r['fields'],
                           tags=r.get('tags',{}),seconds=round(time.perf_counter()-start,3)))
        print(d['path'],clues.visual(r),r['fields']['semantic_caption'][:40],flush=True)
        (BASE/'proof'/'reimport-sequence.json').write_text(json.dumps(output,ensure_ascii=False,indent=2),'utf8')
if __name__=='__main__':run()
