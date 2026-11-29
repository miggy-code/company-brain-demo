#!/bin/sh
# Point the page at the backend and deploy it to production on Vercel.
set -eu
project="$1"; gcp_project="$2"; region="$3"; service="$4"
backend="$(gcloud run services describe "$service" --project "$gcp_project" --region "$region" --format 'value(status.url)')"
cd "$(dirname "$0")/../web"
vercel link --yes --project "$project"
# NEXT_PUBLIC_ values are inlined at build time, so the URL is passed to the build itself.
vercel deploy --prod --yes --build-env "NEXT_PUBLIC_BRAIN_API_URL=${backend}"
