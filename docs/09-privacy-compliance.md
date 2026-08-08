# Idea Map privacy and legal operations

Status: implementation baseline, 2026-08-07. This document records the actual
system and operator process. It is not a substitute for final legal review.

The user approved the V2 product direction in
`docs/10-v2-product-contract.md` on 2026-08-08. The local schema-7 workspace now
contains the V2.1 T1 persistence foundation and the T2 verified-member
publication vertical slice. This local runtime provisions a pending member from
a verified Access identity, records versioned activation events, privately
attributes new submissions, and applies member plus pseudonymous network
limits. Nothing in this workspace has been deployed. The currently deployed
public legal pages remain the older V1 text, so a production cutover is blocked
until the matching reviewed public privacy and terms text ships in the same
release. The implementation sequence is
`docs/11-v2-trust-gate-implementation-plan.md`.

## Controller and legal pages

The controller is Ulrich Diedrichsen, Kippingstraße 27, 20144 Hamburg,
Germany, `developer@moinsen.dev`. These public operator details were checked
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
| Verified-member link submission (local T2, not deployed) | Canonical URL, domain, timestamps, status, private actor link, member counter, HMAC client key | Requested analysis Art. 6(1)(b); accountability, publication and abuse protection Art. 6(1)(f) | Hetzner, Cloudflare Access and Turnstile | failures 30 days; published HMAC/counters expire after 32 days; private attribution detaches on account deletion; public idea/revisions survive |
| Local AI analysis | Bounded readable public source text | Identify a concrete idea; Art. 6(1)(b)/(f) | Local Ollama only | source text not persisted |
| Public idea | Title, summary, category, type, tags, country, source URL, provenance, AI label, bounded submission/claim trust enums | Public idea index, accountability context and correction history; Art. 6(1)(f) | Public internet | until archival, removal, or purpose ends |
| Abuse prevention | HMAC network key, counters, block score | Security and service availability; Art. 6(1)(f) | none beyond host | no more than 32 days after activity |
| Turnstile | IP, TLS fingerprint, user agent, sitekey/origin, token | Bot protection; Art. 6(1)(f), § 25(2)(2) TDDDG | Cloudflare | Cloudflare service policy |
| Reports and rights requests | Idea, reason, optional details/email, HMAC client key | Review, legal compliance and defense; Art. 6(1)(c)/(f) | Hetzner, Cloudflare Turnstile | pending until handled; then 90 days |
| Publication account (local T2, not deployed) | Access issuer/subject, verified email, timestamps, member state/tier, versioned terms/privacy/adult events, private submission links, counters and bounded account actions | Requested publication/account features Art. 6(1)(b); security and abuse prevention Art. 6(1)(f) | Cloudflare Access; otherwise private host storage | until account deletion/request, except scoped legal holds and durable public content/revisions |
| Backups | All current SQLite tables | Availability and disaster recovery; Art. 6(1)(f) | Hetzner and selected encrypted off-host destination | rolling maximum 35 days |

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
- Ollama and `qwen2.5:3b` run inside the private production Compose network.
  Replacing them with a remote model is a material privacy change and blocks
  release until the legal pages and processor records are updated.

## Technical and organizational measures

- Public origin reachable only through Cloudflare Tunnel; application port is
  loopback-only on the host.
- TLS at the public edge, HSTS, CSP, frame restrictions, and bounded JSON.
- SSRF-safe source acquisition with DNS, redirect, protocol, MIME, time, and
  byte limits; no browser execution.
- Raw IP excluded from SQLite. IPv6 is normalized to `/64` before keyed HMAC.
- Turnstile verified server-side with expected action and hostname.
- Cloudflare Access JWT verified again at the origin for account routes.
- Production account configuration fails closed without the exact public
  origin, Access issuer/audience, current policy versions, and HMAC secret.
- Every account mutation is JSON-only and requires exact-origin fetch metadata
  plus a short-lived HMAC token bound to the Access issuer and subject.
- Anonymous publication returns before Turnstile, rate-limit consumption,
  queueing, source fetch, or AI inference. Public browsing and reporting do not
  require an account.
- Local AI has no browser, network, database, or tool access and output is
  schema-validated before publication.
- Database foreign keys, immutable idea revisions, checked migrations, daily
  integrity-tested backups, and mode `0600` backup files.
- The current V1 runtime has no advertising, analytics, external font request,
  or remote AI runtime.

## Rights and report procedure

1. Acknowledge requests sent through the report form or monitored privacy
   mailbox. Do not require more identity evidence than the request needs.
2. Use `privacy-ops list-reports` to inspect pending reports. Never paste
   reporter details into issue trackers or model prompts.
3. For an urgent public-data or rights complaint, archive the idea first with
   `privacy-ops archive-idea IDEA_ID`; investigate the source second.
4. Correct through a new migration/revision-capable operator change, or retain
   the archive. Mark the report `resolved` or `dismissed` with a reason in the
   monitored correspondence.
5. Locate account data with `privacy-ops find-actor EMAIL` and delete by opaque
   actor ID. Deletion cancels unpublished work and removes private identity,
   submitter attribution, creator claims, and connection intents. Published
   ideas and revisions survive unless separately archived or removed.
6. Record the completion date in the privacy mailbox. Resolved report records
   expire after 90 days.
7. After disaster recovery, reapply every request newer than the restored
   snapshot before reopening traffic.

## Retention and review gates

The application runs retention on startup and every six hours. Backups prune
only after a fresh snapshot has passed integrity verification. Before each
public release verify:

- legal routes return HTML and footer links work on mobile and desktop;
- Turnstile and Access products named in the text match production;
- no Cloudflare Web Analytics beacon or other analytics was enabled;
- the monitored contact mailbox works;
- pending reports have an owner and age is reviewed;
- the latest backup and off-host copy are within the 35-day policy;
- any restored environment has replayed post-snapshot privacy requests.

A formal data protection officer is not currently assumed. Reassess this if
the future creator/tester/investor graph becomes large-scale monitoring,
introduces sensitive data, or otherwise crosses Article 35 GDPR or § 38 BDSG
thresholds.

## Approved V2 change control — local T1 and T2 only

The local T2 implementation now covers verified-member publishing,
versioned activation, request integrity, conjunctive member/network limits,
private job authorization, deletion, and bounded public trust labels. It has
not passed production policy, real OTP, legal-text, deployment, or public
acceptance gates.

The V2 contract additionally authorizes a future release with
separate project-control claims, optional public profiles, structured matching,
double-opt-in introductions, launch/share assets, minimal first-party aggregate
attribution, separate marketing consent, and labelled contextual Moinsen house
promotion.

Before any V2 production release, update this record and the public privacy and
terms pages in the same release to cover:

- mandatory account processing for publication while browsing and public
  rights/illegal-content reporting remain account-free;
- the distinction between private submitter accountability and public verified
  ownership;
- claim evidence, decisions, revocation, transfer, and appeal;
- public profile, project stage, needs, offers, and source-linked updates;
- private connection requests, blocks, reports, mutual acceptance, and contact
  handoff;
- separate terms/privacy/age declarations and optional marketing consent;
- AI labels and provenance for interpretations, match explanations, and share
  assets;
- short-lived first-party attribution followed by non-personal aggregation;
- clear separation of labelled Moinsen promotion from organic ranking;
- account deletion, retention, backup replay, and rights handling for every new
  record class.

The public/private field list, proposed retention maxima, terms delta, AI
transparency rules, and release gates are normative in
`docs/10-v2-product-contract.md`. Final legal bases, consent-evidence retention,
minor/adult boundary, DSA process, and AI-transparency implementation require
qualified legal review before release.
