# Idea Map production runbook

The public hostname is `ideamap.moinsen.dev`. The origin must be reachable only
through the outbound Cloudflare Tunnel or through the private Headscale network.
Do not expose container port 3000 on a public interface.

## Cloudflare resources

1. Remotely managed Tunnel `idea-map-headscale`
   (`9450f5df-378c-417a-9edd-45121cab8990`) routes
   `ideamap.moinsen.dev` to `http://app:3000`; the proxied DNS record already
   targets the tunnel.
2. Create a managed Turnstile widget for `ideamap.moinsen.dev`, `localhost`, and
   `127.0.0.1`.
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

`PUBLIC_ORIGIN` must be the exact deployed HTTPS origin. The claim responder
uses it to reject requests for any other host.

A local green config does not authorize deployment. Back up and verify the
live schema before applying the additive schema-3 migration.

Pull the model once and start the stack:

```bash
docker compose --env-file .env.production -f compose.production.yaml up -d ollama
docker compose --env-file .env.production -f compose.production.yaml exec ollama ollama pull hf.co/unsloth/gemma-4-E2B-it-GGUF:Q4_K_M
docker compose --env-file .env.production -f compose.production.yaml exec ollama ollama create gemma4-e2b-ax41 -f /modelfile
docker compose --env-file .env.production -f compose.production.yaml up -d --build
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
delete cascades through identities, claims, and connection intents. Published
ideas and immutable revisions remain unless separately archived or removed
through the rights process:

```bash
docker compose --env-file .env.production -f compose.production.yaml exec app \
  node dist-server/privacy-ops.js find-actor person@example.org
docker compose --env-file .env.production -f compose.production.yaml exec app \
  node dist-server/privacy-ops.js delete-actor ACTOR_ID
```

Before restoring a backup, retain the monitored privacy mailbox and the list of
requests received after the snapshot timestamp. After restore, reapply every
archive, correction, objection, and account deletion before reopening public
traffic.
