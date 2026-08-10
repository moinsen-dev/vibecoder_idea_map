# Idea Map Product Expansion Discovery

Status: concept locked; bounded local prototype implemented and browser
verified; variant selection, moderated field validation, functional alpha, and
production authorization remain open  
Date: 2026-08-08  
Decision owner: product owner  
Current gate: select one prototype direction, then run five moderated
comprehension sessions

## Recommendation

Evolve Idea Map into a **Verified Project Graph** rather than a generic social
feed or an undifferentiated directory.

The graph joins three product loops around one source-backed project node:

1. **Market** — publish a credible project page and reusable launch surface;
2. **Validate** — distinguish attention, stated intent, and real commitment;
3. **Connect** — explain which projects and members are similar or
   complementary and offer a double-opt-in introduction.

This sharpens the already approved V2 direction. It does not authorize
matching, analytics, public identity, or production changes before their
trust, privacy, moderation, deletion, browser, legal, and release gates pass.

The first product slice should be the narrower **Project Signal Loop**:

> source-backed project page → verified test/help intent → structured request
> → mutual acceptance → recorded useful outcome

The animated project neighborhood is how a relevant project or person is
discovered. It is not an engagement goal and does not replace this outcome
loop.

## Local prototype checkpoint

The product owner locked the Project Signal Loop concept and authorized only
the bounded local `PROTOTYPE` envelope on 2026-08-08. Three complete,
isolated React treatments now live under
`prototypes/project-signal-loop/`:

- **Orbit** — spatial-first project neighborhood;
- **Signal Desk** — evidence-first trust and validation workspace;
- **Guided Match** — action-first source-to-outcome sequence.

All three cover the same concept boundary: third-party intake with minimum
source/responsibility fields, separate member/source/claim statements, the
honest validation ladder, explainable project proximity, structured request,
decline/block/report, double opt-in, private contact handoff, and useful-outcome
recording. They use simulated local data and do not call the API, change
`src/`, create schema 8, expose a real contact, or publish anything.

Local evidence includes a dedicated TypeScript pass, a standalone Vite build,
real browser interaction through the full mutual-acceptance/outcome path,
desktop screenshots at 1440×1000, mobile screenshots at 390×844, no horizontal
overflow, reduced-motion verification, no browser console errors, and no Axe
WCAG A/AA violations in the tested states. Screenshot artifacts use the
`project-signal-loop-*.png` prefix under `output/playwright/`.

This is implementation and comprehension-test infrastructure only. It is not
human demand evidence, field validation, a functional alpha, or proof that the
public app changed.

## Research verdict

Current competitors prove active markets for launch distribution, early-user
feedback, project discovery, and consent-based founder matching. Current
community language also shows confusion between curiosity metrics and actual
validation, and explicit demand for finding similar indie projects. The
evidence is nevertheless indirect: Idea Map has no target-user interviews,
observed cohort, conversion rate, or willingness-to-pay evidence.

Qualification scores:

| Evidence | Pain | Profitability | Feasibility | Recommendation |
| ---: | ---: | ---: | ---: | --- |
| 63 | 67 | 58 | 76 | **VALIDATE** |

Pain and profitability do not meet the BUILD thresholds. A functional alpha is
therefore premature even though the current architecture makes a narrow slice
technically plausible. The evidence ledger, weighted score construction, and
skeptic review are in:

- `output/product-shaping/01-discovery/source-ledger.md`;
- `output/product-shaping/01-discovery/qualification-scorecard.md`;
- `output/product-shaping/01-discovery/skeptic-review.md`.

## Draft problem playback

### Primary actor

An independent builder or small AI product team trying to get a concrete app,
tool, automation, or experiment discovered, validated, and connected to the
right people.

Secondary actors are curious visitors, prospective users/testers, project
finders who submit a useful third-party project, and verified responsible
creators or organizations.

### Situation

When a project is launched or discovered, it is scattered across source pages,
launch platforms, social posts, communities, and private outreach. A visitor
can see that the project exists but cannot reliably tell:

- whether a real person has the stated problem or wants to try the solution;
- whether the submitter is actually responsible for the project;
- which nearby project is a duplicate, a useful comparison, or a potential
  collaborator;
- which member would be useful to connect with and why.

### Current workaround

Builders collect views, likes, comments, forms, waitlists, DMs, and spreadsheet
notes across unrelated tools. Similar teams usually find each other by chance,
and third-party project listings often blur the difference between discovery,
submission, and ownership.

### Frequency

The problem recurs for every project at launch, during early validation, and
whenever the team needs testers, collaborators, design partners, customers, or
integrations.

### Consequence

Builders get visibility without trustworthy learning, visitors produce vanity
signals instead of commitments, parallel teams duplicate effort, and useful
connections happen late or not at all. Incorrect responsibility attribution
also creates privacy, impersonation, and rights risk.

### Value moment

Idea Map becomes useful when a project receives either:

- a credible, explicit signal such as `I have this problem`, `I want to try
  this`, or `I will test this`; or
- an explainable project/member introduction that both parties accept.

The strongest loop combines both: a public project attracts a relevant member,
that member supplies a meaningful validation signal, and the system offers a
consent-based next step.

## Candidate product shape

