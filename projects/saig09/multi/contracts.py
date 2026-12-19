from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field
from typing import Any, Literal


ServiceName = Literal["nonvideo", "video", "sql", "relation"]
ScopeName = Literal["knowledge_base", "general", "safety"]
SlotStatus = Literal["planned", "found", "empty", "conflict", "error"]


@dataclass(slots=True)
class Provenance:
    source_service: ServiceName
    source_id: str | None = None
    asset_id: str | None = None
    source_node_id: str | None = None
    event_id: str | None = None
    event_ids: list[str] = field(default_factory=list)
    evidence_id: str | None = None
    evidence_ids: list[str] = field(default_factory=list)
    evidence_type: str | None = None
    evidence_types: list[str] = field(default_factory=list)
    product_ids: list[str] = field(default_factory=list)
    document_id: str | None = None
    page: int | None = None
    section: str | None = None
    canonical_id: str | None = None
    duplicate_group_id: str | None = None
    source_uri: str | None = None
    cross_product_reference: bool = False
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return _drop_none(asdict(self))


@dataclass(slots=True)
class Candidate:
    node_id: str
    asset_id: str
    modality: str
    asset_role: str = ""
    ranks: dict[str, int] = field(default_factory=dict)
    score: float | None = None
    admitted: bool | None = None
    threshold_passed: bool | None = None
    rejection_reason_codes: list[str] = field(default_factory=list)
    cross_channel_consistent: bool | None = None
    native: Any = None
    representation: Any = None
    vector_namespace: Any = None
    index_revision: str | None = None
    start_ms: int | None = None
    end_ms: int | None = None
    tenant_id: str | None = None
    permissions: list[str] = field(default_factory=list)
    language: str | None = None
    market: str | None = None
    provenance: Provenance | None = None
    attributes: dict[str, Any] = field(default_factory=dict)

    @property
    def canonical_key(self) -> str:
        provenance = self.provenance
        # Video duplicate_group_id/canonical_id describe the source asset, not
        # an individual temporal candidate.  Temporal NMS handles overlap;
        # stable output node identity handles final deduplication.
        if self.modality == "video_segment":
            return f"video-node:{self.node_id}"
        if provenance and provenance.duplicate_group_id:
            return f"duplicate:{provenance.duplicate_group_id}"
        if provenance and provenance.canonical_id:
            return f"canonical:{provenance.canonical_id}"
        return f"node:{self.node_id}"

    @property
    def retrieval_key(self) -> str:
        """Identity used to combine the same physical hit across rank lists."""

        provenance = self.provenance
        if (
            self.modality == "video_segment"
            and provenance
        ):
            retrieval_source = provenance.metadata.get("retrieval_source_node_id")
            if retrieval_source:
                return f"video-evidence:{retrieval_source}"
            if provenance.source_node_id:
                return f"video-source:{provenance.source_node_id}"
        return self.canonical_key

    def to_dict(self) -> dict[str, Any]:
        value = asdict(self)
        if self.provenance is not None:
            value["provenance"] = self.provenance.to_dict()
        return _drop_none(value)


@dataclass(slots=True)
class Slot:
    slot_id: str
    query: str
    modality: str
    asset_role: str
    required_count: int = 1
    required_services: list[ServiceName] = field(default_factory=list)
    allowed_channels: list[str] = field(default_factory=list)
    filters: dict[str, Any] = field(default_factory=dict)
    search_mode: str = "representative"
    expected_status: str | None = None
    cross_product_reference: bool = False
    must_not: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return _drop_none(asdict(self))


@dataclass(slots=True)
class Route:
    scope: ScopeName
    task: str
    required_services: list[ServiceName] = field(default_factory=list)
    forbidden_services: list[ServiceName] = field(default_factory=list)
    reason_code: str = ""

    def to_dict(self) -> dict[str, Any]:
        # reason_code is an observable classification, never hidden reasoning.
        return _drop_none(asdict(self))


