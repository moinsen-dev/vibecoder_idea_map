# Cloudflare release readiness — 2026-08-07

## Implemented and exercised

- The local Docker app is healthy at `http://localhost:3000` with Ollama
  `qwen2.5:3b` ready.
- The persistent database migrated in place from schema 0 to schema 2. It has
  9 submissions, 8 ideas, and 8 idea revisions; `integrity_check` is `ok`.
- The post-migration standalone backup
  `idea-map-20260807T133118Z.sqlite` has SHA-256
  `56188712cb3941540a37d16da9543cca5fc77c3ffa97fe8b95c0cbd63ff4c0a3`.
  Its manifest reports schema 2 and matching counts. A writable isolated
  restore returned `integrity_check=ok`.
- `npm run check` passed 66 tests, both TypeScript checks, and both builds.
- `npm run test:e2e` passed all 16 executed desktop/mobile cases; 2 intentional
  project skips remained.

## Provisioned Cloudflare resources

- Proxied CNAME `ideamap.moinsen.dev` targets the remotely managed Tunnel.
- Tunnel `idea-map-headscale`
  (`9450f5df-378c-417a-9edd-45121cab8990`) routes the hostname to
  `http://app:3000` and otherwise returns 404.
- Access application `Idea Map account actions`
  (`23a88d8e-0594-4d21-a2c1-2b2fb9bdbdc5`) protects only
  `ideamap.moinsen.dev/api/account/*`.
- Its `Verified email users` Allow policy uses the existing Email OTP provider.
  The origin validates the JWT against audience
  `5d0845d87c04c4927afc63119e0259c64d1ecfa4eceadaf8adf6e80c0ad46e49`.
- Managed Turnstile widget `Idea Map submissions` uses public sitekey
  `0x4AAAAAAEJQwK21kf6lsGR-` for `ideamap.moinsen.dev`, `localhost`, and
  `127.0.0.1`, with no challenge clearance cookie.

## Live deployment evidence

- The ARM64 production stack runs from `/opt/idea-map` on
  `ubuntu-16gb-nbg1-1`. The app binds only to `127.0.0.1:13090`; the existing
  service on port 3000 was not changed.
- The Tunnel is healthy with four active Cloudflare edge connections. Public
  HTTPS, health, feed, Explore, Stats, interpretation cards, responsive mobile
  layout, Turnstile rendering, and the Access login redirect were exercised at
  `https://ideamap.moinsen.dev`.
- The browser gate found and closed a release issue where an empty API response
  retained decorative demo ideas and metrics. Production now renders only
  persisted data. The first real published idea reports 1 idea, 1 country, and
  1 idea today.
- A container restart produced byte-identical `/api/ideas` payloads. SQLite
  remained schema 2 with 1 submission, 1 idea, 1 revision, and
  `integrity_check=ok`.
- Server backup `idea-map-20260807T135323Z.sqlite` has SHA-256
  `ca8f32b6e58f48c220a238c386c0ec9d6190db811e3f566d9c37e07688b6ed90`.
  It is mode 0600, has a matching manifest, and an identical off-host copy was
  pulled to the development Mac.
- `idea-map-backup.timer` is enabled and verified. It creates a checked hot
  backup daily and deliberately does not delete older restore points.

## Remaining operational work

- Select an always-available encrypted off-host destination and automate the
  daily copy. The current Mac copy is a verified second copy, but not yet an
  unattended disaster-recovery channel.
- Completing an Email OTP sign-in remains a human acceptance check. The live
  Access page and redirect were verified, while origin-side JWT verification,
  actor upsert, creator claim, and tester intent are covered automatically.

## Local legal/privacy follow-up — not yet deployed

The working tree now advances the database to schema 3, adds Idea Map-specific
Impressum, Datenschutz and Nutzungsbedingungen routes, a Turnstile-protected
correction/removal report flow, account deletion, operational privacy commands,
and bounded retention. This section describes local work after the live
evidence above; it is not evidence that production has already been upgraded.
