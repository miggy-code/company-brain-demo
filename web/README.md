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
