# Idea Map V2.1 — Trust Gate Implementation and Migration Plan

Status: T1/T2, automated T3, technical T4, and a local technical T5 candidate
are green; controlled proof, qualified legal review, deployment authorization,
deployment, and public verification remain open
Plan date: 2026-08-08  
Product authority: `docs/10-v2-product-contract.md`  
Current-state authority: `STATE.md`

## Objective

Deliver the smallest safe V2 release in which every **new** publication is
privately attributable to an active verified member, while project ownership
requires separate revocable proof. Public browsing and public correction,
rights, personal-data, illegal-content, and scam reporting remain available
without an account.

This plan implements V2.1 only. It deliberately stops before matching,
connections, public member profiles, distribution analytics, marketing,
share assets, or Moinsen house promotion. Those features depend on the trust
and deletion foundations here and remain V2.2/V2.3 work.

## Current foundation and migration boundary

The plan starts from these verified repository facts:

- local schema target is version 8 (migration 8 adds operator-curated city-level display
  coordinates and is independent of the trust gate); the last verified public database is
  schema 2;
- `actors` and `auth_identities` already map a Cloudflare Access issuer and
  subject to a durable private actor;
- `idea_claims` and `connection_intents` are schema-2 foundations, but their
  current routes create only an unverified pending creator claim and a single
  tester intent;
- `POST /api/submissions` and `GET /api/submissions/:id` are currently public;
- Cloudflare Access currently applies only to `/api/account/*`, with JWT
  verification repeated by the Express origin;
- stable idea IDs, immutable `idea_revisions`, source provenance, public
  reports, retention, backup integrity, and post-restore rights replay must
  survive the change;
- the repository has no `HEAD` or remote, and the V2 work must not create,
  commit, push, deploy, or publish a baseline without separate authorization.

Migrations are additive and checksum-tracked. Versions 1–3 were not edited.
The local implementation uses versions 4–7 described below. Migration 7 is the
T2 corrective marker needed to retain non-identifying publication
accountability after private actor deletion. A release may
apply all missing migrations in order, but production must first receive
and verify the already prepared schema-3 privacy release as its own operator
gate. V2 must not use a schema-2-to-V2 jump as a shortcut around that gate.

Initial implementation checkpoint, 2026-08-08: migrations 4–7, typed
transactional database operations, retention, deletion/job cancellation,
V1-claim mirroring, version-aware backup manifests, and disposable 0→7, 2→7,
and 3→7 migration tests are present locally. The T2 account/publication
read/write cutover is implemented.

Implementation checkpoint, 2026-08-09: T2 browser acceptance is green. The
local runtime now uses `project_claims_v2`, performs bounded project and
organization proof, resolves conflict/withdrawal/revocation/transfer states,
provides private management and appeal UI, and exposes bounded operator
commands. Account deletion and organization revocation remove dependent rights.
Retention covers every active schema-7 trust class, and a SHA-bound,
transactional, idempotent JSONL replay can reapply post-snapshot rights actions.
The connection-intent foundation is dormant and has no V2.1 HTTP write route.
The local T5 real-model/container/recovery candidate is green. Controlled proof
on a real test domain, qualified legal review, deployment authorization,
deployment, and public exercise remain open.

## Locked implementation decisions

### 1. Meaning of verified member

A member may publish only when all of these are true:

1. Cloudflare Access supplied a valid origin-verified JWT with a stable issuer,
   subject, and non-empty normalized email claim.
2. The actor has an active `member_accounts` row.
3. The current terms version was explicitly accepted.
4. The current privacy notice version was explicitly acknowledged.
5. The member explicitly declared that they are an adult.
6. The account is not suspended and neither the account limit nor the existing
   pseudonymous network limit is blocked.

The Cloudflare Access application must permit only Email OTP or an approved
identity provider whose email claim is actually verified. A merely present
email string from an unreviewed provider is not enough. The selected Access
policy and one real OTP flow are operator acceptance evidence, not facts the
origin can infer from the claim alone.

This proves control of the Access identity and mailbox. It does not prove a
legal identity, expertise, organization authority, source authorship, or
project ownership.

### 2. Authenticated publication route

New submissions use `POST /api/account/submissions`; status polling uses
`GET /api/account/submissions/:id`. Both routes authenticate at the origin,
require the active-member state, and authorize the submission against its
private actor link.

