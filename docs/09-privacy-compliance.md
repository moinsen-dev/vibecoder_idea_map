# Idea Map privacy and legal operations

Status: local V2.1 implementation candidate, 2026-08-10. This document records
the actual system and operator process. It is not a substitute for final legal
review.

The user approved the V2 product direction in
`docs/10-v2-product-contract.md` on 2026-08-08. The local schema-7 workspace now
contains T1 and T2 plus the local T3 creator/organization claim slice and the
technical portions of T4. The runtime provisions a pending member from a
verified Access identity, records versioned activation events, privately
attributes new submissions, applies member plus pseudonymous network limits,
verifies bounded project and organization control, supports private transfer
and appeal state, and can replay post-snapshot rights actions. Matching,
connections, contact handoff, marketing, attribution analytics, distribution,
and house promotion remain absent. Nothing in this workspace has been deployed.
The currently deployed public legal pages remain the older V1 text, so a
production cutover is blocked until the updated public privacy and terms
candidate receives qualified review and ships in the same release. The
implementation sequence is
`docs/11-v2-trust-gate-implementation-plan.md`.

The local founder folder review runs in a separate full-screen Portfolio
workspace, reads bounded project-root README/metadata files inside the user's
browser, and retains proposals only in page memory. The profile dialog and
project-claim controls are separate surfaces. The Portfolio workspace sends no
folder name, path, README text, or approval to the server. A user may download
a local review manifest; this is not publication and is not stored by Idea
Map. Since schema 12 (live 2026-12-22) the runtime can send one
kind of transactional mail over the Resend HTTPS API: the notice that a contact
request waits. It stays off unless both `RESEND_API_KEY` and `CONTACT_MAIL_FROM`
are set. There is no Resend SDK, no webhook, and no other mail purpose. The
public text names the processor; the agreement was recorded and the
sender domain checked before activation on 2026-12-22.

## Controller and legal pages

The controller is Ulrich Diedrichsen, Kippingstraße 27, 20144 Hamburg,
Germany, `business@moinsen.dev`. The operator selected this as the canonical
public contact mailbox on 2026-08-10. These public operator details were checked
against `kmu.moinsen.dev`. The Idea Map pages use current DDG and MStV
references rather than copying the older TMG/RStV citations.

The public routes are:

- `/impressum`
- `/datenschutz`
- `/nutzungsbedingungen`

They are linked from every product view and from each other. Any material
change to hosting, Cloudflare products, analytics, AI provider, account model,
published person data, or retention requires a same-release text review.

## Record of processing activities

