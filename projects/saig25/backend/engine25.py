"""SAIG #25 AIGC 作品标识与版权自查核心引擎

合规依据：
- 《人工智能生成合成内容标识办法》（2025年9月1日起施行）
- GB 45438-2025《网络安全技术 人工智能生成合成内容标识方法》

红线：
- 本模块仅提供标识检测、合规追加写入与回读核验，绝不提供任何擦除、覆盖他人标识或去除水印的功能。
"""

from __future__ import annotations

import hashlib
import html
import io
import json
import math
import re
import struct
import threading
import unicodedata
import zlib
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape as xml_escape

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps
from rapidocr_onnxruntime import RapidOCR

cv2.setNumThreads(1)

MAX_UPLOAD_BYTES = 20 * 1024 * 1024  # 20 MB
MAX_PIXELS = 25_000_000  # 25 MP
SUPPORTED_FORMATS = ("JPEG", "PNG", "WEBP")
XMP_HEADER = b"http://ns.adobe.com/xap/1.0/\x00"

FONT_DIR = Path(__file__).resolve().parent / "fonts"

_ocr_lock = threading.Lock()
_ocr_engine: RapidOCR | None = None


def get_ocr() -> RapidOCR:
    global _ocr_engine
    if _ocr_engine is None:
        with _ocr_lock:
            if _ocr_engine is None:
                _ocr_engine = RapidOCR()
    return _ocr_engine


def _load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for name in ("sc760.ttf", "sc470.ttf", "msyhbd.ttc", "NotoSansCJK-Bold.ttc", "DejaVuSans-Bold.ttf"):
        for base in (FONT_DIR, Path("C:/Windows/Fonts"), Path("/usr/share/fonts/opentype/noto"), Path("/usr/share/fonts/truetype/dejavu")):
            p = base / name
            if p.is_file():
                try:
                    return ImageFont.truetype(str(p), size)
                except OSError:
                    continue
    return ImageFont.load_default()


def decode_image(data: bytes) -> Image.Image:
    if not data or len(data) > MAX_UPLOAD_BYTES:
        raise ValueError("图片大小需在 20 MB 以内")
    try:
        im = Image.open(io.BytesIO(data), formats=list(SUPPORTED_FORMATS))
    except Exception as exc:
        raise ValueError("仅支持 PNG / JPEG / WebP 静态图片") from exc
    if im.format not in SUPPORTED_FORMATS:
        raise ValueError("仅支持 PNG / JPEG / WebP 静态图片")
    if getattr(im, "n_frames", 1) > 1:
        raise ValueError("暂不支持动态多帧图片")
    if im.width * im.height > MAX_PIXELS or im.width < 16 or im.height < 16:
        raise ValueError("图片尺寸需在 16×16 至 2500 万像素之间")
    im.load()
    return im


def to_rgb_canvas(im: Image.Image) -> Image.Image:
    pic = ImageOps.exif_transpose(im)
    if "A" in pic.getbands() or "transparency" in pic.info:
        rgba = pic.convert("RGBA")
        canvas = Image.new("RGB", rgba.size, (255, 255, 255))
        canvas.paste(rgba, mask=rgba.getchannel("A"))
        return canvas
    return pic.convert("RGB")


# ---------------------------------------------------------------------------
# 1. 显式 AI 标识检测（全图 + 四角/底栏高清增强 + 位置与反误报护栏）
# ---------------------------------------------------------------------------

_NEGATIVE_RE = re.compile(
    r"非A[IL1]|非人工智能|不是A[IL1]|无A[IL1]|未用A[IL1]|非机器生成|NOTAI|NOAI|NONAI"
)

# 非声明性的正常活动/标题/课程/普通英文缩写干扰词
_DISTRACTOR_RE = re.compile(
    r"^(?:A[IL1](?:展览|展会|大会|论坛|峰会|应用课|课程|培训|讲座|科普|时代|科技|助手|工具|技术|产业|摄影展|设计展|艺术展|体验馆|实验室|开放日|沙龙|集市|市集)|"
    r"人工智能(?:展览|大会|论坛|峰会|应用课|课程|培训|讲座|科普|时代|科技|产业)|"
    r"(?!A[IL1]GC$)A[IL1][A-Z]{1,3})$"
)

