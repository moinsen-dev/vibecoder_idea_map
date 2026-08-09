# Idea Map Project State

Last updated: 2026-08-09, Europe/Berlin.

## Executive state

The `develop` runtime targets local schema 7 and contains the non-live V2.1 T1
trust foundation plus the T2 verified-member publication slice. T2 browser
acceptance is now complete: stale browser locators were corrected and the
agentic audit's confirmed modal-focus escape was fixed for the account and idea
dialogs. Commit `a9569ca` also closes the raw-JSON sign-in UX gap locally: the
account sign-in link returns through a validated relative URL, the app consumes
the one-time return marker, and the private account panel opens automatically.
None of schema 3–7, the legal/report UI, or T2 has been deployed.

A separate `release/schema3-v1` branch isolates the V1/schema-3 release from
the V2.1 runtime. Its code commit is `703ba8d`, its evidence update is
`87b9d4a`, and the annotated tag is
`schema3-release-candidate-20260808`. The locally pinned image is
`idea-map-schema3:20260808-rc03` with digest
`sha256:fc084d0a50a97caf6af2176ea8c17933e2e955c511e555950af433fa9be6398e`.
That image has passed a disposable schema-2 backup, schema-2-to-3 migration,
content-preservation, restart/HTTP, and schema-2 rollback drill.

Production remains unchanged. A fresh read-only public check on 2026-08-08
found healthy database and local Ollama status, one published idea, and the
expected `302` Cloudflare Access challenge on `/api/account/me`. The legal URLs
return the generic HTTP 200 SPA shell, but the served `index-DqNq8vlo.js`
bundle lacks the `Impressum`, `Datenschutzerklärung`,
`Nutzungsbedingungen`, and `Report or correct` markers. The last verified
database version remains schema 2.

On 2026-08-09 the operator completed the Tailscale SSH additional check. A
fresh read-only origin inspection confirmed the expected production host and
`/opt/idea-map`, three running services, healthy app and Ollama containers,
loopback-only app publication, schema 2 with `integrity_check=ok`, one
submission/idea/revision, initially zero actors, and no `idea_reports` table.
The daily backup timer is enabled and active. On 2026-08-09 a fresh fifth
on-host schema-2 snapshot, `idea-map-20260809T093242Z.sqlite`, was created
without changing application code, schema, or public content. Its manifest has
integrity `ok`, SHA-256
`b9273da68c8b47abb224ef45a9095df5de810ab52ce58116ad886e9e67545f9d`,
matching counts, and mode `0600` for snapshot and manifest.

The FileVault-protected operator Mac is now the selected zero-new-spend
off-host destination. The fresh snapshot was pulled over Tailscale SSH, opened
read/write in isolation, and independently verified for SHA-256, manifest
counts, schema 2, `integrity_check=ok`, one idea, and one immutable revision.
LaunchAgent `dev.moinsen.idea-map-offhost-backup` runs hourly catch-up pulls,
last exited `0`, retains only strictly named Idea Map snapshots for 35 days,
and leaves unrelated files outside its pruning set. This is unattended while
the Mac is online, not a 24/7 copy while it is powered off.

The Cloudflare API confirms one self-hosted Access application scoped exactly
to `ideamap.moinsen.dev/api/account/*`, a 24-hour session, one allowed
`onetimepin` identity provider, and one precedence-1 allow policy for verified
users. On a third, operator-timed attempt with the required browser window
active, the real Email OTP flow and protected `GET /api/account/me` request
reached the origin. The expected minimal private actor and authentication
identity were created. A read-only post-login probe confirmed schema 2,
`integrity_check=ok`, one unchanged idea/revision, one actor, and one identity.
The sanitized Access authentication API had not yet ingested the event when it
was queried immediately afterward; the origin write is the successful
end-to-end proof.

## Git and release boundary

- `develop`: local schema-7 T1/T2 code and completed local browser acceptance.
- Local account-return refinement: `a9569ca`.
- `release/schema3-v1`: frozen schema-3 V1 release candidate and recovery
  evidence; this is the only branch eligible for the first production release.
- Local baseline: `19092e0`, tagged `baseline-schema7-t2-20260808`.
- No Git remote is configured. Nothing was pushed and no container image was
  published to a registry.
- No production code, schema, Cloudflare configuration, or public content was
  changed during this run. The successful OTP proof created the expected
  minimal private actor and authentication identity in production.

## Fresh local verification

### `develop` / schema 7

- `npm run check`: both TypeScript projects, 17 Vitest files, 100/100 tests, and
  both builds passed. The existing Vite map-bundle size warning remains
  non-blocking.
- `npm run test:e2e`: 32 passed across desktop/mobile with two intentional
  project-specific skips.
- The protected session redirect now returns to the app and opens the private
  `Your Idea Map account` dialog. It removes the transient query marker instead
  of rendering a raw API response. Its focused desktop/mobile Playwright test
  passed 2/2.
