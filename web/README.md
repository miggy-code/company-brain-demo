# Persona demo page (unit 06)

The page in front of `brain web`: one question asked as up to four Casa Prado personas, cited
answers on a single trace, and a live unshare with the time to forget measured. Casa Prado is
synthetic. The page has no secrets and no server code; it calls the backend at
`NEXT_PUBLIC_BRAIN_API_URL` (inlined at build time).

```sh
# backend, from the repository root (mock model, no spend)
uv run brain web casa-prado --model mock --allow-origin http://localhost:3000

# page
npm ci
NEXT_PUBLIC_BRAIN_API_URL=http://127.0.0.1:8000 npm run dev   # http://localhost:3000

npm run lint && npm run typecheck && npm test && npm run build
npm run e2e   # browser smoke test; needs the backend above and a built page
```

Open the page at `http://localhost:3000`, not `127.0.0.1:3000`: the backend's CORS admits
exactly the `--allow-origin` it was given. Each visitor gets 16 persona answers per 10 minutes,
so a long local session may need a backend restart.

## What the page shows

- **Scenarios** (`lib/scenarios.ts`): curated questions and people whose answers differ for a
  named reason (group sharing, a contractor's shared folder, policy narrowing, named-user
  sharing, a personal mailbox, different sources for one question, one search citing a
  Spanish and an English document). Each lists what was
  observed against `brain web --model mock` on the BGE index; the page shows that next to what
  the live answers actually return, and flags a difference.
- **Document paths**: each cited source shows its language (ES or EN), then source system ›
  folder, mailbox or channel › cited passages, parsed from the backend's `location`
  (`lib/paths.ts`). Languages come from the fixtures via the brain's own detector.
- **Live pipelines** (when `/api/personas` lists `pipelines`, see `docs/latency.md`): pick up
  to three; each person answers once per pipeline, within the backend's answer cap, and each
  answer shows where its time went by the backend's named steps. On an older backend the
  choice is hidden and the page works as before.
- **Documents behind these answers** (`lib/matrix.ts`): cited documents against the people
  asked, built only from the answers.
- **Search pipelines, compared on recorded runs**: keyword, vector, hybrid and hybrid + rerank
  from a committed eval report, the same runs split into same-language and cross-language
  questions, and five recorded questions' top 8 per ranking. Nothing is
  re-run in the browser. After a new report, regenerate and commit the data:

  ```sh
  uv run python web/scripts/evidence.py   # from the repository root; writes lib/evidence.json
  ```

  `lib/evidence.test.ts` fails if the JSON drifts from the report it names.
