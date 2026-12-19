"""Offline Chinese caption retrieval. Store vectors, not raw live images."""
from pathlib import Path
from functools import lru_cache
from threading import Lock
import os
from subjects import index_text

base=Path(__file__).resolve().parent
directory=base/'encoder'
if not directory.exists():directory=base.parent/'model'
_lock=Lock()
_ready=False
_vectors={}

def prepare(rows):
    global tokenizer,model,np,_ready
    if not _ready:
        import numpy as np
        import onnxruntime as ort
        from tokenizers import Tokenizer
        os.environ.setdefault('TOKENIZERS_PARALLELISM','false')
        tokenizer=Tokenizer.from_file(str(directory/'tokenizer.json'))
        tokenizer.enable_truncation(max_length=192)
        opts=ort.SessionOptions()
        opts.intra_op_num_threads=2
        opts.inter_op_num_threads=1
        model=ort.InferenceSession(str(directory/'model.onnx'),opts,providers=['CPUExecutionProvider'])
        _ready=True
    with _lock:
        for r in rows:
            _vectors[r['id']]=encode(index_text(r['fields']))

def encode(text):
    tokens=tokenizer.encode(text)
    ids=np.array([tokens.ids],dtype=np.int64)
    out=model.run(None,dict(input_ids=ids,attention_mask=np.ones_like(ids),token_type_ids=np.zeros_like(ids)))[0][0,0]
    return out/max(float(np.linalg.norm(out)),1e-9)

@lru_cache(maxsize=256)
def query_vector(text):
    return encode(text)

def discard(rows):
    with _lock:
        for r in rows:_vectors.pop(r['id'],None)
        query_vector.cache_clear()

def semantic_scores(q,rows):
    if not _ready:raise RuntimeError('未加载离线语义索引')
    if not rows:return {}
    with _lock:
        query=query_vector(q)
        keys=[r['id'] for r in rows if r['id'] in _vectors]
        if not keys:return {}
        matrix=np.stack([_vectors[k] for k in keys])
    sims=np.einsum('ij,j->i',matrix,query)
    scores=sorted(zip(keys,sims),key=lambda x:(-float(x[1]),x[0]))
    cutoff=max(.54,float(scores[0][1])-.085)
    return {k:round(8*(float(s)-.41),4) for k,s in scores[:10] if s>=cutoff}

