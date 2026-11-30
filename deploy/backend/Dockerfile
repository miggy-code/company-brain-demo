# The persona demo's backend (unit 06): `brain web` with the BGE weights baked in, so a cold
# start downloads nothing. Build from the repository root:
#   docker build -f deploy/backend/Dockerfile -t brain-web .
FROM ghcr.io/astral-sh/uv:0.9.27 AS uv

FROM python:3.12.12-slim-bookworm
COPY --from=uv /uv /bin/uv

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    HF_HOME=/opt/hf \
    HF_HUB_DISABLE_TELEMETRY=1 \
    PATH=/app/.venv/bin:$PATH \
    PYTHONUNBUFFERED=1

WORKDIR /app
# Dependencies first (Linux gets CPU-only torch from the lock), then the project.
COPY pyproject.toml uv.lock README.md ./
RUN uv sync --locked --no-dev --no-install-project
COPY src ./src
COPY businesses ./businesses
RUN uv sync --locked --no-dev

# Load the pinned models once, so their weights land in the image's HF cache; at run time
# the hub is offline and a missing file fails loudly instead of downloading. Then drop what
# only the online load fetched (prune_hf_cache.py: 2.27 GB of BGE-M3 weights from another
# commit) and load every model again offline, to prove nothing needed it.
COPY deploy/backend/prune_hf_cache.py /tmp/prune_hf_cache.py
ARG WARM="from brain.ingest.embedding import BgeM3Embedder; from brain.search.rerank import BgeReranker, LightReranker; BgeM3Embedder().embed_query('warm'); BgeReranker().scores('warm', ['warm']); LightReranker().scores('warm', ['warm'])"
RUN python -c "$WARM" \
    && python /tmp/prune_hf_cache.py /opt/hf/hub \
    && HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 python -c "$WARM" \
    && rm /tmp/prune_hf_cache.py
ENV HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1

COPY deploy/backend/entrypoint.sh /entrypoint.sh
RUN useradd --uid 1000 --create-home brain && mkdir /data && chown brain /data \
    && chmod 0555 /entrypoint.sh
USER brain
EXPOSE 8080
ENTRYPOINT ["/entrypoint.sh"]
