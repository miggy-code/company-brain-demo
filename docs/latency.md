# Latency: where the hosted demo's time goes, and the reranking pipelines

Everything here is measured on synthetic Casa Prado data. Each number names its machine and
run. Cloud Run numbers come from the service's own request logs (read-only `gcloud logging
read`, 2026-11-30, revision `brain-web-00003-bmp`, deployed from `4f55501`, mock model).

## What the live demo showed

| Measurement | Value | Source |
| --- | ---: | --- |
| One persona's answer, warm (16 probe asks) | 28 to 36 s | Cloud Run request latency, `deploy.sh verify` probe |
| A four-persona question right after a cold start | 106 s | Cloud Run request latency |
| Instance start to listening | 109 s | "Starting new instance" 20:35:45, probe passed 20:37:34 |
| of which model loading and warm-up | about 22 s | first "Loading weights" 20:37:12 |
| The same answer on the laptop (M4 Pro, 12 CPUs) | 0.9 to 1.5 s | 06a evidence |

## Root causes

### 1. The cross-encoder reranker on two vCPUs (most of every answer)

bge-reranker-v2-m3 is a 568M-parameter cross-encoder: each (question, title + chunk) pair is
one full forward pass. Production scores the fused top 30 per persona. Casa Prado's chunks
average 80 tokens per pair (2386 tokens for 30 pairs), so a question costs roughly three
trillion multiply-adds per persona, whatever is cached.

Measured in the deployed image (`brain-web:06c`, linux/arm64 under Docker on the Mac), 30 real
Casa Prado chunks, best of three:

| Setup | Query embedding | Rerank 30 |
| --- | ---: | ---: |
| Native macOS, 8 torch threads (Accelerate) | 0.02 s | 1.0 to 1.3 s |
| 2 pinned cores (`--cpuset-cpus=0,1`), torch sees 2 | 0.2 to 0.4 s | 14.4 to 15.6 s |
| 2-CPU quota (`--cpus=2`, what Cloud Run sets), torch sees 12 | 0.8 to 1.3 s | 24.3 to 27.5 s |
| 2-CPU quota, torch set to 2 threads | 0.7 s | 19.3 s |

The laptop's 1 s hides it: two Linux vCPUs are 15 to 25 times slower at this model. That
matches the 28 to 36 s per persona on Cloud Run (its x86 vCPUs, the mock model's ~0 s and the
database's round trips on top).

### 2. More torch threads than CPUs

A container limited by a CPU quota still sees every host CPU, so torch starts one thread per
visible CPU (12 under Docker here) and the kernel throttles them to the quota. That cost 1.3 to
1.7 times on the reranker above. Whether Cloud Run's gen2 sandbox shows more CPUs than the
quota is not known; `brain web` now prints both at start (see "Next deploy" below).

### 3. Cold start: a 10 GB image, and nothing logged before the models

The image is 10 GB, 6.4 GB of it Hugging Face weights. BGE-M3's pinned revision ships
`pytorch_model.bin` only. Loading it online also made transformers fetch `model.safetensors`
(2.27 GB) from the repo's safetensors-conversion PR, a different commit. Offline, at run time,
only the pinned revision resolves, so those 2.27 GB were pulled on every cold start and never
read. (`use_safetensors=False` does not stop the fetch; checked.) About 87 s passed between Cloud Run
starting the instance and the first model load, with no log in between: image pull, imports,
the Neon connection (us-east-2, from us-central1), agentgate's world, the model proxy process
and the ACL reconcile all fall in that window, in unknown shares.

The first visitor after a cold start also waits for the whole start: their `OPTIONS` took
109 s.

## What changed (this branch)

Nothing below changes what any persona may see: every ranking runs the same permission
predicate, reranks only rows that passed it, and every result is decided again by agentgate.

1. **torch threads fit the CPU quota** (`ingest/embedding.py`, `fit_threads_to_cpu_quota`):
   read from cgroup v2 `cpu.max`, applied before either model loads.
2. **The image keeps only the pinned revisions' files** (`deploy/backend/prune_hf_cache.py`),
   dropping the unused 2.27 GB, then loads every model again offline to prove nothing needed
   it. Checked in the 06c image: 2.27 GB pruned, offline load OK. The full image was not
   rebuilt here.
3. **Start-up is logged by phase.** `brain web` prints the visible CPUs, the cgroup quota,
   torch's threads and the seconds of each start-up phase (database and world, model proxy,
   reconcile, models). Everything before the first line is the platform's (pull, start,
   imports).
4. **Reranking pipelines to compare** (`search/query.py`, `Ranking` and `STAGES`), and a
   light reranker beside the large one (`search/rerank.py`, `LightReranker`).
5. **Each persona answer carries its steps** (`brain/trace.py`): where its time went, by named
   step (see the API below).

Not done, on purpose: a memo of reranker scores shared across the personas of one request.
It would make the first persona carry the whole cost and the rest look free, which misstates
what a real user (asking alone) waits for.

## The pipelines

| Id | First stage | Reranking stages |
| --- | --- | --- |
| `hybrid` | BM25F + BGE-M3 vectors, fused (RRF) | none |
| `light_rerank` | the same | mMiniLMv2 (118M) over the fused top 30 |
| `rerank_top10` | the same | bge-reranker-v2-m3 (568M) over the fused top 10 |
| `cascade` | the same | mMiniLMv2 over the fused top 30, then bge-reranker-v2-m3 over its top 10 |
| `hybrid_rerank` (production) | the same | bge-reranker-v2-m3 over the fused top 30 |

The light model is `cross-encoder/mmarco-mMiniLMv2-L12-H384-v1` at `1427fd652930`: Apache-2.0,
trained on multilingual MS MARCO (Spanish included), a standard BERT architecture (no remote
code). Considered and left out: `jinaai/jina-reranker-v2-base-multilingual` (CC-BY-NC-4.0 and
remote code), `Alibaba-NLP/gte-multilingual-reranker-base` (Apache-2.0, but it loads remote
code; 6.5 s for 30 pairs on 2 cores, not fast enough to justify that).

`brain eval casa-prado --suite pipelines` scores every pipeline on the golden set, search only
(no model, no spend). The production gate is recall@8 ≥ 0.97 and MRR ≥ 0.91.

| Pipeline | Recall@8 | MRR | Search p50, laptop | Search, 2-CPU quota | of which reranking |
| --- | --- | --- | ---: | ---: | ---: |
| `hybrid` | 0.98 [0.95, 1.00] | 0.82 [0.74, 0.89] (below gate) | 44 ms | 0.4 to 0.6 s | none |
| `light_rerank` | 0.99 [0.98, 1.00] | 0.93 [0.88, 0.97] | 118 ms | 2.2 to 2.3 s | 1.7 s |
| `rerank_top10` | 0.98 [0.95, 1.00] | 0.95 [0.90, 0.99] | 336 ms | 8.6 to 8.7 s | 8.0 s |
| `cascade` | 1.00 [1.00, 1.00] | 0.95 [0.91, 0.99] | 485 ms | 7.0 to 9.9 s | 1.7 + 4.8 s |
| `hybrid_rerank` | 0.99 [0.98, 1.00] | 0.95 [0.91, 0.99] | 1038 ms | 21.0 to 22.2 s | 20.4 s |

- Quality and laptop latency: `brain eval casa-prado --suite pipelines` on the BGE index,
  80 golden questions (64 with an answer), M4 Pro, 2026-11-30, this branch's working tree.
  Means with 95% bootstrap intervals.
- 2-CPU quota: the deployed image with this branch's `src` mounted, `docker run --cpus=2`
  (torch fitted to 2 threads), Lucía, two golden questions per pipeline, search only. A smoke
  measurement, not a distribution.
- Laptop recall and MRR are the numbers to trust for quality: the scores do not depend on the
  CPU.

## Next deploy (for whoever runs it, with Miguel's go-ahead)

- Read the two start lines `brain web` prints. If `cpus visible` is above the quota, the
  thread fix matters on Cloud Run too; if the phases add up to far less than the time from
  "Starting new instance" to listening, the rest is the platform's (image pull, start).
- Options that change cloud cost or state, not applied here: `--cpu 4` (the reranker scales
  roughly with cores), `--min-instances 1` (no cold start for visitors, billed while idle),
  and a Neon region next to Cloud Run's (us-central1 has no Neon region; us-east-2 is the
  nearest listed).
- Changing the production ranking (say, to `cascade`) is Miguel's call, and changes the
  answer evals' inputs: it needs a new live ablation report.

## The page's API (for the frontend thread)

All additions are optional or additive: the current page keeps working unchanged.

- `GET /api/personas` adds:
  - `pipelines`: `[{id, label: {es, en}, about: {es, en}}]`, fastest first;
  - `default_pipeline`: `"hybrid_rerank"`;
  - `limits.max_pipelines` (3) and `limits.max_answers` (6, personas × pipelines per request).
- `POST /api/ask` and `POST /api/unshare` accept `pipelines: string[]` (1 to 3 distinct ids
  from the list; default `["hybrid_rerank"]`). Each persona answers once per pipeline, persona
  by persona: Lucía/hybrid, Lucía/cascade, Martín/hybrid, ... An unshare re-asks each persona
  who lost the item once per pipeline. A request over 6 answers is a 422.
- Each answer counts against the visitor's answer limit (16 per 10 minutes, 60 per day), so
  3 personas × 2 pipelines costs 6.
- The `answer` event adds:
  - `pipeline`: the id it was retrieved with;
  - `steps`: `[{name, ms}]`, in the order the steps first ran. A repeated step (one
    `agentgate:decide` per kept result, one `panoptes:audit` per event) is one entry with the
    summed time; how often it ran is not sent, since that would count the results. The steps
    overlap nothing and leave out glue code, so they add up to less than `elapsed_ms`; show
    the remainder as "other".

Step names, all fixed (a step never names the question, an item or a count of results):

| Step | What ran |
| --- | --- |
| `permissions` | the persona's principals, read again from the persons table |
| `agentgate:run_start` | agentgate verifies the signed persona assertion and starts a capped run |
| `keyword` | BM25F in SQL, over permitted chunks only |
| `embed` | BGE-M3 embeds the question |
| `vector` | pgvector nearest chunks, over permitted chunks only |
| `fetch` | the candidate rows, permission predicate again |
| `rerank:light` | mMiniLMv2 cross-encoder |
| `rerank:index` | bge-reranker-v2-m3 cross-encoder |
| `count` | permitted chunk count, for the audit log only |
| `agentgate:decide` | agentgate re-decides each kept result on its source ACL (G4) |
| `panoptes:audit` | the brain's hash-chained audit events |
| `agentgate:model_proxy` | the answer model, through agentgate's proxy (spend caps) |
| `agentgate:run_end` | agentgate ends the run and revokes its token |

Absent steps did not run: no `rerank:*` for `hybrid`, no `agentgate:model_proxy` when nothing
was found (the fixed not-found reply needs no model).

Timing caveat, unchanged in kind from `elapsed_ms`: a step's time depends on the persona's own
permitted rows (fewer candidates rerank faster). Steps add a breakdown, not a new signal.
