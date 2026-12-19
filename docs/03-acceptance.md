# Idea Map — Acceptance Contract

Scope: A1–A10 cover the implemented V1/schema-3 product. They do not accept the
verified publishing, claim, matching, distribution, or house-promotion product
approved in `docs/10-v2-product-contract.md`. V2 requires both A1–A10 and all
V2 acceptance gates in that contract before release.

Every required gate needs fresh evidence from the current worktree. Code
inspection is not evidence of runtime behavior.

## A1 — Production build

- `npm run build`, `npm run typecheck`, and `npm test` pass.
- No unresolved placeholders, debug assets, or accidental secrets are present.

## A2 — Visual fidelity

- Desktop is captured at the reference image size, 1586 × 992.
- Mobile is captured at the reference image size, 853 × 1844, and at a practical
  390 × 844 viewport.
- Fresh renders are inspected beside
  `mockup/reference/idea-map-desktop.png` and
  `mockup/reference/idea-map-mobile.png`.
- Header, URL control, globe dominance, feed rail/sheet, palette, typography,
  separators, metrics, and responsive container model materially match.
- No clipped primary content, horizontal overflow, default-looking control
  text, or placeholder globe is accepted.

## A3 — Globe and motion

- The globe renders country geometry without a paid tile API.
- Pointer/touch interaction rotates the globe and pauses idle rotation.
- Releasing a moving pointer carries bounded angular momentum into a visible
  coast, loses speed through time-based damping, remains inside the safe polar
  camera range, and then yields back to idle rotation.
- A publication event adds a located point and a visible temporary pulse.
- The camera is not moved by a publication event.
- Reduced-motion keeps direct pointer control but disables idle rotation,
  inertial coasting, and expanding animations.
- The view remains interactive with 1,000 point features.

## A4 — End-to-end publication

- A controlled HTML fixture submitted through the real HTTP API reaches the
  acquisition, extraction, AI-provider, validation, persistence, SSE, feed,
  metrics, and globe paths.
- One source can produce multiple ideas.
- A rejected or unreadable source never appears publicly.
- An idea without a supported country appears in the feed but not as a false
  map location.

## A5 — Local AI contract

- All golden-corpus results validate against the JSON schema.
- All 20 curated concrete/reject/spam cases receive the expected publication
  decision with temperature zero and the selected pinned local model. The Mac
  target is `qwen3.5:4b-mlx`; the Docker/Linux target is `gemma4-e2b-ax41`, and each
  shipped topology must pass independently inside the 90-second job boundary.
- Missing or timed-out Ollama returns an explicit unavailable state and does
  not silently use an external provider.
- No paid or remote AI endpoint exists in production configuration.

## A6 — URL safety

Automated policy tests reject:

- loopback, private, link-local, metadata, multicast, reserved, and unspecified
  IPv4/IPv6 destinations;
- credentials in URLs and non-HTTP(S) schemes;
- DNS results containing any unsafe address;
- unsafe redirects and HTTPS-to-HTTP downgrade;
- excessive redirects, response time, raw bytes, decoded bytes, and disallowed
  MIME types.

## A7 — Abuse and privacy

- The fourth request inside one hour and eleventh inside one day are blocked by
  default policy.
- Ordinary relevance rejection does not increase abuse score.
- duplicate/policy-spam behavior increments score and triggers expiring 24-hour
  and 7-day blocks.
- Raw IP literals do not appear in the database, application logs, or API
  payloads during the test.
- IPv6 client keys are stable across addresses in the same `/64`.

## A8 — Resilience

- Malformed input, unreadable sources, extraction failure, invalid model JSON,
  timeout, and duplicate submission return useful bounded errors.
- Stored ideas survive application-container recreation.
- SSE reconnect with `Last-Event-ID` replays missed publication events.
- `/api/health` reports database and model status separately.

## A9 — Browser usability and accessibility

- Playwright exercises submission, success, rejection, navigation, globe
  interaction, and a newly appended feed row.
- Keyboard focus is visible and the submission flow is keyboard-operable.
- T2 acceptance additionally proves anonymous browse/report with publication
  disabled, explicit pending activation, active actor-bound publication and
  private polling, different-actor denial, suspended/policy-stale denial,
  account deletion, and legacy/new trust labels on desktop and mobile.
- Labels, live status, errors, and the feed are exposed semantically.
- Automated accessibility checks have no serious or critical violations.

## A10 — Docker handoff

- `docker compose config` succeeds.
- `docker compose -f compose.mac.yaml config` succeeds for the local
  Metal-accelerated adapter.
- `docker compose up --build` reaches a healthy app on the documented port.
- A fresh user can follow the README to download the local model, start the
  stack, inspect health, submit a URL, back up data, and stop the stack.

## Stop rule

The build is `spec-complete` only when A1–A10 pass or an explicitly external
gate is reported as unverified. Two unchanged failed correction attempts on
the same gate require diagnosis and a materially different strategy; otherwise
the autonomous run stops without lowering the gate.
