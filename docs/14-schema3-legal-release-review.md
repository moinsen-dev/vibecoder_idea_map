# Schema-3 legal and operator release review

Date prepared: 2026-08-09  
Release scope: `release/schema3-v1`  
Decision state: `LEGAL_REVIEW_OPEN`

This is an engineering-to-legal review packet. It records implemented behavior
and the decisions a qualified reviewer or accountable operator must make. It
is not legal advice, a compliance certificate, or deployment authorization.

## Exact release behavior

- Public browsing, source submission, source opening, and public
  correction/removal reporting remain account-free.
- Public URLs are fetched under bounded SSRF controls and interpreted by the
  private Ollama runtime. Bounded source text is not persisted.
- Published ideas contain AI-generated interpretation fields, confidence,
  source provenance, and timestamps. Idea detail visibly says
  `AI interpretation` and links the original source.
- The report form stores the affected idea, one bounded reason, optional
  details/email, a pseudonymous HMAC client key, status, and timestamps.
  Turnstile, rate limits, and duplicate suppression apply.
- The optional Access path can privately store a verified email identity,
  issuer/subject, claim, or tester intent. It is not required for public use.
- Hetzner hosts the private server. Cloudflare provides the edge, Tunnel,
  Turnstile, and optional Access. Schema 3 has no external analytics, remote
  AI, advertising, or marketing runtime.

## Engineering consistency already checked

- The Impressum renders the recorded controller name, postal address, email,
  VAT ID, and currently assumed MStV responsibility statement.
- All three legal pages are directly addressable and linked from every view in
  desktop/mobile browser tests.
- The privacy text names implemented purposes, data classes, legal bases,
  interests, recipients, transfer possibility, retention, rights, complaint
  route, local AI, Turnstile, Access, and restore replay.
- Terms distinguish source submission from creator ownership.
- Public API tests exclude reporter email and private account data.
- A fresh production schema-2 snapshot was copied to the FileVault Mac and
  passed hash, manifest, SQLite integrity, idea, and revision checks.

These checks prove code/text consistency, not legal sufficiency.

## Blocking decisions

### L1 — Provider facts

Confirm the controller's exact legal/business capacity, address, VAT ID, and
whether the email channel satisfies rapid electronic contact and direct
communication. Confirm whether register, regulator, professional, or other
facts apply. Primary source: <https://www.gesetze-im-internet.de/ddg/__5.html>

### L2 — GDPR Articles 13 and 14

Confirm the legitimate-interest balancing and every Article 13 detail. For
identifiable people found in public project sources, define an operational
Article 14 path: individual notice and timing, or the precise documented
exception and safeguards. Do not assume a generic privacy page closes every
indirect-collection case. Primary source:
<https://eur-lex.europa.eu/eli/reg/2016/679/oj>

### L3 — DSA classification and notice/action

Obtain a written classification of schema 3 under the DSA. If it is a hosting
service for submitted information, the current general report form is not yet
accepted as Article-16-complete: name/email are optional, no explicit bona-fide
accuracy declaration is recorded, and there is no complete receipt, outcome,
reason, and redress workflow. Required evidence needs an additive migration
and operator process, not copy alone. Primary source:
<https://eur-lex.europa.eu/eli/reg/2022/2065>

### L4 — EU AI Act transparency

Confirm Idea Map's provider/deployer role and Article-50 applicability. Schema
3 visibly labels the detail view, but the public DTO has no dedicated
machine-readable `ai_generated` field. Decide whether a marker and additional
editorial-responsibility notice are required. The Act is generally applicable
from 2026-08-02 subject to staged exceptions. Primary source:
<https://eur-lex.europa.eu/eli/reg/2024/1689/oj>

### L5 — Processor and transfer records

Outside Git, verify the current Hetzner agreement/contracting party and the
Cloudflare DPA, subprocessors, account ownership, and transfer mechanism.
Confirm that the public text matches the products actually enabled.

### L6 — Other information duties

Confirm whether the MStV statement applies and whether consumer-dispute,
accessibility, or other sector-specific information is required for this free
offering. Remove inapplicable boilerplate.

## Bounded sign-off record

- [ ] Controller and applicable provider facts confirmed.
- [ ] Public mailbox tested and assigned to an operator.
- [ ] Hetzner and Cloudflare records confirmed current.
- [ ] Article 13/14 approach and exception workflow approved.
- [ ] DSA classification and notice/action requirements decided.
- [ ] AI Act role and Article-50 implementation decided.
- [ ] MStV and other information duties decided.
- [ ] Resulting text, data, and workflows implemented and retested.
- [ ] Qualified reviewer/operator decision and date recorded outside Git.

## Release rule

Schema 3 remains `LEGAL_REVIEW_OPEN` until every applicable item has a recorded
decision. If review requires a data or workflow change, add a new migration and
release candidate; never edit migration 3 or describe behavior that does not
exist. Only a fully retested candidate may enter the production window.
