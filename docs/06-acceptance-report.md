# Idea Map — MVP acceptance report

Date: 2026-08-07  
Revision: uncommitted worktree (the repository has no `HEAD` or remote)  
Implementation fingerprint excluding acceptance reports and generated artifacts:
`2e2561fbe73c950f8a10d5dc7929e70050bc252fc713ab7cdf1de2b7eda6e7b6`  
Final app image: `sha256:6ed9577cba786612641890e985f72bcfd2f687d922290aa5abbdbcc2928f7b0b`  
Scope: autonomous local/self-hosted MVP, A1–A10

## Result

All MVP acceptance gates pass in the current worktree. Public deployment,
domain, TLS, and ongoing operations remain deliberately outside this build.

An independent rework review also returned `PASS` after freshly repeating the
57-test build gate, the isolated 14-pass browser suite, both Compose
validations, private-network Ollama health, restart persistence, and the final
desktop/mobile visual comparison.

## Gate evidence

| Gate | Result | Fresh evidence |
| --- | --- | --- |
| A1 build | Pass | `npm run check`: both TypeScript projects pass, 7 Vitest files and 57 tests pass, Vite and server builds pass. The client emits a non-blocking chunk-size warning. |
| A2 visual | Pass | Final captures: `output/playwright/idea-map-desktop-final.png` (1586×992), `idea-map-mobile-reference-final.png` (853×1844), and `idea-map-mobile-390-final.png` (390×844). All were viewed beside the two files in `mockup/reference/`. |
| A3 globe | Pass | Playwright verifies actual camera deltas from pointer drag, idle pause/resume, stable camera plus visible pulse during publication, 1,000 local points, and no auto-motion/pulse expansion under reduced motion. MapLibre uses bundled world-atlas geometry and no tile token. |
| A4 publication | Pass | Controlled fixtures go through HTTP intake, safe acquisition, Readability extraction, provider contract, validation, SQLite, SSE, metrics, feed, and globe. One source publishes two located ideas; a separate country-null source persists and appears as Worldwide without increasing point count or pulsing a false location. Reject/spam fixtures remain private. |
| A5 local AI | Pass | Real `qwen2.5:3b`, temperature 0, no thinking, schema-constrained decoding: 20/20 curated publish/reject/spam/prompt-injection decisions match and validate. Missing-model health fails closed. |
| A6 URL safety | Pass | Vitest directly drives `BoundedPublicFetcher` through mixed DNS, rejected MIME, declared and streamed raw limits, compressed decoded limits, redirect exhaustion, and response timeout; URL-policy tests cover schemes/credentials, unsafe IPv4/IPv6, and HTTPS downgrade. |
| A7 abuse/privacy | Pass | Tests cover 3/hour, 10/day, abuse escalation/expiry, IPv6 `/64`, HMAC client keys, duplicate behavior, and absence of raw IP storage. A live fourth request returned bounded `RATE_LIMITED`. |
| A8 resilience | Pass | Failure-state tests pass, SSE replay is covered, and a Docker app restart produced a byte-identical `/api/ideas` payload. A quiesced SQLite volume backup was non-empty and hashable. |
| A9 browser/a11y | Pass | Full Playwright run: 14 passed, two viewport-specific checks skipped by design. Axe reports no serious or critical violations; practical mobile has no horizontal overflow. The final run stayed green while production occupied 3000 and an unrelated Vite server occupied 5173 because the suite owns strict isolated ports. |
| A10 Docker | Pass | Both Compose configs validate. The fully containerized app plus private-network Ollama reached healthy state; restart produced byte-identical idea JSON; the backup passed SQLite integrity. The macOS adapter also reached ready state through host-local Metal. Raw evidence is retained in `docs/07-runtime-evidence.md`. |

Five production-container reads of `/api/ideas?limit=100` completed in
2.8–9.9 ms locally, below the 250 ms non-inference API budget.

## Visual fidelity ledger

- Preserved: dark single-purpose canvas, dominant rotating globe, lime/cyan/coral
  signal palette, compact mono metadata, URL-first action, right desktop feed,
  mobile bottom sheet, two mobile metrics, bottom navigation, and live pulse.
- Deliberately distinct: the runtime globe is local vector country geometry,
  not the reference's photorealistic generated texture; icons and seed content
  are original; desktop feed is denser so live data remains useful.
- Corrected during final comparison: the globe canvas no longer covers the
  desktop metrics rail, and the 390 px URL control uses a compact uncut hint.
- Remaining cosmetic risk: coarse 110 m geometry is visibly simpler near the
  poles than the generated concept image. This does not affect interaction or
  location semantics.

## Real example probe

The supplied LinkedIn URL was submitted to a clean ephemeral production
container using the real safe fetcher and local model configuration. LinkedIn
did not yield a readable public document, so the job reached
`unreadable / unreadable_source` and published nothing. This is the intended
fail-closed behavior for login- or bot-protected sources.

## Security and cost

- SlopGuard final verdict: pass, exposure 14/100, zero critical/high findings.
- The two medium heuristics are reviewed SQLite `Database.exec()` false
  positives over a static migration string; see `docs/security-review.md`.
- `npm audit --omit=dev`: zero known production vulnerabilities.
- Runtime paid services: none. Map data, fonts, SQLite, Ollama, and model weights
  are local. Only ordinary server, bandwidth, storage, and domain costs remain.

## Operational boundary

The stack is ready to run locally and on a self-hosted server. A real public
launch still requires an operator-provided secret, monitored contact address,
reverse proxy, TLS/domain, backups, legal/contact pages, and post-launch abuse
monitoring. Those are deployment operations, not hidden implementation gaps.
