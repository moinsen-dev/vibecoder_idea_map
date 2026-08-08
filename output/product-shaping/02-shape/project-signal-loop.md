# Project Signal Loop — proposed concept shape

Status: concept locked; bounded local prototype implemented and browser
verified; moderated field validation and functional alpha remain unauthorized  
Date: 2026-08-08  
Vision: Verified Project Graph  
First wedge: Project Signal Loop

## The product in one sentence

Idea Map helps a builder with a live, source-backed project turn discovery into
one credible next step: a verified person commits to test, help, or connect,
and both sides accept the introduction.

## Target cohort

Start with independent builders and small AI product teams in Germany/EU that:

- have a working public prototype or launch page;
- need testers, a collaborator, or an integration partner within 30 days;
- can respond to a request within 72 hours;
- accept a public project page and a private, consent-based introduction flow.

This is intentionally narrower than every app, idea, founder, investor, or
curious visitor.

## One end-to-end loop

1. A verified member submits a source URL and states the relationship:
   `creator`, `team member`, `found elsewhere`, or `unknown`.
2. The source pipeline extracts the project. Before publication, the submission
   must have a project name, canonical link, source label/link, and a bounded
   responsible-party state.
3. The project publishes with three separate trust statements:
   - `Submitted by a verified member` — accountable submission, not ownership;
   - `From source: <organization/team>` — sourced, not verified control;
   - `Verified creator/organization` — only after separate claim proof.
4. A verified creator activates one time-bounded need, initially `looking for
   testers`, `looking for collaborator`, or `looking for integration`.
5. A visitor discovers the project directly or through its explained project
   neighborhood.
6. After sign-in, the member selects one bounded intent: `I have this problem`,
   `I want to try it`, `I can test`, or `I can help with <offer>`.
7. A high-intent signal becomes a structured private request. The recipient can
   accept, decline, block, or report.
8. Only mutual acceptance exposes the selected contact handoff. Both parties
   can later mark whether a test/conversation happened and whether it was
   useful.

## Validation hierarchy

| Level | Event | Honest interpretation | Product treatment |
| --- | --- | --- | --- |
| Attention | Project view, source open, share visit | Distribution occurred | Private aggregate funnel; never called demand |
| Relevance | `I have this problem` | Stated problem resonance | Verified, deduplicated, revocable signal |
| Trial intent | `I want to try` / `I can test` | Willingness to take a next step | Can create a bounded request |
| Commitment | Both sides accept | Permission to connect | Private contact handoff |
| Outcome | Test/conversation completed and marked useful | Observed follow-through | North-star numerator; not proof of payment or retention |

No public likes, leaderboard, follower count, or opaque popularity score is
part of this slice. Project owners can see private aggregates only above a
minimum anonymity threshold; individual identity is visible only through the
structured request path.

## Project neighborhood — the “party simulation” idea

The selected project is the fixed center. Neighbor nodes can move gently into
three explained relationship bands:

- **same problem** — solid violet edge;
- **same audience/workflow** — dotted blue edge;
- **complementary need/offer** — directed green edge.

Every edge shows up to two human-readable reasons. Selecting a node opens its
project detail; a connection action appears only when an active need/offer and
member permissions make it meaningful. The graph has a keyboard-operable list
equivalent, visible focus, reduced-motion static layout, and no public people
nodes.

The globe remains the macro discovery view. The project neighborhood is a
focused detail mode, not a replacement for geography or the organic feed.

## Matching baseline

Start deterministic and inspectable:

1. Generate candidates from category/type, normalized tags, language, and
   lexical overlap across title, summary, problem, and audience.
2. Add explicit reason codes for shared problem, shared audience, same
   workflow, and complementary need/offer.
3. Suppress archived, blocked, declined, expired, same-project, and opted-out
   relationships.
4. Require a minimum of one strong or two independent weak reasons.
5. Let humans label suggested edges `useful`, `not useful`, or `wrong reason`
   in the cohort evaluation.

Do not use browsing history, private messages, email, reports, sanctions,
sensitive traits, or inferred personality. Do not silently merge projects.
Evaluate local embeddings only after the deterministic baseline has a measured
recall problem; if introduced, version the model and keep the visible reasons
grounded in source-backed fields.

## Third-party responsibility rule

Required intake remains `name + canonical link + source + responsible party`,
but `responsible party` is a stateful attribution, not a free-form accusation:

| Situation | Public result |
| --- | --- |
| Source names a legal entity, brand, or project team | `From source — not verified` plus evidence link |
| Submitter is the creator/team member | Private relationship recorded; no public creator badge until claim proof |
| Source names a natural person and that person submits or verifies a claim | Opted-in public display name may appear |
| Third party names a natural person without claim/implemented notice path | Do not publish the person's name; show organization/team or `responsibility not established` |
| No reliable source supports responsibility | `Unclaimed · responsibility not established` |

