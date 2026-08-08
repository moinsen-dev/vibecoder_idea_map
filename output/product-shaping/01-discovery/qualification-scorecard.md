# Idea Map expansion — qualification scorecard

Status: directional qualification after desk research, not market validation  
Date: 2026-08-08  
Recommendation: **VALIDATE**  
Authorized delivery stage: **NONE**

## Result

| Dimension | Score | Threshold for BUILD | Result |
| --- | ---: | ---: | --- |
| Evidence strength | 63 | 60 | Passes narrowly; direct evidence is weak |
| Pain | 67 | 70 | Does not pass |
| Profitability | 58 | 65 | Does not pass |
| Feasibility | 76 | 70 | Passes with legal/data constraints |

The direction is promising, but BUILD is not justified. The strongest evidence
proves that launch distribution, signal interpretation, similarity discovery,
and consent-based matching all exist as separate markets. It does not yet prove
that the chosen segment will adopt their combined Idea Map loop.

## Evidence strength — 63

| Subscore | Weight | Score | Weighted | Basis |
| --- | ---: | ---: | ---: | --- |
| Direct customer evidence | 30% | 38 | 11.4 | Current community problem language, but no first-party interviews or Idea Map cohort |
| Behavioral / transaction signal | 25% | 68 | 17.0 | Paid launch/research offers, competitor usage and matching activity; mostly self-reported |
| Source quality and independence | 20% | 72 | 14.4 | Primary competitor, legal, and technical sources plus independent community anecdotes |
| Segment match | 15% | 76 | 11.4 | Sources center on indie/SaaS builders, early adopters, launch, testing, and co-founder search |
| Recency | 10% | 85 | 8.5 | Most volatile claims checked on 2026-08-08; several user-language sources are from 2026 |

Weighted total: `11.4 + 17.0 + 14.4 + 11.4 + 8.5 = 62.7`, rounded to **63**.

## Pain — 67

| Subscore | Weight | Score | Weighted | Basis |
| --- | ---: | ---: | ---: | --- |
| Severity / consequence | 25% | 68 | 17.0 | Builders report wasted build time, weak acquisition, and difficulty separating signal from noise |
| Frequency | 15% | 74 | 11.1 | The problem recurs at launch and every tester, partner, or integration search |
| Urgency | 15% | 66 | 9.9 | Current posts seek answers during active build/launch cycles |
| Workaround cost | 15% | 65 | 9.75 | Multiple launch sites, communities, analytics, forms, and manual outreach |
| Affected reach | 10% | 62 | 6.2 | Large adjacent communities exist, but the reachable Idea Map wedge is unmeasured |
| Switching trigger | 10% | 78 | 7.8 | A live prototype and an immediate need for testers/collaborators create a clear trigger |
| Buyer alignment | 10% | 55 | 5.5 | Builders benefit directly, but payment authority and budget are uncertain |

Weighted total: `17.0 + 11.1 + 9.9 + 9.75 + 6.2 + 7.8 + 5.5 = 67.25`, rounded to **67**.

## Profitability — 58

Primary value hypothesis: revenue from a creator validation workspace or a
bounded validation sprint. Organic discovery, public browsing, reporting, and
ranking stay free; paid ranking and third-party ads remain prohibited.

| Subscore | Weight | Score | Weighted | Basis |
| --- | ---: | ---: | ---: | --- |
| Value magnitude / willingness to pay | 25% | 58 | 14.5 | Adjacent launch and research products charge, but no direct Idea Map price evidence exists |
| Gross-margin potential | 15% | 84 | 12.6 | Self-hosted SQLite/local AI and first-party aggregation keep variable compute low |
| Distribution access / CAC | 20% | 38 | 7.6 | The product itself has a network cold start and no measured acquisition channel |
| Retention / expansion | 15% | 52 | 7.8 | Launch is episodic; ongoing updates, testing, and integrations could improve retention but are unproven |
| Market headroom | 10% | 62 | 6.2 | Competitor audiences show broad activity, not Idea Map's obtainable share |
| Differentiation durability | 10% | 60 | 6.0 | Provenance, trust, and graph history can compound; features alone are copyable |
| Payback speed | 5% | 56 | 2.8 | One useful tester or collaborator can be valuable, but time-to-value is unmeasured |

Weighted total: `14.5 + 12.6 + 7.6 + 7.8 + 6.2 + 6.0 + 2.8 = 57.5`, rounded to **58**.

### Financial hypotheses, not forecasts

- Adjacent one-off launch products range from roughly `$15` to `$147`; research
  recruitment can cost from `$5` for an untargeted unmoderated response to much
  more for moderated B2B participation. These are anchors, not a justified Idea
  Map price.
- Candidate future tests are `EUR 29` for one bounded validation sprint or
  `EUR 19/month` for a private creator workspace. Neither is approved.
- A revenue formula would be `active claimed projects × paid conversion ×
  price`. Every input is currently an assumption, so no MRR forecast is shown.
- Support, moderation, legal review, incident response, and participant
  acquisition—not local inference—are likely to dominate cost.

## Feasibility — 76

| Subscore | Weight | Score | Weighted | Basis |
| --- | ---: | ---: | ---: | --- |
| Core capability proven | 20% | 86 | 17.2 | Stable project/revision records and local schema-7 trust foundations already exist |
| Data availability / rights | 15% | 58 | 8.7 | Public sources are available; third-party natural-person attribution creates Article 14 and rights risk |
| Integration readiness | 15% | 82 | 12.3 | Current Node/SQLite/Ollama stack can support deterministic matching and local embeddings later |
| UX achievability | 10% | 78 | 7.8 | The map-first hierarchy and project detail already provide a place for compact graph and intent states |
| Security / privacy / compliance | 15% | 68 | Strong existing controls; DSA process, terms, AI marking, natural-person rules, and legal review remain open |
| Cost / performance viability | 15% | 84 | Candidate retrieval and local inference are bounded and self-hosted |
| Delivery complexity | 10% | 70 | A thin loop is tractable; the full network, moderation, and cold start are not one release |

Weighted total: `17.2 + 8.7 + 12.3 + 7.8 + 10.2 + 12.6 + 7.0 = 76.2`, rounded to **76**.

## Decision rule

Pain and profitability miss BUILD thresholds, and direct evidence remains the
weakest evidence component. The appropriate recommendation is **VALIDATE**.
This is independent from delivery authorization: no prototype, functional
alpha, production change, commercial offer, or spend is authorized yet.