| Activity | Data | Purpose and legal basis | Recipients | Retention |
| --- | --- | --- | --- | --- |
| Website delivery | IP and HTTP/TLS metadata | Stable and secure delivery; Art. 6(1)(f) | Hetzner, Cloudflare | Provider/security policy; app stores no raw IP |
| Verified-member link submission (local, not deployed) | Canonical URL, domain, timestamps, status, private actor link, member counter, HMAC client key | Requested analysis Art. 6(1)(b); accountability, publication and abuse protection Art. 6(1)(f) | Hetzner, Cloudflare Access | failures 30 days; published HMAC/counters expire after 32 days; private attribution detaches on account deletion; public idea/revisions survive |
| Account-free link suggestion | Canonical URL, domain, timestamps, review status, HMAC client key; no name or email | Open idea index and abuse protection Art. 6(1)(f); since 2026-12-21 approved on arrival and processed like a member submission (bounded fetch, local AI on the same host, no external provider) | Private host and operator (CLI `list-suggestions`, `reject-suggestion`, `archive-idea`); public sees only the trust label "reviewed_anonymous_suggestion" ("checked by the local AI") on a published idea | pending and rejected deleted 32 days after creation or review; approved keep only the submission link, HMAC replaced after 32 days; 3 per network and day, at most 200 pending |
| "Does it already exist?" search | The visitor's description (8 to 400 characters) or a project link; HMAC network key for an in-memory limit | Answer the visitor's question and limit abuse; Art. 6(1)(f) | Local Ollama on the same host only; no external provider | description only in memory for the answer, never stored, logged or evaluated, sent in the request body and not in the address; limit key only in memory. A link that is not on the map becomes an account-free suggestion (row above), and the page says so |
| Local AI analysis | Bounded readable public source text | Identify a concrete idea; Art. 6(1)(b)/(f) | Local Ollama only | source text not persisted |
| Public idea | Title, summary, category, type, tags, country, optional city and city-level display coordinates (rounded to 0.01°): the AI may only name a city that the source states for the creator or organization; coordinates always come from the offline GeoNames gazetteer (CC BY 4.0) or from the operator via `set-idea-city`/`set-idea-location`, never from the model or a visitor, source URL, provenance, AI label, bounded submission/claim trust enums | Public idea index, accountability context and correction history; Art. 6(1)(f) | Public internet | until archival, removal, or purpose ends |
| Abuse prevention | HMAC network key, counters, block score | Security and service availability; Art. 6(1)(f) | none beyond host | no more than 32 days after activity |
| Disposable-email check (local, not deployed) | Domain part of the verified email | Abuse prevention at activation and publication; Art. 6(1)(f) | none: checked against a bundled list (`disposable-email-domains-js`, CC0) inside the app | not stored beyond the account email itself |
| Submitter edits, re-reads and withdrawals (local, not deployed) | New idea revision (title, summary, tags, country, city), private actor link on the revision, refresh request with status and timestamps | Requested correction of one's own submission Art. 6(1)(b); accountability Art. 6(1)(f) | Public sees only the revised fields and the label "edited by submitter"; actor link stays private | revisions like other revisions; actor link detaches on account deletion; finished refresh requests deleted with expired events |
| Machine-readable public reading (local, not deployed) | Only already public idea fields; HMAC network key for an in-memory read limit | Discoverability for people, search engines and AI agents; Art. 6(1)(f) | Public internet | read counters only in memory, at most one minute |
| Needs and offers (local, not deployed) | Bounded need/offer kinds per idea, private actor link, timestamps | Requested matching feature Art. 6(1)(b) | Public sees only the kinds on the idea; setter stays private | 90 days visible, deleted 30 days after expiry; actor link detaches on account deletion |
| Similarity vectors (local, not deployed) | Normalized vector computed from public idea fields only (title, summary, category, type, tags), model name, input hash | Explained "similar ideas" suggestions Art. 6(1)(f); member matching Art. 6(1)(b) | Local Ollama (`embeddinggemma:300m`) only; never public, never exported | while the idea exists; recomputed on text change; no person profile, no behavior signal |
| Matching preferences (local, not deployed) | Per-member and per-idea matching on/off flag | Objection and control Art. 21/6(1)(b) | Private host only | until changed or account deletion |
| Own project or found (schema 12, live) | The submitter's own statement per submission: `own`, `found`, or not yet said | Contact requests must reach the maker and not whoever submitted the link; Art. 6(1)(b)/(f) | Private host only; the public sees only whether contact is available | with the submission; the actor link detaches on account deletion, which closes contact |
| Mail notice about a contact request (schema 12, live) | Recipient's verified email, title of their own idea, expiry date, link to My ideas; never the requester or their note; delivery state and attempts on the request; per-member opt-out | Requested introduction must not expire unseen; Art. 6(1)(b) | Resend (Plus Five Five, Inc., USA); plain text, no tracking, at most three per person and day | delivery state deleted with the request; at Resend per its DPA; opt-out until changed or account deletion |
| Contact requests (local, not deployed) | Requester and recipient actor, both ideas, bounded intent, note ≤ 500 chars, status, reported flag, timestamps; blocks between actors | Requested double-opt-in introduction Art. 6(1)(b); abuse prevention and moderation Art. 6(1)(f) | The other party sees intent, idea and note; each sees the other's verified email only after acceptance; operator sees reported requests | pending expires after 30 days; declined/expired/withdrawn deleted 30 days later, revoked after 90, blocked after 180; reported until reviewed; account deletion removes all |
| Program access via device login (local, not deployed) | Client label, private actor/identity link, HMAC of one-time device code and access token, user code, timestamps | Requested delegated management of one's own ideas Art. 6(1)(b); security Art. 6(1)(f) | Private host only; the program receives the token once | codes valid 10 minutes, deleted after one day; tokens valid 90 days, deleted 30 days after expiry or revocation; account deletion removes all |
| Reports and rights requests | Idea, reason, optional details/email, HMAC client key; for unlawful-content notices also good-faith declaration and generally name/email, subject to the narrow child-sexual-abuse/exploitation exception | Review, legal compliance and defense; Art. 6(1)(c)/(f) | Hetzner | pending until handled; then 90 days |
| Publication account (local, not deployed) | Access issuer/subject, verified email, timestamps, member state/tier, versioned terms/privacy/adult events, private submission links, counters and bounded account actions | Requested publication/account features Art. 6(1)(b); security, moderation and abuse prevention Art. 6(1)(f) | Cloudflare Access; otherwise private host storage | until account deletion/request; an active actor hold may retain only a scrubbed tombstone and pseudonymous submission link until release/expiry; bounded account actions 180 days; durable public content/revisions are separate |
| Project-control claim (local, not deployed) | Private claimant actor, claimant kind, state, method, bounded decision, one-time challenge digest and public proof URL, evidence digest/URL, lifecycle events | Requested claim feature Art. 6(1)(b); source accountability, conflict handling and defense Art. 6(1)(f) | Private host; public receives only bounded trust enum | challenge 24 hours; challenge row and evidence URL 30 days after resolution/expiry; terminal claim and proof result up to 90 days unless pending appeal/hold; active result while purpose remains |
| Organization control (local, not deployed) | Organization name, private owner/admin memberships, domain, proof digest, state, method, bounded decision, timestamps | Requested organization claim Art. 6(1)(b); accountability and abuse prevention Art. 6(1)(f) | Private host; verified-organization enum is public | proof digest 30 days after resolution; revoked membership and terminal verification up to 90 days; active records while purpose remains |
| Claim transfer (local, not deployed) | Source claim, private target actor, state, seven-day expiry, acceptance and update timestamps | Requested double-opt-in control transfer Art. 6(1)(b); auditability Art. 6(1)(f) | Private host only | pending seven days; terminal record up to 90 days; no contact handoff |
| Moderation and appeal (local, not deployed) | Account/claim/content target, private appellant, bounded reason/status/decision and timestamps | Requested review Art. 6(1)(b); fair moderation, compliance and defense Art. 6(1)(c)/(f) | Private host and accountable operator | pending until resolved; terminal appeals and account actions up to 180 days; narrowly scoped documented holds may delay only the named record |
| Backups and rights replay | All current SQLite tables; external journal contains opaque request/target IDs, bounded actions/reasons and timestamps, not email or evidence | Availability, disaster recovery and preservation of newer rights decisions; Art. 6(1)(f)/(c) | Hetzner and selected encrypted off-host destination | snapshots rolling maximum 35 days; replay journal follows the monitored request record and approved legal schedule |

