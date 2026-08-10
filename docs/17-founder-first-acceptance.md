# Idea Map — Founder-first acceptance

Status: approved current product sequence
Decision date: 2026-08-10
Primary operator: product owner with an approximately 400-project/idea corpus

## Decision

Idea Map no longer depends on the five independent `P01`–`P05` comprehension
sessions before a functional alpha can move forward. The product must first be
useful to its owner for publishing, proving control of, reviewing, and later
connecting his own project corpus.

The moderated Orbit protocol remains available as optional later market
research. Its untouched `0/5` result must not be described as user validation,
but it is not an engineering or alpha gate.

This sequencing decision does not waive the data, privacy, source-provenance,
claim, migration, backup, or production-release boundaries. It also does not
silently authorize matching, open messaging, promotion, or schemas beyond the
current documented scope.

## Founder job to be done

> I can bring my own portfolio into Idea Map, see which records are concrete
> and source-backed, prove which projects I control, find duplicates and nearby
> projects, and decide what deserves further work.

The first useful outcome is not “400 cards are visible.” It is a resumable,
reviewable corpus in which every public record has a canonical source and an
honest responsibility state.

## Acceptance ladder

### F0 — Operator identity and contact

- `business@moinsen.dev` is the canonical public and operational mailbox.
- Provider facts remain consistent across public legal pages and production
  configuration.
- A mailbox delivery/reply check is recorded before release.

### F1 — One controlled project claim

- The owner signs in through the real account path.
- Idea Map itself is submitted with `https://ideamap.moinsen.dev/` as its
  canonical source.
- A one-time claim challenge is installed at the exact well-known path without
  committing, logging, or retaining the raw token.
- The bounded verifier accepts it once; replay fails; the temporary response is
  removed immediately.
- The public project shows verified control without exposing the account email.

### F2 — One complete owned-project loop

- One owned public project is submitted, interpreted, published, opened from
  the map/feed, claimed where control can be proved, corrected if necessary,
  and preserved across restart.
- Desktop and mobile are visually usable by the owner without test coaching.

### F3 — Corpus inventory and dry run

- The full corpus source and format are identified.
- Every row is classified as `public_source`, `private_draft`, `duplicate`, or
  `needs_source` without publishing anything.
- The dry run reports canonical URL, normalized source host, proposed stable
  import key, duplicate group, responsibility state, and validation errors.
- Private drafts and unsupported natural-person attributions do not enter the
  public pipeline.

The local read-only first slice is implemented as:

```bash
npm run corpus:audit -- /path/to/project-folder
```

Each project directory may contain a regular `README` file and an optional
regular `idea-map.json` file. The JSON metadata uses the explicit fields
`name`, `source`, `link`, and `responsible`; optional `responsibility` accepts
`owner_controlled`, `source_attributed`, `third_party`, or `unknown`, and
optional `visibility: "private_draft"` keeps a record private. Example:

```json
{
  "name": "Orbit",
  "source": "Owner-provided project repository",
  "link": "https://example.org/orbit",
  "responsible": "Ulrich Diedrichsen",
  "responsibility": "owner_controlled"
}
```

The command does not follow symlinks, ignores build/dependency directories,
bounds README and metadata bytes plus traversal depth/count, strips common
tracking parameters from source URLs, and reports duplicate canonical links.
It reads locally, emits JSON to standard output, and performs no network, AI,
file-write, account, or publication action. A `public_source` result means only
“complete enough for human review,” never automatic publication or ownership
proof.

### F4 — Ten-record canary

- Ten representative source-backed records run through the real bounded
  acquisition and local-AI path.
- The owner reviews the resulting project boundaries, titles, summaries,
  provenance, locations, and duplicate handling.
- Failed or ambiguous records remain private processing results rather than
  false public successes.

### F5 — Resumable portfolio ingestion

- The approved source-backed portion of the corpus can be processed in bounded
  batches with resume, deduplication, per-record status, and an operator-visible
  failure report.
- Public API abuse limits are not bypassed or weakened. A future bulk operator
  path must retain the same URL, source, AI, privacy, and revision invariants
  and must not become a public bulk-publishing endpoint.
- No production batch starts without a verified backup and a canary result.

### F6 — Daily usefulness

- The owner can quickly see what was added, rejected, duplicated, or needs a
  source/claim decision.
- Only after this loop is useful should the project-neighborhood, matching, and
  connection layer become the next functional slice.

## Minimum corpus record

The import discovery accepts no weaker public record than:

- one canonical public source URL;
- one proposed project name or permission for bounded local-AI extraction;
- source provenance;
- responsibility state: owner-controlled, source-attributed, third-party, or
  unknown;
- optional official project/repository link when different from the source.

Ownership is never inferred from the submitter account. A third-party natural
person is not published as responsible without source evidence and the
documented legal/privacy path.

## Current exact next actions

1. Ship and exercise the temporary well-known responder on the controlled
   Idea Map host, then remove its one-time token.
2. Complete one real owned-project publication and claim loop.
3. Run the local F3 audit against the selected approximately 400-project folder
   and review the `needs_source`, `private_draft`, and `duplicate` groups.
4. Add explicit `idea-map.json` metadata where needed before implementing any
   bulk write path.
