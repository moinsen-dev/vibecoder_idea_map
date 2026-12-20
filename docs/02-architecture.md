# Idea Map — Architecture

Status: implemented V1/schema-3 production runtime plus a local, non-live
schema-7 V2.1 implementation through a technical T5 candidate.
Verified-member publication, revocable project and organization proof,
transfer, private appeal, bounded operator controls, deletion, retention, and
restore-safe rights replay exist locally. T2 browser acceptance, automated T3/
T4 evidence, real local-model publication, and the production-shaped container
rehearsal are green. Controlled real-domain proof, qualified legal review,
deployment authorization, deployment, and public verification remain open.
Matching, distribution, and house promotion remain absent.

## Stack

- React, TypeScript, and Vite for the user interface.
- MapLibre GL JS with a local Natural Earth/world-atlas country dataset for the
  globe. No commercial tile service is required.
- A small Node.js HTTP API and background job runner in the same deployable
  application.
- SQLite on a persistent Docker volume.
- Ollama with schema-constrained output and two explicit local targets:
  `qwen3.5:4b-mlx` through native Ollama on Apple silicon, and `gemma4-e2b-ax41`
  (Gemma 4 E2B Q4_K_M with `num_thread 6`, `num_ctx 8192`) inside the private
  Docker Compose network on Linux. The model reads at most 12 000 characters
  of source text and returns at most three ideas (800 output tokens).
- Server-Sent Events for publication updates.
- Vitest for deterministic code tests and Playwright for real browser flows.

## Runtime topology

```text
browser
  -> app container :3000
       -> SQLite volume
       -> bounded public URL fetcher
       -> Ollama container :11434 (private network only)
```

On macOS development machines, `compose.mac.yaml` connects only to the native
host-local Ollama through Docker Desktop's `host.docker.internal` bridge and
selects the MLX artifact with its separate `MAC_OLLAMA_MODEL` override. This
preserves Metal acceleration without introducing a remote or paid provider.
The production/server topology remains fully containerized. Its configured
`gemma4-e2b-ax41` target is still a release gate: CPU-only Docker on the
development Mac missed the 90-second boundary with the earlier `qwen3.5:4b`
candidate. Measurements on the Hetzner AX41 (CPU only) are in
`docs/research/2026-12-19-ax41-lokales-modell.md`; the deployment host must pass the complete corpus and publication smoke before rollout.

The application serves built frontend assets and `/api/*` from one origin. It
runs one in-process worker, so no Redis or external queue is needed. SQLite is
the only canonical product state.

The founder corpus review is deliberately outside canonical server state. A
browser-local directory picker (with a directory-upload fallback) inspects only
bounded root README, `idea-map.json`, and package description files at detected
project/repository boundaries. It keeps folder paths as private context,
creates editable proposals in memory, and can download a user-approved local
manifest. It has no corpus API, network upload, database write, or publication
side effect. A later authenticated canary-ingestion endpoint requires its own
data, privacy, and acceptance contract.

## Data authority

`submissions` records URL, privacy-preserving client key, processing status,
decision, timestamps, and diagnostics that do not contain fetched page text.

`ideas` records the public fields defined by the product specification and a
foreign key to its submission.

`events` records append-only publication events used for SSE replay and local
statistics. Old events may be pruned without deleting ideas.

`client_limits` records HMAC client keys, counters, abuse score, and expiry.
Raw IP addresses and complete source documents are not stored.

`idea_reports` records correction, personal-data, rights, and legality reports.
Reporter email and details are optional and never returned by the public API.
Reports are protected by a separate three-per-hour pseudonymous network limit
and a 24-hour duplicate check per idea; there is no human-verification widget.

