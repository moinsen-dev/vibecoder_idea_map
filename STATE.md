# Idea Map Project State — Schema-3 release branch

Last updated: 2026-08-08, Europe/Berlin.

## Executive state

This branch is the isolated V1/schema-3 release candidate. It was reconstructed
from the last accepted V1 runtime on top of local baseline `19092e0` and does
not contain the schema-4-through-7 V2.1 account/publication runtime from
`develop`. The only new runtime change in this release line makes the backup
tool safe to run against the last verified live schema-2 database before the
additive schema-3 migration.

The release candidate is locally green and container-tested. Production has
not changed. The last verified public database remains schema 2 with one
published idea and one immutable revision; public legal pages, reporting, and
the schema-3 retention/privacy operations are therefore not yet publicly
verified.

The local `develop` branch is separately at `78892e6` with the non-live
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
| Backup | schema-2 and schema-3 compatible; local restore proof green | local host timer documented; unattended encrypted off-host destination still missing |
| Optional Access account routes | origin JWT validation implemented | real Email OTP completion still a human gate |
| V2.1 verified publishing | deliberately absent | absent |

## Fresh release evidence

- `npm run check`: TypeScript client/server checks passed, 11 Vitest files and
  71 tests passed, and both builds passed. Vite emitted only the known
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

Detailed evidence and the exact release boundary are in
`docs/13-schema3-release-candidate.md`.

## Open production gates

1. Configure and prove an unattended encrypted off-host backup destination.
   The existing on-host timer and an earlier manual Mac copy do not satisfy
   this recovery gate.
2. Complete the Tailscale SSH reauthentication needed for operator access to
   `/opt/idea-map`, take a fresh schema-2 backup, copy it off-host, open the
   copy, and compare its manifest before changing the stack. The host resolves
   and requests the expected additional check, but no shell was opened.
3. Complete a real Cloudflare Access Email OTP sign-in and exercise one
   protected `/api/account/*` request. Automated JWT tests do not prove the
   live identity-provider flow.
4. Have the public legal text and controller/processor records reviewed for
   the actual schema-3 release. The implementation is not legal advice and a
   green test suite is not a legal-compliance certification.
5. Deploy only after gates 1–4, then verify health, schema 3, preserved public
   content, legal pages, Turnstile submission/reporting, privacy operations,
   restart persistence, and rollback readiness from the public origin.

## Next exact action

Establish the encrypted off-host destination and production shell path, then
run the documented pre-deploy backup/restore drill. Do not deploy the schema-3
image, change Cloudflare, or advance production to schemas 4–7 before those
operator gates pass.
