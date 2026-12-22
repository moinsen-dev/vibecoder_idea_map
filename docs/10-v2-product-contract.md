# Idea Map V2 Product Contract — Verified Build Network

Status: approved product direction, not implemented  
Decision date: 2026-08-08  
Implementation authority: this document defines the next product generation;
it does not prove that local schema 3 or the public schema-2 deployment has the
described behavior.

The dependency-ordered V2.1 trust-gate implementation and migration plan is
`docs/11-v2-trust-gate-implementation-plan.md`. That plan selects concrete
mechanisms without changing this product contract and is not implementation or
deployment evidence.

## Amendment 2026-12-22: submitting is not making

Submitting a link no longer makes a member the contact for the idea. Contact opens only when the submitter
declares the project their own, or a personal claim is verified. The declaration is private, can be changed,
and is not verification: the request form says so. For everything else the idea points to its source and to
the existing claim flow; Idea Map never looks up or writes to people who did not agree. The maker gets one
short mail per request (no sender, no note, opt-out) and a count on "My ideas". Submissions from before
schema 12 are undeclared, so their contact is closed until the submitter answers.

## Amendment 2026-12-21: account-free suggestions with operator review

The user decided on 2026-12-21 that visitors may suggest a public link without
an account. This does not open anonymous publishing: a suggestion stores only
the canonical URL and the pseudonymous HMAC network key, is neither fetched nor
read by the AI, and stays invisible until the operator approves it. Approval
queues an ordinary submission; its ideas carry the public trust label
`reviewed_anonymous_suggestion` ("suggested without an account, approved by the
operator"). Limits: 3 suggestions per network and day, at most 200 pending.
Unreviewed and rejected suggestions expire after 32 days. Verified members keep
direct publishing. "No anonymous publishing" below means no publication
without either a verified member or an operator decision.

Changed on 2026-12-21 (user decision: "via AI on the AX41"): a suggestion is
approved on arrival and goes through the same local AI gate as a member
submission (concrete ideas only; spam, vague text and unsupported claims are
rejected). The trust label now reads "suggested without an account, checked by
the local AI". The operator keeps `list-suggestions`, `reject-suggestion` and
`archive-idea`. The 3-per-network daily limit, the processing queue limit and
the global model budget stay. This replaces the operator-decision condition
above for suggestions.

## Contract boundary

Idea Map V2 turns the public idea radar into a verified project, collaboration,
and distribution network for people building concrete apps, tools,
automations, and experiments.

This contract supersedes the V1 product direction for future work. Until the
V2 acceptance gates in this document pass, `docs/01-product-spec.md` remains
the description of the implemented V1 product and `STATE.md` remains the
authority for the local/live boundary.

The approved change is:

- browsing and public discovery remain account-free;
- correction, rights, and illegal-content reports remain account-free;
- publishing a new source requires a verified member account;
- submitting a source never proves ownership of the resulting project;
- creator or organization attribution requires a separate verified claim;
- matching uses explicit needs and offers, not inferred personality profiles;
- introductions are double opt-in and do not expose contact details before
  both parties agree;
- Idea Map may provide share tools and clearly labelled contextual promotion
  for Moinsen products;
- third-party advertising, behavioral targeting, open messaging, payments,
  and investment transactions are not authorized.

## Product claim

Idea Map is a public map of what people are building, who has credibly claimed
it, and where verified members can help each other. A verified member submits
a public project URL. The existing bounded local-AI pipeline extracts one or
more concrete projects. A project can then be claimed through evidence of
control, enriched with explicit collaboration intents, shared as a launch
surface, and used for consent-based introductions.

The map remains the product's visual and discovery core. Accounts, trust
signals, matching, and distribution extend the map instead of replacing it
with a generic social feed.

## Outcomes and success measure

V2 succeeds when it creates useful, trusted collaboration rather than merely
maximizing submissions or page views.

North-star measure:

> Accepted, useful introductions per active verified project per month.

Guardrail measures:

- upheld scam or impersonation reports;
- invalid or revoked creator claims;
- blocked connection requests and unwanted-contact rate;
- time to resolve rights and illegal-content reports;
- public projects without adequate source provenance;
- share-driven visits that become verified members or accepted connections.

## Actors

### Visitor

- Browses Live, Explore, Stats, project details, and public updates.
- Opens original sources.
- Reports incorrect, personal-data, rights, illegal, or scam content without an
  account.
- Cannot publish, claim, or request an introduction.

### Verified member

- Has a durable authenticated identity, a verified email address, and an
  accepted current version of the terms and privacy notice.
- May use a private email with an optional public display name.
- May submit bounded public URLs, declare needs and offers, and request
  introductions.
- Is not presented as a legally identified person or product owner merely
  because the account is verified.

### Verified creator

- Is a verified member with accepted evidence of control over a project.
- May manage the public project profile, publish project updates, select
  collaboration intents, and use verified share assets.
- Loses creator controls and the public claim badge if the claim is revoked.

### Verified organization

- Has verified control of an organization domain and an accountable member.
- May manage multiple projects and explicitly authorized team members.
- Does not expose private team or account data publicly.

### Operator

- Resolves creator and organization claims, reports, appeals, sanctions, and
  urgent archival requests.
- Can distinguish automated evidence from human decisions.
- Cannot silently convert a member submission into a verified ownership claim.

## Trust model

Trust has separate, visible meanings:

| Signal | What it proves | What it does not prove |
| --- | --- | --- |
| Verified member | Control of a durable sign-in identity and verified mailbox | Legal identity, expertise, or product ownership |
| Verified creator | Accepted control evidence for one project | Ownership of unrelated projects or every external claim |
| Verified organization | Accepted domain and organization control | Accuracy of every marketing statement |
| AI interpretation | Bounded extraction from the cited source | Creator approval, legal truth, or endorsement by Idea Map |
| Promoted by Moinsen | Deliberate contextual house promotion | Organic rank or community popularity |

Accepted claim evidence may include control of the canonical domain, a
project-hosted verification value, an official repository, or another
revocable proof tied to the source. Exact mechanisms are an implementation
decision, but email verification alone can never produce a creator badge.

New and low-trust accounts receive lower submission and connection limits.
Trust is earned through verified actions and clean operation; there is no
public numerical trust score that can be gamed or mistaken for quality.

## Core objects

### Project node

A stable, source-backed public record for one concrete app, tool, automation,
or experiment. Existing idea IDs and immutable revisions remain authoritative.
A source may still yield multiple project nodes. Similar projects are never
automatically merged.

### Submission

The authenticated act of asking Idea Map to analyze a public URL. It records
the submitting member privately for accountability but does not publish that
member's identity by default and does not create ownership.

### Claim

A revocable relationship between a member or organization and a project. A
claim moves through pending, verified, rejected, and revoked states with an
operator-visible reason and an appeal path.

### Intent

A structured, time-bounded statement attached to a member or claimed project:

- looking for testers;
- looking for a collaborator;
- looking for a design partner;
- looking for a first customer;
- looking for an integration;
- offering testing, product feedback, distribution, technical help, or an
  integration.

Investor solicitation, securities promotion, fundraising, and money transfer
are not V2 intents.

### Connection request

A private, structured request containing the project, requested intent, short
reason, and requesting public profile. Contact details remain private until the
recipient accepts. The recipient can decline, block, report, or revoke.

### Project update

A source-linked public milestone from a verified creator. Updates retain
provenance and revision history and cannot overwrite the original AI
interpretation without a new revision.

### Promotion

A separately rendered and labelled Moinsen house placement. Promotion never
changes organic map, search, similarity, or match ranking.

## Core loops

### Trusted publication

1. A visitor signs in and becomes a verified member.
2. The member submits one public URL.
3. Existing URL safety, Turnstile, rate, queue, extraction, and local-AI gates
   run unchanged or more strictly.
4. Accepted project nodes publish with source provenance and an AI label.
5. The UI states `Submitted by a verified member` without implying ownership.
6. A located project pulses on the globe without moving the visitor's camera.

The verified-member requirement applies to submissions accepted after the
recorded V2.1 trust-gate cutover. Existing source-backed records keep their
stable IDs and immutable revisions and must be labelled as pre-verification
legacy records; they are never retroactively assigned to a synthetic member.

### Ownership

1. A verified member requests a creator or organization claim.
2. Idea Map requests project-control evidence.
3. Automated checks may validate evidence but do not invent missing proof.
4. The claim becomes verified, rejected, or remains pending with a reason.
5. A verified claim adds the public badge and project-management rights.
6. Revocation removes rights and attribution without deleting immutable public
   project history.

### Matching and introduction

1. Members and verified projects declare explicit needs and offers.
2. Idea Map suggests similar or complementary projects using public project
   fields and those declared intents.
3. Every suggestion explains the principal matching reason.
4. One member sends a bounded structured request.
5. The recipient accepts, declines, blocks, or reports.
6. Only acceptance reveals the contact handoff selected by both parties.

### Distribution

1. A verified creator receives a canonical public project page.
2. Idea Map generates source-linked social cards, launch cards, and optional
   `Found on Idea Map` or `Verified on Idea Map` badges.
3. The creator shares or embeds those assets.
4. Incoming visits are counted only through minimal first-party attribution.
5. Aggregate results help the creator understand reach without cross-site or
   behavioral tracking.

## Matching contract

- Match inputs are project problem, audience, type, category, tags, language,
  coarse country, stage, and explicit needs/offers.
- Match outputs show the important reasons, not a mysterious compatibility
  score.
- Private email, reports, sanctions, browsing history, and inferred sensitive
  traits are never match inputs.
- Similarity means `worth talking to`, not copying, infringement, or automatic
  competition.
- A member can disable matching globally or per project.
- Declined and blocked relationships must not be repeatedly resurfaced.
- There is no open inbox, unrestricted direct messaging, contact scraping, or
  bulk outreach.

## Distribution and house-promotion contract

Creator distribution features may include:

- canonical project pages;
- social preview cards;
- `looking for testers` and other intent cards;
- embeddable verification badges;
- source-linked public updates;
- privacy-safe aggregate views, outbound clicks, shares, and accepted
  connections.

Moinsen may promote its own products only when all of the following are true:

- the placement is visibly labelled `From the makers of Idea Map`, `Moinsen`,
  or `Promoted by Moinsen`;
- the promoted project follows the same claim and content rules;
- placement is contextual to the current project/category, not based on a
  behavioral profile;
- it is visually separate from organic results;
- it does not alter organic rank, project metrics, or match results;
- no third party pays for the placement;
- email promotion is covered by a separate, recorded marketing opt-in and can
  be withdrawn without losing the account.

Third-party ads, ad auctions, tracking pixels, cross-site identifiers, and sale
or sharing of member data are outside this authorization.

## Public and private fields

### Public project fields

- stable project ID and immutable revision number;
- title, summary, category, type, restrained tags, canonical URL, and domain;
- optional supported country and location confidence;
- publication and update timestamps;
- visible `AI-generated interpretation` label and source provenance;
- claim state: unclaimed, pending without claimant identity, verified creator,
  verified organization, or revoked;
- opted-in public creator/organization display name and profile link;
- project stage, language, needs, offers, and intent expiry;
- source-linked creator updates;
- separately labelled Moinsen promotion state when applicable.

### Public member fields

- optional display name or alias;
- optional short role/skills statement;
- opted-in coarse location and languages;
- verified-member state;
- projects with verified public claims;
- active opted-in offers.

### Private fields

- verified email and authentication issuer/subject;
- terms, privacy, age declaration, and marketing-consent records;
- submitter-to-submission relation when the submitter is not public;
- raw claim evidence and operator notes;
- connection request text, contact handoff, blocks, and reports;
- abuse, risk, and sanction signals;
- rights-request details and reporter contact data;
- raw first-party attribution events before aggregation.

Private fields must never appear in public APIs, screenshots, prompts, share
assets, or project exports.

## Safety and moderation contract

- Member features are for adults; public browsing and rights reporting remain
  available without an account.
- Verified email is an accountability signal, not a scam-free badge.
- Account and client-network limits operate together; raw IP addresses remain
  unpersisted.
- Existing SSRF, DNS/rebinding, redirect, protocol, MIME, response-time, and
  byte limits remain mandatory.
- Links or projects associated with phishing, malware, impersonation, illegal
  products, deceptive financial claims, or unsupported ownership claims may be
  blocked or archived.
- Automated checks can reject hard policy violations and prioritize review.
  Fraud, ownership, rights, and appeal decisions retain an accountable operator
  path.
- Every restriction has a bounded reason visible to the affected member.
- Members can appeal claim, content, or account restrictions.
- Urgent credible personal-data or rights complaints archive public content
  first and investigate second.
- Reports, moderation decisions, and appeals remain actionable after restore.

## Privacy and legal change contract

The current public privacy and terms pages describe the implemented V1/schema-3
system and must not claim V2 behavior before it exists. The V2 implementation
cannot be released until the public texts and record of processing activities
are updated in the same release.

Required privacy purposes for V2:

| Purpose | Minimum data | Product rule |
| --- | --- | --- |
| Account and security | verified email, stable subject, timestamps, terms version | private; deletable; no marketing by default |
| Authenticated submission | actor-to-submission relation, URL, status | submitter private unless explicitly opted in |
| Claim verification | method, evidence, decision, timestamps | raw evidence minimized and removed after resolution |
| Matching | public project fields, explicit intents, blocks | no sensitive inference or browsing-history input |
| Introduction | request, consent state, selected handoff | contact private until mutual acceptance |
| Distribution measurement | short-lived first-party event, aggregate counts | no external analytics or cross-site tracking |
| Marketing | separate opt-in, notice version, confirmation and withdrawal | never bundled with account creation |
| Moderation and appeal | reason, decision, evidence, timestamps | confidential and access-controlled |

V2 retention maxima, subject to final legal review before release:

| Record | Maximum/product behavior |
| --- | --- |
| Account and private profile | until account deletion; remove active identity and private profile promptly |
| Published project and immutable revisions | survive account deletion until archival, rights removal, or end of public purpose |
| Private submitter link for a published project | detach or pseudonymize on account deletion unless required for an active dispute |
| Rejected, unreadable, insufficient, failed, or AI-unavailable submission | 30 days |
| Raw claim challenge or evidence | remove within 30 days after verification, rejection, expiry, or withdrawal |
| Claim result and proof hash | while active and up to 90 days after revocation for appeal handling |
| Pending connection request | expires after 30 days |
| Declined or expired request content | remove within 30 additional days; retain only non-personal aggregate outcome |
| Accepted connection consent record | until revoked/account deletion, then remove within 90 days unless an active dispute exists |
| Raw first-party attribution event | 30 days, then aggregate without a member or client identifier |
| Account abuse/sanction evidence | active period plus at most 180 days; longer blocks require an operator reason and annual review |
| Withdrawn marketing consent proof | retain only under a legally approved evidence schedule; stop marketing immediately |
| Resolved reports | current 90-day rule unless final legal review requires a shorter period |
| Verified backups | rolling maximum 35 days with post-restore rights replay |

Account deletion removes authentication identities, private profile fields,
intents, pending connections, and claim-management rights. Public project and
revision history may survive, but personal attribution is removed unless the
member explicitly transfers a verified claim or a legal hold is documented.

Required public terms changes in the V2 release:

- member features are limited to adults;
- submission does not assert ownership;
- public creator attribution requires verification;
- members license only the profile, intent, update, and share content they add;
- external source ownership remains with its respective rights holder;
- prohibited use includes scams, impersonation, malware, bulk outreach,
  unlawful content, and deceptive financial promotion;
- moderation decisions include reasons and an appeal path;
- contact exchange is consent-based and Idea Map does not guarantee a
  relationship or transaction;
- account deletion does not automatically erase source-backed public project
  history, while applicable correction, objection, and erasure rights remain;
- Moinsen house promotion is labelled and separate from organic ranking.

Required AI transparency changes in the V2 release:

- every AI-generated title, summary, category, tag set, location, or match
  explanation is visibly identified as an AI interpretation where presented;
- generated public assets retain project and source provenance;
- machine-readable marking is added where applicable;
- creator edits and AI interpretations remain distinguishable revisions;
- no badge or match text implies human verification of AI-generated facts.

The V2 public legal texts require final qualified legal review. This contract
is the product and engineering change record, not legal advice.

## Main-screen wireframe

Screen goal:

- Preserve map-first discovery while exposing trust, active needs, and a clear
  path from discovery to a consent-based connection.

Primary actor:

- Visitor discovering projects; verified member when submitting or connecting.

Layout:

- Top area: brand, Live, Explore, Matches, My Projects/account state.
- Main area: verified submission control and dominant globe.
- Right area: newly discovered projects with compact claim and intent signals.
- Bottom rail: project, country, active-intent, and accepted-connection counts.
- Detail/modal: provenance, AI interpretation, verified claim, needs/offers,
  source, report, share, and connection action.
- Promotion zone: one visually separate, explicitly labelled contextual
  Moinsen placement outside the organic feed.

Primary flow:

1. Browse the map or feed without an account.
2. Open a project and inspect source, AI, claim, and intent signals.
3. Sign in only when submitting, claiming, or requesting a connection.
4. Complete the selected action with an explicit resulting state.

Important states:

- Visitor: submission control explains `Verified account required` without
  blocking discovery.
- Verified member: submission and connection actions are enabled.
- Unclaimed: shows source-backed project without a creator identity.
- Claim pending: does not expose the claimant or imply ownership.
- Claim verified: shows the verified creator/organization badge.
- Connection pending/accepted/declined/blocked: clear private state.
- Promotion: always labelled and visually separate.
- Error/blocked: bounded reason, retry or appeal path, and no false success.

```text
+------------------------------------------------------------------+
| IDEA MAP | Live | Explore | Matches | My Projects | Verified ✓   |
+------------------------------------------------------------------+
| Paste a public project URL...                     [Discover]     |
| Verified accounts publish · Browsing stays public                |
+----------------------------------------+-------------------------+
|                                        | JUST DISCOVERED         |
|            ROTATING GLOBE              |                         |
|                                        | Project name  Claimed ✓ |
| Filters:                               | Looking for: Testers    |
| All · Testers · Collaborators          | [View] [Connect]        |
| Customers · Integrations               |                         |
|                                        | Project name  Submitted |
|                                        | Similar to your project |
+----------------------------------------+-------------------------+
| Projects · Countries · Active needs · Accepted connections       |
+------------------------------------------------------------------+
| From the makers of Idea Map · Moinsen              [labelled]    |
+------------------------------------------------------------------+
```

The map, submission control, feed rail/sheet, bottom metrics, reduced-motion
behavior, keyboard access, and mobile composition remain governed by
`docs/05-design-system.md`. V2 adds compact trust and intent signals; it does
not authorize a card-heavy dashboard or a public social profile wall.

## V2 product epics

### V2.1 — Trust gate

- Verified member account lifecycle and deletion.
- Authenticated submissions with member and network limits.
- Clear separation between submitter and owner.
- Creator and organization claim verification, revocation, and appeal.
- Public AI and trust labels.

### V2.2 — Connection layer

- Public optional member profile.
- Structured needs and offers with expiry.
- Explainable similar and complementary project suggestions.
- Double-opt-in connection requests, blocks, reports, and revocation.

### V2.3 — Distribution layer

- Canonical verified project pages.
- Share cards, intent cards, source-linked updates, and embeddable badges.
- Minimal first-party aggregate attribution.
- Clearly labelled contextual Moinsen house promotion.
- Separate double-opt-in marketing communication.

Investor matching, open messaging, third-party ads, payments, paid ranking,
and a general-purpose social feed require separate future product, legal,
privacy, abuse, and acceptance decisions.

## V2 acceptance gates

V2 is not complete until fresh evidence proves all of the following:

1. Every public submission is bound to a verified member; unauthenticated
   submission fails closed while browsing and reporting remain public.
2. Member verification, creator claim, organization claim, AI interpretation,
   and Moinsen promotion are visibly and semantically distinct.
3. Claim proof, rejection, revocation, transfer, deletion, and appeal preserve
   stable project IDs and immutable revisions.
4. Connection contact data remains private until mutual acceptance; decline,
   block, report, expiry, and deletion work end to end.
5. Match explanations use only allowed fields and never expose or infer
   sensitive data.
6. Organic ordering is unchanged by house promotion; every placement is
   labelled on desktop, mobile, accessibility tree, and share surfaces.
7. Marketing consent is separate, unselected by default, recorded, revocable,
   and honored without tracking pixels.
8. Account deletion and retention remove private identity, claim evidence,
   intents, connections, and attribution events according to this contract;
   backup restore replays newer requests.
9. Public privacy, terms, AI transparency, notice/action, moderation reason,
   and appeal texts match the deployed system and pass final legal review.
10. Unit/API, browser, accessibility, responsive, migration, backup, restore,
    container, deployment, and public acceptance gates pass without treating
    local evidence as production proof.

## Compact PAD/PRD

# PAD/PRD: Idea Map Verified Build Network

## Problem

- Anonymous submissions create scam, impersonation, and accountability risk.
- Project creators lack trusted ownership, distribution, and collaboration
  tools.
- People discovering similar ideas cannot safely connect.

## Context

- Public browsing and reporting remain account-free.
- Publishing, claiming, and connection actions require a verified member.
- Account verification and project ownership are separate trust states.
- Existing source, local-AI, provenance, privacy, and map-first boundaries
  remain.

## Users / Actors

- Visitor: discover projects and report problematic content.
- Verified Member: submit projects and request consent-based connections.
- Verified Creator: claim, enrich, update, and share a project.
- Verified Organization: manage verified projects and authorized team members.
- Operator: resolve claims, reports, sanctions, and appeals.

## User Value

- Discover real projects with understandable trust and provenance.
- Find testers, collaborators, design partners, customers, and integrations.
- Turn a claimed project into a reusable launch and distribution surface.

## Core System Behavior

- Bind every submission to a verified member without publishing private
  identity by default.
- Verify ownership separately through project-controlled evidence.
- Match explicit needs and offers with explainable reasons.
- Reveal contact details only after mutual consent.
- Produce source-linked public pages, updates, badges, and share assets.
- Keep moderation, deletion, consent, and promotion transparent.

## Main Screen

- Purpose: discover trusted projects and active collaboration opportunities.
- Key zones: account-aware header, verified submission control, dominant map,
  project feed, intent filters, compact metrics, separate house promotion.
- Primary flow: discover -> inspect provenance/trust -> submit, claim, share, or
  request connection.

## Major Features / Epics

- Trust gate and verified project ownership.
- Structured intents and double-opt-in introductions.
- Project launch pages, updates, badges, and share assets.
- Minimal aggregate attribution and labelled Moinsen promotion.
- Notice, moderation, appeal, retention, and account deletion operations.

## Constraints

- No anonymous publishing beyond account-free suggestions, which publish only through the local AI gate (amendment 2026-12-21).
- No public email, open messaging, behavioral profiling, or external analytics.
- No paid placement inside organic ranking.
- No third-party advertising, investment transaction, or fundraising workflow.
- No silent merging of projects or loss of source/revision provenance.

## Expected Outputs

- Trusted project graph and verified creator-project relationships.
- Explainable project and collaborator suggestions.
- Accepted introductions with explicit consent.
- Shareable launch assets and privacy-safe aggregate outcomes.
- Auditable claims, moderation, deletion, consent, and promotion records.

## Out of Scope

- Comments, likes, follower counts, open DMs, payments, fundraising,
  third-party ads, paid ranking, and a generic social network.

## Open Questions

- Exact account and project-control verification mechanisms are selected during
  implementation planning without weakening the trust distinctions above.
- Final legal bases and the evidence-retention schedule require qualified legal
  review before the V2 release.
