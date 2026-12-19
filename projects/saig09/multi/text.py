import re, json

from typing import Any

def normalize_text(text: str) -> str:
    text = text.replace("\x00", "")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    return "\n".join(line for line in lines if line).strip()

_CJK_RE = re.compile(r"[\u3400-\u9fff]+")

_WORD_RE = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9_.\-/]{1,}")

def keyword_terms(text: str) -> dict[str, float]:
    """Generate a language-neutral inverted index with Chinese bi/tri-grams."""

    normalized = normalize_text(text).casefold()
    terms: dict[str, float] = {}
    for word in _WORD_RE.findall(normalized):
        terms[word] = max(terms.get(word, 0.0), 2.0 if len(word) > 3 else 1.0)
    for sequence in _CJK_RE.findall(normalized):
        if len(sequence) <= 4:
            terms[sequence] = max(terms.get(sequence, 0.0), 3.0)
        for size, weight in ((2, 1.0), (3, 1.6), (4, 2.2)):
            for index in range(max(0, len(sequence) - size + 1)):
                token = sequence[index : index + size]
                terms[token] = max(terms.get(token, 0.0), weight)
    return terms

def metadata_matches(chunk: dict[str, Any], filters: dict[str, Any] | None) -> bool:
    if not filters:
        return True
    searchable = {
        "asset_id": chunk.get("asset_id"),
        "document_id": chunk.get("document_id"),
        "chunk_type": chunk.get("chunk_type"),
        **(chunk.get("metadata") or {}),
    }
    for key, expected in filters.items():
        actual = _lookup(searchable, key)
        if isinstance(expected, dict):
            if "in" in expected and not any(_equals(actual, item) for item in expected["in"]):
                return False
            if "contains" in expected and str(expected["contains"]).casefold() not in _stringify(actual).casefold():
                return False
            if "gte" in expected and (actual is None or float(actual) < float(expected["gte"])):
                return False
            if "lte" in expected and (actual is None or float(actual) > float(expected["lte"])):
                return False
        elif isinstance(expected, list):
            if not any(_equals(actual, item) for item in expected):
                return False
        elif not _equals(actual, expected):
            return False
    return True

def _lookup(data, dotted_key):
    current = data
    for part in dotted_key.split("."):
        if not isinstance(current, dict):
            return None
        current = current.get(part)
    return current

def _stringify(value):
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False, default=str)
    return "" if value is None else str(value)

def _equals(actual, expected):
    if isinstance(actual, list):
        return any(_equals(item, expected) for item in actual)
    return _stringify(actual).casefold() == _stringify(expected).casefold()