- The Browser plugin exposed no connected browser instance, so the
  repository-authorized Playwright fallback captured and visually verified the
  pending account panel at 1586×992 and 390×844. Desktop emitted only headless
  WebGL `ReadPixels` performance warnings; no application console error was
  observed.
- Agentic audit `docs/agentic-testing/20260808T143411Z-rc01` confirmed one
  major accessibility defect: modal keyboard focus could escape to background
  controls.
- The shared focus trap, Escape handling, and trigger-focus restoration were
  implemented and regression-tested for both account and idea dialogs.
- Focused retest `docs/agentic-testing/20260808T145636Z-rc02` reported no
  findings. Both audit runs passed their project guards.
- The desktop and mobile account activation captures are stored under
  `output/t2-account-activation-desktop.png` and
  `output/t2-account-activation-mobile.png` and were visually inspected.
- The Mac off-host puller passed two focused regression cases: it verifies a
  fresh manifest/hash/database including idea revisions, recovers an abandoned
  lock, prunes only an expired strictly named snapshot, preserves an unrelated
  file, and fails closed before installation on a bad hash.

### `release/schema3-v1` / schema 3

- `npm run check`: 11 Vitest files, 71/71 tests, TypeScript, client build, and
  server build passed.
- `npm run test:e2e`: 24 passed across desktop/mobile with two intentional
  viewport-specific skips, including dialog focus containment/restoration.
- Normal, macOS, and production Compose expansion passed with process-local
  syntax-only values.
- RC03 backed up a schema-2 fixture with one published idea/revision, produced
  a mode-restricted snapshot plus SHA-256 manifest, and passed
  `integrity_check`.
- RC03 migrated the fixture to schema 3 without losing its idea/revision,
  served healthy APIs and legal SPA routes, then restored the checked snapshot
  byte-identically as schema 2.
- Desktop/mobile RC03 captures are committed on the release branch. Detailed
  evidence is in that branch's `docs/13-schema3-release-candidate.md`.

## Local versus live

| Area | Current local state | Last verified public state |
| --- | --- | --- |
| Database | schema 7 on `develop`; isolated schema-3 release branch | schema 2 |
| Core map/feed, Explore, Stats | tested on both branches | deployed and healthy |
| Legal pages/footer | implemented and browser-tested | old bundle; not deployed |
| Correction/removal reporting | implemented and browser-tested | not deployed |
| Retention/privacy CLI | implemented and tested | not deployed |
| Backup/recovery | schema-2/3 container drill green; Mac puller regression-tested | timer active; five on-host snapshots; fresh schema-2 copy independently verified on the FileVault Mac; hourly catch-up LaunchAgent exit 0 |
| Access | origin JWT tests green; exact app/policy/OTP IdP verified | Tailscale and real Email OTP/protected-origin request green |
| V2 verified publishing | T2 locally complete through browser acceptance, including post-login account return | absent |
| V2 proof claims/matching/distribution | persistence foundation only; runtime gates open | absent |
| Orbit/Signal Desk/Guided Match | isolated clickable prototypes only | absent |

## Approved product direction

`docs/10-v2-product-contract.md` remains the approved next generation:
account-free browse/reporting, verified-member publication, project-control
proof separate from email verification, explicit needs/offers, structured
double opt-in, private contact until mutual acceptance, and clearly labelled
contextual Moinsen promotion. Open messaging, comments, votes, behavioral
tracking, third-party ads, payments, fundraising, and investment transactions
remain outside scope.

T1/T2 do not implement the whole V2 contract. Claim proof acquisition and
claim-control actions are T3; reviewed V2 legal text, recovery rehearsal,
deployment, and public verification remain later gates. Matching,
distribution, marketing, and house promotion are outside the V2.1 trust-gate
implementation boundary.

The Project Signal Loop shaping work and the three Orbit, Signal Desk, and
Guided Match prototypes remain isolated under
`prototypes/project-signal-loop/`. They are comprehension prototypes, not
field validation or production runtime. Orbit is the current aesthetic
favorite, but no variant has passed the five moderated sessions required for
selection.

## Open production gates

1. Complete the legal/operator decisions in
   `docs/14-schema3-legal-release-review.md`, including the Article 13/14,
   DSA-classification, AI Act, provider-fact, and processor-record gates.
   Implementation tests do not certify legal compliance.
2. Apply any resulting text/data/workflow corrections additively and build a
   new frozen schema-3 release candidate if the executable release changes.
3. Only then deploy the pinned schema-3 branch, migrate 2→3, verify public
   legal/report/Turnstile flows at desktop/mobile, prove restart persistence,
   and retain the tested schema-2 rollback snapshot.

## Next exact action

Complete and record the bounded legal/operator decisions in
`docs/14-schema3-legal-release-review.md`. The technical off-host and restore
gate is green. Continue the deployable release from `release/schema3-v1`; do
not deploy `develop` or schemas 4–7.
