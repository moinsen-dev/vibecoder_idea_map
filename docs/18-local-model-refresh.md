# Idea Map — Local model refresh evaluation

Status: native macOS target accepted locally; Docker/Linux target configured
but not release-approved.
Evaluation date: 2026-08-11

## Decision

Idea Map now has two explicit local-model targets:

- `qwen3.5:4b-mlx` for native Ollama on Apple silicon, reached by the app
  container through `host.docker.internal` in `compose.mac.yaml`;
- `gemma4-e2b-ax41` for the private Ollama service in normal and production
  Docker Compose (2026-12-19 update; replaces `qwen3.5:4b`, which cannot meet the
  90-second boundary on the CPU-only AX41: see
  `docs/research/2026-12-19-ax41-lokales-modell.md`).

The Mac target passed the full decision corpus and the authenticated
publication smoke. The Docker target is installed and its checked-in default is
prepared, but CPU-only Docker on the development Mac missed the 90-second job
boundary on the first corpus case. It therefore does not authorize a production
rollout. The exact accelerated Linux deployment host must repeat the 20/20
corpus, publication, latency, and memory gates before release.

`qwen2.5:3b` remains installed as a rollback artifact. Historical release
evidence that names it remains valid historical evidence and is not rewritten
as a Qwen 3.5 result.

## Model and runtime provenance

