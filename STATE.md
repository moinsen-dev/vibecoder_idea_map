# Idea Map Project State

Last updated: 2026-08-08, Europe/Berlin.

## Executive state

The product MVP is implemented and the previously deployed Cloudflare/Hetzner
version is publicly reachable at `https://ideamap.moinsen.dev`. The current
workspace contains the newer schema-3 privacy/legal runtime plus a local
schema-7 V2.1 T1 data foundation and T2 verified-member publication vertical
slice. The V1 release passed its full 2026-08-07 acceptance run and a fresh
green 2026-08-08 regression rerun. T1/T2 now pass static, unit, API, migration,
retention, backup, build, and Compose checks. The new desktop and mobile
account screens render correctly, and targeted T2 account plus anonymous-report
flows are green at both widths. The complete post-change browser gate is not
green because unrelated headless GPU/VM load caused Playwright startup and
action-stability timeouts.
None of these local changes has been deployed. Production evidence in
`docs/08-cloudflare-release-readiness.md` describes the earlier schema-2
release and must not be used as proof that the local follow-up is live.

On 2026-08-08 the user approved `docs/10-v2-product-contract.md` as the next
product generation: a Verified Build Network with verified-member publishing,
separate creator/project claims, structured double-opt-in matching, project
distribution tools, and clearly labelled contextual Moinsen house promotion.
`docs/11-v2-trust-gate-implementation-plan.md` translates the V2.1 trust gate
into a dependency-ordered implementation, additive schema-4-through-6
migration, privacy, recovery, and release plan. Its T1 persistence foundation
is now implemented locally: verified-member lifecycle/policy state, private
submission attribution, organization and claim control, transfers, appeals,
holds, retention, deletion/job cancellation, legacy-claim mirroring, and
version-aware backups. T2 now adds verified Access email validation, pending
activation, actor-bound CSRF, member plus network limits, protected submission
and private status routes, anonymous-publication fail-closed behavior, account
deletion, and bounded public trust labels. The claim proof fetcher, V2 claim
actions, matching, distribution, reviewed public legal-text cutover,
deployment, and production verification have not occurred.

The user then confirmed the broader product problem playback for turning Idea
Map into a marketing, validation, and connection product. Current external
research, weighted qualification, and a skeptic review now recommend the
**Verified Project Graph** as the long-term vision and the narrower **Project
Signal Loop** as the first wedge. The recommendation is `VALIDATE`, with scores
Evidence 63, Pain 67, Profitability 58, and Feasibility 76. The user locked the
concept and authorized only the capped local `PROTOTYPE` envelope. Three
isolated clickable variants are now implemented and browser-verified locally:
Orbit, Signal Desk, and Guided Match. This is not field validation. Functional
alpha, runtime implementation, schema 8, spend, deployment, and production
change remain unauthorized. The current gate is product-owner variant
selection followed by five moderated comprehension sessions.

The repository has no initial commit or remote baseline. `git status` reports
`No commits yet on develop`, with all project files untracked. Preserve this
state until the user explicitly authorizes a baseline commit/push.

A read-only public check on 2026-08-08 confirmed healthy database and Ollama
status and one published idea. The three future legal URLs currently return an
HTTP 200 SPA shell, but the public bundle `index-DqNq8vlo.js` lacks the legal UI
marker contained in the local bundle. A 200 shell response must therefore not
be mistaken for deployment of the legal pages.

## Local versus live

| Area | Current local workspace | Last verified public deployment |
| --- | --- | --- |
| Database | Schema 7; V1 runtime plus non-live V2.1 T1/T2 foundation | Schema 2 |
| Core map/feed | Implemented and tested | Deployed and exercised |
| Explore and Stats | Implemented and tested | Deployed and exercised |
| Interpretation-first discovery | Implemented and tested | Deployed and exercised |
| Legal routes and footer | Implemented and tested | Not yet deployed |
| Correction/removal reports | Implemented and tested | Not yet deployed |
| Account deletion/privacy CLI | Implemented and tested | Not yet deployed |
| Bounded retention/35-day rotation | Implemented and tested | Local release not deployed |
| Off-host backup | Manual verified Mac copy exists | No unattended destination yet |
| V2 verified publishing | T2 route/UI cutover implemented locally; static/API checks green, browser acceptance open | Not implemented |
| V2 claims/matching/distribution | Claim/organization persistence only; matching/distribution absent | Not implemented |
| V2 Moinsen house promotion | Product contract only | Not implemented |
| V2.1 implementation/migration plan | T1 and T2 implemented locally; T3–T6 open | Not deployed |
| Project Signal Loop expansion | Three isolated local prototype variants implemented and browser-verified; recommendation remains `VALIDATE`; selection and field sessions open | Not implemented |