After the cutover, anonymous `POST /api/submissions` fails closed with the
bounded `AUTH_REQUIRED` response and must not queue, fetch, classify, or
publish anything. The public ideas, stats, events, health, legal, and report
routes stay public. The old public status route must not expose a newly
authenticated member's submission state; the UI moves to the account route.

Cloudflare Access remains scoped to `/api/account/*`. This avoids putting the
whole application behind Access and lets the existing edge policy protect the
new mutation route. Origin JWT verification remains mandatory even when the
edge policy is configured.

### 3. Legacy publication treatment

Pre-cutover published ideas are not retroactively assigned to a member and are
never laundered through a synthetic or operator account. Their stable IDs and
revisions remain intact. Public trust metadata labels them as
`legacy_unverified_submitter`; new V2 records use
`verified_member_submitter`. Neither state identifies the private submitter.

The V2 acceptance phrase “every public submission is bound to a verified
member” therefore means every submission accepted after the recorded trust
gate cutover. Legacy content remains visibly distinguishable until archived
or independently claimed.

### 4. Account activation and request integrity

`GET /api/account/me` may provision a pending private actor but cannot silently
accept policies or activate publishing. `POST /api/account/activation`
requires explicit true values for terms acceptance, privacy acknowledgement,
and adult declaration plus exact current policy versions.

Every account mutation requires JSON, a configured same-origin `Origin`, and a
short-lived `X-Idea-Map-CSRF` token returned by the account session endpoint.
The token is HMAC-bound to the authenticated issuer/subject and expiry and is
never logged or persisted. Production fails closed when the public origin,
Access configuration, or HMAC secret is absent.

### 5. Submission accountability and limits

Each new submission receives exactly one private actor link in the same
transaction as the queued submission. The transaction also consumes both:

- the existing privacy-preserving client-network allowance; and
- a private member allowance with `new`, `standard`, or `restricted` tier.

The initial product limits are conservative: a newly activated member receives
3 submissions per rolling hour and 10 per rolling day, while an operator may
move an account to a stricter or standard tier through a reasoned action. No
numeric trust score is public. A network block or member block denies the
request; passing one limit never bypasses the other.

Deletion cancels a member's queued or processing submissions before removing
the actor. Published projects and revisions survive, but the private submitter
link cascades away unless an active legal dispute has produced a documented
hold. No deleted actor can leave an anonymously processing job behind.

### 6. Project-control proof

Email verification alone never verifies a creator or organization claim. The
first automated claim method is an HTTPS well-known challenge on the project's
canonical source host:

`https://<canonical-host>/.well-known/idea-map-verification.txt`

The server returns a one-time token once, stores only its SHA-256 digest,
expires it after 24 hours, and accepts a response only when the bounded proof
fetch returns the exact token as `text/plain` within 4 KiB. Verification must
reuse the URL policy's DNS, rebinding, redirect, protocol, timeout, and byte
controls. Redirects off the validated host and HTTPS-to-HTTP downgrade fail.
Fixture support must remain test-only and must not create a production network
bypass.

For projects whose canonical source is not controlled by the claimant, the
operator may use a bounded manual method based on an official repository or
project-controlled URL. Manual evidence is a URL, method, digest, decision
code, and short confidential note—not arbitrary uploaded identity documents.
The raw challenge or evidence is removed within 30 days after resolution.

An organization additionally proves its own domain through an organization
well-known challenge and has at least one accountable active member recorded
as owner or administrator. Project proof and organization-domain proof remain
separate decisions.

### 7. Claim state, conflict, transfer, revocation, and appeal

The schema-2 `idea_claims` table is retained as immutable legacy input. Runtime
V2 claim state lives in new tables and imports existing rows without changing
their IDs or inventing verification. Existing `verified` rows, if any, become
`needs_reverification`; pending/rejected/revoked rows retain their meaning.

Only one active verified controlling claim may exist per project. Concurrent
verification uses a database transaction and unique partial index. A conflict
stays pending for operator review and never exposes either claimant publicly.

A verified controller can initiate a seven-day transfer to another active
member or verified organization. The recipient must accept; one transaction
revokes the old controlling claim and activates the new claim while preserving
both audit records and all idea revisions. Revocation immediately removes
management rights and the public verified badge. Rejection, suspension,
revocation, and transfer denial return bounded reason codes and expose an
authenticated appeal route.

### 8. Public trust representation

