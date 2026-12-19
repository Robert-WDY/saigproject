from typing import Any

def _normalize_attributes(value: dict[str, Any]) -> dict[str, Any]:
    roles = {
        "product_photo",
        "marketing_kv",
        "package_front",
        "package_back",
        "package_side",
        "usage_step",
        "detail_page",
        "report",
        "certificate",
        "screenshot",
        "scene_photo",
        "other",
    }
    role = str(value.get("asset_role") or "other")
    if role not in roles:
        role = "other"
    return {
        "semantic_caption": str(value.get("caption") or "")[:1200],
        "asset_role": role,
        "subjects": _string_list(value.get("subjects"), 20),
        "primary_subject": _optional_text(value.get("primary_subject"), 200),
        "subject_count": _optional_int(value.get("subject_count"), minimum=0, maximum=100),
        "background": _optional_text(value.get("background"), 200),
        "view": _optional_text(value.get("view"), 120),
        "composition": _optional_text(value.get("composition"), 300),
        "contains_text": bool(value.get("contains_text")),
        "document_type": _optional_text(value.get("document_type"), 120),
        "marketing_style": _optional_text(value.get("marketing_style"), 200),
        "is_long_detail_page": bool(value.get("is_long_detail_page")),
        "contains_packaging_box": bool(value.get("contains_packaging_box")),
        "contains_marketing_layout": bool(value.get("contains_marketing_layout")),
        "is_subject_only": bool(value.get("is_subject_only")),
        "cutout_suitability": _choice(
            value.get("cutout_suitability"), {"high", "medium", "low", "unknown"}, "unknown"
        ),
        "search_terms": _string_list(value.get("search_terms"), 30),
        "vision_confidence": max(0.0, min(1.0, float(value.get("confidence") or 0.0))),
        "vision_schema_version": "2.0",
    }


def _semantic_text(attributes: dict[str, Any]) -> str:
    values = [
        attributes.get("semantic_caption"),
        "素材角色：" + str(attributes.get("asset_role") or ""),
        "主体：" + "、".join(attributes.get("subjects") or []),
        "主要主体：" + str(attributes.get("primary_subject") or ""),
        "主体数量：" + str(attributes.get("subject_count") if attributes.get("subject_count") is not None else ""),
        "背景：" + str(attributes.get("background") or ""),
        "视角：" + str(attributes.get("view") or ""),
        "构图：" + str(attributes.get("composition") or ""),
        "风格：" + str(attributes.get("marketing_style") or ""),
        "抠图适用度：" + str(attributes.get("cutout_suitability") or ""),
        "检索词：" + "、".join(attributes.get("search_terms") or []),
    ]
    return "\n".join(item for item in values if item and not item.endswith("："))


def _string_list(value: Any, limit: int) -> list[str]:
    if not isinstance(value, list):
        return []
    return [str(item).strip()[:200] for item in value[:limit] if str(item).strip()]


def _optional_text(value: Any, limit: int) -> str | None:
    text = str(value or "").strip()
    return text[:limit] if text else None


def _optional_int(value: Any, *, minimum: int, maximum: int) -> int | None:
    if value is None or value == "":
        return None
    try:
        return max(minimum, min(maximum, int(value)))
    except (TypeError, ValueError):
        return None


def _choice(value: Any, allowed: set[str], default: str) -> str:
    clean = str(value or "").strip().lower()
    return clean if clean in allowed else default
