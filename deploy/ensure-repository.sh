#!/bin/sh
# Create the Artifact Registry Docker repository if it is missing.
set -eu
project="$1"; region="$2"; name="$3"
if ! gcloud artifacts repositories describe "$name" --project "$project" --location "$region" > /dev/null 2>&1; then
  gcloud artifacts repositories create "$name" --project "$project" --location "$region" --repository-format docker
fi