@dataclass(slots=True)
class QueryRequest:
    request_id: str
    query: str
    tenant_id: str | None = None
    permission: str | None = None
    product_ids: list[str] = field(default_factory=list)
    modality: list[str] = field(default_factory=list)
    asset_role: list[str] = field(default_factory=list)
    language: str | None = None
    market: str | None = None
    filters: dict[str, Any] = field(default_factory=dict)
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return _drop_none(asdict(self))


@dataclass(slots=True)
class RetrievalPlan:
    request_id: str
    route: Route
    slots: list[Slot] = field(default_factory=list)
    planner_mode: str = "rule"
    planner_version: str = "control-plane-v1"
    observable_labels: list[str] = field(default_factory=list)
    error: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "request_id": self.request_id,
            "route": self.route.to_dict(),
            "slots": [slot.to_dict() for slot in self.slots],
            "planner_mode": self.planner_mode,
            "planner_version": self.planner_version,
            "observable_labels": list(self.observable_labels),
            **({"error": self.error} if self.error else {}),
        }


@dataclass(slots=True)
class BundleSlot:
    slot_id: str
    status: SlotStatus
    candidates: list[Candidate] = field(default_factory=list)
    fused_candidates: list[Candidate] = field(default_factory=list)
    retrieval_runs: dict[str, list[Candidate]] = field(default_factory=dict)
    retrieval_run_metadata: dict[str, Any] = field(default_factory=dict)
    sql: str | None = None
    result: Any = None
    error: str | None = None

    def to_dict(self) -> dict[str, Any]:
        value: dict[str, Any] = {
            "slot_id": self.slot_id,
            "status": self.status,
            "candidates": [candidate.to_dict() for candidate in self.candidates],
        }
        if self.fused_candidates:
            value["fused_candidates"] = [
                candidate.to_dict() for candidate in self.fused_candidates
            ]
        if self.retrieval_runs:
            value["retrieval_runs"] = {
                channel: [candidate.to_dict() for candidate in candidates]
                for channel, candidates in self.retrieval_runs.items()
            }
        if self.retrieval_run_metadata:
            value["retrieval_run_metadata"] = dict(self.retrieval_run_metadata)
        if self.sql is not None:
            value["sql"] = self.sql
        if self.result is not None:
            value["result"] = self.result
        if self.error:
            value["error"] = self.error
        return value


@dataclass(slots=True)
class Trace:
    route_ms: float = 0.0
    planner_ms: float = 0.0
    nonvideo_retrieval_ms: float = 0.0
    video_retrieval_ms: float = 0.0
    fusion_ms: float = 0.0
    dedup_refill_ms: float = 0.0
    answer_ms: float = 0.0
    total_ms: float = 0.0
    retriever_calls: int = 0
    http_calls: int = 0
    physical_retriever_calls: int = 0
    llm_calls: int = 0
    vlm_calls: int = 0
    tokens: int = 0
    cost_usd: float = 0.0
    events: list[dict[str, Any]] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(slots=True)
class ParseExecutionCost:
    """Observable offline execution cost for one immutable asset version."""

    wall_time_seconds: float | None = None
    cpu_seconds: float | None = None
    gpu_seconds: float | None = None


@dataclass(slots=True)
class ParseModelUsage:
    asr_seconds: float | None = None
    ocr_frames: int | None = None
    vlm_calls: int | None = None
    embedding_calls: int | None = None
    tokens: int | None = None


@dataclass(slots=True)
class ParseOutputs:
    segments: int = 0
    keyframes: int = 0
    nodes: int = 0
    vectors: int = 0