Public idea payloads add one bounded `trust` object rather than exposing
private account or evidence fields:

- `submission`: `legacy_unverified_submitter` or
  `verified_member_submitter`;
- `interpretation`: `ai_generated`;
- `claim`: `unclaimed`, `pending`, `verified_creator`,
  `verified_organization`, or `revoked`;
- optional opted-in claimant display name and public claim link only for an
  active verified claim.

The interface renders different copy and accessible names for “verified
member submission”, “verified creator”, “verified organization”, and
“AI-generated interpretation”. A pending claim never publishes claimant
identity. No promotion field or visual treatment is added in V2.1.

## Additive schema plan

### Migration 4 — member trust and authenticated attribution

Add:

- `member_accounts`: one row per person actor, status
  `pending|active|suspended|deleted`, private limit tier, reason code, and lifecycle
  timestamps;
- `account_policy_events`: append-only terms acceptance, privacy notice
  acknowledgement, adult declaration, and future marketing-consent events with
  policy version and timestamp; marketing is not collected in V2.1;
- `submission_actors`: one private submitter link per submission, cascading on
  actor deletion without deleting the submission or idea;
- `member_limits`: private rolling member counters, expiring blocks, and tier;
- `account_actions`: confidential suspension, reinstatement, deletion, and
  operator-reason events.

Add only indexes required for actor lookups, status checks, retention, and
submission ownership. Do not add public email, raw IP, or source text fields.

### Migration 5 — verifiable project and organization control

Add:

- `organization_memberships`: accountable member-to-organization roles and
  active/revoked state;
- `organization_verifications`: domain, proof method/digest, status, decision
  code, and lifecycle timestamps;
- `project_claims_v2`: project, claimant actor, claimant kind, claim state,
  method, bounded decision code, and verification/revocation timestamps;
- `claim_challenges`: one-time digest, predetermined proof URL, expiry,
  attempt count, and consumption timestamp;
- `claim_evidence`: minimized method, official URL, digest, resolution and
  deletion deadline; no uploaded document or mailbox token;
- `claim_transfers`: source claim, target actor, expiry, acceptance, and final
  state;
- `claim_events`: append-only state transitions with actor/operator source and
  bounded reason code.

Import schema-2 claim rows in the migration transaction. Preserve original
claim IDs. Do not read or write `idea_claims.evidence_json` after cutover.
Create a unique partial index that permits only one active verified controller
per project.

### Migration 6 — appeals, retention, and restore-safe operations

Add:

- `moderation_appeals`: claim, content, or account target, private appellant,
  bounded reason, status, decision code, and timestamps;
- `privacy_holds`: narrowly scoped actor/claim target, operator reason,
  expiration/review date, and timestamps;
- retention indexes for expired challenges, resolved evidence, inactive
  claims, and resolved appeals.

Extend retention results with separate counts for expired claim challenges,
removed claim evidence, expired member counters, and resolved appeals. Holds
may delay deletion only for the named record and require an expiry or review
date; they cannot retain an entire account by default.

### Migration 7 — durable non-identifying submission accountability

Add `submission_accountability`, keyed only by submission, with the bounded
`verified_member` gate value and recorded timestamp. Backfill it from existing
private `submission_actors` rows during migration. New actor-bound submissions
write the private attribution and this marker in the same transaction. Account
deletion removes the private actor link but not this public-truth provenance;
the marker contains no actor, email, IP, or evidence data.

## API and service plan

### Account/session routes

- `GET /api/account/session`: authenticate, require a verified email, upsert
  the actor/member account, return private account state and CSRF token.
- `GET /api/account/me`: return the same private state without activating it.
- `POST /api/account/activation`: record the three explicit current-version
  policy events and activate the account.
- `DELETE /api/account/me`: cancel active jobs, detach private attribution,
  revoke claim-management rights, delete private account/profile/identity data,
  and return no content.
- `POST /api/account/appeals`: create one bounded appeal for a visible reasoned
  restriction.

Account responses never include operator notes, raw evidence, other members,
or a public email field.

### Submission routes

- `POST /api/account/submissions`: require active member, CSRF, Turnstile,
  member limit, network limit, URL policy, duplicate and queue checks; insert
  submission plus actor link atomically.
- `GET /api/account/submissions/:id`: require ownership of that submission;
  return the existing bounded state and published ideas.
