"""Reranking behind one protocol: bge-reranker-v2-m3 for real, the identity for tests, and a
light multilingual cross-encoder for the pipeline comparison.

Both real models are cross-encoders: each (query, text) pair is a full forward pass, so the
cost is the pool size times the model's size. On two vCPUs, 30 pairs of about 80 tokens took
14.4 s with bge-reranker-v2-m3 (568M parameters) and 1.2 s with mMiniLMv2 (118M); see
`docs/latency.md`.
"""

from collections.abc import Sequence
from typing import Any, Protocol

from brain.ingest.embedding import fit_threads_to_cpu_quota


class Reranker(Protocol):
    name: str

    def scores(self, query: str, texts: Sequence[str]) -> list[float]:
        """One relevance score per text, higher is better."""
        ...


class IdentityReranker:
    """Keeps the fused order: score falls with position."""

    name = "identity"

    def scores(self, query: str, texts: Sequence[str]) -> list[float]:
        return [float(len(texts) - n) for n in range(len(texts))]


class BgeReranker:
    """BAAI/bge-reranker-v2-m3 cross-encoder, in-process. Weights (~2.2 GB) download on first
    use."""

    model_id = "BAAI/bge-reranker-v2-m3"
    # Pinned Hugging Face commit, recorded in the index's name (see BgeM3Embedder).
    revision = "953dc6f6f85a1b2dbfca4c34a2796e7dde08d41e"
    name = f"bge-reranker-v2-m3@{revision[:12]}"
    max_length = 1024

    def __init__(self) -> None:
        self._model: Any = None

    def scores(self, query: str, texts: Sequence[str]) -> list[float]:
        if not texts:
            return []
        if self._model is None:
            fit_threads_to_cpu_quota()
            from sentence_transformers import CrossEncoder

            self._model = CrossEncoder(
                self.model_id, revision=self.revision, max_length=self.max_length
            )
        raw = self._model.predict([(query, text) for text in texts], batch_size=16)
        return [float(score) for score in raw]


class LightReranker(BgeReranker):
    """cross-encoder/mmarco-mMiniLMv2-L12-H384-v1 (118M parameters, Apache-2.0, trained on
    multilingual MS MARCO, Spanish included), in-process like the others: a fast first stage
    or a cheap alternative, compared on the golden set by `brain eval --suite pipelines`."""

    model_id = "cross-encoder/mmarco-mMiniLMv2-L12-H384-v1"
    revision = "1427fd652930e4ba29e8149678df786c240d8825"
    name = f"mmarco-mMiniLMv2-L12@{revision[:12]}"
    # Its position embeddings stop at 512 tokens.
    max_length = 512


def reranker_named(name: str) -> Reranker:
    if name == IdentityReranker.name:
        return IdentityReranker()
    if name == BgeReranker.name:
        return BgeReranker()
    raise ValueError(f"unknown reranker {name!r}")


def light_reranker_for(index_reranker: str) -> Reranker:
    """The light reranker to compare against an index's: the real one beside the real model,
    the identity beside the test double (so tests and CI download nothing)."""
    return IdentityReranker() if index_reranker == IdentityReranker.name else LightReranker()
