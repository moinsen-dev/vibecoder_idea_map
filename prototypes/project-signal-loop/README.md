# Project Signal Loop prototype

Status: local concept prototype only. It does not import into `src/`, change the
runtime, add a database migration, publish data, or authorize a functional
alpha or production release.

Open through the existing Vite development server:

```bash
npm run dev
```

Then visit:

```text
http://127.0.0.1:5173/prototypes/project-signal-loop/
```

The harness presents three complete treatments of the same product moment:

| Variant | Design axis | Core trade-off |
| --- | --- | --- |
| Orbit | Spatial-first | Makes the project neighborhood tangible, with more visual interpretation required |
| Signal Desk | Evidence-first | Maximizes comparison and trust clarity, with the highest information density |
| Guided Match | Action-first | Makes consent and next actions easiest to follow, with less simultaneous overview |

Each variant covers the third-party intake boundary, separate submitter/source/
claim statements, the validation ladder, explainable project proximity,
structured connection requests, decline/block/report, mutual acceptance,
private contact handoff, and useful-outcome recording.

Use the floating picker, number keys `1`–`3`, or left/right arrows to switch.
Press `R` to replay the selected direction. The selected variant persists in
the `?v=` URL parameter.

For moderated sessions, use the locked, neutral harness:

```text
http://127.0.0.1:5173/prototypes/project-signal-loop/?v=orbit&mode=session
```

Session mode hides the variant picker, disables number/arrow variant switching,
and states that the local prototype stores no responses. `R` still resets the
current treatment. The moderator protocol and empty scorecard are in
`docs/15-project-signal-loop-moderated-test.md` and
`output/product-shaping/project-signal-loop-session-scorecard.csv`.

Verification artifacts are stored under `output/playwright/` with
`project-signal-loop-` filenames. The next product gate is to choose one
direction and run five moderated comprehension sessions; synthetic prototype
interaction is not market validation.