- `POST /api/submissions`: return `401 AUTH_REQUIRED` after cutover without
  calling Turnstile, rate counters, fetcher, AI, or queue.
- `GET /api/submissions/:id`: do not return V2 member-bound submission state;
  retain only the explicitly documented legacy compatibility behavior needed
  during the cutover and remove it after outstanding legacy jobs expire.

### Claim and organization routes

- `POST /api/account/ideas/:id/claims`: create or resume a V2 claim without
  asserting ownership.
- `POST /api/account/claims/:id/challenge`: issue one well-known challenge and
  return its token once.
- `POST /api/account/claims/:id/verify`: run the bounded proof fetch and record
  the result.
- `DELETE /api/account/claims/:id`: withdraw or revoke the member-controlled
  claim as permitted by its state.
- `POST /api/account/claims/:id/transfers` and
  `POST /api/account/claim-transfers/:id/accept`: perform double-opt-in transfer.
- organization creation, membership, domain challenge, and domain verification
  routes remain under `/api/account/organizations/*` and require an accountable
  active member.

All writes use actor authorization and CSRF. Public `GET /api/ideas` exposes
only the bounded trust object. Claim tokens, proof URLs that are not already
public project fields, email, notes, decisions about other claimants, and
appeal details stay private.

### Operator operations

Extend the existing privacy/operations CLI with opaque-ID commands for:

- list pending claims and organization verifications;
- approve or reject a bounded manual claim method;
- revoke a claim with a reason code;
- suspend or reinstate an actor with a reason code and review date;
- list and resolve appeals;
- inspect and expire privacy holds;
- preview and run V2 retention.

Commands displaying private evidence or email remain terminal-only and must
warn against copying results into issues, prompts, screenshots, or handoffs.

## User-interface plan

The map, feed, metrics, and public report flow remain the dominant public
experience. V2.1 makes these bounded changes:

- the public submission control explains `Verified account required` and uses
  a `Sign in to submit` action when no active session exists;
- a protected session endpoint can return through a validated same-origin
  relative URL after Cloudflare Access sign-in;
- pending members see one compact activation panel with unchecked terms,
  privacy acknowledgement, and adult declaration controls; no marketing box
  exists in this phase;
- active members use the existing URL field and receive existing processing
  states through the authenticated status route;
- project details show separate submission, AI, and claim labels plus claim,
  transfer, revoke, and appeal actions when authorized;
- anonymous browsing, source opening, and public reporting remain unchanged;
- legacy projects visibly state that their submitter predates verified
  publishing;
- mobile, keyboard, focus, reduced-motion, and screen-reader behavior remain
  governed by `docs/05-design-system.md`.

Before implementation changes visual structure, create updated desktop and
mobile references. Do not turn account activation or claims into a card-heavy
dashboard and do not add public profile walls, messages, comments, votes,
popularity counters, promotion, or marketing copy.

## Security and abuse threat model

| Threat | Required control and proof |
| --- | --- |
| Forged Access header or origin bypass | Verify JWT issuer, audience, algorithm, subject, and email at origin; production auth fails closed; origin remains tunnel-only |
| CSRF through an Access session | JSON-only mutations, exact configured Origin, same-origin fetch metadata, actor-bound short-lived CSRF token |
| Anonymous publication through an old route | Old POST returns before Turnstile/queue/fetch/AI; API and browser tests assert zero database/job side effects |
| Account farming or shared network abuse | Member and HMAC network limits both apply; Turnstile remains; no raw IP persistence |
| Email badge confused with ownership | Separate response enums, copy, icons, accessible names, and claim authorization tests |
| Claim token guessing or replay | At least 128 bits of randomness, digest-only storage, one-time use, 24-hour expiry, bounded attempts |
| SSRF or rebinding in proof fetch | Existing address classification, pinned validated address, redirect/downgrade/MIME/time/byte limits, production fixture prohibition |
| Domain takeover after verification | Revocation, report, appeal, periodic operator review, and immediate rights removal; no permanent proof claim |
| Concurrent conflicting claims | Transaction plus one-active-controller partial index; conflict remains private/pending |
| Private evidence or email leakage | Explicit public DTO allowlist, negative API/screenshot tests, no private fields in AI prompts or logs |
| Account deletion leaves active jobs or rights | One deletion transaction cancels jobs, revokes rights, removes identity/links, and preserves only allowed public history |
| Restore resurrects deleted identity or claims | Replay post-snapshot privacy, revocation, suspension, and appeal actions before traffic reopens |
| Legacy anonymous content appears verified | Explicit legacy enum and copy; no synthetic actor migration |

