# Idea Map privacy and legal operations

Status: implementation baseline, 2026-08-10. This document records the actual
system and operator process. It is not a substitute for final legal review.

This branch contains the V1/schema-3 privacy release candidate. It adds public
legal pages, correction/removal reporting, bounded retention, backup manifests,
and privacy operations to the last verified live schema-2 shape. It does not
contain V2.1 schemas 4–7 or verified-member publication. Nothing in this branch
has been deployed; the public legal cutover and operator review remain release
gates. The approved future V2 direction remains documented in
`docs/10-v2-product-contract.md`.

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
| Public link submission | Canonical URL, domain, timestamps, status, HMAC client key | Requested analysis Art. 6(1)(b); publication and abuse protection Art. 6(1)(f) | Hetzner, Cloudflare Turnstile | failures 30 days; published HMAC expires after 32 days; public idea/revisions survive |
| Local AI analysis | Bounded readable public source text | Identify a concrete idea; Art. 6(1)(b)/(f) | Local Ollama only | source text not persisted |
| Public idea | Title, summary, category, type, tags, country, source URL, provenance and visibly plus machine-readably marked AI interpretation | Public idea index, source context and correction history; Art. 6(1)(f) | Public internet | until archival, removal, or purpose ends |
| Abuse prevention | HMAC network key, counters, block score | Security and service availability; Art. 6(1)(f) | none beyond host | no more than 32 days after activity |
| Turnstile | IP, TLS fingerprint, user agent, sitekey/origin, token | Bot protection; Art. 6(1)(f), § 25(2)(2) TDDDG | Cloudflare | Cloudflare service policy |
| Reports and rights requests | Idea, reason, optional details/email, HMAC client key; for unlawful-content notices also good-faith declaration and generally name/email, subject to the narrow child-sexual-abuse/exploitation exception | Review, legal compliance and defense; Art. 6(1)(c)/(f) | Hetzner, Cloudflare Turnstile | pending until handled; then 90 days |
| Optional account actions | Access issuer/subject, verified email, timestamps, optional creator claims and tester intents | Requested account features Art. 6(1)(b); security Art. 6(1)(f) | Cloudflare Access; otherwise private host storage | until account deletion/request; independently published ideas/revisions survive |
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
- Production account configuration fails closed without the Access
  issuer/audience and HMAC secret. Cloudflare Access and the origin both verify
  protected account requests.
- Public submission and reporting do not require an account; both use
  server-verified Turnstile plus pseudonymous network limits in production.
- The exact Idea Map well-known path can temporarily serve one operator-
  installed project/organization verification value from a mode-`0600`,
  maximum-24-hour file inside the running container. It is exact-host,
  `text/plain`, non-cacheable, absent by default, terminal-only to install or
  remove, and never stored in SQLite. Schema 3 still does not issue or decide
  V2 claims.
- Local AI has no browser, network, database, or tool access and output is
  schema-validated before publication.
- Database foreign keys, immutable idea revisions, checked migrations, daily
  integrity-tested backups, and mode `0600` backup files.
- The current V1 runtime has no advertising, analytics, external font request,
  or remote AI runtime.
- Every public idea API object carries `interpretation: "ai_generated"`; the
  detail dialog also exposes `data-ai-generated="true"` and a visible AI label.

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
5. Locate account data with `privacy-ops find-actor EMAIL` and delete by opaque
   actor ID. Deletion removes the identity, creator claims, and connection
   intents. Independently published ideas and revisions survive unless
   separately archived or removed.
6. Record the report reference and completion date in the privacy mailbox.
   Resolved report records expire after 90 days.

Unlawful-content notices are stored inside the existing confidential `details`
field as a `dsa-notice-v1` JSON envelope. It records the notice text,
good-faith declaration, exception flag, and reporter name when required. The
report row supplies the idea ID; the operator view joins it to the exact public
source URL. No new public field or database migration is needed. This is a
conservative engineering posture while the service's DSA classification and
the final operator workflow remain subject to qualified review.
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

## Approved V2 change control — not implemented on this branch

The local schema-3 release does not implement verified-member publishing,
versioned activation, private submission attribution, claim proof, matching,
distribution, or promotion. Those changes remain on the separate `develop`
line and have not passed production policy, legal-text, deployment, or public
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