## Approved next product generation

`docs/10-v2-product-contract.md` now freezes these V2 decisions:

- browsing and public correction/rights/illegal-content reporting stay
  account-free;
- only a verified member can publish a new source;
- verified account, verified creator claim, verified organization, AI
  interpretation, and Moinsen promotion are different public signals;
- project ownership requires separate project-control evidence;
- matching uses explicit needs/offers and explainable reasons;
- contact handoff occurs only after mutual acceptance;
- public profiles are optional and private email remains private;
- distribution uses project pages, updates, share assets, badges, and minimal
  first-party aggregate attribution;
- Moinsen promotion is labelled, contextual, and separate from organic rank;
- open messages, comments, votes, third-party ads, behavioral tracking,
  payments, fundraising, and investment transactions remain outside scope.

The existing actor, identity, claim, and connection foundations remain useful
starting points, and local migrations 4–6 now add the T1 trust data model. They
do not satisfy the V2 contract by themselves. Runtime implementation must stay
additive and preserve stable idea IDs, immutable revisions, current rights
operations, and the local/live evidence boundary.

The approved V2.1 plan selects `/api/account/*` as the protected publication
surface, requires a verified Access email plus current terms/privacy/adult
records, keeps member and pseudonymous network limits together, labels
pre-cutover publications as legacy rather than inventing an actor, and uses a
bounded HTTPS well-known challenge plus reasoned operator fallback for project
control. Schema versions 4–6 and their transactional data operations now exist
locally. Migration 7 adds only the non-identifying durable submission-gate
marker needed to preserve truthful trust labelling after account deletion. T2
activates authenticated publication routes and the public trust surface;
actual challenge acquisition and V2 claim-control routes remain T3.

## Product expansion shaping and prototype — not a runtime implementation claim

`docs/12-product-expansion-discovery.md` records the confirmed problem and the
current recommendation. Supporting artifacts are under
`output/product-shaping/`:

- `01-discovery/source-ledger.md`: current competitor, user-language, price,
  regulation, and technical evidence with limitations;
- `01-discovery/qualification-scorecard.md`: weighted scores and the reason the
  recommendation remains `VALIDATE`;
- `01-discovery/skeptic-review.md`: cold-start, vanity-metric, trust,
  monetization, and third-party-attribution objections plus stop conditions;
- `02-shape/project-signal-loop.md`: the proposed thin loop, project-neighbor
  interaction, responsibility rule, legal gates, and 14-day concierge test;
- `idea-map-network-decision-room.html`: visually inspected decision state at
  desktop and mobile widths;
- `02-shape/project-signal-loop.excalidraw`: source-to-outcome flow with risk
  branches and an accessible text equivalent in the shape document.

The proposed loop is project page → verified intent → structured request →
mutual acceptance → completed useful test/conversation. The project-neighborhood
“party simulation” is a discovery mechanism within that loop, not a success
metric. The initial concept does not publish a third party's natural-person
name; it uses a source-backed organization/team or `responsibility not
established` until self-submission/verified claim or an implemented,
legally-reviewed GDPR Article 14 path exists.

The owner locked the concept and authorized only the local desktop/mobile
clickable prototype capped at two person-days and EUR 0. That prototype now
lives under `prototypes/project-signal-loop/` with the Orbit, Signal Desk, and
Guided Match directions. It is isolated from `src/`, the API, and SQLite. Five
moderated comprehension sessions remain the gate; schema 8, matching services,
live participants, public hosting, paid recruitment, outbound marketing,
functional alpha, and production remain unauthorized.

## Implemented product

