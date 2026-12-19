"""Pixel inference invariants, tested without a live web service."""
from pathlib import Path
from unittest.mock import patch
from PIL import Image
import json,sys,contextlib,io
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
import detector,engine

records=[]
for x in json.loads((root/'mixed/sources.json').read_text('utf8')):
    raw=(root/'mixed'/x['name']).read_bytes()
    with Image.open(io.BytesIO(raw)) as im:
        result=detector.classify(im.convert('RGB'))
    assert result['score'] is not None and 0<=result['score']<=1
    records.append(dict(name=x['name'],source=x['kind'],**result))
assert {x['verdict'] for x in records}=={'ai','photo','uncertain'}
(root/'evidence/model-contrast.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),'utf8')
for name in ['m01.jpg','m02.png']:
    sample=(root/'mixed'/name).read_bytes()
    # Exercise the existing marking function on an in-memory test copy only.
    with patch.object(engine,'ocr',return_value=''), patch.object(engine,'visible',return_value=''):
        first=engine.inspect(sample)
    with patch.object(engine,'ocr',return_value='AI生成'):
        second=engine.inspect(engine.marked(sample,'测试'))
    assert first['hash']!=second['hash'] and not first['meta'] and second['meta']
    assert first['hit']!=second['hit']
    assert first['assessment']==second['assessment']
for wh in [(20,20),(1200,128)]:
    assert detector.classify(Image.new('RGB',wh))['score'] is None
with patch.object(detector,'_session',None),patch.object(detector,'_load',side_effect=RuntimeError):
    failed=detector.assess(Image.new('RGB',(400,300)))
    assert failed['verdict']=='unavailable' and failed['score'] is None
print('20 model results, independent of simulated metadata/OCR, size and error abstention passed')