## Dependency-ordered implementation sequence

### T0 — Baseline and release preconditions

Depends on: none.

1. Diagnose or repeatedly exclude the two same-day desktop
   publication/globe timeouts observed before the later green rerun.
2. Freshly pass `npm run check` and `npm run test:e2e` before using the suite as
   a regression oracle.
3. Preserve the no-`HEAD` state unless the user separately authorizes a Git
   baseline.
4. Deploy and publicly verify schema 3 before any V2 production migration;
   this operational action requires explicit deployment authorization.
5. Record the exact V2 policy version identifiers and configured public origin
   in environment validation without putting secrets in files.

Exit gate: a current green V1 browser baseline, schema-3 production evidence,
and an authorized recoverable source/deployment baseline. Local V2 coding may
start before the production gates, but V2 release may not.

### T1 — Schema, migration, and data-domain foundation

Depends on: T0 regression oracle; production deployment not required for local
implementation.

Local checkpoint, 2026-08-08: steps 1, 2, 4, and 5 are implemented and covered
by 78 passing unit/API tests. Step 3 has a compatibility bridge that mirrors
legacy writes into `project_claims_v2`; public route reads remain deliberately
V1 until the authenticated runtime cutover. The configured browser suite was
run, but the current rerun exceeded its timing budget under severe host GPU/VM
load, so T0 is not newly green and the overall release gate remains open.

1. Add migrations 4–6 without editing versions 1–3.
2. Add typed database operations for members, policy events, attribution,
   claims, organization control, transfers, appeals, holds, and retention.
3. Replace the schema-2 claim runtime with `project_claims_v2` reads while
   retaining imported legacy history.
4. Implement atomic account deletion and job cancellation.
5. Prove fresh 0→6, local 3→6, and production-shaped 2→3→4→5→6 migrations on
   disposable databases.

Exit gate: checksums and `user_version=6` match; foreign keys and
`integrity_check` pass; idea IDs/revisions/report rows survive; legacy claims
retain IDs and never gain verification; deletion and retention match the
contract.

### T2 — Member session and authenticated publication vertical slice

Depends on: T1.

Local checkpoint, 2026-08-08: steps 1–7 are implemented with unit/API/build
evidence. Migration 7 closes the post-deletion trust-label gap. Targeted
desktop/mobile browser evidence is green for anonymous browse/publication
denial, activation, deletion, and account-free reporting. Complete-suite and
active-publication browser acceptance remains open because the current host is
saturated by unrelated headless GPU/VM workloads.

1. Harden Access identity validation and implement session/CSRF services.
2. Implement pending activation and explicit policy events.
3. Implement member and network limits as conjunctive gates.
4. Add authenticated submission create/status routes and bind the actor in the
   create transaction.
5. Disable anonymous submission with no downstream side effects.
6. Update the UI from public browse → sign in → activate → submit → processing
   → publication.
7. Add public legacy/new submission trust metadata without private identity.

Exit gate: a desktop and mobile browser can browse and report anonymously;
anonymous publication fails; a pending or suspended member cannot publish; an
active verified member can publish; a different member cannot poll the job;
account deletion cancels unpublished work and removes private attribution.

### T3 — Creator and organization claim vertical slice

Depends on: T1 and T2.

Local checkpoint, 2026-08-09: steps 1–6 are implemented and covered by unit,
API, operator, and desktop/mobile browser evidence. Automated unsafe-address,
DNS/rebinding, redirect, MIME, byte, timeout, digest, expiry, replay, conflict,
transfer, revocation, suspension, deletion, and public/private DTO cases fail
closed. The human controlled-proof case on a real test domain remains open, so
the T3 exit gate is not yet complete.

1. Implement the well-known proof fetcher with no generic network bypass.
2. Implement creator claim issue, verify, conflict, withdraw, revoke, and
   appeal states.
3. Implement organization membership and domain proof before organization
   project claims.
4. Implement double-opt-in transfer as one state transaction.
5. Add operator commands and bounded manual verification.
6. Render public claim states and private management actions with distinct
   semantics and accessible names.