- Responsive Live view with rotating MapLibre globe, pulse markers, feed, and
  live metrics.
- Explore and Stats views plus an interpretation card shown before opening the
  original source.
- Verified-member link intake with explicit policy activation, actor-bound
  CSRF, Turnstile, private member plus pseudonymous network limits, abuse
  scoring, duplicate handling, private job polling, and public SSE publication
  events. The legacy anonymous POST fails before downstream side effects.
- SSRF-safe source fetcher with DNS/rebinding, redirect, protocol, MIME, time,
  and byte limits. LinkedIn and other login-gated sources may legitimately be
  unreadable when they do not expose public article text.
- Local Ollama classification with strict schema validation, deterministic
  fixture mode for tests, and no paid inference dependency.
- Cloudflare Tunnel, Access Email OTP for `/api/account/*`, and origin-side JWT
  validation are provisioned for the earlier production release.
- Stable actors, auth identities, creator claims, and connection intents form
  the backward-compatible base for future creator/tester/investor links.
- Public `/impressum`, `/datenschutz`, and `/nutzungsbedingungen` routes with a
  persistent footer.
- Per-idea correction/removal reporting, bounded to three reports per hour and
  deduplicated per idea/client network for 24 hours.
- Operator commands to list/resolve reports, archive ideas, find actors, and
  cascade-delete an account.
- Local schema-7 trust operations for member activation/suspension/limits,
  atomic actor-bound submissions, organization verification, project claims,
  challenge/evidence state, transfers, appeals, scoped holds, and deletion.
  T1 persistence is now used by the bounded T2 account/publication slice; proof,
  claim-control, matching, and distribution services remain inactive.
- Local account/session UI for public browse, sign-in handoff, versioned
  activation, protected submission/polling, account deletion, and distinct
  legacy/verified-member, AI, and creator-claim trust labels. This is not live.

## Data contract

Migrations are additive and checksum-tracked:

1. Core submissions, ideas, revisions, events, inference limits, and abuse
   state.
2. Stable actors, authentication identities, creator claims, and connection
   intents.
3. Privacy/correction reports and their operator state.
4. Member lifecycle, explicit policy events, private submission attribution,
   member limits, and confidential account actions.
5. Organization membership/verification and project claim, challenge,
   evidence, transfer, and event history; legacy claims retain their IDs and
   require reverification.
6. Moderation appeals and narrowly scoped, expiring privacy holds.

Current retention defaults:

- rejected, unreadable, insufficient, failed, and AI-unavailable submissions:
  30 days;
- published submission client HMAC: anonymized after 32 days while keeping the
  idea and revisions;
- technical publication events: 30 days;
- inference counters and expired client limits: pruned after their window;
- resolved or dismissed reports: 90 days after resolution;
- expired member counters: after their expiry; finished claim challenges: 30
  days; resolved evidence URLs and organization proof digests: minimized after
  their deletion deadline;
- terminal project claims: 90 days, resolved appeals and account actions: 180
  days, unless a matching active scoped hold applies;
- verified production backup snapshots: rolling 35 days.

The app applies retention at startup and every six hours. Backup pruning runs
only after a fresh snapshot passes integrity verification and its manifest is
written. A database restore must be followed by replay of newer privacy and
removal requests before traffic is reopened.

## Fresh local verification

Evidence from 2026-08-07 after the privacy/legal implementation:

- `npm run check`: passed both TypeScript projects, 68 Vitest unit/API tests,
  client build, and server build.
- `npm run test:e2e`: 22 passed across desktop and mobile; 2 intentional
  project-specific skips.
- Accessibility checks found no serious or critical automated violations.
- Mobile and desktop legal pages and report flows were rendered and visually
  inspected with Playwright screenshots.
- Both normal and production Compose files passed syntax/config expansion with
  process-local dummy values for required secrets.
- A disposable schema-3 database produced a mode-restricted backup with
  `integrity_check=ok`, SHA-256 manifest, and correct 35-day pruning. Only the
  intentionally old matching snapshot and manifest were removed.
- The built Express server returned `200` for direct `GET` and `HEAD` requests
  to legal SPA routes.
- Temporary development and production-probe servers were stopped afterward.

