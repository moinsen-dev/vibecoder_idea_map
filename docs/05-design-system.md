# Idea Map — Design System

Status: accepted V1 visual baseline. V2 must preserve the map-first hierarchy
while adding the compact trust, intent, account, connection, and labelled
house-promotion signals defined in `docs/10-v2-product-contract.md`.

The accepted reference images are:

- `mockup/reference/idea-map-desktop.png` at 1586 × 992;
- `mockup/reference/idea-map-mobile.png` at 853 × 1844.
- `mockup/reference/idea-map-v2-1-desktop.png` at 1586 × 992;
- `mockup/reference/idea-map-v2-1-mobile.png` at 853 × 1844.
- `mockup/reference/idea-map-portfolio-command-center.png` at 1487 × 1058
  for the authenticated founder portfolio workspace selected on 2026-08-10.

They lock composition, hierarchy, palette character, open-canvas container
model, globe prominence, and responsive intent. UI text remains code-native.

## Tokens

```text
background       #05070d
background-deep  #02040a
surface          #090e16
surface-raised   #0d141e
text             #f0ede4
text-muted       #8e96a3
line             #27313f
line-strong      #394657
live             #cfff29
cyan             #65d7ff
coral            #ff806f
```

- Content face: Space Grotesk, weights 400–700.
- Technical labels and timestamps: IBM Plex Mono, weights 400–500.
- Radius: 8, 14, 20, and 28 px. The open canvas is not wrapped in a card.
- Separators are one physical pixel and low contrast.
- Glow is confined to live points, the current feed edge, and the primary
  action; ordinary surfaces do not glow.

## Desktop composition

- Header height about 72 px.
- Main canvas uses the left two thirds; feed rail uses the right third or less.
- URL control sits above the globe within the canvas gutter.
- The globe may crop below the fold but must remain obviously spherical and
  interactive.
- Feed rows are open list rows separated by rules, not floating cards.
- Metrics form one bottom rail across the viewport.

## Mobile composition

- Header and URL control stay above the globe.
- Globe occupies about 45% of the initial viewport and is never clipped
  horizontally.
- Metrics form one concise row after the globe.
- Feed becomes a raised sheet-like region, followed by fixed bottom navigation.
- Primary touch targets are at least 44 CSS px.

## Component inventory

- brand mark: one circular orbit/idea glyph plus wordmark;
- navigation: text on desktop, three icon-and-label items on mobile;
- URL control: link glyph, text input, chartreuse submit button;
- globe: country fill/lines, small persistent points, one animated pulse;
- live status: dot plus label;
- feed row: category dot, timestamp, title, category, chevron;
- metrics: icon, number, noun;
- transient status: processing, published, rejected, blocked, AI unavailable.
- account state: quiet header control, disabled signed-out intake, compact
  activation dialog, verified-member state, and two-step deletion;
- trust state: separate submission-accountability, AI-interpretation, and
  creator/organization claim labels.

Lucide outline icons are permitted at a consistent 1.7–2 px stroke. The brand
mark is a small project-native SVG/CSS composition rather than a generated
raster asset.

## Motion

- Idle globe rotation is slow enough to feel ambient, not demonstrative.
- Pointer or touch interaction pauses idle rotation immediately and maps drag
  distance to the apparent sphere diameter. A release carries bounded angular
  momentum, decays through friction, and softly reflects at the safe polar
  camera limit before an idle delay resumes ambient rotation.
- A new located idea creates two or three expanding rings over 8–12 seconds.
- The synchronized feed row receives a brief chartreuse edge and wash.
- `prefers-reduced-motion: reduce` preserves direct manipulation but disables
  idle rotation, release inertia, expanding rings, smooth scrolling, and
  nonessential transitions.

## Visible-copy lock

The following lock applies to the V1 interface plus the approved local T2
extension. The updated desktop and mobile references preserve the globe as the
dominant canvas; browser screenshots remain the final visual acceptance.

Above the fold may contain only:

- `IDEA MAP`;
- `Live`, `Explore`, `Stats`;
- `Paste a link to an idea…` or the shorter mobile `Paste a link…`;
- `Discover`;
- `Sign in`, `Sign in to submit`, `Complete setup`, or `Profil` as the
  mutually exclusive account action;
- `Verified account required · Browsing stays public` or the active-member
  trust helper;
- `Just discovered`;
- real idea titles, categories, timestamps, status text, and counts.

No marketing headline, eyebrow, fake social proof, creator identity, voting,
comments, or decorative dashboard jargon may be introduced.

## Approved V2 extension boundary

- Account state belongs in the quiet header and submission state, not a large
  profile dashboard.
- The authenticated header action is labelled `Profil` and shows the current
  member name as secondary text. Email verification is a quiet status inside
  the profile surface, never the button's primary name.
- Verified-member, verified-claim, AI-interpretation, and promotion signals
  must have distinct text, semantics, and accessible names.
- Needs and offers use compact intent labels in the feed and detail view.
- Connection actions live in project detail and never expose a public email.
- A Moinsen house placement is visually separated from the organic feed and
  explicitly labelled; it cannot imitate a newly discovered project.
- Public profiles, open messaging, comments, votes, and popularity counters are
  not authorized visual components.

## Founder portfolio workspace

The founder-first local corpus review is a separate full-screen private
workspace; it is not embedded inside the profile dialog and does not replace
the public map. Its desktop composition uses three persistent regions:

- a narrow saved-view rail with the local folder action, search, filters, and
  status counts;
- a dense, paginated project master list sized for hundreds of records;
- one detail inspector that keeps private folder evidence visibly separate
  from editable public fields and the explicit local approval action.

The profile dialog contains only the current identity, account state, policy
activation/deletion controls, and links to the Portfolio and Project Trust
workspaces. Creator claims and organizations live in the separate Project
Trust workspace. Folder approvals remain local, are never bulk-publication
actions, and are reset when an approved public field changes.