## Processor and transfer checks

- Retain the current Hetzner data-processing agreement in the operator's
  contract records and verify that the contracting party matches the
  controller.
- The Cloudflare Data Processing Addendum is part of the Cloudflare main
  agreement. Retain its current version, the subprocessor list, and the
  configured account/zone ownership evidence.
- Cloudflare may process outside the EEA. Record the applicable adequacy basis
  or standard contractual clauses from the current DPA during each annual
  review.
- Resend (Plus Five Five, Inc., San Francisco) processes the recipient address
  and text of contact-request notices. Its DPA (https://resend.com/legal/dpa,
  read 2026-12-22) bases transfers on the EU standard contractual clauses and
  states a Data Privacy Framework certification. On 2026-12-22 the DPA
  and subprocessor list were stored with the operator's off-host records, and
  click/open tracking was confirmed off for the sender domain. The server holds a
  send-only key limited to that domain.
- The checked-in local targets are native Ollama with `qwen3.5:4b-mlx` on the
  development Mac and Ollama with `gemma4-e2b-ax41` (Gemma 4 E2B, Apache 2.0) inside the private
  production Compose network. The last verified live production model is still
  `qwen2.5:3b`; see `STATE.md`. No variant sends source text to a third party.
  Checked-in Docker configuration also sets `OLLAMA_NO_CLOUD=1` so Ollama cloud
  models and web search are unavailable in that runtime.
  Replacing local Ollama with a remote model is a material privacy change and
  blocks release until the legal pages and processor records are updated.