The Vite build still reports a non-blocking large-chunk warning around the map
bundle. This is a performance improvement opportunity, not a known functional
failure.

Fresh diagnostic evidence from 2026-08-08:

- After T1, `npm run check` passed both TypeScript projects, all 78 Vitest
  unit/API/migration/retention/backup tests, and both builds. The existing
  non-blocking Vite large-chunk warning remains.
- Disposable database tests cover fresh schema 6, schema 2→6 and schema 3→6
  upgrades, foreign keys, `integrity_check`, stable ideas/revisions/reports,
  legacy-claim reverification, account deletion/job cancellation, scoped holds,
  claim conflicts/transfers, organization authority, appeals, and retention.
- Backup tests passed for both pre-V2 schema 2 and schema 6, including mode
  `0600`, manifest counts, SHA-256, `integrity_check`, protection of the fresh
  snapshot, and preservation of unrelated files during pruning.
- The first full `npm run test:e2e` run completed with 20 passed, 2 intentional
  project-specific skips, and 2 desktop publication/globe 45-second timeouts.
  A later full rerun after the V2.1 planning-only changes completed with all 22
  applicable cases passed and the same 2 intentional skips. No runtime code
  changed between these results. The worktree therefore has fresh green
  browser evidence, while the same-day timing variance remains an intermittent
  risk to diagnose before release automation treats the suite as stable.
- The post-T1 `npm run test:e2e` rerun was stopped after 1 pass and 3 desktop
  timeouts; 20 cases did not run. Failure snapshots showed the expected UI and,
  for the rejection case, the expected final rejection status, but Playwright
  missed its 45-second budget while unrelated long-running headless Chromium,
  VM, and GPU processes were saturating the host. No timeout was raised or
  product behavior weakened to mask this. This is not fresh green browser
  evidence and keeps the browser gate open.
- A read-only public check still returned healthy database and local Ollama
  status with one published idea. The public bundle remained the older bundle
  without the local legal/report markers.
- After T2, `npm run check` passed both TypeScript projects, all 95 Vitest
  unit/API/migration/retention/backup tests, and both builds. API coverage now
  proves anonymous zero-side-effect failure, exact activation versions,
  same-origin actor-bound CSRF, pending/suspended denial before Turnstile,
  independent member/network caps, private job ownership, bounded public trust
  metadata, account deletion, durable non-identifying publication
  accountability after deletion, and reporting of every idea visible in the
  fixture-only public feed.
- Normal, macOS, and production Compose files passed `config --quiet` with
  obvious process-local syntax values. No secret was written and no container
  or deployment was started.
- The updated activation panel was visually inspected at 1586×992 and 390×844.
  Targeted Playwright evidence is green at both widths for anonymous browsing
  with fail-closed publishing, current-policy activation, deliberate two-step
  account deletion, and account-free correction/rights reporting. The report
  path also exposed and closed a fixture-only visibility mismatch: every idea
  shown in the fixture public feed can now be reported, while production still
  excludes demo records.
- The required complete `npm run test:e2e` was attempted after these fixes. It
  was stopped after two desktop timeouts and one interrupted test; 27 of 30 did
  not run. The first two failures could not resolve elements that had passed in
  isolated runs, while OrbStack exceeded 300% CPU and multiple unrelated Chrome
  GPU processes each consumed roughly 55–65%. No timeout was raised and no
  application gate was weakened. This is not a green full-suite result, so the
  overall browser/release gate remains open.
- After the product-expansion documentation work, `npm run check` remained
  green with all 95 tests and both builds. The generated decision room was
  opened in a real browser at 1440×1000 and 390×844, visually inspected, and
  produced no console errors. The full `npm run test:e2e` completed with 18
  passed, 10 failed, and 2 intentional skips. Seven failures waited for the
  stale `/paste a link/i` locator even though the current visible placeholder
  is `Paste a public project link...`; two Explore failures used a strict text
  locator that now matches both visible `AI interpretation` trust labels. The
  remaining mobile report assertion passed immediately when rerun in isolation
  (`1 passed`). These are fresh suite/test-maintenance findings, not evidence
  that the product-expansion concept was implemented. The full browser gate
  remains red and must not be described as an application release pass.