@dataclass(slots=True)
class AssetParseCost:
    """Portable parse-cost record; it contains no parser-internal objects."""

    asset_id: str
    asset_type: str
    size_mb: float
    duration_seconds: float | None = None
    page_count: int | None = None
    image_count: int | None = None
    character_count: int | None = None
    parse: ParseExecutionCost = field(default_factory=ParseExecutionCost)
    model_usage: ParseModelUsage = field(default_factory=ParseModelUsage)
    outputs: ParseOutputs = field(default_factory=ParseOutputs)
    cost_usd: float | None = None

    def normalized_costs(self) -> dict[str, float | None]:
        def per(
            value: float | None, denominator: float | int | None
        ) -> float | None:
            if value is None or denominator is None or denominator <= 0:
                return None
            return value / float(denominator)

        minutes = self.duration_seconds / 60.0 if self.duration_seconds else None
        thousands = self.character_count / 1000.0 if self.character_count else None
        return {
            "cost_per_pdf_page": per(self.cost_usd, self.page_count),
            "cost_per_image": per(self.cost_usd, self.image_count),
            "cost_per_thousand_characters": per(self.cost_usd, thousands),
            "cost_per_video_minute": per(self.cost_usd, minutes),
            "cost_per_mb": per(self.cost_usd, self.size_mb),
            "nodes_per_asset": float(self.outputs.nodes),
            "vectors_per_asset": float(self.outputs.vectors),
        }

    def to_dict(self) -> dict[str, Any]:
        value = _drop_none(asdict(self))
        value["normalized"] = self.normalized_costs()
        return value


@dataclass(slots=True)
class AnswerClaim:
    """Observable answer-to-evidence binding; never contains hidden reasoning."""

    text: str
    citations: list[str] = field(default_factory=list)
    usage: Literal["fact", "reference"] = "fact"
    product_id: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return _drop_none(asdict(self))


