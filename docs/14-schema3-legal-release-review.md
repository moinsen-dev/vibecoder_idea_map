# Schema-3 legal and operator release review

Date prepared: 2026-08-09  
Release scope: Tag `schema3-v1-final`  
Decision state: `LEGAL_REVIEW_OPEN`

This is an engineering-to-legal review packet. It records implemented behavior,
technical evidence, and the decisions a qualified reviewer or accountable
operator must make. It is not legal advice, a compliance certificate, or
deployment authorization.

## Exact release behavior

- Public browsing, public source submission, source opening, and public
  correction/removal reporting remain account-free.
- A submitted public URL is fetched under bounded SSRF controls and interpreted
  by the private local Ollama runtime. Bounded source text is not persisted.
- Published ideas contain an AI-generated title, summary, category, type, tags,
  optional coarse country, confidence values, source URL/domain, and timestamp.
- Idea detail visibly identifies the generated content as `AI interpretation`
  and links the original source.
- The public report form records the affected idea, one bounded reason,
  optional details, optional reporter email, a pseudonymous HMAC client key,
  status, and timestamps. Turnstile, per-network rate limits, and duplicate
  suppression apply.
- The optional Cloudflare Access account path can privately store a verified
  email identity, issuer/subject, a claim, or a tester intent. Using the
  account path is not required for public browsing, submission, or reporting.
- Published ideas and immutable revisions survive retention. Failed
  submissions, technical events, resolved reports, pseudonymous abuse keys,
  and backups use the periods stated in the public privacy text.
- Hetzner hosts the private server. Cloudflare provides the public edge,
  Tunnel, Turnstile, and optional Access path. No external analytics, remote AI,
  advertising, or marketing runtime is part of schema 3.

## Engineering consistency already checked

- The rendered Impressum contains the natural-person controller name, postal
  address, email address, VAT ID, and the currently assumed MStV responsibility
  statement.
- Impressum, privacy, and terms are directly addressable and linked from every
  product view in desktop and mobile browser tests.
- The privacy text names the implemented purposes, principal data classes,
  legal bases, legitimate interests, recipients, possible third-country
  processing, retention periods, rights, complaint route, local AI boundary,
  Turnstile, Access, and restore replay.
- The terms distinguish a submitted source from creator ownership and reserve
  correction, removal, and archival actions.
- Public API tests exclude reporter email and private account data.
- Backup and privacy operations are implemented and tested. A fresh production
  schema-2 snapshot was independently copied to the FileVault-protected Mac on
  2026-08-09 and passed SHA-256, manifest-count, SQLite integrity, idea, and
  immutable-revision checks.

These checks prove consistency with the code. They do not establish that the
chosen legal bases, service classification, or notices are legally sufficient.

## Blocking legal and operator decisions

### L1 — Provider facts and direct contact

Operator input recorded 2026-08-10: Ulrich Diedrichsen confirmed that the
published natural-person name, address, and VAT ID are his provider data and
selected `business@moinsen.dev` as the canonical Idea Map contact mailbox. The
mailbox delivery/reply check, exact legal/business capacity, and applicability
of any additional provider facts remain open, so the L1 sign-off boxes below
remain unchecked.

Confirm the controller's exact legal/business capacity, address, VAT ID, and
whether the published email channel satisfies the required rapid electronic
contact and direct communication for this offering. Confirm whether register,
supervisory-authority, professional, or other provider facts apply. Section 5
DDG requires applicable provider information to remain easily recognizable,
directly accessible, and permanently available.

Primary source: <https://www.gesetze-im-internet.de/ddg/__5.html>

### L2 — GDPR Articles 13 and 14

Confirm the legitimate-interest balancing and whether every required Article
13 detail is sufficiently specific. For information about identifiable natural
persons obtained from public project sources, define an operational Article 14
decision path: individual notice, timing, source information, or the precise
documented exception and safeguards. A generic privacy page alone must not be
assumed to close every indirect-collection case.

Primary source: <https://eur-lex.europa.eu/eli/reg/2016/679/oj>

### L3 — Digital Services Act classification and notice/action

Obtain a written classification of Idea Map's schema-3 activity under the DSA.
If it is a hosting service for any submitted information, the candidate now
takes a conservative Article-16-oriented posture: the unlawful-content path
binds the exact idea and source, requires a reason and good-faith declaration,
generally requires name/email, implements the narrow
child-sexual-abuse/exploitation exception, stores a confidential structured
notice, and returns an immediate reference. The classification plus operator
evidence for outcome, reason, and redress messages are still open and cannot be
closed by UI copy alone.

Primary source: <https://eur-lex.europa.eu/eli/reg/2022/2065>

### L4 — EU AI Act transparency

Confirm Idea Map's provider/deployer role and the applicability of Article 50
to generated project interpretations. Schema 3 now visibly labels the detail
view and exposes `interpretation: "ai_generated"` in the public DTO plus
`data-ai-generated="true"` in the dialog. Confirm whether this marker is
sufficient and whether an additional editorial-responsibility notice is
required before deployment. The AI Act is generally applicable from
2026-08-02, subject to its staged exceptions.

Primary source: <https://eur-lex.europa.eu/eli/reg/2024/1689/oj>

### L5 — Processor and transfer records

Outside the repository, retain and verify the current Hetzner processing
agreement and contracting party plus the current Cloudflare DPA, subprocessor
list, account/zone ownership, and applicable transfer mechanism. Confirm that
the public text matches the actual products enabled in the Cloudflare account.

### L6 — Media, consumer, and dispute obligations

Confirm whether the MStV responsibility statement applies to the generated
project summaries and whether any consumer-dispute, accessibility, or other
sector-specific information is required for this free offering. Remove
inapplicable claims rather than publishing defensive boilerplate.

## Sign-off record

The accountable operator keeps confidential agreements and legal advice
outside Git. Record only the bounded release result here:

- [ ] Controller and applicable provider facts confirmed.
- [ ] Public contact mailbox tested and assigned to an operator.
- [ ] Hetzner and Cloudflare processor/transfer records confirmed current.
- [ ] Article 13/14 approach and documented exception workflow approved.
- [ ] DSA classification and required notice/action workflow decided.
- [ ] AI Act role and Article-50 implementation decided.
- [ ] MStV and any additional information duties decided.
- [ ] Resulting text, data, and workflow changes implemented and retested.
- [ ] Qualified reviewer/operator release decision and date recorded outside
      the public repository.

## Release rule

Schema 3 remains `LEGAL_REVIEW_OPEN` until every applicable item above has a
recorded decision. If review requires a data or workflow change, create a new
additive migration and release candidate; never edit migration 3 or describe
an unimplemented process in the public text. Only after the resulting candidate
passes the full release suite may the operator authorize the production
maintenance window.