Exit gate: wrong, expired, replayed, redirected, oversized, unsafe-address,
and conflicting proofs fail closed; valid proof verifies exactly one claim;
transfer/revocation/deletion immediately remove prior rights and public badge;
appeals remain actionable after a disposable restore.

### T4 — Privacy, legal, moderation, and recovery completion

Depends on: T2 and T3 behavior frozen.

Local checkpoint, 2026-08-09: steps 1–3 are implemented in the local candidate.
Public/privacy/operator text matches the current V2.1 boundary; marketing,
matching, contact handoff, analytics, and promotion remain absent. Retention,
deletion, backup manifests, holds, appeals, operator commands, and atomic
post-restore rights replay cover schema 7 with disposable-data tests. Step 4,
qualified legal review, remains an explicit release gate. Full public/private
field and browser acceptance are repeated in T5 rather than inferred here.

1. Update `docs/09-privacy-compliance.md`, the public privacy page, terms, AI
   transparency text, account notices, reason codes, appeal text, and operator
   procedure to match actual V2.1 behavior in the same release.
2. Keep marketing, matching, contact handoff, attribution analytics, and
   promotion out of the text because they remain unimplemented.
3. Extend retention, backup manifests, privacy CLI, account deletion, and
   post-restore replay for every new table.
4. Obtain qualified legal review of legal bases, adult declaration, claim
   evidence, DSA notice/action/appeal, and evidence-retention schedule.

Exit gate: public/private field audit passes; expired raw claim evidence is
removed; confidential fields remain absent from public APIs, AI prompts, logs,
screenshots, and exports; backup/restore plus replay does not resurrect removed
rights or identities.

### T5 — Full acceptance and release candidate

Depends on: T0–T4.

Local technical checkpoint, 2026-08-09: steps 1–5 pass for the current
candidate at commit `b0dc5fa`. Static/unit/build and desktop/mobile browser
suites are green; all three Compose files expand; the real `qwen2.5:3b` corpus
matched `20/20`; a complete authenticated publication path with real local
Ollama published one schema-7 idea/revision without raw-source or private-field
leakage; and the compiled candidate image passed production-configured health,
schema-3→7 migration, backup/manifest, restore, and idempotent rights replay.
Exact evidence and the pinned local digest are in
`docs/16-v21-local-release-candidate.md`. T5 technical evidence does not close
the T3 controlled real-domain proof or T4 qualified-legal-review gates, so T6
remains closed.

1. Run all static, unit, API, migration, retention, and browser suites.
2. Inspect desktop and mobile screenshots against approved updated references.
3. Validate normal, Mac, and production Compose configurations with
   process-local dummy values only where syntax requires them.
4. Exercise a real local Ollama publication to prove the trust work did not
   weaken the existing AI boundary.
5. Build a disposable release candidate, migrate a production-shaped copy,
   create and verify a fresh backup/manifest, and rehearse restore plus rights
   replay.

Exit gate: V1 A1–A10 plus V2 gates 1–3, 8, 9, and 10 pass for the V2.1 scope.
V2 gates 4–7 remain explicitly deferred to V2.2/V2.3 and must not be marked
complete.

### T6 — Production rollout and public proof

Depends on: T5 and explicit user authorization for deployment/live changes.

1. Enter a documented maintenance or mutation-closed window.
2. Create a verified production backup and off-host copy before migration.
3. Confirm schema-3 baseline, row counts, migration checksums, and
   `integrity_check=ok`; then deploy application plus migrations 4–7.
4. Verify `user_version=7`, row counts, constraints, health, Access origin
   validation, and no production demo records before reopening publication.
5. Confirm the Access application allows only the approved verified-email
   method, then complete one real Access Email OTP activation and one
   controlled authenticated publication.
6. Exercise anonymous browse/report, legacy labelling, creator proof,
   revocation, appeal, account deletion, restart persistence, backup, restore,
   and rights replay on the released system.
7. Update `STATE.md` and dated Cloudflare release evidence with what was
   actually deployed and publicly exercised.

Rollback rule: application rollback alone is not accepted after schema 4–7.
If the new runtime cannot safely operate, close public mutations, restore the
verified pre-migration snapshot and matching prior application, replay every
newer rights/removal/revocation action, verify integrity, then reopen. Never
attempt an undocumented destructive SQL downgrade.

## Verification matrix

