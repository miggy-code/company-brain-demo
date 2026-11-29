#!/usr/bin/env bash
# The persona demo's deploy (unit 06c). One approved step:
#
#   deploy/deploy.sh plan     print every command it would run (default; changes nothing)
#   deploy/deploy.sh apply    run them: index Neon, build the image, deploy Cloud Run, deploy Vercel
#   deploy/deploy.sh verify   check the live backend and page
#
# Settings come from deploy/deploy.env (see deploy.env.example). Accounts and projects are
# created by a person beforehand (see deploy/README.md); this script never creates accounts.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/.." && pwd)"
action="${1:-plan}"
env_file="${DEPLOY_ENV:-$here/deploy.env}"

[ -f "$env_file" ] || { echo "missing $env_file (copy deploy.env.example)" >&2; exit 2; }
# shellcheck disable=SC1090
source "$env_file"

for name in GCP_PROJECT GCP_REGION SERVICE REPOSITORY VERCEL_PROJECT DATABASE_URL_FILE BRAIN_MODEL BRAIN_DAY_USD; do
  [ -n "${!name:-}" ] || { echo "set $name in $env_file" >&2; exit 2; }
done
case "$BRAIN_MODEL" in mock|live) ;; *) echo "BRAIN_MODEL is mock or live" >&2; exit 2 ;; esac
if [ "$BRAIN_MODEL" = live ] && [ -z "${KEYS_FILE:-}" ]; then
  echo "a live model needs KEYS_FILE" >&2; exit 2
fi

origin="https://${VERCEL_PROJECT}.vercel.app"
image="${GCP_REGION}-docker.pkg.dev/${GCP_PROJECT}/${REPOSITORY}/${SERVICE}:$(git -C "$root" rev-parse --short HEAD)"

run() {
  # plan prints; apply runs. Arguments are printed quoted, never secrets: those come from files.
  printf '+ %s\n' "$(printf '%q ' "$@")"
  if [ "$action" = apply ]; then "$@"; fi
}

secret_flags="BRAIN_DATABASE_URL=brain-database-url:latest"
env_flags="BRAIN_ALLOW_ORIGIN=${origin},BRAIN_TRUSTED_PROXIES=1,BRAIN_MODEL=${BRAIN_MODEL},BRAIN_DAY_USD=${BRAIN_DAY_USD}"
if [ "$BRAIN_MODEL" = live ]; then
  secret_flags="${secret_flags},/secrets/keys/keys.json=brain-keys:latest"
  env_flags="${env_flags},BRAIN_KEYS_FILE=/secrets/keys/keys.json"
fi

deploy() {
  echo "# 1. Neon: create the business database and index it with the real models (from this machine)"
  run env BRAIN_DATABASE_URL_FILE="$DATABASE_URL_FILE" "$here/with-database-url.sh" uv run brain business create casa-prado
  run env BRAIN_DATABASE_URL_FILE="$DATABASE_URL_FILE" "$here/with-database-url.sh" uv run brain index casa-prado --models bge

  echo "# 2. Secrets (Secret Manager), from files"
  run "$here/put-secret.sh" "$GCP_PROJECT" brain-database-url "$DATABASE_URL_FILE"
  if [ "$BRAIN_MODEL" = live ]; then
    run "$here/put-secret.sh" "$GCP_PROJECT" brain-keys "$KEYS_FILE"
  fi

  echo "# 3. The backend image, built by Cloud Build (linux/amd64, BGE weights baked in)"
  run "$here/ensure-repository.sh" "$GCP_PROJECT" "$GCP_REGION" "$REPOSITORY"
  run gcloud builds submit "$root" --project "$GCP_PROJECT" --region "$GCP_REGION" \
    --config "$here/backend/cloudbuild.yaml" --substitutions "_IMAGE=${image}" --timeout 3600s

  echo "# 4. Cloud Run: one instance at most, scale to zero, the page's origin only"
  run gcloud run deploy "$SERVICE" --project "$GCP_PROJECT" --region "$GCP_REGION" \
    --image "$image" --allow-unauthenticated --port 8080 \
    --cpu 2 --memory 8Gi --cpu-boost --execution-environment gen2 \
    --min-instances 0 --max-instances 1 --concurrency 16 --timeout 300 \
    --set-env-vars "$env_flags" --set-secrets "$secret_flags"

  echo "# 5. Vercel: the page, built against the backend's URL"
  run "$here/deploy-page.sh" "$VERCEL_PROJECT" "$GCP_PROJECT" "$GCP_REGION" "$SERVICE"
}

verify() {
  backend="$(gcloud run services describe "$SERVICE" --project "$GCP_PROJECT" --region "$GCP_REGION" --format 'value(status.url)')"
  echo "backend: $backend"
  health="$(curl -fsS "$backend/api/health")"
  echo "$health"
  echo "CORS for the page:"
  curl -fsS -o /dev/null -D - -X OPTIONS "$backend/api/ask" \
    -H "Origin: $origin" -H "Access-Control-Request-Method: POST" \
    -H "Access-Control-Request-Headers: content-type" | grep -i '^access-control-allow-origin'
  echo "page: $(curl -fsS -o /dev/null -w '%{http_code}' "$origin")"
  case "$health" in
    *'"model":"mock"'*) ;;
    *) echo "The limit probe below asks 17 questions; it runs only against the mock model."; return 0 ;;
  esac
  echo "Limits behind Cloud Run's proxy: 17 one-persona asks with forged X-Forwarded-For values;"
  echo "the 17th must get 429 (if it does not, --trusted-proxies is wrong for this host)."
  for n in $(seq 1 17); do
    code="$(curl -s -o /dev/null -w '%{http_code}' -X POST "$backend/api/ask" \
      -H 'content-type: application/json' -H "X-Forwarded-For: 10.0.${n}.1" \
      -d '{"question":"precio de lista 803 Mirador","personas":["cp-rosa"]}')"
    echo "  ask $n: $code"
  done
}

case "$action" in
  plan) echo "# plan: nothing runs. Review, then: deploy/deploy.sh apply"; deploy ;;
  apply) deploy ;;
  verify) verify ;;
  *) echo "usage: deploy.sh [plan|apply|verify]" >&2; exit 2 ;;
esac