| Artifact | Size observed | Weight license | Intended role |
| --- | ---: | --- | --- |
| `qwen3.5:4b-mlx` | 4.0 GB downloaded; about 6.17 GB loaded at the observed 32K host context | [Apache 2.0](https://huggingface.co/Qwen/Qwen3.5-4B) | Native Apple-silicon default |
| `qwen3.5:4b` | 3.4 GB downloaded; about 4.2 GB container memory during the CPU run | [Apache 2.0](https://huggingface.co/Qwen/Qwen3.5-4B) | Docker/Linux target pending host acceptance |
| `qwen2.5:3b` | 1.9 GB downloaded | [`qwen-research`](https://huggingface.co/Qwen/Qwen2.5-3B-Instruct) | Installed rollback and historical baseline |

Model weights are downloaded separately and are not distributed or relicensed
by Idea Map's MIT license. Both selected Qwen 3.5 variants receive only bounded
extracted source text, have no tools or network access, run with thinking
disabled and temperature zero, and must return the existing strict JSON schema.

The Docker runtime is pinned to official `ollama/ollama:0.40.22` at multi-arch
registry digest
`sha256:d7edb5650ebf7affccf385e66c64dd65c73bb4d49b8d56f9d1250f5873ffcc06`
(updated 2026-12-19; 0.32.5 was never tested with Gemma 4).
It sets `OLLAMA_NO_CLOUD=1`, disabling Ollama cloud models and web search in
the container runtime.
The previous `0.15.4` image could not pull Qwen 3.5 and failed closed with an
Ollama version error.

## Evidence

| Run | Result | Wall time / observation |
| --- | --- | --- |
| Fresh native `qwen2.5:3b` baseline | 20/20 | 25.52 seconds |
| Initial native `qwen3.5:4b-mlx` | 19/20 twice | `garden-journal` omitted mandatory top-level `is_spam`; strict validation rejected it |
| Focused MLX run after prompt clarification | 7/7 | Included the previously failing case |
| Full MLX run after prompt clarification | 20/20 | 24.11 seconds |
| Repeated final MLX run with exact-match gate | 20/20 | 30.27 seconds; no timeout or schema error |
| Authenticated MLX publication smoke | Pass | 3.19 seconds; schema 7, one idea/revision, integrity `ok`, no demo row, raw source, or private identity leak |
| Rebuilt Mac-adapter app | Pass | `/api/health` returned database ready and model-ready `qwen3.5:4b-mlx` |
| Docker `qwen3.5:4b`, Ollama 0.32.5, Linux/ARM CPU | Fail closed | First case timed out at 90 seconds while using all 14 VM CPUs; no decision was accepted or published |

The system prompt now states explicitly that top-level `is_spam` is mandatory
and must be `false` for non-spam content. The schema remains strict; the parser
does not invent a missing field. The corpus runner now requires every selected
case to match, so a full run requires 20/20 rather than allowing 18/20.

## Remaining Docker release gate

On the exact proposed Linux host or candidate container:

1. confirm the pinned Ollama image and the `gemma4-e2b-ax41` artifact
   (`deploy/ollama/gemma4-e2b-ax41.Modelfile`);
2. run all 20 cases with `AI_TIMEOUT_MS=90000` and require 20/20 with no
   malformed output, schema error, or timeout;
3. record warm latency and peak memory;
4. run the authenticated publication smoke and inspect provenance, SQLite, and
   the public payload for the established privacy boundary;
5. only then build the release candidate and proceed through backup, migration,
   legal, deployment-authorization, and public-verification gates.

The native command is:

```bash
OLLAMA_URL=http://127.0.0.1:11434 \
OLLAMA_MODEL=qwen3.5:4b-mlx \
AI_TIMEOUT_MS=90000 \
npm run ai:eval
```

The Docker verification profile selects `gemma4-e2b-ax41` by default:

```bash
CLIENT_HASH_SECRET=test-only-model-eval-secret-at-least-32 \
CONTACT_EMAIL=business@moinsen.dev \
docker compose --profile verify run --rm ai-eval
```

The Docker command is a gate, not evidence by itself. It must finish green on
the intended deployment hardware before the configured Docker target can be
called supported or release-ready.

## Native Ollama hardening note

The application endpoint and selected MLX artifact are local, but the current
native Ollama daemon log reports that Ollama's optional cloud features are
enabled globally. Disabling them is recommended for a fully local-only Mac
daemon, but is an operator decision because it also affects other applications
using that Ollama installation. Ollama documents `OLLAMA_NO_CLOUD=1` and the
equivalent `disable_ollama_cloud` server setting in its
[official FAQ](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features).

## 2026-12-19 update: Docker target moved to `gemma4-e2b-ax41`

Measured on the Hetzner AX41 (Ryzen 5 3600, CPU only, no GPU), `qwen3.5:4b`
passes the 20-case corpus but misses the 90-second boundary on real landing
pages (prompt processing about 53 tokens/s). `gemma4-e2b-ax41` passes the
corpus 20/20 and all 11 real pages in 10 to 31 seconds when the app allows at
most three ideas, 800 output tokens and 12 000 characters of source text (all
three now implemented). Ollama is pinned to 0.40.22, the only version tested
with Gemma 4. The Docker release gate above still has to be repeated on the
AX41 with the final stack; the measurements are evidence for the choice, not
the gate result. Full data, losers and caveats:
`docs/research/2026-12-19-ax41-lokales-modell.md`.

## 2026-12-21 update: English-only output (prompt `idea-map-v2`)

Every published idea is shown in English, whatever the source language. The
system prompt in `server/ai.ts` now requires title, summary, category and tags
in English, keeps proper names (product, brand, organization) unchanged, and
leaves only `city` in the source's own spelling (the gazetteer lookup needs it).
New AI revisions record `prompt_version = 'idea-map-v2'`.

The corpus has three non-English sources (two German, one Spanish) and checks
every published idea with `server/ai-language.ts`: a case only passes if its
text contains no common German, Spanish, French or Dutch function words. This
is a cheap guard, not a language detector; it catches untranslated output, not
awkward English.

Measured on the Mac, 2026-12-21, `qwen3.5:4b-mlx`, temperature 0: 23/23,
including `de-nachbarschaft` ("Leihkiste" kept as the product name, English
summary), `de-rechnungen` and `es-huerto` with English titles, summaries and
tags. The Docker target `gemma4-e2b-ax41` has not yet been run against the
extended corpus; repeat `npm run ai:eval` with it before a deploy.

### Existing non-English ideas (backfill)

No automatic backfill. Ideas published before the change keep their text and
carry `prompt_version = 'idea-map-v1'` (or `NULL` for operator rows). The
existing refresh flow is the backfill path: the submitter uses "Read the source
again" under My ideas (or the MCP tool `refresh_idea`), which runs the new
prompt and writes a new revision. A refresh replaces the submitter's own manual
edits, so it stays the owner's decision rather than a bulk operator job.
Candidates on the server:

```sql
SELECT id, title FROM ideas
WHERE record_kind = 'live' AND visibility_status = 'published'
  AND (prompt_version IS NULL OR prompt_version <> 'idea-map-v2');
```

On 2026-12-21 production held three ideas, all submitted by the operator; if
any of them reads non-English after this release is live, refresh it from My
ideas.
