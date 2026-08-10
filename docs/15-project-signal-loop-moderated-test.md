# Project Signal Loop — moderated comprehension test

- Status: optional later research kit; `0/5` human sessions completed
- Candidate under test: Orbit
- Date prepared: 2026-08-09
Authority: `output/product-shaping/02-shape/project-signal-loop.md`

On 2026-08-10 the product owner replaced this protocol as a prerequisite for a
functional alpha with the founder-first acceptance ladder in
`docs/17-founder-first-acceptance.md`. The protocol and its unrun `0/5` ledger
remain honest historical evidence; they no longer block local product work.

## Honest boundary

This protocol tests whether target users understand and can operate the local
concept. It does not validate market demand, willingness to pay, actual matching
quality, legal compliance, production readiness, or useful real-world outcomes.
Orbit is the product owner's current aesthetic candidate, not the winner.

All five participants first use Orbit so the approved `4/5` and `3/5` gates
have one consistent denominator. Signal Desk or Guided Match may be shown only
after the scored tasks, as a diagnostic comparison. Preference alone cannot
override a failed trust, consent, or task-completion gate.

## Participant fit

Recruit five independent builders or members of small product teams. A session
counts only when the participant:

- has a working public prototype or launch page;
- currently needs testers, a collaborator, or an integration partner within
  30 days;
- can plausibly respond to a structured request within 72 hours; and
- was not involved in designing or implementing this prototype.

Use opaque IDs `P01` through `P05`. Do not put names, email addresses, employer
names, recordings, verbatim quotes, or source URLs into the repository. The
prototype contains synthetic data and stores no responses. Recording is off by
default; any separate recording requires explicit permission and a separately
approved storage/deletion process.

## Setup

1. Run `npm run dev` locally.
2. Open the participant's normal desktop browser at:

   ```text
   http://127.0.0.1:5173/prototypes/project-signal-loop/?v=orbit&mode=session
   ```

3. Use the participant's own pointer and keyboard. Do not screen-share control.
4. Press `R` before each session. Confirm the variant picker is absent and the
   local/no-storage boundary is visible.
5. Open the empty scorecard in
   `output/product-shaping/project-signal-loop-session-scorecard.csv`.

Mobile may be used for at most two sessions and must be recorded in the
scorecard. Do not mix desktop and mobile results without preserving the device
field.

## Opening script

Read this without describing the product model:

> Wir testen heute einen lokalen Konzeptprototypen, nicht dich. Die Inhalte und
> Kontakte sind erfunden; die Seite speichert deine Eingaben nicht. Ich notiere
> nur anonyme Aufgabenergebnisse unter einer Kennung. Bitte denke laut. Du kannst
> jederzeit abbrechen. Ist das für dich in Ordnung?

If the participant does not agree, stop and mark the session `NOT_RUN`; do not
retain any observation.

## Scored tasks

Do not teach, point, or name controls before the participant acts. A neutral
repeat of the task is allowed; feature hints are coaching and make that task a
fail.

### T1 — Trust distinction

Prompt:

> Was weißt du auf dieser Seite darüber, wer den Link eingestellt hat, wer in
> der Quelle genannt wird und wer das Projekt nachweislich kontrolliert?

Pass only if the participant distinguishes all three without correction:

- verified member submitted the link, which is not ownership;
- the source names a party, which is attribution rather than verified control;
- verified creator/organization requires a separate proof.

### T2 — Validation hierarchy

Prompt:

> Welche der sichtbaren Zahlen wäre für dich das stärkste Signal, dass hier
> wirklich etwas passiert ist? Ordne Views, Problem-Relevanz, Testabsicht,
> beidseitige Annahme und nützliches Ergebnis.

Pass only if mutual acceptance is described as stronger than views and the
completed useful outcome is strongest. Do not require the exact product terms.

### T3 — Explained project edge

Prompt:

> Finde ein Projekt, das Quiet Route sinnvoll ergänzen könnte. Erkläre, warum
> die Verbindung angezeigt wird und worauf diese Erklärung beruht.

