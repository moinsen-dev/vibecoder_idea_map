# Idea Map Project State — Schema-3 release branch

Last updated: 2026-08-09, Europe/Berlin.

## Executive state

This branch is the isolated V1/schema-3 release candidate. It was reconstructed
from the last accepted V1 runtime on top of local baseline `19092e0` and does
not contain the schema-4-through-7 V2.1 account/publication runtime from
`develop`. The only new runtime change in this release line makes the backup
tool safe to run against the last verified live schema-2 database before the
additive schema-3 migration.

RC03 is locally green and container-tested. The current branch additionally
contains the branch-neutral Mac off-host puller, but no post-change application
image has been pinned. Production has
not changed. The last verified public database remains schema 2 with one
published idea and one immutable revision; public legal pages, reporting, and
the schema-3 retention/privacy operations are therefore not yet publicly
verified.

The local `develop` branch is separately at `d38d1ca` with the non-live
schema-7 V2.1 T2 implementation and its completed browser acceptance. That
code is intentionally excluded from this release candidate so schema 3 can be
deployed and rolled back independently.

A fresh read-only public check on 2026-08-08 found healthy database and Ollama
status, one published idea, and a `302` Access challenge on
`/api/account/me`. The legal URLs return the generic HTTP 200 SPA shell, but the
currently served `index-DqNq8vlo.js` bundle contains none of the
`Impressum`, `Datenschutzerklärung`, `Nutzungsbedingungen`, or
`Report or correct` markers. This confirms that the schema-3 legal/report UI
has not been deployed; a 200 shell response is not release evidence.

On 2026-08-09, Tailscale SSH and the real Access Email OTP/protected-origin
request passed. A fresh production snapshot
`idea-map-20260809T093242Z.sqlite` was created without changing code, schema, or
public content. The FileVault Mac pulled and independently verified it for
SHA-256, manifest counts, schema 2, `integrity_check=ok`, one idea, and one
immutable revision. Hourly LaunchAgent
`dev.moinsen.idea-map-offhost-backup` last exited `0` and implements 35-day
catch-up retention while the Mac is online.

## Local versus live

| Area | Schema-3 release candidate | Last verified public deployment |
| --- | --- | --- |
| Git | isolated local release branch based on `19092e0` | no Git-based deployment evidence |
| Database | schema ceiling 3 | schema 2 |
| Core map, feed, Explore, Stats | implemented and verified | deployed and previously exercised |
| Public URL submission | account-free, Turnstile-protected in production | deployed without the schema-3 follow-up |
| Legal routes and footer | implemented and browser-verified | not verified live |
| Correction/removal reports | implemented and browser-verified | not verified live |
| Retention and privacy CLI | implemented and unit-tested | not verified live |
| Backup | schema-2 and schema-3 compatible; local restore proof green; Mac puller regression-tested | fresh schema-2 copy independently verified on FileVault Mac; hourly catch-up job exit 0 |
| Optional Access account routes | origin JWT validation implemented | real Email OTP and protected-origin request green |
| V2.1 verified publishing | deliberately absent | absent |

## Fresh release evidence

- `npm run check`: TypeScript client/server checks passed, 12 Vitest files and
  73 tests passed, and both builds passed. Vite emitted only the known
  non-blocking large-bundle warning.
- `npm run test:e2e`: 24 tests passed across desktop and mobile; two
  viewport-specific tests were intentionally skipped by project design.
- Desktop and 390 px mobile screenshots were inspected visually:
  `output/schema3-release-desktop.png` and
  `output/schema3-release-mobile.png`.
- Normal, macOS, and production Compose expansion passed with obvious
  process-local syntax-only values.
- The agentic browser audit's confirmed modal-focus finding is fixed in this
  branch; the regression test proves focus containment, Escape close, and
  trigger restoration at both widths.
- Local image `idea-map-schema3:20260808-rc03` was built with digest
  `sha256:fc084d0a50a97caf6af2176ea8c17933e2e955c511e555950af433fa9be6398e`.
- The built image backed up a disposable schema-2 database containing one
  published idea and one revision. The backup reported schema 2,
  `integrity_check=ok`, a SHA-256 manifest, counts `ideas=1`, `revisions=1`
  through direct restore inspection, and `reports=null` because that table is
  introduced only by migration 3.
- Starting the same image against that database migrated it to schema 3. Health
  was `ok`, the public idea API returned the preserved record, legal SPA routes
  returned HTTP 200 with security headers, and direct SQLite inspection showed
  `integrity_check=ok`, one idea, one revision, and an empty report table.
- Restoring the checked snapshot produced schema 2 again with the idea and
  revision intact and a byte hash matching the manifest.
- The added Mac off-host puller passed two focused cases for hash/database/
  revision verification, abandoned-lock recovery, pruning isolation, and
  fail-closed behavior on a bad hash.

Detailed evidence and the exact release boundary are in
`docs/13-schema3-release-candidate.md`.

## Open production gates

1. Complete the bounded decisions in
   `docs/14-schema3-legal-release-review.md`. The implementation is not legal
   advice and green tests are not a compliance certificate.
2. Apply any required changes and build/pin a fresh candidate; RC03 predates
   the current branch-level operations additions.
3. Deploy only after gates 1–2, then verify health, schema 3, preserved public
   content, legal pages, Turnstile submission/reporting, privacy operations,
   restart persistence, and rollback readiness from the public origin.

## Next exact action

Complete the legal/operator decisions in
`docs/14-schema3-legal-release-review.md`, then build a fresh pinned candidate.
Do not deploy, change Cloudflare, or advance production to schemas 4–7 before
that gate passes.