| Gate | Required automated evidence | Required human/operator evidence |
| --- | --- | --- |
| Anonymous/public boundary | API tests for browse/report success and submission 401 with zero side effects | Desktop/mobile browse and report flow |
| Member verification | JWT/email/policy/status/CSRF unit and API tests | One real Access OTP activation in release environment |
| Attribution privacy | ownership authorization and negative DTO tests | Inspect API payloads and screenshots for no email/evidence |
| Member and network limits | separate and combined limit tests, IPv4/IPv6 HMAC tests | Review reason/retry copy |
| Legacy honesty | migration and public DTO tests | Visual `legacy` label review |
| Claim proof | digest, expiry, replay, host, DNS/rebinding, redirect, MIME, timeout and byte tests | Controlled well-known proof on a test domain |
| Claim lifecycle | conflict, verify, transfer, revoke, suspend, delete, appeal tests | Operator CLI rehearsal and badge review |
| Migration | 0→6, 3→6, and 2→3→4→5→6 disposable fixtures | Production row/checksum/integrity comparison |
| Retention/deletion | clock-controlled policy tests for each new record class | Confidential record review before/after deletion |
| Backup/restore | open backup, SHA-256 manifest, `integrity_check`, pruning isolation | Off-host copy and post-restore replay rehearsal |
| Responsive/a11y | Playwright desktop/mobile, keyboard, reduced-motion, axe | Visual screenshot inspection |
| Release | `npm run check`, `npm run test:e2e`, Compose config, health/smoke | Explicit deploy authorization and public exercise |

## Expected commands before handoff

During implementation, run the smallest targeted Vitest or Playwright case.
Before a local V2.1 handoff run:

```bash
npm run check
npm run test:e2e
```

When Ollama is available, include the real local-model corpus and one full
publication path:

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

Container or release work additionally validates every applicable Compose
file and repeats the real-model gates with `gemma4-e2b-ax41` inside the exact target
Docker topology. Database work additionally proves backup integrity, manifest/SHA-256,
safe pruning, migration survival, and post-restore rights replay with
disposable data.

## Artifacts this phase produces

The implementation is expected to touch or add these areas; exact file splits
may change only when the same boundaries and tests remain explicit:

- `server/migrations.ts`: migrations 4–7 and latest schema version;
- `server/database.ts`: transactional persistence and public DTO allowlists;
- `server/auth.ts`: verified-email identity checks;
- `server/csrf.ts`: actor-bound short-lived CSRF tokens;
- `server/member-service.ts`: activation, status, member limits, and deletion;
- `server/claim-proof.ts`: bounded well-known proof acquisition;
- `server/claim-service.ts`: claim, organization, transfer, revocation, and
  appeal state transitions;
- `server/app.ts`: new account routes and disabled anonymous mutation;
- `server/privacy-ops.ts`: moderation, appeal, hold, deletion, retention, and
  rights-replay operations;
- `server/rights-replay.ts`: manifest/SHA-bound, schema-validated, atomic,
  idempotent replay of post-snapshot rights actions;
- `src/App.tsx` plus focused account/claim components and API helpers;
- `src/components/IdeaDetail.tsx`: trust states and authorized claim actions;
- unit/API/migration/retention and Playwright browser tests;
- updated desktop/mobile references before visual-structure implementation;
- same-release privacy, terms, AI transparency, operator, deploy, and state
  documentation.

## Explicit stop rules

Stop and report rather than weakening the contract when:

- Access lacks a valid email claim or origin verification cannot fail closed;
- project proof would require a general SSRF bypass, headless browser, login
  bypass, or unbounded uploaded identity evidence;
- a migration would edit an applied version, reuse a version, alter stable idea
  IDs, or lose immutable revisions/reports;
- a private field appears in a public DTO, AI prompt, log, screenshot, share
  surface, or error;
- account deletion cannot cancel active jobs or remove management rights;
- claim conflict cannot be serialized without falsely verifying ownership;
- legal/public text would describe behavior not present in the release;
- browser, migration, backup, restore, rights replay, or real OTP evidence is
  missing but the work is being described as production-complete;
- two materially unchanged fixes fail the same acceptance gate.

## Completion definition

This document is complete when it is specific enough to execute without
re-deciding the trust model. V2.1 itself is complete only after T0–T6 pass with
fresh evidence and the local, built, containerized, deployed, publicly
exercised, legal-review, and operator states are reported separately.

Creating this plan does not implement, migrate, deploy, or publicly verify any
V2 behavior.
