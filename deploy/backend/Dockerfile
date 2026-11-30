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

# Load both pinned models once, so their weights land in the image's HF cache; at run time
# the hub is offline and a missing file fails loudly instead of downloading.
RUN python -c "from brain.ingest.embedding import BgeM3Embedder; from brain.search.rerank import BgeReranker; BgeM3Embedder().embed_query('warm'); BgeReranker().scores('warm', ['warm'])"
ENV HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1

COPY deploy/backend/entrypoint.sh /entrypoint.sh
RUN useradd --uid 1000 --create-home brain && mkdir /data && chown brain /data \
    && chmod 0555 /entrypoint.sh
USER brain
EXPOSE 8080
ENTRYPOINT ["/entrypoint.sh"]
