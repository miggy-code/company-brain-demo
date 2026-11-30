"""The persona demo's display data (`businesses/<id>/demo.yaml`): persona blurbs, the personas
shown first, and suggested questions, each in Spanish and English. Who the personas are
(name, title, role) comes from the persons table, never from here."""

from pathlib import Path
from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

from brain.search.query import Ranking
from brain.tenancy.config import ConfigError, Slug, read_yaml, validate

MAX_PERSONAS = 4
# Pipelines one request may compare, and persona answers one request may hold in all.
MAX_PIPELINES = 3
MAX_ANSWERS = 6


class _Strict(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")


class Copy(_Strict):
    es: str = Field(min_length=1, max_length=300)
    en: str = Field(min_length=1, max_length=300)


class DemoPersona(_Strict):
    id: Slug
    blurb: Copy


class DemoConfig(_Strict):
    personas: Annotated[tuple[DemoPersona, ...], Field(min_length=1)]
    defaults: Annotated[tuple[Slug, ...], Field(min_length=1, max_length=MAX_PERSONAS)]
    questions: Annotated[tuple[Copy, ...], Field(min_length=1, max_length=8)]

    @model_validator(mode="after")
    def _consistent(self) -> Self:
        ids = [p.id for p in self.personas]
        if len(set(ids)) != len(ids):
            raise ValueError("a persona is listed twice")
        if not set(self.defaults) <= set(ids) or len(set(self.defaults)) != len(self.defaults):
            raise ValueError("defaults must be distinct listed personas")
        return self


class PipelineCopy(_Strict):
    id: Ranking
    label: Copy
    about: Copy


# What the page shows for each pipeline it may offer (`search.query.PIPELINES`), fastest first.
PIPELINE_COPY: tuple[PipelineCopy, ...] = (
    PipelineCopy(
        id=Ranking.HYBRID,
        label=Copy(es="Híbrida, sin reranker", en="Hybrid, no reranker"),
        about=Copy(
            es="BM25 y vectores BGE-M3 fusionados (RRF). Sin modelo de reordenamiento.",
            en="BM25 and BGE-M3 vectors fused (RRF). No reranking model.",
        ),
    ),
    PipelineCopy(
        id=Ranking.LIGHT_RERANK,
        label=Copy(es="Reranker ligero", en="Light reranker"),
        about=Copy(
            es="mMiniLMv2 (118M parámetros) reordena los 30 mejores de la fusión.",
            en="mMiniLMv2 (118M parameters) reorders the fused top 30.",
        ),
    ),
    PipelineCopy(
        id=Ranking.RERANK_TOP10,
        label=Copy(es="Reranker grande, top 10", en="Large reranker, top 10"),
        about=Copy(
            es="bge-reranker-v2-m3 (568M) reordena solo los 10 mejores de la fusión.",
            en="bge-reranker-v2-m3 (568M) reorders only the fused top 10.",
        ),
    ),
    PipelineCopy(
        id=Ranking.CASCADE,
        label=Copy(es="Cascada", en="Cascade"),
        about=Copy(
            es="El ligero reordena 30; el grande reordena los 10 mejores del ligero.",
            en="The light model reorders 30; the large one reorders the light model's top 10.",
        ),
    ),
    PipelineCopy(
        id=Ranking.HYBRID_RERANK,
        label=Copy(es="Reranker grande (producción)", en="Large reranker (production)"),
        about=Copy(
            es="bge-reranker-v2-m3 (568M) reordena los 30 mejores de la fusión.",
            en="bge-reranker-v2-m3 (568M) reorders the fused top 30.",
        ),
    ),
)


def load_demo(path: Path, person_ids: set[str]) -> DemoConfig:
    """The demo config, checked against the business's people."""
    demo = validate(DemoConfig, read_yaml(path), path)
    unknown = sorted({p.id for p in demo.personas} - person_ids)
    if unknown:
        raise ConfigError(f"{path}: personas that are not people of the business: {unknown}")
    return demo
