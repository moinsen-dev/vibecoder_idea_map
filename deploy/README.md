# Idea Map production runbook

The public hostname is `ideamap.moinsen.dev`. The origin must be reachable only
through the outbound Cloudflare Tunnel or through the private Headscale network.
Do not expose container port 3000 on a public interface.

## Cloudflare resources

1. Remotely managed Tunnel `idea-map-headscale`
   (`9450f5df-378c-417a-9edd-45121cab8990`) routes
   `ideamap.moinsen.dev` to `http://app:3000`; the proxied DNS record already
   targets the tunnel.
2. No Turnstile widget is used any more (removed 2026-12-20). If one still
   exists for `ideamap.moinsen.dev`, it can be deleted after the release that
   removes it is live. For agents to read the map, the zone's bot challenge must
   skip the public read paths listed in `AGENTS.md`; that is a live zone change
   and needs the user's yes.
3. The Access self-hosted application `Idea Map account actions` protects only
   `ideamap.moinsen.dev/api/account/*`; its policy uses the existing Email OTP
   identity provider. The main hostname stays public.
4. The application validates the Access JWT issuer, audience, signature, and
   expiry again at the origin. The non-secret issuer and audience are already
   recorded in `.env.production.example`.

## Temporary real-domain claim response

The application owns the exact public route
`/.well-known/idea-map-verification.txt`. It returns a non-cacheable
`text/plain` 404 unless a current proof token has been installed inside the
running app container. It accepts only the exact configured `PUBLIC_ORIGIN`
host, a valid Idea Map project or organization token, a private mode-0600
regular file, and a file no older than 24 hours. The normal SPA can therefore
never masquerade as proof.

After the claimant has issued a challenge, install its one-time value through
stdin. Never place the token in `.env.production`, a command argument, Git,
chat, screenshots, or shared logs:

```bash
read -r -s IDEA_MAP_CLAIM_TOKEN
printf '%s' "$IDEA_MAP_CLAIM_TOKEN" | \
  docker compose --env-file .env.production -f compose.production.yaml exec -T app \
  node dist-server/claim-proof-response.js install
unset IDEA_MAP_CLAIM_TOKEN
```

Check only the bounded state without printing the token:

```bash
docker compose --env-file .env.production -f compose.production.yaml exec app \
  node dist-server/claim-proof-response.js status
```

Run the authenticated Idea Map verification immediately. Whether it succeeds
or fails, remove the response afterward; expiry is a fail-safe, not cleanup:

```bash
docker compose --env-file .env.production -f compose.production.yaml exec app \
  node dist-server/claim-proof-response.js remove
```

Installing and removing a token does not change SQLite. Deploying the responder
code itself, however, is still a production application change and requires
the normal branch, backup, candidate, authorization, and public-verification
gates below.

## Server

Copy `.env.production.example` to a root-readable `.env.production`, fill the
secrets outside version control, then validate without starting:

```bash
docker compose --env-file .env.production -f compose.production.yaml config
```

`PUBLIC_ORIGIN` must be the exact deployed HTTPS origin. The three V2 policy
version variables must identify the reviewed terms, privacy text, and adult
declaration actually shipped in the same release; placeholder values are a
release blocker. A local green config does not authorize deployment. Back up
and verify the live schema before applying the additive migrations.

Before any V2.1 rollout, reproduce the local AI publication and
production-shaped schema-3→7 recovery gates:

```bash
OLLAMA_URL=http://127.0.0.1:11434 \
OLLAMA_MODEL=qwen3.5:4b-mlx \
AI_TIMEOUT_MS=90000 \
npm run ai:eval

OLLAMA_URL=http://127.0.0.1:11434 \
OLLAMA_MODEL=qwen3.5:4b-mlx \
AI_TIMEOUT_MS=90000 \
npm run ai:publication

npm run release:rehearse-v2
```

The publication smoke uses a controlled synthetic source and disposable local
identity/database. The release rehearsal creates a disposable schema-3 copy,
migrates it through schema 7, creates and verifies a backup/manifest, restores
it, and applies the same rights journal twice to prove idempotence. Neither
command reads or mutates production. Pin and run the compiled commands inside
the exact candidate image as recorded in
`docs/16-v21-local-release-candidate.md`; host-only success is insufficient.

Pull the Docker model once and start the stack only after the exact target host
has passed the 20/20 corpus and publication smoke within the 90-second job
boundary. The CPU-only Docker path on the development Mac is known not to meet
that boundary and is not production evidence. The Docker model is `gemma4-e2b-ax41`
(Gemma 4 E2B Q4_K_M with `num_thread 6`, `num_ctx 8192`, see
`deploy/ollama/gemma4-e2b-ax41.Modelfile`); measurements for the Hetzner AX41
are in `docs/research/2026-12-19-ax41-lokales-modell.md`.