## Technical and organizational measures

- Public origin reachable only through Cloudflare Tunnel; application port is
  loopback-only on the host.
- TLS at the public edge, HSTS, CSP, frame restrictions, and bounded JSON.
- SSRF-safe source acquisition with DNS, redirect, protocol, MIME, time, and
  byte limits; no browser execution.
- Raw IP excluded from SQLite. IPv6 is normalized to `/64` before keyed HMAC.
- No human-verification widget: submissions need an active member with a non-disposable email; reports rely on pseudonymous limits and duplicate checks.
- Cloudflare Access JWT verified again at the origin for account routes.
- Production account configuration fails closed without the exact public
  origin, Access issuer/audience, current policy versions, and HMAC secret.
- Every account mutation is JSON-only and requires exact-origin fetch metadata
  plus a short-lived HMAC token bound to the Access issuer and subject.
- Anonymous publication returns before rate-limit consumption,
  queueing, source fetch, or AI inference. Public browsing and reporting do not
  require an account.
- Local AI has no browser, network, database, or tool access and output is
  schema-validated before publication.
- Claim proof fetches reuse the source-acquisition address, DNS/rebinding,
  redirect, HTTPS, MIME, timeout and byte boundaries. Raw proof tokens are
  shown once and never stored in SQLite or logs; the verifier stores only a
  SHA-256 digest.
- The controlled Idea Map host can temporarily answer its own exact well-known
  proof path from a mode-`0600`, maximum-24-hour container file. It is
  exact-host, `text/plain`, non-cacheable, terminal-installed, absent by
  default, and removed immediately after the check; it has no HTTP mutation or
  database storage path.
- Public APIs expose only the allowlisted submission, AI-interpretation and
  claim-state enums. Email, actor IDs, proof material, appeal details and
  decisions about other claimants remain private.
- Every public idea marks the interpretation as `ai_generated`; the detail
  dialog also exposes `data-ai-generated="true"` and a visible AI label.
- The dormant schema foundation for legacy connection intents has no HTTP
  write route in V2.1. No matching or contact data is collected.
- Database foreign keys, immutable idea revisions, checked migrations, daily
  integrity-tested backups, mode `0600` backup files, SHA-bound restore input,
  and atomic, idempotent post-snapshot rights replay.
- Neither the deployed V1 runtime nor the local V2.1 candidate has advertising,
  analytics, external font requests, or a remote AI runtime.

## Rights and report procedure

1. Acknowledge requests sent through the report form or monitored privacy
   mailbox. The form returns a report reference immediately. Do not require
   more identity evidence than the request needs.
2. Use `privacy-ops list-reports` to inspect pending reports. Never paste
   reporter details into issue trackers or model prompts.
3. For an urgent public-data or rights complaint, archive the idea first with
   `privacy-ops archive-idea IDEA_ID`; investigate the source second.
4. Correct through a new migration/revision-capable operator change, or retain
   the archive. Mark the report `resolved` or `dismissed`. For an
   unlawful-content notice with a contact address, send the outcome, its
   reason, and available redress routes through the monitored mailbox and keep
   that correspondence under the same 90-day resolved-report policy.
5. For a claim or organization dispute, list the bounded private record by
   opaque ID, record any manual proof as an HTTPS URL plus SHA-256 only, then
   reject/revoke with a bounded reason. Never paste raw tokens, email, notes or
   evidence into logs or issue trackers.
6. Suspensions must include a bounded reason and future review date. Affected
   members receive that reason and can create a private account appeal.
