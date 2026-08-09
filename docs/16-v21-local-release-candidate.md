# V2.1 local technical release candidate

- Evidence date: 2026-08-09, Europe/Berlin
- Code commit: `b0dc5fa`
- Image: `idea-map-v21:20260809-local-rc02`
- Local digest: `sha256:25fd39d8f024857e2a38a3843307a13030210d4ce02a62fded8a8ac4745cd43f`
- Decision: `LOCAL_TECHNICAL_CANDIDATE_GREEN`
- Production authorization: `NO`

This is reproducible local technical evidence for the schema-7 V2.1 candidate.
It is not qualified legal review, controlled proof on a real domain, public
deployment, public verification, product validation, or authorization for a
V2.2 alpha.

## Static and browser baseline

`npm run check` passed both TypeScript projects, 20 Vitest files with `116/116`
tests, and both production builds. `npm run test:e2e` passed `38` desktop/mobile
browser cases with two intentional viewport-specific skips. The existing Vite
large-chunk warning remains non-blocking and unchanged.

## Real local-model evidence

The host-local Ollama service exposed the already installed `qwen2.5:3b` model.
The required deterministic corpus command ran with temperature `0`, thinking
disabled, and a 90-second per-call boundary:

```bash
OLLAMA_URL=http://127.0.0.1:11434 \
OLLAMA_MODEL=qwen2.5:3b \
AI_TIMEOUT_MS=90000 \
npm run ai:eval
```

Result: `20/20` expected decisions matched, exceeding the required `18/20`,
with no timeout, malformed JSON, or schema error. The same compiled corpus
passed `20/20` from inside the pinned candidate image against host-local
Ollama.

`npm run ai:publication` then exercised the complete local HTTP publication
path with a controlled synthetic source and the real model:

1. fixture-only verified identity created a private pending account;
2. exact policy activation and actor-bound CSRF succeeded;
3. authenticated submission entered the normal processor queue;
4. bounded HTML was extracted and sent to real local Ollama;
5. one idea and one immutable revision were published at schema 7;
6. model, prompt, extractor, and source-fingerprint provenance were recorded;
7. no demo idea, private identity, or raw source body was persisted publicly.

The compiled publication command also passed inside the pinned runtime image.
The synthetic identity and source exist only in a disposable database removed
at command completion. This proves the local AI/publication boundary; it does
not prove the external public fetcher or a production Access session.

## Production-shaped migration and recovery rehearsal

`npm run release:rehearse-v2` creates and removes a disposable schema-3 copy
containing one published idea, immutable revision, pending rights report,
legacy verified claim, account identity, and tester intent. It proved:

- additive migration `3→4→5→6→7` with all seven recorded 64-character
  checksums;
- `foreign_key_check` and `integrity_check=ok`;
- unchanged stable idea and revision, preserved pending report, no demo ideas,
  and no invented creator verification;
- legacy `verified` claim becomes `needs_reverification` and the legacy member
  begins `pending`;
- fresh schema-7 hot backup opens successfully, uses mode `0600`, and matches
  its manifest SHA-256 and table counts;
- restore plus three newer rights actions archives the idea, resolves the
  report, and removes the private identity while retaining the idea revision;
- the first replay applies `3/3`, the second applies `0/3`, and both finish with
  foreign keys and integrity valid.

The same compiled rehearsal passed entirely inside the pinned candidate image,
so the evidence is not limited to host TypeScript execution.

## Production-configured container smoke

The image was started with production mode, schema seeding disabled, private
host-local Ollama, Cloudflare auth mode, Turnstile required, and obvious
process-local dummy values for every syntax-only secret/provider field. No env
file was written.

- `/api/health`: HTTP 200, database ready, real Ollama ready;
- database: schema 7, seven checksum rows, `integrity_check=ok`;
- public data: zero ideas and zero demo ideas;
- `/api/ideas`: HTTP 200 with an empty public list;
- `/api/account/session` without an Access token: HTTP 401;
- container log: one normal listening message and no application error.

The container and its tmpfs database were removed after verification. The
image remains local only; it was not pushed to a registry or deployed.

Docker reported its generic secret-in-ARG warning for
`VITE_TURNSTILE_SITE_KEY`. A Turnstile site key is public browser configuration,
and no real key entered this build. The warning does not authorize placing the
private Turnstile secret in an image argument.

## Remaining release gates

The technical T5 work is locally green, but V2.1 cannot enter T6 until all of
the following are true:

1. creator and organization proof succeeds on a controlled real test domain;
2. qualified review approves or changes the V2.1 legal, DSA, AI, adult, and
   retention decisions;
3. any resulting code/text/schema change produces a new candidate and repeats
   this complete evidence;
4. the operator explicitly authorizes a schema-3→7 maintenance window;
5. deployment and every required public production flow are independently
   exercised and recorded.

Production remains on the last verified schema 2. This local candidate must not
be substituted for the separately gated schema-3 V1 release branch.