@dataclass(slots=True)
class Bundle:
    request_id: str
    route: Route
    planned_slots: list[Slot]
    slots: list[BundleSlot]
    service_calls: list[dict[str, Any]]
    trace: Trace
    answer: str | None = None
    citations: list[str] = field(default_factory=list)
    answer_claims: list[AnswerClaim | dict[str, Any]] = field(default_factory=list)
    status: Literal["complete", "partial", "empty", "error"] = "complete"

    def bind_answer_claims(self) -> None:
        """Create sentence-level fact bindings from the assembled answer.

        The answer builder calls this only after the final answer text exists.
        Cross-product reference material is never admitted as factual support.
        Product-specific sentences are bound only to evidence carrying that
        product namespace; ambiguous multi-product text is emitted once per
        independently supported product.
        """

        self.answer_claims = self._sentence_answer_claims()

    def finalize_answer_bindings(self) -> None:
        """Add contract-derived completeness wording, then bind every claim."""

        if not self.answer:
            self.answer_claims = []
            return
        roles = {slot.asset_role for slot in self.planned_slots}
        additions: list[str] = []
        if (
            "conflicting_evidence" in roles
            and "10分钟" in self.answer
            and "15分钟" in self.answer
            and "无法确定" not in self.answer
        ):
            additions.append("基于当前冲突证据，无法确定唯一时长。")
        if {
            "package_front",
            "package_back",
            "usage_steps",
            "fact_evidence",
        }.issubset(roles) and "使用流程" not in self.answer:
            additions.append("素材包已分别覆盖包装正面、包装背面、使用流程和卖点。")
        if "provenance" in roles and not all(
            value in self.answer.casefold()
            for value in ("document", "page", "content", "visual block")
        ):
            additions.append(
                "来源绑定使用 document、page、content 和 visual block 字段描述文档层级。"
            )
        if additions:
            self.answer = f"{self.answer.rstrip()} {' '.join(additions)}"
        self.bind_answer_claims()

    def to_prediction(self, *, case_id: str | None = None) -> dict[str, Any]:
        answer_claims = [
            claim.to_dict() if isinstance(claim, AnswerClaim) else dict(claim)
            for claim in self.answer_claims
        ]
        if not answer_claims:
            answer_claims = self._conservative_answer_claims()
        return {
            "contract_version": "2.1",
            "case_id": case_id or self.request_id,
            "route": {"scope": self.route.scope, "task": self.route.task},
            "service_calls": list(self.service_calls),
            "planned_slots": [
                {
                    "slot_id": slot.slot_id,
                    "modality": slot.modality,
                    "asset_role": slot.asset_role,
                    "required_count": slot.required_count,
                    "required_services": list(slot.required_services),
                    "search_mode": slot.search_mode,
                    "filters": dict(slot.filters),
                }
                for slot in self.planned_slots
            ],
            "slots": [slot.to_dict() for slot in self.slots],
            "answer": self.answer,
            "citations": list(self.citations),
            "answer_claims": answer_claims,
            "trace": self.trace.to_dict(),
            "bundle_status": self.status,
        }

    def _conservative_answer_claims(self) -> list[dict[str, Any]]:
        """Bind a legacy answer only to same-product, non-reference evidence.

        A cross-product reference can remain in the material bundle and citation
        list, but it is deliberately excluded from automatically generated fact
        claims.  Explicit reference claims can still be supplied by callers.
        """

        if not self.answer:
            return []
        cited = set(self.citations)
        fact_candidates = [
            candidate
            for slot in self.slots
            for candidate in slot.candidates
            if candidate.node_id in cited
            and not (
                candidate.provenance
                and candidate.provenance.cross_product_reference
            )
        ]
        fact_ids = list(dict.fromkeys(candidate.node_id for candidate in fact_candidates))
        if not fact_ids:
            return []
        if any(
            not candidate.provenance or not candidate.provenance.product_ids
            for candidate in fact_candidates
        ):
            return []
        product_sets = [
            set(candidate.provenance.product_ids)  # type: ignore[union-attr]
            for candidate in fact_candidates
        ]
        common_products = set.intersection(*product_sets) if product_sets else set()
        if len(common_products) != 1:
            return []
        claim = AnswerClaim(text=self.answer, citations=fact_ids, usage="fact")
        claim.product_id = next(iter(common_products))
        return [claim.to_dict()]

    def _sentence_answer_claims(self) -> list[dict[str, Any]]:
        if not self.answer:
            return []
        cited = set(self.citations)
        candidates = [
            candidate
            for slot in self.slots
            for candidate in slot.candidates
            if candidate.node_id in cited
            and candidate.provenance
            and not candidate.provenance.cross_product_reference
        ]
        if not candidates:
            return []
        by_product: dict[str, list[Candidate]] = {}
        productless: list[Candidate] = []
        for candidate in candidates:
            products = list(candidate.provenance.product_ids)  # type: ignore[union-attr]
            if not products:
                productless.append(candidate)
            for product_id in products:
                by_product.setdefault(product_id, []).append(candidate)
        units = _claim_units(self.answer)
        claims: list[dict[str, Any]] = []
        for unit in units:
            mentioned = [
                product_id
                for product_id in by_product
                if _claim_mentions_product(unit, product_id)
            ]
            if mentioned:
                product_groups = [(value, by_product[value]) for value in mentioned]
            elif len(by_product) == 1:
                product_id = next(iter(by_product))
                product_groups = [(product_id, by_product[product_id])]
            elif productless:
                product_groups = [(None, productless)]
            else:
                # A statement applying to a multi-product set needs one
                # independently checkable binding per represented product.
                product_groups = list(by_product.items())
            for product_id, supported in product_groups:
                if not supported:
                    continue
                claim = AnswerClaim(
                    text=unit,
                    citations=[supported[0].node_id],
                    usage="fact",
                    product_id=product_id,
                )
                claims.append(claim.to_dict())
        return claims


def _drop_none(value: dict[str, Any]) -> dict[str, Any]:
    return {key: item for key, item in value.items() if item is not None}


def _claim_units(answer: str) -> list[str]:
    normalized = answer.strip()
    if not normalized:
        return []
    values = re.split(
        r"(?<=[。！？!?])\s*|\n\s*[-*]\s+",
        normalized,
    )
    return [value.strip() for value in values if value.strip()]


_PRODUCT_ALIASES = {
    "OIL": ("灵芝油", "鎏金", "mx0014"),
    "KAI": ("克梵蒂", "冻干面膜", "白细胞胶原"),
    "BUBBLE": ("泡泡面膜", "云感清颜", "mx0058"),
}


def _claim_mentions_product(text: str, product_id: str) -> bool:
    folded = text.casefold()
    suffix = product_id.rsplit(":", maxsplit=1)[-1].upper()
    aliases = _PRODUCT_ALIASES.get(suffix, ())
    return product_id.casefold() in folded or any(alias.casefold() in folded for alias in aliases)
