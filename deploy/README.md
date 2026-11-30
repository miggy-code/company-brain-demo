# Deploying the persona demo (unit 06c)

**Nothing here has been deployed.** Creating accounts or projects, deploying, and anything public each need Miguel's explicit go-ahead. So does switching the model to `live`, which spends money.

## Shape
| Piece | Where | Notes |
| --- | --- | --- |
| Page (`web/`) | Vercel Hobby | Static; no functions and no secrets. Hobby is for personal, non-commercial use. |
| Backend (`brain web`) | Google Cloud Run, one container | `deploy/backend/Dockerfile`, with the BGE weights baked in. It scales to zero, with at most 1 instance. |
| Database | Neon free (Postgres 17 + pgvector) | Use the **direct** connection string, not the pooled one: the sync worker holds a session advisory lock. |
| Provider keys | Secret Manager, mounted as a **file** | Only for `BRAIN_MODEL=live`. The brain refuses to start with a key in its environment, and the keys reach only the agentgate proxy. |

The page calls the backend directly. The backend admits only the page's origin (CORS) and limits each visitor to:
- 16 persona answers per 10 minutes and 60 per day;
- 2 unshares per 10 minutes and 10 per day.

agentgate caps model spend at USD 0.02 per run and at `BRAIN_DAY_USD` per day.

## One-time setup (a person, with Miguel's go-ahead)
1. **Google Cloud.** A project with billing enabled; Cloud Run requires billing even within its free tier. Then:
   - `gcloud auth login`
   - `gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com --project <project>`
   - Grant the Cloud Run runtime service account `roles/secretmanager.secretAccessor`.
2. **Neon.** A free project in a region near the Cloud Run region. Save its direct connection string to the `postgres` database in a file, for example `~/.config/company-brain-demo/neon-url` with mode `0600`. The brain creates `brain_casa_prado` itself.
3. **Vercel.** An account, `npm i -g vercel` and `vercel login`. The project name sets the page origin, `https://<name>.vercel.app`.
4. Copy `deploy/deploy.env.example` to `deploy/deploy.env` (git-ignored) and fill it in.

## The single approved step
```sh
deploy/deploy.sh plan     # prints every command; changes nothing
deploy/deploy.sh apply    # runs them
deploy/deploy.sh verify   # checks the live backend and page
```
`apply`, in order:
1. Creates the business database on Neon and indexes it with BGE, from this machine. This takes a few minutes, and the models are already cached locally.
2. Puts the database URL into Secret Manager from its file. With `live`, it does the same for the keys file.
3. Builds the image with Cloud Build (linux/amd64, about 10 GB with torch and the weights) and pushes it to Artifact Registry.
4. Deploys Cloud Run:
   - 2 vCPU and 8 GiB, which is the most memory 2 vCPU allows;
   - startup CPU boost;
   - min 0, max 1 instance, concurrency 16;
   - a 300 s request timeout, which comfortably covers a streamed four-persona answer;
   - `BRAIN_TRUSTED_PROXIES=1`.
5. Deploys the page to Vercel production, with `NEXT_PUBLIC_BRAIN_API_URL` set to the Cloud Run URL. The value is inlined at build time.

`tests/test_deploy.py` checks the plan: its flags, that secret contents never reach a command line, and that a live plan without keys is refused. It also runs the container entrypoint against a stand-in `brain`.

## After the first deploy (mock model)
`deploy/deploy.sh verify`:
- `/api/health` says `mock`.
- The CORS preflight from the page's origin is allowed.
- The page returns 200.
- 17 one-persona asks, each with a different forged `X-Forwarded-For`, end with **429**. Google does not document how Cloud Run fills that header. If the 17th is not refused, the forged values are being read as the client: change `BRAIN_TRUSTED_PROXIES` and redeploy before going public.
- Then open the page and ask, unshare, and switch the language.

## Going live (Miguel's go-ahead: model spend)
1. Set `BRAIN_MODEL=live` and `KEYS_FILE=~/.config/company-brain-demo/keys.json` in `deploy.env`, then run `plan` and `apply`.
2. DeepSeek is prepaid. Keep the account balance small: it is the hard ceiling behind agentgate's caps (see Known limits).

## Measured locally (2026-11-29)
`docker build -f deploy/backend/Dockerfile -t brain-web .` on an arm64 Mac (OrbStack) gives a 10 GB image. Of that, the Hugging Face cache is 6.4 GB and the virtualenv 1.7 GB. `docker run` against the local Postgres:
- It listens 11 s after start, with both models warmed, and runs as uid 1000.
- Resident memory is about 1.5 GiB.
- Lucía's answer cites both price lists, and Jorge's is not found.
- Answers take 4 to 8 s per persona in the container, against about 1.4 s natively on the laptop.
- `docker stop` ends it in about 3 s.

Re-measure per-persona latency on Cloud Run. If four personas take more than about 20 s, the spec's candidate fix (D9: a per-question memo of the query embedding and reranker scores) gets a before-and-after measurement.

## Known limits
- **The weights are only partly pinned.** Loading bge-m3 at its pinned revision, transformers also fetches `model.safetensors` from Hugging Face's automatic-conversion revision (`9a0624b…`) and loads that. The laptop index was built the same way, so vectors match. Still, the pin does not cover the file actually loaded. Fixing this belongs to the brain's model loading, not this deploy (see progress.md).
- **The day cap resets on a cold start.** agentgate's spend ledger lives in the container's in-memory filesystem (`/data`), so a new instance starts a fresh day. The per-run cap (USD 0.02), the per-visitor limits, at most 1 instance and the prepaid balance bound the exposure. A persistent ledger would need a volume that SQLite is safe on, or an agentgate store in Postgres (an upstream unit, if wanted).
- **Visitor limits are per instance and in memory**, which is fine with at most 1 instance. They also reset on a cold start.
- **Cold start:** the instance loads both models before it listens, about 15 to 30 s with the startup boost. The first visitor after an idle period waits for that.
- **Neon compute** stays awake while the instance is alive, which is at most 15 idle minutes after the last request, then scales to zero. That fits the free plan's 100 CU-hours a month for a demo's traffic.
- **The agentgate proxy child** inherits the backend's environment minus provider keys, so it sees `BRAIN_DATABASE_URL`. It is a trusted component in the same container.
- **Costs are not verified.** I could not read Cloud Run's pricing page for this runbook. Check the current free tier for Cloud Run, Cloud Build and Artifact Registry storage (about 10 GB of image) before `apply`.

## Rollback and teardown
- Backend: `gcloud run services update-traffic brain-web --to-revisions <previous>=100 --region <region>`
- Page: `cd web && vercel rollback`
- Teardown:
  - `gcloud run services delete brain-web`
  - `gcloud secrets delete brain-database-url` (and `brain-keys`)
  - delete the Artifact Registry repository, the Neon project and the Vercel project.