This design preserves the user's minimum-information goal while avoiding an
unbounded public natural-person field.

## Proposed additive data boundaries after concept approval

No applied migration is changed or reused. Candidate future migrations start
at version 8 and remain subject to detailed planning:

- private submission relationship (`creator`, `team_member`, `finder`,
  `unknown`) attached to the existing authenticated submission;
- source-attributed public organization/team record with evidence URL,
  revision provenance, status, and removal timestamp;
- expiring project needs/offers controlled only by a verified claim;
- deduplicated, revocable validation signals tied privately to an actor and
  exposed only through thresholded aggregates;
- structured connection request, acceptance, block/report, handoff, expiry,
  and outcome records;
- reproducible project-edge reason records or deterministic computation with a
  versioned algorithm;
- short-lived first-party attribution events followed by non-identifying
  aggregates.

Exact schemas, retention, deletion cascades, backup/restore tests, and privacy
operations belong to the functional-alpha plan, not this concept artifact.

## Legal and trust release gates

Before any public release, the same release must include and verify:

- current operator-specific Impressum fields and globally reachable footer
  links under DDG section 5;
- privacy purposes, legal bases, recipients, retention, rights, and restore
  replay for every new record class;
- an Article 14 decision and operating path for any indirectly sourced natural
  person; the default concept avoids publishing that field;
- DSA contact points, terms describing moderation/algorithmic tools, a compliant
  notice-and-action payload, receipt/outcome/redress notices, reasoned
  restrictions, and the applicable complaint process;
- visible and, where applicable, machine-readable AI marking for interpretations
  and match explanations under the current AI Act;
- separate unselected marketing consent; no account-conditioning;
- no non-essential device storage or tracking without a compliant consent path;
- qualified legal review of the exact service classification, public text,
  legal bases, retention, minors/adult rule, and exemptions.

These are release gates, not a claim that the current app is compliant.

## Cheapest decisive field experiment

Assumption: a narrow builder cohort will act on verified intent and explained
project neighbors, not merely say the concept is interesting.

Method: a 14-day concierge cohort using consented participant data and manually
curated project pages/matches. It starts only after a local concept prototype
passes comprehension testing; it does not require a production migration.

Sample:

- 8 builders with live projects and an active tester/collaboration need;
- at least 16 prospective testers/collaborators from the same niche;
- 16 manually reviewed neighbor suggestions with explicit reasons.

Observed behaviors:

- builders approve/share their source-backed page;
- members complete a verified high-intent action;
- recipients accept or decline a structured request;
- accepted pairs complete a test/conversation and record usefulness.

Pass within 14 days:

- at least 6 of 8 builders activate a specific need and share or directly use
  their project page;
- at least 12 distinct verified high-intent signals span at least 4 projects;
- at least 5 mutual connections are accepted;
- at least 3 tests/conversations occur, with at least 2 marked useful by both
  parties;
- at least 70% of reviewed graph edges are judged relevant and the displayed
  reason is understood.

Fail:

- fewer than 4 builders activate/use a page, fewer than 6 high-intent signals,
  fewer than 2 accepted connections, or no completed useful outcome.

Ambiguous:

- activity thresholds pass but useful outcomes do not, or one unusually large
  audience supplies more than half the signals. Repeat once with a second
  segment before any functional alpha.

Maximum validation envelope: 14 calendar days, 5 person-days, and EUR 0 cash
using invited participants. Any paid recruitment, public hosting, outbound
marketing, or commercial price test requires separate explicit approval.

Decision after experiment:

- **BUILD** a functional alpha only on pass;
- **PIVOT** to trusted project pages plus private validation analytics if pages
  are used but connections fail;
- **KILL/DEFER** the network layer if verified intent and useful outcomes fail.

## Authorized prototype stage — implemented locally

`PROTOTYPE` only: a local, non-production, clickable desktop/mobile concept
covering third-party submission, trust labels, validation ladder, project
neighborhood, and double-opt-in states.

- Purpose: test comprehension before recruiting a cohort.
- Maximum effort: 2 person-days.
- Cash budget: EUR 0.
- Gate: in five moderated target-user sessions, at least 4/5 distinguish
  submitter/source party/verified owner, at least 4/5 identify commitment as
  stronger than views, and at least 3/5 can explain one project edge and reach
  the connection request state without coaching.
- Stop criterion: stop after one revision if any trust distinction remains
  misunderstood by more than 2/5 participants.
- Production authorization: no.

The product owner locked the concept and authorized this bounded prototype on
2026-08-08. Three local variants now cover the complete concept under
`prototypes/project-signal-loop/`; their implementation and browser evidence
do not count as human validation. The next gate is to choose one direction and
run the five moderated comprehension sessions. Functional alpha, runtime,
deployment, production, and spend remain unauthorized.
