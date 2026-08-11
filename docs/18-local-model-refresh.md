# Idea Map — Local model refresh evaluation

Status: candidate selection only; no runtime default, Compose file, production
model, public behavior, or privacy processor changed.
Review date: 2026-08-11

## Current proven baseline

Idea Map currently pins `qwen2.5:3b` through local Ollama. It receives only
bounded extracted source text, has no tools or network access, runs with
thinking disabled and temperature zero, and must return the existing JSON
schema. The last real-model corpus result remains `20/20`; one schema-7
publication smoke also passed. Those results remain the release baseline until
a replacement passes the same gates.

Qwen2.5 was released on 2024-09-19. The official
[`Qwen2.5-3B-Instruct` model card](https://huggingface.co/Qwen/Qwen2.5-3B-Instruct)
labels its weights `qwen-research`, not Apache 2.0. Idea Map does not distribute
those weights, and the repository's MIT license does not relicense them.

## Current official candidates

| Candidate | Official Ollama artifact | Download size | Weight license | Role in this evaluation |
| --- | --- | ---: | --- | --- |
| `qwen3.5:4b` | [Qwen 3.5 tags](https://ollama.com/library/qwen3.5/tags) | 3.4 GB | [Apache 2.0](https://huggingface.co/Qwen/Qwen3.5-4B) | Primary drop-in candidate |
| `qwen3.5:9b` | [Qwen 3.5 tags](https://ollama.com/library/qwen3.5/tags) | 6.6 GB | [Apache 2.0](https://huggingface.co/Qwen/Qwen3.5-9B) | Quality fallback if 4B misses the corpus |
| `qwen3.6:27b` | [Qwen 3.6 tags](https://ollama.com/library/qwen3.6/tags) | 17 GB | [Apache 2.0](https://github.com/QwenLM/Qwen3.6) | Not the first replacement: much larger and aimed primarily at agentic coding |

Qwen 3.5's small 4B and 9B weights were released in March 2026. Qwen 3.6 is
newer, but its official open-weight Ollama family starts at 27B. Idea Map's
task is bounded multilingual classification and schema-constrained extraction,
not repository-level coding, so model generation alone is not a sufficient
reason to accept the much larger footprint.

## Evaluation decision

Test `qwen3.5:4b` first. It is the closest current small-model successor, has a
clear Apache 2.0 weight license, and its 3.4 GB Ollama artifact is a bounded
increase over the installed 1.9 GB `qwen2.5:3b` artifact. If it does not match
the baseline, test `qwen3.5:9b`; do not jump directly to Qwen 3.6.

The development Mac has enough memory to run both Qwen 3.5 candidates, but
that does not prove acceptable production-server latency or memory use. The
production-shaped runtime must be measured independently.

## Required A/B gate

1. Keep `qwen2.5:3b` installed and record a fresh baseline run.
2. Pull only `qwen3.5:4b`; do not change any checked-in default yet.
3. Run the same full corpus with thinking disabled, temperature zero, the same
   schema, prompt, timeout, and bounded inputs.
4. Record exact match count, invalid-schema count, timeouts, warm latency,
   peak memory, and artifact size. A replacement must match `20/20`, return no
   malformed output, and remain inside the 90-second job boundary.
5. Run the authenticated real-model publication smoke and confirm that raw
   source/private fields do not enter SQLite, logs, or the public response.
6. Repeat on a production-shaped host or container before changing the
   production default.
7. Only after the gate passes, update every model default, Compose setup/pull
   command, health expectation, acceptance document, privacy model name, and
   release evidence in one reviewed change.

Suggested local comparison command after an operator starts Ollama and approves
the model download:

```bash
ollama pull qwen3.5:4b
OLLAMA_URL=http://127.0.0.1:11434 \
OLLAMA_MODEL=qwen3.5:4b \
AI_TIMEOUT_MS=90000 \
npm run ai:eval
```

No model was downloaded or selected by this review. Until the complete A/B
gate passes, `qwen2.5:3b` remains the supported and release-tested default.