- The bounded Project Signal Loop prototype is implemented only under
  `prototypes/project-signal-loop/`. Its dedicated TypeScript check and
  standalone Vite build pass. Orbit, Signal Desk, and Guided Match were each
  exercised in a real browser at 1440×1000 and 390×844, with fresh screenshots
  under `output/playwright/project-signal-loop-*.png`. The third-party intake
  and structured request → recipient decision → mutual acceptance → private
  handoff → useful-outcome path work locally. All three tested states have no
  horizontal overflow, no browser console errors, no Axe WCAG A/AA violations,
  and reduced motion disables the entrance/orbit/picker transitions. This is
  prototype evidence only and does not make the configured product E2E suite
  green or supply human market validation.

## Launch gates still open

1. Establish a recoverable Git baseline and remote only after explicit user
   authorization. There is currently no commit history.
2. Retain the current Hetzner processing agreement and Cloudflare DPA/account
   evidence in the operator records; verify the monitored privacy mailbox.
3. Select an always-available encrypted destination on the existing
   Headscale-connected infrastructure and automate the daily off-host copy.
   A copy on the development Mac is not an unattended disaster-recovery path.
4. Create and verify a fresh production backup, then deploy the local schema-3
   release. Confirm migration checksum, `user_version=3`, row counts, and
   `integrity_check=ok` before reopening normal operation.
5. Complete one real Cloudflare Access Email OTP sign-in. Redirect behavior is
   verified; the full human login remains an acceptance gate.
6. Exercise public legal routes, Turnstile submission, report creation,
   account deletion, mobile layout, restart persistence, and restore procedure
   after deployment.
7. Obtain a final legal review before treating the supplied texts as legal
   advice, especially if creator profiles or a relationship graph become
   publicly identifiable.
8. Re-run the complete browser suite in a non-saturated environment and
   diagnose any remaining publication/globe timing variance before treating
   one green run as release-level stability.
9. Finish the local T2 desktop/mobile browser gate, then implement the remaining
   V2 work in its approved dependency order without changing deployed public
   legal text ahead of actual behavior. The V2.1 account/claim trust gate ships with
   its matching retention, consent, moderation, AI-transparency, and legal
   changes. Matching, contact, marketing, attribution, and promotion ship only
   in their later phase with their own same-release privacy and legal changes.
10. Choose one Project Signal Loop prototype direction and run the five
    moderated comprehension sessions. Variant selection and observed human
    evidence remain separate from functional-alpha, field-pilot, commercial,
    and production authorization.

## Recommended next sequence

1. Choose Orbit, Signal Desk, or Guided Match, then run the five moderated
   comprehension sessions and record observed results without counting the
   simulated prototype data as market validation.
2. Re-run the full configured browser suite after the current host/GPU load is
   cleared; require desktop and mobile proof for anonymous browse/report,
   pending activation, active publishing, trust labels, deletion, responsive
   layout, accessibility, and the unchanged globe/feed flows.
3. Implement the bounded claim proof fetcher and move claim reads/actions to
   `project_claims_v2` under the T3 gate; the current V1 route only mirrors
   writes for compatibility.
4. Decide and authorize the Git baseline/remote operation.
5. Configure and test the encrypted off-host backup target over Headscale.
6. Implement matching/distribution only after verified claims, deletion,
   moderation, appeal, and consent operations pass.
7. Complete the same-release public privacy, terms, AI-transparency, DSA, retention,
   and qualified legal review.
8. Back up production, deploy the authorized V2.1 additive migrations and
   application, and run database, health, E2E smoke, OTP, legal, report, claim,
   account-deletion, restart, and restore gates. Connection and promotion
   gates remain later-phase work.
9. Update this file and `docs/08-cloudflare-release-readiness.md` with new live
   evidence; do not overwrite historical distinctions without proof.

## Resume commands

Local verification:

```bash
npm run check
npm run test:e2e
```

Local development:

```bash
cp .env.example .env
npm run dev
```

Production and privacy operations are documented in `deploy/README.md` and
`docs/09-privacy-compliance.md`. Required production secrets belong in the
operator environment, never in this file or the repository.
