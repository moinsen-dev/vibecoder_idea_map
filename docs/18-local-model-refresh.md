# Idea Map — Local model refresh evaluation

Status: native macOS target accepted locally; Docker/Linux target configured
but not release-approved.
Evaluation date: 2026-08-11

## Decision

Idea Map now has two explicit local-model targets:

- `qwen3.5:4b-mlx` for native Ollama on Apple silicon, reached by the app
  container through `host.docker.internal` in `compose.mac.yaml`;
- `qwen3.5:4b` for the private Ollama service in normal and production Docker
  Compose.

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

The Docker runtime is pinned to official `ollama/ollama:0.32.5` at multi-arch
registry digest
`sha256:4dea9fb511947e24a84237bb636b0203abcb2ff0d3fbc7b4ff865deb91362131`.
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

1. confirm the pinned Ollama image and `qwen3.5:4b` artifact;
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

The Docker verification profile selects `qwen3.5:4b` by default:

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
