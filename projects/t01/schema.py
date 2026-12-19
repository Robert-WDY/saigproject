"""平安街区 #10。入口只使用白名单里的来源与点位，标题、说明由本机提供。"""

import base64
import re
import struct
import unicodedata
import zlib
from datetime import datetime, timedelta, timezone

TZ = timezone(timedelta(hours=8))
CAMERAS = {
    "P01": "巴公房子北口",
    "P02": "黎黄陂路口",
    "P03": "街心广场",
    "P04": "沿江步道",
    "P05": "兰陵路口",
    "P06": "老街西入口",
    "P07": "江滩小径",
    "P08": "滨江码头",
}
TOPICS = {
    "01": ("客流密度提示", "请核对人群密度和通行空间，留意入口是否畅通。", "crowd"),
    "02": (
        "车辆穿行提示",
        "请查看两轮车与行人的相对位置，单张图片无法判断速度。",
        "bike",
    ),
    "03": (
        "倒地姿态提示",
        "请人工核对画面及前后情况，单张图片不能判断持续时间或健康状况。",
        "fall",
    ),
    "04": ("肢体互动提示", "请区分表演、打闹等场景，不据此判断行为性质。", "action"),
    "05": (
        "人群围聚提示",
        "请核对围聚范围及现场活动安排，留意正常排队或观看演出。",
        "gather",
    ),
    "06": ("长条物品提示", "请放大核对物品外观，留意道具、雨伞等干扰物。", "prop"),
    "07": (
        "行李外观线索",
        "请核对箱体颜色、形状等物品特征，候选画面不能证明身份。",
        "case",
    ),
    "08": (
        "大件包裹提示",
        "只核对包裹尺寸及通行空间。此项须由值班员限时开启。",
        "parcel",
    ),
    "09": ("图片检索线索", "请对照物品描述复核候选图，并核对时刻和点位。", "umbrella"),
}
STATES = {
    "pending": "待人工复核",
    "confirmed": "已确认",
    "resolved": "已处置",
    "false": "误报",
}
ACTIONS = {
    "create": "接入提示",
    "confirm": "确认提示",
    "reject": "标记误报",
    "resolve": "登记已处置",
    "reopen": "重新复核",
    "note": "补充记录",
}
CHANNELS = {
    "desk": "值守台",
    "patrol": "现场巡查",
    "hotline": "便民热线",
    "sensor": "街区感知",
}
OPERATORS = ("值班员 A", "值班员 B", "值班长")
NEXT = {
    "pending": {"confirm": "confirmed", "reject": "false"},
    "confirmed": {"resolve": "resolved", "reject": "false"},
    "resolved": {"reopen": "pending"},
    "false": {"reopen": "pending"},
}


def now():
    return datetime.now(TZ).replace(tzinfo=None, microsecond=0)


def stamp(when=None):
    return (when or now()).isoformat(timespec="seconds")


class Invalid(ValueError):
    def __init__(self, message, code=400):
        super().__init__(message)
        self.code = code


def entry(data):
    for key, value in data.items():
        if (
            re.search(
                r"(?:url|uri|href|link|path|src|remote|external|snapshot|地址|链接)",
                key,
                re.IGNORECASE,
            )
            or isinstance(value, str)
            and value.lower()
            .strip()
            .startswith(("http:", "https:", "file:", "data:", "//"))
        ):
            raise Invalid("只能使用本机选择的图片，不接收外链或路径")
    source, camera = data.get("source"), data.get("camera")
    if not isinstance(source, str) or source not in TOPICS:
        raise Invalid("请选择 01 至 09 的来源")
    if not isinstance(camera, str) or camera not in CAMERAS:
        raise Invalid("请选择已有点位")
    return source, camera


def picture_bytes(data):
    if "image" not in data:
        return None
    if data.get("approved") is not True or not isinstance(data["image"], str):
        raise Invalid("请先确认演练图片来源")
    try:
        raw = base64.b64decode(data["image"], validate=True)
        if len(raw) > 5 * 1024 * 1024 or not _valid_png(raw):
            raise ValueError
        return raw
    except (ValueError, struct.error, zlib.error):
        raise Invalid("图片格式不符，请从页面重新选择静态图片") from None


def _valid_png(raw):
    """只接收页面重新编码后的 8 位非交错 PNG，拒绝动画、文本和位置元数据。"""
    if not raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return False
    index, height, stride = 8, 0, 0
    chunks = []
    while index + 12 <= len(raw):
        n, name = struct.unpack_from(">I4s", raw, index)
        end = index + 8 + n
        if (
            end + 4 > len(raw)
            or zlib.crc32(raw[index + 4 : end]) != struct.unpack_from(">I", raw, end)[0]
        ):
            return False
        chunk = raw[index + 8 : end]
        index = end + 4
        if not height:
            if name != b"IHDR" or n != 13:
                return False
            w, height, depth, color, packed, filters, interlace = struct.unpack(
                ">IIBBBBB", chunk
            )
            if not (
                1 <= w <= 1920
                and 1 <= height <= 1920
                and depth == 8
                and color in (2, 6)
            ):
                return False
            if packed or filters or interlace:
                return False
            stride = w * (3 if color == 2 else 4) + 1
        elif name == b"IDAT":
            chunks.append(chunk)
        elif name == b"IEND":
            if n != 0 or index != len(raw) or not chunks:
                return False
            decomp = zlib.decompressobj()
            pixels = decomp.decompress(b"".join(chunks), stride * height + 1)
            return (
                len(pixels) == stride * height
                and decomp.eof
                and not decomp.unused_data
                and max(pixels[::stride]) <= 4
            )
        elif (name, n) not in ((b"sRGB", 1), (b"gAMA", 4), (b"cHRM", 32), (b"pHYs", 9)):
            return False
    return False


def review_fields(data):
    eid, rev = data.get("id"), data.get("revision")
    if any(type(n) is not int or not 1 <= n <= 2**53 - 1 for n in (eid, rev)):
        raise Invalid("请刷新提示后再试")
    op, action = data.get("operator"), data.get("action")
    if (
        op not in OPERATORS
        or not isinstance(action, str)
        or action not in ACTIONS
        or action == "create"
    ):
        raise Invalid("请使用指定席位和操作")
    text = clean_text(data.get("note", ""))
    if not text and action != "confirm":
        raise Invalid("请填写操作记录或选择一条常用说明")
    return eid, rev, op, action, text or "已人工核对提示画面"


def clean_text(text):
    if not isinstance(text, str) or len(text) > 160:
        raise Invalid("记录最多 160 字")
    text = " ".join(unicodedata.normalize("NFKC", text).split())
    text = "".join(c for c in text if c.isprintable())
    if re.search(
        r"(?:https?:|data:|file:|www\.|://|人脸|身份比对|姓名|住址|车牌|自动定性|自动处置)",
        text,
        re.IGNORECASE,
    ):
        raise Invalid("请只记录演练操作，不要填写姓名、身份信息、外链或自动结论")
    text = re.sub(r"[\w.+-]+@[\w.-]+", "〔邮箱已隐藏〕", text)
    text = re.sub(r"(?<!\d)(?:\+?\d[ \-]?){7,19}[xX]?(?!\d)", "〔号码已隐藏〕", text)
    return text
