"""Optional regeneration of public, scripted narration via Edge TTS."""
import asyncio, json, subprocess, pathlib, edge_tts
from pathlib import Path
import os
os.chdir(Path(__file__).resolve().parent)
places=json.loads(subprocess.check_output(['node','-p',"JSON.stringify(require('./data.js'))"]))
Path('audio').mkdir(exist_ok=True)
async def main():
    gate=asyncio.Semaphore(3)
    async def one(p,lang,field,voice):
        out=Path(f"audio/{p['id']}-{lang}.mp3")
        if out.exists() and out.stat().st_size>20000: return
        async with gate:
            for i in range(4):
                try:
                    await edge_tts.Communicate(p[field],voice,rate="-6%").save(str(out))
                    if out.stat().st_size>20000: return
                except Exception as exc:
                    print(exc)
                await asyncio.sleep(2+i)
            raise RuntimeError(out)
    await asyncio.gather(*(one(p,*v) for p in places for v in [('zh','story','zh-CN-XiaoxiaoNeural'),('en','tale','en-US-JennyNeural')]))
asyncio.run(main())
