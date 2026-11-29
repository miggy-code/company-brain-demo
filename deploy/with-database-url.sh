#!/bin/sh
# Run a command with BRAIN_DATABASE_URL read from the file named by BRAIN_DATABASE_URL_FILE, so
# the connection string never appears in a command line or a shell history.
set -eu
: "${BRAIN_DATABASE_URL_FILE:?set BRAIN_DATABASE_URL_FILE}"
BRAIN_DATABASE_URL="$(cat "$BRAIN_DATABASE_URL_FILE")"
export BRAIN_DATABASE_URL
unset BRAIN_DATABASE_URL_FILE
exec "$@"