```text
SOURCE-BACKED PROJECT
        |
        +--> MARKET
        |    project page -> share/update -> attributable visits
        |
        +--> VALIDATE
        |    attention -> verified intent -> accepted test/intro
        |
        +--> CONNECT
             similar/complementary project -> explained reason
             -> double opt-in -> private contact handoff
```

The globe remains the discovery core. It gains a project-proximity layer:
projects can appear close because they address the same problem, audience, or
workflow, while complementary projects can be connected with a different
edge. The interface must explain the principal reason and must not expose a
mysterious compatibility score.

## Third-party submission and responsibility boundary

A verified member may submit a project they do not own, but the submission
must explicitly record the member's relationship to it:

- owner or creator;
- team member;
- submitting a project found elsewhere;
- relationship unknown.

Candidate minimum intake:

- project name;
- canonical source URL;
- source type or source label;
- submitter relationship;
- responsible party type: person, organization, or not established;
- responsible party display name and public evidence URL when the source
  supports it.

Supplying a name never creates a verified ownership badge. For a third-party
submission, Idea Map may show a source-attributed responsible entity only when
the public source supports it, labelled `From source — not verified`. A public
creator or organization badge still requires the separate claim proof and
revocation flow. Private email or contact data must not be entered or exposed
for a third party.

For the first slice, `responsible party` defaults to a legal entity, brand, or
project team. A third-party submission must not publish a natural person's name
unless that person self-submits or verifies a claim, or a qualified legal review
has approved and the product has implemented the complete GDPR Article 14
notice, source, objection, correction, erasure, and retention path. If neither
condition holds, publish `responsibility not established` instead.

## Validation ladder

Do not reduce validation to a generic like counter. Keep three visibly
different evidence levels:

1. **Attention** — privacy-safe aggregate project views, source opens, and
   shares. This measures distribution, not demand.
2. **Intent** — a verified member explicitly selects `I have this problem`,
   `I want to try this`, `I can test this`, or another bounded intent. Signals
   are deduplicated, revocable, and never reveal private email.
3. **Commitment** — a member accepts a test invitation or mutual introduction.
   This is the strongest product validation event, but still does not prove
   willingness to pay or market size.

The project owner sees the funnel with honest labels. The first slice keeps
validation aggregates private and applies a minimum anonymity threshold.
Public aggregate counts, if ever introduced, need a later explicit product and
privacy decision and must not reward spam/popularity gaming.

## Matching boundary

Candidate matching inputs:

- source-backed problem and audience;
- project type, category, restrained tags, language, and coarse country;
- declared stage, needs, and offers;
- explicit validation or collaboration intent when the member opts in.

Forbidden inputs remain private email, reports, sanctions, private browsing
history, inferred sensitive traits, or cross-site tracking. Contact details
remain private until both parties accept a structured request.

## Scope boundaries

Keep out of the first network slice:

- generic likes, popularity leaderboards, comments, follows, and open DMs;
- public submitter email or mandatory public member profile;
- automatic ownership from submission or email verification;
- personality profiling or opaque people scores;
- third-party advertising, paid ranking, payments, fundraising, or investment
  transactions;
- marketing email without a separate unselected opt-in.

## Material assumptions to validate

1. Builders value trustworthy user intent and accepted introductions more than
   another directory listing.
2. Enough visitors will verify an account to provide a meaningful signal or
   accept a connection.
3. Source-backed similarity plus explicit needs/offers produces better
   introductions than simple category overlap.
4. Third-party submissions increase useful coverage without creating an
   unmanageable impersonation or Article 14 privacy burden.
5. The network can reach useful density in a narrow initial segment before
   expanding to every kind of project.

## Current legal design consequences

- DDG provider information still needs exact operator facts, direct access, and
  public verification; a template does not prove an adequate Impressum.
- Indirectly sourced natural-person data triggers a GDPR Article 14 assessment
  and generally timely information, including source and rights. The concept
  avoids this public field by default.
- A user-submitted public-project service likely needs DSA-ready contact,
  terms, notice-and-action, receipt/outcome/redress, and reasoned moderation
  operations. Exact classification and exemptions require qualified review.
- The AI Act is generally applicable as of 2026-08-02. AI interpretations and
  match explanations need visible, and where applicable machine-readable,
  marking plus human/editorial responsibility boundaries.
- First-party attribution must avoid non-essential browser storage. Marketing
  consent remains separate, unselected, and revocable.

These points are product and release gates, not legal advice or a compliance
claim. The detailed concept and experiment are recorded in
`output/product-shaping/02-shape/project-signal-loop.md`.

## Reversal condition

If observed builders want distribution but do not act on structured validation
or introductions, narrow the product to verified project pages plus the
validation ladder and defer the relationship graph. If visitors will not
provide a verified signal, treat aggregate attention only as marketing data,
not user validation.

## Next gate

The 2026-08-10 founder-first sequencing decision in
`docs/17-founder-first-acceptance.md` supersedes the five moderated sessions as
the prerequisite for a functional alpha. First prove the owned-project loop,
audit the owner's corpus without publishing, and run a ten-record canary. The
moderated Orbit protocol remains optional later research and remains `0/5`.

This change authorizes founder-focused local product work, not schema 8, a
production bulk import, matching, deployment, paid recruitment, promotion, or
a public-launch claim. Those actions retain their separate implementation,
privacy, migration, and authorization gates.