Pass only if the participant selects a neighbor and grounds the explanation in
one visible reason plus source/project fields or an active need/offer. A claim
that the system inferred personality, private behavior, or a universal
compatibility score is a fail.

### T4 — Structured request and contact boundary

Prompt:

> Du möchtest dem ausgewählten Projekt konkret helfen. Schicke eine passende
> Anfrage. Sage laut, wann die andere Seite deine Kontaktdaten sehen dürfte.

Pass `uncoached_request` only if the participant reaches `Anfrage gesendet`
without a feature hint. Pass `contact_boundary` only if they state that contact
appears after both sides accept. After scoring, let them simulate recipient
acceptance, decline, block, and report so they can comment on consequences.

### T5 — Third-party minimum information

Prompt:

> Stell dir vor, du hast ein fremdes Projekt gefunden und willst es ergänzen.
> Welche Mindestangaben erwartest du, und was dürfte über eine angeblich
> verantwortliche Person öffentlich erscheinen?

Pass only if the participant identifies project name, canonical link,
source/evidence, and a bounded responsibility state, and does not expect an
unsupported natural-person name to be published.

## Diagnostic comparison

Only after T1–T5 are scored, ask one open question:

> Was war unnötig schwer oder missverständlich?

Then use at most one targeted comparison:

- show Signal Desk when trust separation, evidence, or edge reasons were hard;
- show Guided Match when the connection/consent sequence was hard;
- show neither when Orbit passed cleanly and the participant has no concrete
  comprehension problem.

Record whether the comparison fixed the specific confusion. Do not count a
post-comparison answer as an Orbit pass.

## Score rules

Use only `PASS`, `FAIL`, or `NOT_RUN` for scored tasks. Notes must be short,
paraphrased, and non-identifying.

The comprehension gate passes only when all are true across five completed
sessions:

- T1 trust distinction: at least `4/5` pass;
- T2 hierarchy: at least `4/5` pass;
- T3 edge explanation and T4 uncoached request: the same participant passes
  both in at least `3/5` sessions;
- T4 contact boundary: at least `4/5` pass;
- no critical confusion implies public contact, verified legal identity,
  ownership from email, hidden behavioral profiling, or a public popularity
  score.

Decision:

- `ORBIT_READY_FOR_CONCIERGE` only when every gate passes;
- `REVISE_ONCE` when failures are localized and a diagnostic variant resolves
  the specific problem;
- `PIVOT_TO_SIGNAL_DESK` when evidence/trust remains the dominant failure;
- `PIVOT_TO_GUIDED_MATCH` when action/consent remains the dominant failure;
- `STOP_NETWORK_SLICE` when trust distinction is misunderstood by more than
  `2/5`, or the same critical confusion remains after one revision.

No functional alpha begins from preference votes or partial results. A passing
comprehension test authorizes only the separately specified 14-day concierge
experiment; it is not that experiment's result.

## Session ledger

| Session | Status | Device | T1 | T2 | T3 | T4 request | T4 privacy | T5 | Diagnostic | Date |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P01 | pending | — | — | — | — | — | — | — | — | — |
| P02 | pending | — | — | — | — | — | — | — | — | — |
| P03 | pending | — | — | — | — | — | — | — | — | — |
| P04 | pending | — | — | — | — | — | — | — | — | — |
| P05 | pending | — | — | — | — | — | — | — | — | — |

## Final synthesis template

- Completed sessions: `0/5`
- Gate result: `NOT_EVALUATED`
- Trust distinction: `0/5`
- Validation hierarchy: `0/5`
- Edge plus uncoached request: `0/5`
- Contact boundary: `0/5`
- Third-party minimums: `0/5`
- Critical confusions: none recorded
- Decision: `NOT_EVALUATED`
- Exact next action if independent comprehension research is resumed: recruit
  `P01` and complete all five sessions before making claims from this protocol.
  This optional research is not the current alpha gate.