Schema version 9 lets the submitter manage their own ideas: every edit is a new
immutable revision with `revision_source` `submitter` (AI re-reads are `ai`,
operator changes `operator`), `ideas.interpretation` becomes
`submitter_edited`, `ideas.archived_by` separates a submitter withdrawal from
an operator archive (only the former can be restored by the submitter), and
`idea_refresh_requests` queues a new reading of the source that updates the
existing ideas by position without adding or removing any. A verified claim by
someone else takes these controls away from the submitter.

`server/public-read.ts` serves the public read surface for people and agents:
filtered `/api/ideas`, `/api/ideas/:id` with similar ideas, detailed
`/api/stats`, `/llms.txt`, `/robots.txt`, `/sitemap.xml`, `/feed.xml`,
`/openapi.json`, and `/i/:id`, which returns JSON for JSON clients and
otherwise the app shell with prerendered article, Open Graph and JSON-LD.
Only these paths carry `Access-Control-Allow-Origin: *` and spend the
in-memory read limit of 240 requests per minute per pseudonymous client key.

Schema versions 4–6 add the V2.1 private trust data foundation: member lifecycle
and policy events, private submission attribution and member limits,
organization control, project claims/challenges/evidence/transfers/events,
moderation appeals, and scoped privacy holds. The runtime uses these tables for
session, activation, protected publication, project/organization proof,
transfer, appeal, operator review, and account deletion. The old anonymous POST
returns `AUTH_REQUIRED` before side effects. Schema-2 claims are imported with
stable IDs; current reads and writes use `project_claims_v2`. The legacy
`connection_intents` foundation has no V2.1 HTTP mutation route.

Schema 7 adds a non-identifying, durable verified-member-gate marker so account
deletion can detach the actor without relabelling the publication as legacy.

## Acquisition boundary

The URL fetcher is the only component allowed to retrieve submitted sources.
For every initial URL and redirect it must:

- accept only HTTP(S), reject credentials, and canonicalize tracking params;
- resolve DNS and reject local, private, link-local, metadata, multicast,
  reserved, and unspecified IPv4/IPv6 destinations;
- pin the validated address for the request and preserve TLS SNI/Host;
- reject HTTPS-to-HTTP downgrade;
- enforce redirect, connection, response-time, raw-byte, decoded-byte, and MIME
  limits while streaming;
- identify the application with a contact-bearing User-Agent;
- never execute scripts or use a headless browser.

Readable HTML is reduced to title, metadata, and article-like text before the
AI sees it. Prompt-injection text cannot change the model schema, system
instruction, or lack of tools.

## AI boundary

The provider interface has a real Ollama adapter and a deterministic fake used
only by tests. Production and Compose configuration fail closed when the model
is unavailable. Ollama constrains decoding to the JSON schema and the response
is validated again before any database write. If the model returns no country,
the server forces location confidence to zero rather than inventing a map point.

The model output contains:

- `decision` and bounded reason code;
- zero or more ideas;
- per-idea title, summary, category, type, tags, optional country, optional city name, and confidence;
- `is_spam` for abuse scoring.

The model only names a city. Display coordinates are resolved server-side from
the offline GeoNames `cities15000` gazetteer (`server/data/`, CC BY 4.0, rebuilt
by `scripts/build-gazetteer.mjs`) by an exact country-and-name match in
`server/places.ts`; an unknown or mismatched city is dropped and the idea keeps
only its country. The model never supplies coordinates, and no geocoding
service is called. The operator can set or clear a position with
`set-idea-city`, `set-idea-location` and `clear-idea-location`.

AI classification never overrides hard URL policy, duplicate detection, schema
validation, rate limits, or global inference limits.

Project and organization proof acquisition reuses the same validated-address,
DNS/rebinding, redirect, HTTPS, MIME, timeout, and byte boundaries. A proof
token is returned once to the claimant and only its SHA-256 digest is stored.
Proof acquisition cannot enable a general production network bypass.