```bash
docker compose --env-file .env.production -f compose.production.yaml up -d ollama
docker compose --env-file .env.production -f compose.production.yaml exec ollama ollama pull hf.co/unsloth/gemma-4-E2B-it-GGUF:Q4_K_M
docker compose --env-file .env.production -f compose.production.yaml exec ollama ollama create gemma4-e2b-ax41 -f /modelfile
docker compose --env-file .env.production -f compose.production.yaml up -d --build
```

Schema 10 (matching) also needs the local embedding model in the same Ollama
container. Without it the app still runs; similar-idea suggestions then fall
back to shared tags and categories and the indexer logs the failure.

```bash
docker compose --env-file .env.production -f compose.production.yaml exec ollama ollama pull embeddinggemma:300m
```

## Backup and restore gate

Create and verify a hot backup before every deployment and at least daily:

```bash
docker compose --env-file .env.production -f compose.production.yaml \
  --profile operations run --rm backup
```

Copy backups off-host with the operator's encrypted backup system. A deployment
is not complete until the newest backup has been opened in an isolated writable
directory, `PRAGMA integrity_check` returns `ok`, and the manifest counts match.

On the operator Mac, FileVault must be on. Install the hourly catch-up puller
from the repository checkout with:

```bash
node deploy/macos/install-offhost-backup.mjs
```

The LaunchAgent reads the newest strictly named snapshot and manifest over
Tailscale SSH, verifies SHA-256, schema, manifest counts, SQLite integrity, and
immutable idea revisions before installing the copy mode `0600`. It retains
verified snapshots for 35 days and prunes only matching Idea Map snapshot
names; unrelated files are never part of its pruning set. A Mac that was
offline catches up on the next hourly run. The latest verification receipt is
stored at:

```text
~/Library/Application Support/Idea Map Backup/backups/latest-verification.json
```

This zero-new-spend destination is encrypted and unattended while the Mac is
online. It is not a 24/7 destination while the Mac is powered off; moving to
managed storage remains a separate budget and credential decision.

On the Headscale host, install the included daily timer after the first manual
backup succeeds:

```bash
install -m 0644 deploy/systemd/idea-map-backup.service /etc/systemd/system/
install -m 0644 deploy/systemd/idea-map-backup.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now idea-map-backup.timer
```

Production sets `BACKUP_RETENTION_DAYS=35`. After a new snapshot passes its
integrity check and manifest is written, the backup command deletes only older
matching Idea Map snapshots and their manifests. Keep the automated off-host
copy encrypted and apply the same maximum retention there.

## Privacy operations

Reported contact requests (schema 10) are reviewed with
`list-connection-reports` and closed with `resolve-connection-report ID`; the
blocking person stays blocked.

Public reports are stored without exposing reporter details in API responses.
Review them from the application container:

```bash
docker compose --env-file .env.production -f compose.production.yaml exec app \
  node dist-server/privacy-ops.js list-reports
docker compose --env-file .env.production -f compose.production.yaml exec app \
  node dist-server/privacy-ops.js archive-idea IDEA_ID
docker compose --env-file .env.production -f compose.production.yaml exec app \
  node dist-server/privacy-ops.js resolve-report REPORT_ID resolved
```

For `kind: "illegal"`, `details` is a confidential `dsa-notice-v1` JSON
envelope. The joined operator result also supplies the exact idea and public
source URL. Record the report reference in the monitored mailbox. When an
email address is present, manually acknowledge the notice and later send the
outcome, reason, and available redress routes before resolving it. The narrow
child-sexual-abuse/exploitation exception intentionally stores no reporter name
or email. Never paste notice contents into Git, tickets, logs, screenshots, or
model prompts.

For an account erasure request, first locate the actor and then delete it. The
delete cancels queued/processing member submissions, removes private submitter
attribution, deidentifies personal claims and appeals, and invalidates the
verification and claims of an organization that loses its sole active owner.
Published ideas and immutable revisions remain unless separately archived or
removed through the rights process. Record the corresponding rights-replay
journal entry before executing the mutation:

```bash
docker compose --env-file .env.production -f compose.production.yaml exec app \
  node dist-server/privacy-ops.js find-actor person@example.org
docker compose --env-file .env.production -f compose.production.yaml exec app \
  node dist-server/privacy-ops.js delete-actor ACTOR_ID
```

Trust and moderation operations use opaque IDs, bounded reason codes, HTTPS
evidence URLs, and SHA-256 digests. Raw proof tokens, email addresses, free-form
evidence, and reporter details must not enter command history or shared logs:

