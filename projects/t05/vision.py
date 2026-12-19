"""Offline evidence triage. A photo is never an acceptance signature."""
import atexit
import base64
import hashlib
import os
import re
import subprocess
import sys
import threading
import unicodedata
from PIL import Image, ImageOps, ImageStat, ImageChops
from press import image_bytes, ROOT, get_image, flat

OCR = threading.BoundedSemaphore(2)


def norm(t):
    return re.sub(r"[^A-Z0-9一-鿿]", "",unicodedata.normalize("NFKC",t).upper())


# The WinRT helper already reads one base64 image per line. Lease a worker
# for one photo at a time so concurrent teams can never read each other's
# results. Empty or failed reads never count as an observed match.
_IDLE={}
_LOCK=threading.Lock()
_IDLE_SECONDS=18


def _kill(proc):
    try:
        if proc.poll() is None:
            proc.kill()
    except OSError:
        pass


def _stop(proc):
    try:
        proc.stdin.close()
    except OSError:
        pass
    try:
        proc.wait(timeout=.8)
    except subprocess.TimeoutExpired:
        _kill(proc)
        proc.wait(timeout=2)
    finally:
        proc.stdout.close()


def _expire(proc):
    with _LOCK:
        if _IDLE.get(proc) is not threading.current_thread():
            return
        del _IDLE[proc]
    _stop(proc)


def close_ocr():
    with _LOCK:
        idle=list(_IDLE.items())
        _IDLE.clear()
    for proc,timer in idle:
        timer.cancel()
        _stop(proc)


atexit.register(close_ocr)


def _lease():
    with _LOCK:
        if _IDLE:
            proc,timer=_IDLE.popitem()
            timer.cancel()
            if proc.poll() is None:
                return proc
            _stop(proc)
    exe=os.path.join(os.environ["SystemRoot"],"System32","WindowsPowerShell","v1.0","powershell.exe")
    return subprocess.Popen([exe,"-NoLogo","-NoProfile","-NonInteractive","-File",str(ROOT/"tools"/"ocr.ps1")],
                            stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
                            creationflags=subprocess.CREATE_NO_WINDOW)


def _release(proc):
    timer=threading.Timer(_IDLE_SECONDS,_expire,(proc,))
    timer.daemon=True
    with _LOCK:
        _IDLE[proc]=timer
        timer.start()


def _read_photo(im,expected):
    proc=_lease()
    guard=threading.Timer(9,_kill,(proc,))
    guard.daemon=True
    guard.start()
    complete=False
    try:
        lines=[]
        for inverse in (False,True):
            frame=ImageOps.invert(ImageOps.autocontrast(im.convert("L"))) if inverse else im
            proc.stdin.write(base64.b64encode(image_bytes(frame))+b"\r\n")
            proc.stdin.flush()
            reply=proc.stdout.readline(131072)
            if not reply.endswith(b"\n"):
                raise OSError("文字识别未返回完整结果")
            if not reply.startswith(b"ERROR"):
                decoded=base64.b64decode(reply.strip(),validate=True).decode("utf-8")
                lines.extend(t.strip() for t in decoded.splitlines() if t.strip())
            if norm(expected) and norm(expected) in norm(" ".join(lines)):
                break
        complete=True
        return " ".join(dict.fromkeys(lines))[:500]
    finally:
        guard.cancel()
        guard.join()
        if complete and proc.poll() is None:
            _release(proc)
        else:
            _stop(proc)


def recognize(photo,expected=""):
    if sys.platform != "win32" or os.environ.get("T05_NO_OCR"):
        return ""
    with OCR:
        try:
            im=flat(get_image(photo))
            f=min(1.8,1550/max(im.size))
            im=im.resize((round(im.width*f),round(im.height*f)), Image.Resampling.LANCZOS)
            return _read_photo(im,expected)
        except (OSError,subprocess.TimeoutExpired,ValueError):
            return ""


def compare(photo, ref, expected="", arrow=""):
    im=flat(get_image(photo))
    spread=ImageStat.Stat(im.resize((160,120))).stddev
    failures, checks = [], []
    if max(spread)<6:
        failures.append("画面近乎空白，可能缺字、遮挡或未对焦")
    if min(im.size)<135:
        checks.append("照片过小，请补拍近照")
    similar=False
    if ref:
        ratio=abs((im.width/im.height)/(ref.width/ref.height)-1)
        size=(128,128)
        a,b=[x.convert("RGB").resize(size,Image.Resampling.BILINEAR) for x in (im,ref)]
        delta=ImageChops.difference(a,b)
        mean=sum(ImageStat.Stat(delta).mean)/3
        diff=sum(delta.convert("L").histogram()[65:])/16384
        local=max(sum(ImageStat.Stat(delta.crop((x,y,x+32,y+32))).mean)/3
                  for x in range(0,128,32) for y in range(0,128,32))
        similar=ratio<.045 and mean<=9 and diff<.018 and local<=21
        # A one-letter change can be under 1% of the face. Check small tiles
        # before declaring a similar composition, even on hosts without OCR.
        fine=0
        if ratio<.075 and 0.08<mean<18:
            views=(x.convert("RGB").resize((384,384),Image.Resampling.BILINEAR) for x in (im,ref))
            patchdiff=ImageChops.difference(*views).convert("L")
            fine=patchdiff.resize((16,16),Image.Resampling.BOX).getextrema()[1]
            if fine>28:
                similar=False
        if mean>48 or diff>.30:
            failures.append("画面与参考图差异较大，请核对点位、颜色和取景")
        elif fine>58:
            failures.append("画面局部不同，请放大核对字母、编号或导向")
        elif ratio<.1 and (local>35 or diff>.064):
            failures.append("局部图文有明显变化，请核对文字、图案或缺件")
        elif not similar:
            checks.append("取景或局部细节有变化，请与参考图并排核实")
        # Inspect the template's arrow independently of the surrounding brand color.
        if arrow and ratio<.075:
            box=(32,61,96,88)
            patch=a.crop(box)
            guide=b.crop(box)
            err=lambda other: sum(ImageStat.Stat(ImageChops.difference(patch,other)).mean)
            mirror=ImageOps.mirror(guide) if arrow in ("left","right") else ImageOps.flip(guide)
            if err(guide)>23 and err(mirror)+7<err(guide)*.82:
                failures.append("箭头疑似反向，请正对标牌核实")
        if similar and not failures:
            checks.append("构图与颜色接近参考图")
    else:
        checks.append("无实景参考图，请逐项核实数量和安装位置")
    read=""
    if expected and not failures and not similar:
        read=recognize(photo,expected)
        target=norm(expected)
        if target and target in norm(read):
            checks.append("识别到「"+expected+"」")
        elif target and len(norm(read))>=2:
            failures.append("未读到完整的「"+expected+"」，请核对错字与遮挡")
    elif expected and not similar and failures and max(spread)>=6:
        read=recognize(photo,expected)
        if norm(expected) and norm(expected) not in norm(read) and norm(read):
            failures.append("文字待核，应为「"+expected+"」")
    if expected and not read:
        checks.append("请目视核对「"+expected+"」")
    if arrow:
        checks.append("箭头应向"+{"left":"左","right":"右","up":"上","down":"下"}[arrow])
    return dict(status="suspect" if failures else "review", hints=failures+checks, ocr=read[:150])


def image_digest(data):
    return hashlib.sha256(data).hexdigest()