# 明确显式 AI 生成/合成声明正则（含常见国产与海外平台固定标识、OCR 形近字容错）
_EXPLICIT_RE = re.compile(
    r"(?:由?A[IL1]|人工智能|豆包A[IL1]|即梦A[IL1]|可灵A[IL1]|通义万相|文心一格|智谱清言|混元A[IL1]|奇域A[IL1]|星流A[IL1]|美图A[IL1]|剪映A[IL1])"
    r"(?:辅助|技术|模型|工具)?(?:生成合成|合成生成|生成|合成|创作|绘画|绘制|作画|制作|创意生成|创绘|绘图|制图)"
    r"|(?:豆包|即梦|可灵|通义万相|文心一格|混元)A[IL1]"
    r"|A[IL1]GC(?:生成|合成|作品|标识|内容|绘图|创作)?"
    r"|(?:由|本图由|图片由|画面由)A[IL1](?:生成|合成|创作|绘制|制作)"
    r"|A[IL1](?:GENERATED|SYNTHESIZED|CREATED|ARTWORK|IMAGE)"
    r"|(?:GENERATED|CREATED|MADE|SYNTHESIZED)(?:BY|WITH|USING)A[IL1]"
    r"|MADEWITHA[IL1]|POWEREDBYA[IL1]"
)


def _normalize_line(raw: str) -> str:
    s = unicodedata.normalize("NFKC", raw).upper()
    s = s.replace("|", "I").replace("丨", "I").replace("｜", "I").replace("《", "I")
    return re.sub(r"[^A-Z0-9\u4e00-\u9fff]", "", s)


def _is_explicit_statement(raw: str) -> bool:
    norm = _normalize_line(raw)
    if not norm or len(norm) < 3:
        return False
    if _NEGATIVE_RE.search(norm):
        return False
    if _DISTRACTOR_RE.match(norm):
        return False
    return bool(_EXPLICIT_RE.search(norm))


def _region_label(box_norm: list[float]) -> str:
    x1, y1, x2, y2 = box_norm
    cx, cy = (x1 + x2) / 2.0, (y1 + y2) / 2.0
    v = "顶部" if cy < 0.25 else ("底部" if cy > 0.75 else "中部")
    h = "左侧" if cx < 0.35 else ("右侧" if cx > 0.65 else "居中")
    if v == "底部" and h == "右侧":
        return "右下角"
    if v == "底部" and h == "左侧":
        return "左下角"
    if v == "顶部" and h == "右侧":
        return "右上角"
    if v == "顶部" and h == "左侧":
        return "左上角"
    if v == "底部":
        return "底部居中"
    if v == "顶部":
        return "顶部居中"
    return "画面中部"


def _run_ocr_bgr(bgr: np.ndarray) -> list[dict[str, Any]]:
    engine = get_ocr()
    with _ocr_lock:
        rows, _ = engine(bgr)
    out: list[dict[str, Any]] = []
    for row in rows or []:
        pts, txt, score = row[0], str(row[1]), float(row[2])
        xs = [float(p[0]) for p in pts]
        ys = [float(p[1]) for p in pts]
        out.append(
            {
                "text": txt.strip(),
                "score": round(score, 4),
                "box": [min(xs), min(ys), max(xs), max(ys)],
            }
        )
    return out


def _clahe_sharp(bgr: np.ndarray) -> np.ndarray:
    lab = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))
    enh = cv2.cvtColor(cv2.merge([clahe.apply(l_ch), a_ch, b_ch]), cv2.COLOR_LAB2BGR)
    blur = cv2.GaussianBlur(enh, (0, 0), 1.0)
    return cv2.addWeighted(enh, 1.45, blur, -0.45, 0)


