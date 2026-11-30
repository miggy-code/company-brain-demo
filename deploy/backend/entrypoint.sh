#!/bin/sh
# Start `brain web` from the host's settings. Every setting is an environment variable except
# the provider keys, which are a file (BRAIN_KEYS_FILE, a mounted secret): the brain refuses
# to start with a provider key in its environment.
set -eu

: "${BRAIN_ALLOW_ORIGIN:?set BRAIN_ALLOW_ORIGIN to the page origin, e.g. https://<project>.vercel.app}"
: "${BRAIN_DATABASE_URL:?set BRAIN_DATABASE_URL to the Postgres admin URL (direct, not pooled)}"

model="${BRAIN_MODEL:-mock}"
set -- web "${BRAIN_BUSINESS:-casa-prado}" \
    --host 0.0.0.0 --port "${PORT:-8080}" \
    --allow-origin "$BRAIN_ALLOW_ORIGIN" \
    --trusted-proxies "${BRAIN_TRUSTED_PROXIES:-1}" \
    --day-usd "${BRAIN_DAY_USD:-1.00}" \
    --model "$model" \
    --data-dir /data
if [ "$model" = "live" ]; then
    : "${BRAIN_KEYS_FILE:?a live model needs BRAIN_KEYS_FILE, the mounted keys file}"
    set -- "$@" --keys-file "$BRAIN_KEYS_FILE"
fi
exec brain "$@"