7. Locate account data with `privacy-ops find-actor EMAIL` and delete by opaque
   actor ID. Deletion cancels unpublished work; removes identity, policy events,
   private submitter attribution, counters and memberships except for a
   pseudonymous link temporarily required by an active actor hold; revokes and
   deidentifies personal claims; and invalidates claims of an organization that
   loses its sole accountable owner. Appeals remain actionable but detached
   from the deleted identity. A held actor tombstone is purged automatically
   after hold release or expiry. Published ideas and revisions survive unless
   separately archived or removed.
8. Before executing every rights, restriction, revocation, or appeal action,
   record its JSONL replay entry in the access-controlled request journal. Use
   only opaque IDs and bounded reason codes.
9. Record the report reference and completion date in the privacy mailbox.
   Resolved report records expire after 90 days.
10. After disaster recovery, keep traffic closed, restore the exact snapshot,
    preview and then apply every journal entry newer than the snapshot start,
    verify integrity and rights state, and only then reopen traffic.

Unlawful-content notices are stored inside the existing confidential `details`
field as a `dsa-notice-v1` JSON envelope. It records the notice text,
good-faith declaration, exception flag, and reporter name when required. The
report row supplies the idea ID; the operator view joins it to the exact public
source URL. No new public field or database migration is needed. This is a
conservative engineering posture while the service's DSA classification and
the final operator workflow remain subject to qualified review.

## Retention and review gates

The application runs retention on startup and every six hours. Backups prune
only after a fresh snapshot has passed integrity verification. Before each
public release verify:

- legal routes return HTML and footer links work on mobile and desktop;
- Access and the absence of Turnstile named in the text match production, and `V2_PRIVACY_VERSION` was raised for the changed privacy text;
- no Cloudflare Web Analytics beacon or other analytics was enabled;
- the monitored contact mailbox works;
- pending reports have an owner and age is reviewed;
- pending claims, organization verifications, transfers, appeals, holds and
  account-review dates have an owner and age is reviewed;
- the latest backup and off-host copy are within the 35-day policy;
- the backup manifest includes all schema-7 trust tables and a snapshot-start
  replay boundary;
- any restored environment passed manifest SHA-256 verification, replayed all
  post-snapshot journal actions atomically, passed `integrity_check`, and was
  replay-tested a second time with no new mutation.

A formal data protection officer is not currently assumed. Reassess this if
the future creator/tester/investor graph becomes large-scale monitoring,
introduces sensitive data, or otherwise crosses Article 35 GDPR or § 38 BDSG
thresholds.

## Approved V2 change control — local V2.1 technical candidate

The local implementation covers verified-member publishing, versioned
activation, request integrity, conjunctive member/network limits, private job
authorization, creator and organization source-control proof, conflicts,
revocation, double-opt-in claim transfer, bounded manual operator decisions,
account/claim appeals, deletion, retention, recovery replay, and bounded public
trust labels. T2 passed local browser acceptance. Automated T3/T4 evidence and
the T5 real-model publication plus production-shaped recovery candidate are
locally green, but controlled real-domain proof, qualified legal approval,
deployment authorization, deployment, and public verification remain open.

The V2 contract additionally authorizes later V2.2/V2.3 work with optional
public profiles, structured matching, double-opt-in introductions, launch/share
assets, minimal first-party aggregate attribution, separate marketing consent,
and labelled contextual Moinsen house promotion. None is implemented in the
V2.1 runtime or described as an available public feature.

The local public privacy and terms candidate now covers:

- mandatory account processing for publication while browsing and public
  rights/illegal-content reporting remain account-free;
- the distinction between private submitter accountability and public verified
  ownership;
- claim evidence, decisions, revocation, transfer, and appeal;
- separate terms/privacy/adult declarations; no marketing consent is collected;
- AI labels and provenance for current source interpretations;
- account deletion, retention, backup replay, and rights handling for every new
  record class.

It deliberately does not claim public profiles, project stages, needs/offers,
matching, connections, contact handoff, marketing collection, attribution
analytics, share assets, or promotion. Those features require a future
same-release data and legal update after their separate product gate.

The public/private field list, proposed retention maxima, terms delta, AI
transparency rules, and release gates are normative in
`docs/10-v2-product-contract.md`. Final legal bases, consent-evidence retention,
minor/adult boundary, DSA process, and AI-transparency implementation require
qualified legal review before release.