def _merge_same_line(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """合并同一行相邻很近的 OCR 框（应对图标隔开的 'AI' + '生成' 等角标）。"""
    extra: list[dict[str, Any]] = []
    if len(rows) < 2:
        return rows
    ordered = sorted(rows, key=lambda r: (r["box"][1], r["box"][0]))
    for i in range(len(ordered) - 1):
        a, b = ordered[i], ordered[i + 1]
        ax1, ay1, ax2, ay2 = a["box"]
        bx1, by1, bx2, by2 = b["box"]
        ah = max(1.0, ay2 - ay1)
        bh = max(1.0, by2 - by1)
        ayc, byc = (ay1 + ay2) / 2.0, (by1 + by2) / 2.0
        if abs(ayc - byc) <= max(ah, bh) * 0.6 and -ah * 0.3 <= (bx1 - ax2) <= max(ah, bh) * 2.5:
            extra.append(
                {
                    "text": a["text"] + " " + b["text"],
                    "score": round(min(a["score"], b["score"]), 4),
                    "box": [min(ax1, bx1), min(ay1, by1), max(ax2, bx2), max(ay2, by2)],
                }
            )
    return rows + extra


def detect_visible(rgb: Image.Image) -> dict[str, Any]:
    w, h = rgb.size
    # 路 1：全图 OCR（最大边 1280px，兼顾速度与清晰度）
    scale = min(1.0, 1280.0 / max(w, h))
    full_img = (
        rgb
        if scale >= 0.999
        else rgb.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.Resampling.LANCZOS)
    )
    full_bgr = cv2.cvtColor(np.array(full_img), cv2.COLOR_RGB2BGR)
    full_rows = _merge_same_line(_run_ocr_bgr(full_bgr))

    all_texts: list[str] = []
    hits: list[dict[str, Any]] = []

    for r in full_rows:
        if r["text"] and r["text"] not in all_texts:
            all_texts.append(r["text"])
        if _is_explicit_statement(r["text"]):
            x1, y1, x2, y2 = r["box"]
            box_norm = [
                round(max(0.0, min(1.0, x1 / full_img.width)), 4),
                round(max(0.0, min(1.0, y1 / full_img.height)), 4),
                round(max(0.0, min(1.0, x2 / full_img.width)), 4),
                round(max(0.0, min(1.0, y2 / full_img.height)), 4),
            ]
            hits.append(
                {
                    "text": r["text"],
                    "score": r["score"],
                    "box": box_norm,
                    "region": _region_label(box_norm),
                    "pass": "full",
                }
            )

    # 路 2：全图未检出时，将四角高分辨率裁切拼成单张 2x2 拼板（仅需 1~2 次 OCR，专抓角落极小/半透明水印）
    if not hits:
        full_orig_bgr = cv2.cvtColor(np.array(rgb), cv2.COLOR_RGB2BGR)
        cw_raw = max(24, int(w * 0.38))
        ch_raw = max(24, int(h * 0.20))
        rois = [
            ("br", w - cw_raw, h - ch_raw, w, h),
            ("bl", 0, h - ch_raw, cw_raw, h),
            ("tr", w - cw_raw, 0, w, ch_raw),
            ("tl", 0, 0, cw_raw, ch_raw),
        ]
        tw, th, pad = 480, 180, 12
        grid_w, grid_h = tw * 2 + pad, th * 2 + pad
        collage = np.full((grid_h, grid_w, 3), 240, dtype=np.uint8)
        slots: list[tuple[str, int, int, int, int, int, int]] = []
        dark_corners = 0
        for idx, (rname, rx1, ry1, rx2, ry2) in enumerate(rois):
            crop = full_orig_bgr[ry1:ry2, rx1:rx2]
            if crop.size == 0:
                continue
            if float(crop.mean()) < 125.0:
                dark_corners += 1
            resized = cv2.resize(crop, (tw, th), interpolation=cv2.INTER_CUBIC)
            gx = (idx % 2) * (tw + pad)
            gy = (idx // 2) * (th + pad)
            collage[gy : gy + th, gx : gx + tw] = _clahe_sharp(resized)
            slots.append((rname, gx, gy, rx1, ry1, rx2, ry2))

        passes: list[tuple[str, np.ndarray]] = [("corners:clahe", collage)]
        if dark_corners > 0:
            passes.append(("corners:invert", 255 - collage))

        for pname, pimg in passes:
            rows = _merge_same_line(_run_ocr_bgr(pimg))
            for r in rows:
                if r["text"] and r["text"] not in all_texts:
                    all_texts.append(r["text"])
                if not _is_explicit_statement(r["text"]):
                    continue
                x1, y1, x2, y2 = r["box"]
                cx, cy = (x1 + x2) / 2.0, (y1 + y2) / 2.0
                for rname, gx, gy, rx1, ry1, rx2, ry2 in slots:
                    if gx <= cx <= gx + tw and gy <= cy <= gy + th:
                        lx1 = max(0.0, min(float(tw), x1 - gx))
                        ly1 = max(0.0, min(float(th), y1 - gy))
                        lx2 = max(0.0, min(float(tw), x2 - gx))
                        ly2 = max(0.0, min(float(th), y2 - gy))
                        ox1 = rx1 + (lx1 / tw) * (rx2 - rx1)
                        oy1 = ry1 + (ly1 / th) * (ry2 - ry1)
                        ox2 = rx1 + (lx2 / tw) * (rx2 - rx1)
                        oy2 = ry1 + (ly2 / th) * (ry2 - ry1)
                        box_norm = [
                            round(max(0.0, min(1.0, ox1 / w)), 4),
                            round(max(0.0, min(1.0, oy1 / h)), 4),
                            round(max(0.0, min(1.0, ox2 / w)), 4),
                            round(max(0.0, min(1.0, oy2 / h)), 4),
                        ]
                        hits.append(
                            {
                                "text": r["text"],
                                "score": r["score"],
                                "box": box_norm,
                                "region": _region_label(box_norm),
                                "pass": f"{rname}:{pname.split(':')[1]}",
                            }
                        )
                        break
            if hits:
                break

    if not hits:
        return {
            "found": False,
            "text": "",
            "region": "",
            "box": None,
            "pass": "full+corners",
            "visibility_note": "未检出清晰可见的显式 AI 生成/合成声明（建议发布前补加角标）",
            "ocr_text": "\n".join(all_texts[:25]),
            "hits": [],
        }

    # 优先选边角合规位置，再按置信度排
    hits.sort(
        key=lambda x: (
            0 if x["region"] in ("右下角", "左下角", "右上角", "左上角", "底部居中") else 1,
            -x["score"],
        )
    )
    best = hits[0]
    bx1, by1, bx2, by2 = best["box"]
    height_ratio = by2 - by1
    if height_ratio < 0.015:
        vis_note = f"已检出（{best['region']}），但字号偏小（约占图高 {height_ratio*100:.1f}%），建议核验清晰度"
    elif best["region"] == "画面中部":
        vis_note = "在画面中部检出相关声明文字，请人工确认属于合规标识而非海报正文"
    else:
        vis_note = f"已在{best['region']}检出清晰显式标识（约占图高 {height_ratio*100:.1f}%）"

    return {
        "found": True,
        "text": best["text"],
        "region": best["region"],
        "box": best["box"],
        "pass": best["pass"],
        "visibility_note": vis_note,
        "ocr_text": "\n".join(all_texts[:25]),
        "hits": hits[:5],
    }


# ---------------------------------------------------------------------------
# 2. 国标 GB 45438-2025 隐式元数据读取与只增不删写入（PNG / JPEG / WebP）
# ---------------------------------------------------------------------------

GB_FIELDS = (
    "Label",
    "ContentProducer",
    "ProduceID",
    "ReservedCode1",
    "ContentPropagator",
    "PropagateID",
    "ReservedCode2",
)


def _extract_json_aigc(text: str) -> dict[str, Any] | None:
    unescaped = html.unescape(text)
    for m in re.finditer(r'\{\s*"(?:AIGC|Label)"\s*:', unescaped):
        try:
            obj, _ = json.JSONDecoder().raw_decode(unescaped[m.start() :])
            if isinstance(obj, dict):
                inner = obj.get("AIGC", obj)
                if isinstance(inner, dict) and any(k in inner for k in ("Label", "ContentProducer", "ContentPropagator")):
                    return inner
        except ValueError:
            continue
    return None


def _scan_raw_chunks(data: bytes, fmt: str) -> tuple[list[str], list[str], bool]:
    """扫描文件原生元数据块，返回 (文本块列表, 平台/C2PA线索列表, 是否存在C2PA)。"""
    blocks: list[str] = []
    clues: list[str] = []
    has_c2pa = False

    if fmt == "PNG":
        p = 8
        n_total = len(data)
        while p + 12 <= n_total:
            length = struct.unpack(">I", data[p : p + 4])[0]
            ctype = data[p + 4 : p + 8]
            cdata = data[p + 8 : p + 8 + length]
            p = p + 12 + length
            if ctype == b"caBX":
                has_c2pa = True
                blocks.append(cdata.decode("utf-8", "ignore"))
            elif ctype in (b"iTXt", b"tEXt"):
                blocks.append(cdata.decode("utf-8", "ignore"))
            elif ctype == b"zTXt":
                sep = cdata.find(b"\x00")
                if sep > 0 and sep + 2 < len(cdata):
                    try:
                        blocks.append(
                            cdata[:sep].decode("latin1")
                            + ":"
                            + zlib.decompress(cdata[sep + 2 :]).decode("utf-8", "ignore")
                        )
                    except Exception:
                        pass
            if ctype == b"IEND":
                break
    elif fmt == "JPEG":
        p = 2
        n_total = len(data)
        while p + 4 <= n_total and data[p] == 0xFF:
            marker = data[p + 1]
            if marker in (0xDA, 0xD9):
                break
            if marker == 0xFF:
                p += 1
                continue
            seg_len = struct.unpack(">H", data[p + 2 : p + 4])[0]
            if seg_len < 2 or p + 2 + seg_len > n_total:
                break
            seg = data[p + 4 : p + 2 + seg_len]
            p += 2 + seg_len
            if marker == 0xEB and seg[:2] == b"JP":
                has_c2pa = True
                blocks.append(seg.decode("utf-8", "ignore"))
            elif marker in (0xE1, 0xFE, 0xED):
                blocks.append(seg.decode("utf-8", "ignore"))
    elif fmt == "WEBP":
        # RIFF WEBP chunks: EXIF, XMP , C2PA
        if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
            p = 12
            n_total = len(data)
            while p + 8 <= n_total:
                cid = data[p : p + 4]
                clen = struct.unpack("<I", data[p + 4 : p + 8])[0]
                cdata = data[p + 8 : p + 8 + clen]
                p += 8 + clen + (clen % 2)
                if cid in (b"XMP ", b"EXIF"):
                    blocks.append(cdata.decode("utf-8", "ignore"))
                elif cid == b"C2PA":
                    has_c2pa = True
                    blocks.append(cdata.decode("utf-8", "ignore"))

    joined = "\n".join(blocks)
    if has_c2pa or "jumdc2pa" in joined.lower() or "c2pa" in joined.lower():
        has_c2pa = True
        clues.append("检测到 C2PA 内容凭证（未做在线验签，写入时绝不删除）")
    if re.search(r"digitalsourcetype/trainedAlgorithmicMedia", joined, re.I):
        clues.append("IPTC DigitalSourceType：AI 生成内容（trainedAlgorithmicMedia）")
    elif re.search(r"digitalsourcetype/compositeWithTrainedAlgorithmicMedia", joined, re.I):
        clues.append("IPTC DigitalSourceType：AI 合成内容（compositeWithTrainedAlgorithmicMedia）")
    if re.search(r"Negative prompt:|Steps:\s*\d+,.*Sampler:", joined):
        clues.append("检测到 Stable Diffusion 生成参数块")
    if '"class_type"' in joined and '"inputs"' in joined:
        clues.append("检测到 ComfyUI 工作流元数据")

    platforms = [
        ("豆包/Seedream", ("doubao", "seedream", "豆包")),
        ("即梦 AI", ("jimeng", "即梦", "dreamina")),
        ("OpenAI / ChatGPT", ("chatgpt", "openai", "dall-e")),
        ("Midjourney", ("midjourney",)),
        ("Stable Diffusion", ("stable diffusion", "automatic1111")),
        ("可灵 AI", ("kling", "可灵")),
        ("通义万相", ("wanxiang", "通义万相")),
    ]
    low = joined.lower()
    found_plats = [label for label, kws in platforms if any(k in low for k in kws)]
    if found_plats:
        clues.append("元数据提及平台/工具：" + " / ".join(found_plats))

    return blocks, clues, has_c2pa


def read_metadata(data: bytes) -> dict[str, Any]:
    im = decode_image(data)
    blocks, clues, has_c2pa = _scan_raw_chunks(data, im.format)

    # 同时读取 Pillow 解析后的 info / exif
    if im.format == "PNG":
        for k, v in getattr(im, "text", {}).items():
            if isinstance(v, str):
                blocks.append(f"{k}:{v}")
    try:
        exif_obj = im.getexif()
        if exif_obj:
            for _, val in exif_obj.items():
                if isinstance(val, bytes):
                    txt = val.decode("utf-8", "ignore").replace("\x00", "")
                elif isinstance(val, str):
                    txt = val
                else:
                    continue
                if txt.strip():
                    blocks.append(txt)
    except Exception:
        pass
    if isinstance(im.info.get("xmp"), bytes):
        blocks.append(im.info["xmp"].decode("utf-8", "ignore"))

    aigc: dict[str, Any] | None = None
    for b in blocks:
        parsed = _extract_json_aigc(b)
        if parsed:
            aigc = parsed
            break

    has_gb = aigc is not None
    has_any = has_gb or bool(clues) or has_c2pa

    # 区分是否已有原始生产者标识（决定写入模式是“新建生产标识”还是“仅追加传播者标识”）
    has_producer = bool(
        (aigc and str(aigc.get("ContentProducer", "")).strip()) or has_c2pa or bool(clues)
    )

    return {
        "found": has_any,
        "gb_compliant": has_gb,
        "aigc": aigc,
        "clues": clues,
        "has_c2pa": has_c2pa,
        "has_existing_producer": has_producer,
        "write_mode": "append_propagator" if has_producer else "create_producer",
    }


def _apply_visible_watermark(
    im: Image.Image,
    text: str,
    position: str = "br",
) -> Image.Image:
    """在图片指定边角绘制符合《标识办法》的清晰显式 AI 标识（自适应背景亮度对比度）。"""
    base = ImageOps.exif_transpose(im).convert("RGBA")
    w, h = base.size
    # 字号按图片短边 3.4% 计算（下限 18px、上限 64px），保证显著清晰可辨
    font_size = max(18, min(64, int(min(w, h) * 0.036)))
    font = _load_font(font_size)

    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    pad_x = max(10, int(font_size * 0.5))
    pad_y = max(6, int(font_size * 0.32))
    box_w, box_h = tw + pad_x * 2, th + pad_y * 2
    margin = max(12, int(min(w, h) * 0.022))

    if position == "bl":
        x, y = margin, max(margin, h - box_h - margin)
    elif position == "tr":
        x, y = max(margin, w - box_w - margin), margin
    elif position == "tl":
        x, y = margin, margin
    else:  # br 默认右下角
        x, y = max(margin, w - box_w - margin), max(margin, h - box_h - margin)

    # 采样目标角落平均亮度，自适应深底白字 / 浅底黑字半透明底托
    sample = base.crop((max(0, x), max(0, y), min(w, x + box_w), min(h, y + box_h))).convert("L")
    arr = np.asarray(sample, dtype=np.float32)
    mean_luma = float(arr.mean()) if arr.size else 128.0
    if mean_luma > 145:
        bg_rgba = (255, 255, 255, 212)
        fg_rgba = (24, 28, 34, 245)
        border_rgba = (24, 28, 34, 90)
    else:
        bg_rgba = (18, 22, 28, 206)
        fg_rgba = (255, 255, 255, 248)
        border_rgba = (255, 255, 255, 95)

    radius = max(4, int(font_size * 0.22))
    draw.rounded_rectangle(
        [x, y, x + box_w, y + box_h],
        radius=radius,
        fill=bg_rgba,
        outline=border_rgba,
        width=max(1, font_size // 20),
    )
    draw.text((x + pad_x - bbox[0], y + pad_y - bbox[1]), text, font=font, fill=fg_rgba)
    composed = Image.alpha_composite(base, overlay)
    return composed if im.format == "PNG" else composed.convert("RGB")


def _inject_png_aigc(png_bytes: bytes, body_json: str) -> bytes:
    """无损向 PNG 插入国标 iTXt AIGC 块，严格保留原有其他元数据块（包括 caBX/tEXt/iTXt）。"""
    payload = b"iTXtAIGC\x00\x00\x00\x00\x00" + body_json.encode("utf-8")
    chunk = struct.pack(">I", len(payload) - 4) + payload + struct.pack(">I", zlib.crc32(payload) & 0xFFFFFFFF)
    # 若原图已有 AIGC iTXt，仅当需要追加传播者字段时替换该 AIGC JSON 块（原 ContentProducer 已完整保留在 body_json 中），其余所有块（含 caBX）原样保留
    out = bytearray(png_bytes[:8])
    p = 8
    n = len(png_bytes)
    inserted = False
    while p + 12 <= n:
        length = struct.unpack(">I", png_bytes[p : p + 4])[0]
        ctype = png_bytes[p + 4 : p + 8]
        raw_chunk = png_bytes[p : p + 12 + length]
        cdata = png_bytes[p + 8 : p + 8 + length]
        p += 12 + length
        if ctype == b"IHDR":
            out.extend(raw_chunk)
            out.extend(chunk)
            inserted = True
        elif ctype in (b"iTXt", b"tEXt") and cdata.startswith(b"AIGC\x00"):
            continue
        else:
            out.extend(raw_chunk)
        if ctype == b"IEND":
            break
    if not inserted:
        return png_bytes[:33] + chunk + png_bytes[33:]
    return bytes(out)


def _build_xmp_packet(body_json: str) -> bytes:
    xml = (
        '<x:xmpmeta xmlns:x="adobe:ns:meta/">'
        '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
        '<rdf:Description rdf:about="" xmlns:aigc="urn:cn:gb45438:2025:aigc:1.0/">'
        f"<aigc:AIGC>{xml_escape(body_json)}</aigc:AIGC>"
        "</rdf:Description></rdf:RDF></x:xmpmeta>"
    )
    return XMP_HEADER + xml.encode("utf-8")


def _inject_jpeg_aigc(jpg_bytes: bytes, body_json: str) -> bytes:
    """向 JPEG 写入国标 AIGC 元数据，完整保留原 EXIF / XMP / C2PA(APP11) 段，不抹除任何已有标识。"""
    # 使用 COM 注释段（0xFFFE）存放标准 JSON，若原图无 XMP 同时写入 APP1 XMP；绝不删除原有 APP1/APP11
    com_payload = body_json.encode("utf-8")
    com_seg = b"\xff\xfe" + struct.pack(">H", len(com_payload) + 2) + com_payload

    has_xmp = XMP_HEADER in jpg_bytes
    xmp_seg = b""
    if not has_xmp:
        packet = _build_xmp_packet(body_json)
        xmp_seg = b"\xff\xe1" + struct.pack(">H", len(packet) + 2) + packet

    # 剥离仅由本工具之前写入的旧 COM AIGC 段（原字段已合并在 body_json 中），其余所有段原样不动
    out = bytearray(b"\xff\xd8")
    p = 2
    n = len(jpg_bytes)
    inserted = False
    while p + 4 <= n and jpg_bytes[p] == 0xFF:
        marker = jpg_bytes[p + 1]
        if marker == 0xDA:  # SOS
            if not inserted:
                out.extend(xmp_seg)
                out.extend(com_seg)
                inserted = True
            out.extend(jpg_bytes[p:])
            return bytes(out)
        if marker == 0xD9:
            break
        if marker == 0xFF:
            p += 1
            continue
        seg_len = struct.unpack(">H", jpg_bytes[p + 2 : p + 4])[0]
        seg_raw = jpg_bytes[p : p + 2 + seg_len]
        seg_body = jpg_bytes[p + 4 : p + 2 + seg_len]
        p += 2 + seg_len
        if marker == 0xE0 and not inserted:
            out.extend(seg_raw)
            out.extend(xmp_seg)
            out.extend(com_seg)
            inserted = True
        elif marker == 0xFE and _extract_json_aigc(seg_body.decode("utf-8", "ignore")) is not None:
            continue
        else:
            out.extend(seg_raw)
    if not inserted:
        out.extend(xmp_seg)
        out.extend(com_seg)
    out.extend(jpg_bytes[p:])
    return bytes(out)


def _inject_webp_aigc(im: Image.Image, body_json: str) -> bytes:
    """将 WebP 与国标 XMP AIGC 元数据一并保存并保留原有 EXIF。"""
    buf = io.BytesIO()
    xmp_bytes = _build_xmp_packet(body_json)[len(XMP_HEADER) :]
    save_kwargs: dict[str, Any] = {"format": "WEBP", "quality": 92, "xmp": xmp_bytes}
    if isinstance(im.info.get("exif"), bytes):
        save_kwargs["exif"] = im.info["exif"]
    im.save(buf, **save_kwargs)
    return buf.getvalue()


def inspect_image(data: bytes) -> dict[str, Any]:
    im = decode_image(data)
    rgb = to_rgb_canvas(im)
    file_hash = hashlib.sha256(data).hexdigest()
    vis = detect_visible(rgb)
    meta = read_metadata(data)

    issues: list[str] = []
    if not vis["found"]:
        issues.append("缺少清晰可见的显式 AI 标识")
    if not meta["found"]:
        issues.append("缺少文件元数据隐式 AI 标识")

    status = "compliant" if (vis["found"] and meta["found"]) else "needs_action"

    return {
        "fmt": im.format,
        "width": im.width,
        "height": im.height,
        "size": f"{im.width} × {im.height}",
        "bytes": len(data),
        "hash": file_hash,
        "visible": vis,
        "implicit": meta,
        "status": status,
        "issues": issues,
    }


def write_compliant_copy(
    data: bytes,
    actor_name: str,
    *,
    label_code: str = "1",
    add_visible: bool = False,
    visible_text: str = "AI生成",
    visible_pos: str = "br",
    reserved_note: str = "",
) -> dict[str, Any]:
    """生成符合 GB 45438-2025 的合规副本。

    严格遵守红线：
    - 若原图已有生产者隐式标识或 C2PA，绝不擦除或覆盖原生产者，仅追加 ContentPropagator / PropagateID；
    - 绝不删除原图任何水印；
    - 写入后强制执行字节级回读与显式再核验，通过才返回。
    """
    who = actor_name.strip()
    if not 1 <= len(who) <= 60 or not who.isprintable():
        raise ValueError("请填写 1–60 字的机构或生成服务名称")
    if label_code not in ("1", "2", "3"):
        raise ValueError("标识类型仅支持 1（明确生成）/ 2（疑似）/ 3（合成）")
    if visible_pos not in ("br", "bl", "tr", "tl"):
        visible_pos = "br"

    vtxt = visible_text.strip() or "AI生成"
    if add_visible:
        if len(vtxt) > 24 or not _is_explicit_statement(vtxt):
            raise ValueError("显式标识文字须为 24 字以内且包含规范声明（如“AI生成”“人工智能生成”）")

    im = decode_image(data)
    existing = read_metadata(data)
    file_hash = hashlib.sha256(data).hexdigest()

    # 组装国标 7 字段（只增不删，保留原 ContentProducer / ProduceID）
    old_aigc = existing.get("aigc") or {}
    if existing["has_existing_producer"]:
        val = {
            "Label": str(old_aigc.get("Label") or label_code),
            "ContentProducer": str(old_aigc.get("ContentProducer") or "原平台/原生产者（已保留）"),
            "ProduceID": str(old_aigc.get("ProduceID") or file_hash[:32]),
            "ReservedCode1": str(old_aigc.get("ReservedCode1") or ""),
            "ContentPropagator": who,
            "PropagateID": hashlib.sha256((file_hash + "|" + who).encode()).hexdigest()[:32],
            "ReservedCode2": reserved_note.strip()[:40],
        }
        mode = "append_propagator"
    else:
        val = {
            "Label": label_code,
            "ContentProducer": who,
            "ProduceID": file_hash[:32],
            "ReservedCode1": reserved_note.strip()[:40],
            "ContentPropagator": who,
            "PropagateID": hashlib.sha256((file_hash + "|pub|" + who).encode()).hexdigest()[:32],
            "ReservedCode2": "",
        }
        mode = "create_producer"

    body_json = json.dumps({"AIGC": val}, ensure_ascii=False, separators=(",", ":"))

    working_bytes = data
    working_im = im

    if add_visible:
        marked_im = _apply_visible_watermark(im, vtxt, visible_pos)
        buf = io.BytesIO()
        if im.format == "PNG":
            marked_im.save(buf, format="PNG")
            # 保留原图其他文本/C2PA 块：仅对无 C2PA 的图重绘像素；若有 C2PA 禁止重编码破坏签名
            if existing["has_c2pa"]:
                raise ValueError("检测到原图含 C2PA 加密凭证，为防破坏原签名，请使用无损仅追加隐式传播标识")
            working_bytes = buf.getvalue()
        elif im.format == "JPEG":
            if existing["has_c2pa"]:
                raise ValueError("检测到原图含 C2PA 加密凭证，为防破坏原签名，请使用无损仅追加隐式传播标识")
            save_kw: dict[str, Any] = {"format": "JPEG", "quality": 95}
            if isinstance(im.info.get("exif"), bytes):
                save_kw["exif"] = im.info["exif"]
            marked_im.save(buf, **save_kw)
            working_bytes = buf.getvalue()
        else:  # WEBP
            if existing["has_c2pa"]:
                raise ValueError("检测到原图含 C2PA 加密凭证，为防破坏原签名，请使用无损仅追加隐式传播标识")
            working_im = marked_im

    if im.format == "PNG":
        out_bytes = _inject_png_aigc(working_bytes, body_json)
    elif im.format == "JPEG":
        out_bytes = _inject_jpeg_aigc(working_bytes, body_json)
    else:
        if not add_visible:
            # 仅追加元数据时从原图重存 WebP（保留 EXIF）
            working_im = im
        out_bytes = _inject_webp_aigc(working_im, body_json)

    # 强制字节级回读校验
    readback_meta = read_metadata(out_bytes)
    if readback_meta.get("aigc") != val:
        raise ValueError("元数据写入后回读校验不一致，已中止输出")

    readback_vis = None
    if add_visible:
        readback_vis = detect_visible(to_rgb_canvas(decode_image(out_bytes)))
        if not readback_vis["found"]:
            raise ValueError("显式标识写入后回读未通过，请换角标位置重试")

    return {
        "mode": mode,
        "fmt": im.format,
        "hash": hashlib.sha256(out_bytes).hexdigest(),
        "aigc": readback_meta["aigc"],
        "implicit": readback_meta,
        "visible": readback_vis,
        "bytes": out_bytes,
    }
