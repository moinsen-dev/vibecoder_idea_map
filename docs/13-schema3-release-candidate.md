# Schema-3 release candidate

Date: 2026-08-09
Branch: `release/schema3-v1`  
Source baseline: `19092e0`  
Public deployment changed: no

RC03 evidence below applies to commit `87b9d4a` and tag
`schema3-release-candidate-20260808`. Current branch commit `862dc4e` adds only
the verified Mac off-host puller and its test. A fresh application image must
be built and pinned after the legal/operator gate; do not treat the older
digest as evidence for the current branch.

## Purpose and boundary

This branch packages the accepted V1 runtime as a deployable schema-3 release
without the schema-4-through-7 V2.1 code on `develop`. It adds legal routes,
public correction/removal reporting, retention and privacy operations to the
last verified schema-2 production shape.

The release ceiling is enforced by `latestSchemaVersion === 3`. Opening a
schema newer than 3 fails closed. New public URL submissions remain
account-free and production Turnstile-protected. Cloudflare Access protects
only optional `/api/account/*` identity, claim, tester-intent, and account
deletion routes.

## Release-specific safety correction

The original schema-3 backup command counted `idea_reports` unconditionally.
That table does not exist in the documented live schema 2, so the required
pre-migration backup would fail. The candidate now:

- allows migration tests to stop at an explicitly validated schema target;
- records `null` for version-specific tables absent from a backup instead of
  failing the snapshot;
- proves schema-2 backup, schema-2-to-3 preservation, schema-3 backup integrity,
  manifest/hash creation, and pruning isolation with disposable databases.

No applied migration SQL or checksum was changed and no migration version was
reused.

## Reproducible evidence

| Gate | Result | Evidence |
| --- | --- | --- |
| Static/unit/build | pass | current branch `npm run check`: 12 files, 73/73 tests, both TypeScript projects and builds green |
| Browser | pass | `npm run test:e2e`: 24 passed, 2 intentional viewport-specific skips across desktop/mobile; modal focus stays contained and returns to its trigger |
| Visual | pass | inspected `output/schema3-release-desktop.png` and `output/schema3-release-mobile.png` |
| Compose | pass | normal, macOS overlay, and production config expansion with process-local syntax-only values |
| Image | pass | `idea-map-schema3:20260808-rc03`, digest `sha256:fc084d0a50a97caf6af2176ea8c17933e2e955c511e555950af433fa9be6398e` |
| Schema-2 preflight backup | pass | built image created mode-restricted SQLite snapshot, manifest, SHA-256, counts, and `integrity_check=ok`; schema-specific `reports` count is `null` |
| Schema 2→3 migration | pass | built image started healthy; one idea and one immutable revision survived; report table created; SQLite integrity remained `ok` |
| Rollback | pass | restored snapshot opened as schema 2 with idea/revision intact and SHA-256 equal to manifest |
| Public deployment | not run | production and Cloudflare remain unchanged |

The Docker build reports a heuristic warning because
`VITE_TURNSTILE_SITE_KEY` is passed as a build argument/environment value. A
Turnstile site key is intentionally public; no private Turnstile secret is
built into the image. Vite also reports the known non-blocking map-bundle size
warning.

## Production run order

1. Establish and test the encrypted off-host destination.
2. Complete a real Cloudflare Access Email OTP login against the current
   protected account path.
3. Take the fresh live schema-2 backup using this candidate's backup image.
4. Copy it off-host, open the copy read/write in isolation, require
   `integrity_check=ok`, compare its SHA-256 and manifest counts, and retain it
   for rollback.
5. Validate the real production Compose expansion without printing secrets.
6. Deploy the pinned image during a bounded maintenance window.
7. Require healthy database/model status, schema 3, preserved idea/revision
   counts, and a successful restart before reopening normal traffic.
8. Exercise `/impressum`, `/datenschutz`, `/nutzungsbedingungen`, public
   submission, per-idea report, and the protected Access route from the public
   origin at desktop and mobile widths.
9. On any failed invariant, stop the new stack, restore the checked schema-2
   snapshot, reapply privacy requests newer than that snapshot, and verify the
   old public behavior before reopening traffic.

## Remaining operator and human gates

- FileVault Mac off-host copy, hourly catch-up LaunchAgent, Tailscale SSH, and
  real Email OTP/protected-origin proof are green as of 2026-08-09;
- public legal text, service classification, and controller/processor records
  still require the bounded decisions in
  `docs/14-schema3-legal-release-review.md`; tests do not certify compliance;
- current branch tests and a fresh pinned image are required after that gate;
- no commit was pushed and no image was published to a registry.
