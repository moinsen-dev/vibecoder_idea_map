# Idea Map — Implemented V1 Product Specification

Status: implemented V1/schema-3 production baseline plus a local schema-7 T2
verified-publication candidate. The local account/session, activation,
protected publication, deletion, and trust-label paths exist, but their
desktop/mobile browser, legal-release, real-OTP, deployment, and public gates
remain open. The approved direction and remaining gates are defined in
`docs/10-v2-product-contract.md` and
`docs/11-v2-trust-gate-implementation-plan.md`.

## Product claim

Idea Map is a public, nonprofit live radar for concrete apps, tools,
automations, and experiments created with AI-assisted building. Browsing is
public; an activated member with a verified email pastes one public URL. The
system extracts the readable source, lets a local
language model decide whether it contains one or more concrete ideas, and
publishes accepted ideas into a mobile feed and a living world view.

## Primary user and job

The primary user is a curious visitor who wants to see what people are making
with AI right now. The primary job is to discover a useful idea and open its
original source with almost no friction.

## Core loop

1. Browse the map, feed, sources, and public report flow without signing in.
2. Sign in through the protected account path, verify an email identity, and
   explicitly accept the current terms/privacy/adult versions.
3. Paste one `http` or `https` URL and receive an explicit private processing
   state; anonymous publication fails before downstream work.
4. Let the local AI return `publish`, `reject`, or `insufficient_content`.
5. Split a source into one or more independently browsable ideas.
6. Add published ideas to the live feed, statistics, and — only when a country
   is supported by source evidence — the globe.
7. Pulse a newly published located idea on the globe without hijacking the
   visitor's camera.

## Public fields

Each published idea has:

- a short title;
- a one-sentence summary;
- one category;
- zero or more restrained tags;
- a type: `app`, `tool`, `automation`, `experiment`, or `other`;
- the canonical source URL and source domain;
- an optional ISO country code plus location confidence;
- a publication timestamp;
- bounded public trust enums for submission accountability, AI interpretation,
  and creator/organization claim state.

The product does not expose the private submitter identity or verified email.
A creator/organization label is separate and requires the later claim-control
proof gate; email verification alone is never ownership proof.

## AI decision

The AI may publish only when the extracted source contains at least one
concrete digital idea and the result is supported by the extracted text. It
rejects pure AI commentary, empty or unreadable pages, obvious spam, and
content without a concrete app, tool, automation, or experiment. Location is
nullable and must not be invented merely to create a map point.

The model receives cleaned text, a fixed instruction, and a JSON schema. It
has no browser, network, database, or tool access. Its output is untrusted until
schema validation and deterministic policy checks pass.

## Main screen

The main screen is the product. It contains:

- a quiet header with `IDEA MAP`, `Live`, `Explore`, and `Stats`;
- an always-visible URL submission control with public-browse/account state;
- an interactive 3D globe as the dominant canvas;
- a `Just discovered` feed synchronized with the newest pulse;
- compact counts for total ideas, represented countries, and ideas today;
- mobile bottom navigation and a feed below the globe.

## Required states

- seeded empty-network state: the product remains visually complete before a
  live submission;
- processing: the URL is visibly queued and analyzed;
- published: the new feed row appears and a supported location pulses;
- rejected: a short non-judgmental reason is shown;
- unreadable: the source could not be accessed without bypassing its controls;
- signed out: browsing remains available while the submission input is disabled;
- pending account: current policy checkboxes must be explicitly activated;
- suspended/stale policy: publication fails closed before Turnstile or queueing;
- rate limited or temporarily blocked: retry timing is explicit;
- AI unavailable: submission is not falsely reported as processed;
- reduced motion: no auto-rotation or expanding pulse animation.

## Abuse policy

- Default allowance: 3 submissions per hour and 10 per rolling day per
  privacy-preserving client key.
- A new or standard member also has a private 3-per-hour and 10-per-day
  allowance; passing one allowance never bypasses the other.
- Exception (decided 2026-12-21): members whose verified email belongs to a
  domain in `UNLIMITED_SUBMITTER_DOMAINS` (production: `moinsen.dev`, the
  operator) skip both allowances, in the browser and through connected
  programs. The queue limit, the global daily model budget and the duplicate
  check still apply. The domain comes from the verified identity, never from
  the request.
- Raw IP addresses are never persisted. A server-secret HMAC is stored with a
  short retention period; IPv6 is normalized to a network prefix.
- Ordinary relevance rejection does not penalize the client.
- repeated duplicates, policy-blocked targets, and AI-classified spam increase
  an abuse score;
- escalating blocks last 24 hours and then 7 days; there is no permanent
  automatic IP ban;
- global queue and daily inference limits protect server capacity.

## Explicit non-goals

- public profile walls or public submitter attribution;
- comments, votes, follows, open messaging, or notifications;
- manual moderation as the normal publication path;
- exact addresses or personal coordinates;
- bypassing logins, bot protection, paywalls, or source restrictions;
- headless-browser scraping;
- paid AI, analytics, geocoding, or map APIs;
- native mobile applications;
- production deployment, DNS, or publication in this build scope.

## Success condition

A fresh local checkout can start the Docker stack, submit a controlled public
idea source, observe a validated local-AI decision, and see an accepted idea
appear in the feed and pulse on the globe. All criteria in
`docs/03-acceptance.md` have fresh evidence.
