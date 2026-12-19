"""Pixel-only inference. No catalogue, OCR, file metadata or names enter the classifier."""
import hashlib
import logging
import math
import threading
from pathlib import Path

MODEL = 'CommFor v13 · 440+800'
WEIGHTS = Path(__file__).with_name('comm.onnx')
SHA256 = '6ca91ded511f0cfbf3ded2a7b76e37f62273c42cb42c303b1faf4933c53beeef'
_session = None
_lock = threading.Lock()


def _load():
    import onnxruntime as ort
    with WEIGHTS.open('rb') as f:
        digest = hashlib.sha256()
        for chunk in iter(lambda: f.read(1024*1024), b''):
            digest.update(chunk)
    if digest.hexdigest() != SHA256:
        raise ValueError('Model checksum mismatch')
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    options.enable_cpu_mem_arena = False
    options.enable_mem_pattern = False
    return ort.InferenceSession(str(WEIGHTS), sess_options=options,
                                providers=['CPUExecutionProvider'])


def transform(rgb,edge=440):
    import numpy as np
    from PIL import Image
    # Model card: PIL bicubic, short edge 440, centre 384, CLIP channel normalization.
    w,h = rgb.size
    scale = edge / min(w,h)
    w,h = round(w*scale),round(h*scale)
    resized = rgb.resize((w,h),Image.Resampling.BICUBIC)
    x,y = (w-384)//2,(h-384)//2
    patch = np.asarray(resized.crop((x,y,x+384,y+384)),dtype=np.float32)/255.
    mean = np.array([.48145466,.4578275,.40821073],np.float32)
    std = np.array([.26862954,.26130258,.27577711],np.float32)
    return np.ascontiguousarray(((patch-mean)/std).transpose(2,0,1)[None])


def classify(rgb):
    global _session
    if rgb.mode != 'RGB':
        raise ValueError('Expected RGB pixels')
    if min(rgb.size)<128 or max(rgb.size)>6*min(rgb.size):
        return dict(model=MODEL, verdict='uncertain', score=None, reason='图片过小或过于狭长，无法可靠取样')
    with _lock:
        if _session is None:
            _session = _load()
        inputs = {_session.get_inputs()[0].name: transform(rgb)}
        value = float(_session.run(None,inputs)[0].item())
        base = 1/(1+math.exp(-max(-80,min(value,80))))
        inputs[_session.get_inputs()[0].name] = transform(rgb,800)
        detail = float(_session.run(None,inputs)[0].item())
        value = 0.7*value+0.3*detail
    if not math.isfinite(value):
        raise ValueError('Invalid model output')
    score = 1/(1+math.exp(-max(-80,min(value,80))))
    # Dual-scale logit average, thresholds fixed before independent validation.
    verdict = 'ai' if score>=0.20 else 'photo' if score<=0.18 else 'uncertain'
    primary = 'ai' if base>=0.65 else 'photo' if base<=0.20 else 'uncertain'
    return dict(model='CommFor v13',verdict=primary,score=round(base,6),
                review=dict(model=MODEL,verdict=verdict,score=round(score,6)))


def assess(rgb):
    try:
        return classify(rgb)
    except Exception as exc:
        logging.error('Pixel inference unavailable (%s)',type(exc).__name__)
        return dict(model=MODEL, verdict='unavailable', score=None, reason='模型未运行，请检查模型文件及推理环境')