For a project hosted on Idea Map's own canonical domain, the origin has one
operator-only temporary response mechanism at the exact well-known path. It
reads a mode-`0600` regular file from the running container, accepts only a
syntactically valid project/organization token no older than 24 hours, checks
the configured public host, sends `text/plain` with `no-store`, and otherwise
returns 404. There is no HTTP write route; installation/removal is terminal-only
and the token never enters SQLite.

## Live view

Publication inserts an event in the same transaction as the ideas. `/api/events`
replays from `Last-Event-ID` and then streams new publication events. The UI
updates feed and metrics, adds a point, and creates a temporary CSS pulse
marker. Auto-rotation pauses while the pointer/touch interacts with the globe
and resumes after an idle delay. A small client-only angular model derives
release velocity from pointer samples, caps it, integrates longitude/latitude
with time-based damping, and softly reflects vertical velocity at the safe
camera limit. It has no server, persistence, or analytics path. Reduced-motion
keeps direct manipulation but disables idle and inertial after-motion.

## Security and privacy

- Trust proxy headers only when explicitly configured behind a known proxy.
- Validate the Cloudflare Access issuer, audience, RS256 signature, subject,
  and bounded verified email again at the origin; fixture identity is
  test-only and impossible in production configuration.
- Require JSON, exact configured Origin, `Sec-Fetch-Site: same-origin`, and a
  short-lived HMAC CSRF token bound to Access issuer/subject for mutations.
- Bind the submission and private actor attribution in one transaction after
  both member and pseudonymous network limits pass.
- Derive the client key with HMAC-SHA-256 and a required server secret.
- Normalize IPv6 to `/64`; expire client-limit records.
- Apply body limits, JSON validation, security headers, and output escaping.
- Do not log submitted page text, model prompts, raw IPs, or secrets.
- Keep the Ollama API and SQLite file off the public interface.
- Delete rejected or failed submissions after 30 days, publication events after
  30 days, resolved reports after 90 days, and HMAC abuse records after their
  existing 32-day expiry. Published submissions lose their HMAC client key
  after 32 days without deleting the public idea or its immutable revisions.
- Trust-foundation retention expires member counters and challenges, minimizes
  resolved evidence, and removes terminal claims, transfers, organization
  verifications/memberships, appeals, and account actions after their documented
  windows. A scoped hold can delay only its supported actor, claim, or appeal
  target; released/expired actor tombstones and unreferenced organizations are
  purged automatically.
- Allow an authenticated actor operation to cancel unpublished work, remove
  private identity/attribution, and revoke claim-management rights while
  preserving published ideas and immutable revisions. This is exposed only on
  authenticated `DELETE /api/account/me`.
- Keep appeal reasons, claimant identity, proof material, organization
  membership, and operator decisions out of public DTOs. Public trust output is
  a bounded allowlist of submission, AI-interpretation, and claim states.

## Operations

- `/api/health` distinguishes app/database readiness from optional model
  readiness.
- Docker healthchecks cover the app and Ollama.
- The SQLite volume survives application recreation.
- A documented backup command uses SQLite's backup mechanism and emits a
  mode-restricted manifest with schema/table counts, integrity result, SHA-256,
  and the snapshot-start replay boundary.
- Production backups use a checked 35-day rolling window. Retention pruning
  only targets exact `idea-map-YYYYMMDDTHHMMSSZ.sqlite` snapshots inside the
  configured backup directory.
- Restore operations bind the input to its schema-7 manifest and SHA-256, then
  preview and atomically replay the bounded post-snapshot JSONL rights journal.
  A second replay is required to prove idempotence before traffic reopens.
- Model download is an explicit one-time local operation, not a paid service.

## Dependency and performance budgets

- One web application container, one Ollama container, one data volume.
- No external analytics or runtime font request.
- Keep the globe interactive with 1,000 seeded point features on the reference
  development machine.
- Excluding remote fetch and inference, API reads should complete within 250 ms
  at the MVP data volume.
- Inference has a hard 90-second job timeout and queue concurrency of one by
  default.
