#!/bin/sh
# Create the secret if missing, then add the file's content as its newest version.
set -eu
project="$1"; name="$2"; file="$3"
[ -s "$file" ] || { echo "empty or missing: $file" >&2; exit 2; }
if ! gcloud secrets describe "$name" --project "$project" > /dev/null 2>&1; then
  gcloud secrets create "$name" --project "$project" --replication-policy automatic
fi
gcloud secrets versions add "$name" --project "$project" --data-file "$file"
