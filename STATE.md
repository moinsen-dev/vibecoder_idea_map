# Idea Map Project State

Last updated: 2026-08-08, Europe/Berlin.

## Executive state

The `develop` runtime targets local schema 7 and contains the non-live V2.1 T1
trust foundation plus the T2 verified-member publication slice. T2 browser
acceptance is now complete: stale browser locators were corrected and the
agentic audit's confirmed modal-focus escape was fixed for the account and idea
dialogs. None of schema 3–7, the legal/report UI, or T2 has been deployed.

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

## Git and release boundary

- `develop`: local schema-7 T1/T2 code and completed local browser acceptance.
- `release/schema3-v1`: frozen schema-3 V1 release candidate and recovery
  evidence; this is the only branch eligible for the first production release.
- Local baseline: `19092e0`, tagged `baseline-schema7-t2-20260808`.
- No Git remote is configured. Nothing was pushed and no container image was
  published to a registry.
- No production host, Cloudflare resource, public bundle, or public database
  was changed during this run.

## Fresh local verification

### `develop` / schema 7

- `npm run check`: both TypeScript projects, 15 Vitest files, 95/95 tests, and
  both builds passed. The existing Vite map-bundle size warning remains
  non-blocking.
- `npm run test:e2e`: 30 passed across desktop/mobile with two intentional
  project-specific skips.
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
| Backup/recovery | schema-2/3 container drill green | on-host timer documented; unattended encrypted off-host target missing |
| Access | origin JWT tests green; public edge returns challenge | real Email OTP completion open |
| V2 verified publishing | T2 locally complete through browser acceptance | absent |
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

1. Choose and configure an unattended encrypted off-host backup destination.
   FileVault is enabled on this Mac, so a zero-new-spend Mac pull is possible
   when the Mac is online; a 24/7 managed target needs separate spend and
   credential approval.
2. Re-run the Tailscale SSH additional check. The production peer resolves and
   asks for human reauthentication, but no shell was opened.
3. From the authenticated production host, take a fresh schema-2 snapshot,
   copy it off-host, open it read/write in isolation, require
   `integrity_check=ok`, and compare manifest counts/hash.
4. Complete a real Cloudflare Access Email OTP login and exercise one protected
   `/api/account/*` request.
5. Review the public schema-3 legal text and current controller/processor
   records. Implementation tests do not certify legal compliance.
6. Only then deploy the pinned schema-3 branch, migrate 2→3, verify public
   legal/report/Turnstile flows at desktop/mobile, prove restart persistence,
   and retain the tested schema-2 rollback snapshot.

## Next exact action

Get the operator's choice of off-host destination and a live moment for the
Tailscale reauthentication plus Cloudflare Email OTP. Continue from
`release/schema3-v1`; do not deploy `develop` or schemas 4–7.