```bash
node dist-server/privacy-ops.js list-claims pending
node dist-server/privacy-ops.js revoke-claim CLAIM_ID control_lost
node dist-server/privacy-ops.js list-appeals pending
node dist-server/privacy-ops.js resolve-appeal APPEAL_ID resolved decision_changed
node dist-server/privacy-ops.js list-organization-verifications pending
node dist-server/privacy-ops.js resolve-organization-verification VERIFICATION_ID revoked domain_control_lost
node dist-server/privacy-ops.js suspend-member ACTOR_ID risk_review 2026-08-20T12:00:00Z
node dist-server/privacy-ops.js reinstate-member ACTOR_ID review_complete
node dist-server/privacy-ops.js create-hold claim CLAIM_ID active_dispute 2026-08-20T12:00:00Z 2026-09-20T12:00:00Z HOLD_ID
node dist-server/privacy-ops.js list-holds active
node dist-server/privacy-ops.js set-idea-location IDEA_ID DE 53.55 9.99   # operator-curated city-level display position (rounded to 0.01°)
node dist-server/privacy-ops.js clear-idea-location IDEA_ID
node dist-server/privacy-ops.js release-hold HOLD_ID
node dist-server/privacy-ops.js preview-retention
node dist-server/privacy-ops.js run-retention
```

Always compare `preview-retention` with the expected policy classes before
running retention. A hold must name only the necessary actor, claim, or appeal,
use an independently journalled hold ID, and have both review and expiry dates.

## Post-restore rights replay

Maintain an access-controlled, append-only JSONL rights journal outside the
SQLite database, repository, web root, and snapshot directory. Record the
request before executing its live mutation. Each line contains only a unique
opaque request ID, an ISO timestamp, an allowlisted action and opaque target
IDs/bounded reason codes. Supported action shapes are:

```json
{"version":1,"requestId":"REQ-001","occurredAt":"2026-08-09T12:00:00Z","action":"archive_idea","ideaId":"IDEA_ID"}
{"version":1,"requestId":"REQ-002","occurredAt":"2026-08-09T12:01:00Z","action":"delete_actor","actorId":"ACTOR_ID"}
{"version":1,"requestId":"REQ-003","occurredAt":"2026-08-09T12:02:00Z","action":"resolve_report","reportId":"REPORT_ID","status":"resolved"}
{"version":1,"requestId":"REQ-004","occurredAt":"2026-08-09T12:03:00Z","action":"set_claim_status","claimId":"CLAIM_ID","status":"revoked","decisionCode":"control_lost"}
{"version":1,"requestId":"REQ-005","occurredAt":"2026-08-09T12:04:00Z","action":"resolve_appeal","appealId":"APPEAL_ID","status":"resolved","decisionCode":"decision_changed"}
{"version":1,"requestId":"REQ-006","occurredAt":"2026-08-09T12:05:00Z","action":"set_organization_verification_status","verificationId":"VERIFICATION_ID","status":"revoked","decisionCode":"domain_control_lost"}
{"version":1,"requestId":"REQ-007","occurredAt":"2026-08-09T12:06:00Z","action":"suspend_member","actorId":"ACTOR_ID","reasonCode":"risk_review","reviewAt":"2026-08-20T12:00:00Z"}
{"version":1,"requestId":"REQ-008","occurredAt":"2026-08-09T12:07:00Z","action":"reinstate_member","actorId":"ACTOR_ID","reasonCode":"review_complete"}
{"version":1,"requestId":"REQ-009","occurredAt":"2026-08-09T12:08:00Z","action":"create_privacy_hold","holdId":"HOLD_ID","targetKind":"claim","targetId":"CLAIM_ID","reasonCode":"active_dispute","reviewAt":"2026-08-20T12:00:00Z","expiresAt":"2026-09-20T12:00:00Z"}
{"version":1,"requestId":"REQ-010","occurredAt":"2026-08-09T12:09:00Z","action":"release_privacy_hold","holdId":"HOLD_ID"}
```

During recovery, keep public traffic and all mutations closed. Restore the
snapshot bytes and matching manifest without starting the application. Export
from the authoritative journal every entry newer than the manifest's
`snapshotStartedAt`; including an action already captured by the online backup
is safe because replay is idempotent. Preview first:

```bash
node dist-server/privacy-ops.js replay-rights \
  /secure/idea-map-SNAPSHOT.sqlite.manifest.json \
  /secure/rights-after-snapshot.jsonl
```

The preview fails closed unless the database bytes match the manifest SHA-256,
the snapshot is schema 7 with `integrity=ok`, and every line, timestamp and
request ID is valid. Apply only after comparing its action counts to the
privacy mailbox, then immediately run the same command a second time:

```bash
node dist-server/privacy-ops.js replay-rights \
  /secure/idea-map-SNAPSHOT.sqlite.manifest.json \
  /secure/rights-after-snapshot.jsonl --apply
```

The first apply is one database transaction and ends with
`integrity_check=ok`. The second must report zero newly applied actions. Verify
the expected archived content, deleted identities, revoked claims,
organization state, reports, appeals and suspensions by opaque ID before
reopening traffic. A hash mismatch, missing target, state conflict, invalid
line, partial journal export or non-idempotent second run blocks recovery.
