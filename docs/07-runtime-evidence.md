# Idea Map — retained runtime evidence

Captured: 2026-08-07  
Implementation fingerprint (generated artifacts and acceptance reports excluded):
`2e2561fbe73c950f8a10d5dc7929e70050bc252fc713ab7cdf1de2b7eda6e7b6`  
Docker app image:
`sha256:6ed9577cba786612641890e985f72bcfd2f687d922290aa5abbdbcc2928f7b0b`

## Build and automated behavior

```text
npm run check
Test Files  7 passed (7)
Tests       57 passed (57)
TypeScript client/server PASS
Vite client + Node server build PASS

npm run test:e2e
16 tests using 1 isolated worker
14 passed
2 viewport-specific skips

OLLAMA_URL=http://127.0.0.1:11434 OLLAMA_MODEL=qwen2.5:3b npm run ai:eval
20 matched / 20 total; required 18; schema errors 0
```

The browser suite owned strict web/API ports 45173/43000 while the production
container remained on 3000 and an unrelated Vite process occupied 5173.

## Fully containerized topology

```text
CLIENT_HASH_SECRET=test-only-secret-change-me CONTACT_EMAIL=ops@example.org docker compose up --build -d app
app=running/healthy image=sha256:6ed9577cba786612641890e985f72bcfd2f687d922290aa5abbdbcc2928f7b0b
ollama=running/healthy

GET /api/health
{"status":"ok","database":{"ready":true},"model":{"ready":true,"provider":"ollama","model":"qwen2.5:3b"}}
```

The retained model name was also read through the app container from
`http://ollama:11434/api/tags`, proving the private Compose-network path rather
than the macOS host adapter.

## Recreation persistence

`/api/ideas?limit=100` was captured before and after
`docker compose restart app`.

```text
before db0ddc473bd6fd6231d3fb268cc51621515fad87cf7c7a4f873d62879f4e1ee5
after  db0ddc473bd6fd6231d3fb268cc51621515fad87cf7c7a4f873d62879f4e1ee5
cmp exit 0
```

## Quiesced backup

The documented flow stopped the app, copied `/data/idea-map.db` from the named
volume, and started the app again. The read-only backup was copied inside a
short-lived verification container because SQLite needs a writable directory
for its own temporary files.

```text
backup sha256 5695410fcb70c58b5eb2fd384f6d52259b6c810dac92823c00121bf505d9ea4e
PRAGMA integrity_check = ok
ideas = 6
post-start /api/health = ok; database ready; model ready
```

## Security and visual evidence

```text
SlopGuard PASS; exposure 14/100; critical 0; high 0
npm audit --omit=dev: found 0 vulnerabilities
```

Final captures remain under `output/playwright/` at 1586×992, 853×1844, and
390×844. The final browser suite separately checks real camera deltas,
pause/resume, publication pulse, unchanged camera during publication, 1,000
points, no-country publication without a map point, reduced motion, mobile
overflow, and Axe serious/critical violations.
