"""Run with the #18 bundled Windows runtime or the package's equivalent local runtime."""

import base64
import json
import os
from pathlib import Path
import sys

import numpy as np
import sherpa_onnx


def main():
    # The Windows runtime's native token reader needs an ASCII relative filename.
    os.chdir(sys.argv[1])
    folder = Path(".")
    engine = sherpa_onnx.OfflineRecognizer.from_sense_voice(
        model=str(folder / "model.int8.onnx"),
        tokens=str(folder / "tokens.txt"),
        num_threads=4,
        language="zh",
        use_itn=True,
    )
    for line in sys.stdin.buffer:
        try:
            pcm = base64.b64decode(line, validate=False)
            samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
            stream = engine.create_stream()
            stream.accept_waveform(16000, np.pad(samples, (3200, 6400)))
            engine.decode_stream(stream)
            text = stream.result.text.strip()
        except Exception:
            text = ""
        print(json.dumps({"text": text}), flush=True)


if __name__ == "__main__":
    main()
