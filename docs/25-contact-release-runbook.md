# Runbook: contact release (schema 11 → 12)

Stand: 2026-12-22. Status: **rehearsed, not executed.** Every step under "Go live" changes the public site and needs
Uli's explicit yes. Concept: `docs/24`.

## Rehearsal (2026-12-22, branch `claude/contact-repair` with `develop` f8e90f7 merged in)

| Check | Result |
| --- | --- |
| Live state, read only | image `develop-23d6bab`, schema 11, container healthy, 79 GB free |
| Merge with the live search ("Does it already exist?") | done in the branch; without it this release would have removed the search |
| Unit tests, type check, build | 192 passed, build ok |
| Browser tests, desktop and phone in separate runs | 63 passed, 3 skipped; run with GPU arguments for Chromium, not with the checked-in config |
| Migration 12 on a copy of the live snapshot `20261222T105042Z` | 11 → 12, `integrity_check=ok`, no foreign-key errors, all previous columns and rows identical, second start ok |
| Container (arm64, on the Mac) on such a copy | public pages 200, member and agent routes 401 without sign-in, 16 ideas; `/api/health` 503 because no Ollama ran beside it |
| Mail notice | sent by the container through Resend and delivered to the operator's own mailbox |
| Sender domain `moinsen.dev` | verified at Resend, open and click tracking off |

Not rehearsed: the amd64 image on the server, and going back (below) on the real data.

## Go live

1. Merge `claude/contact-repair` into `develop` (`docs/22-tinideas-verknuepfung.md` in the main checkout is an old
   untracked copy of `docs/24`; remove it).
2. Mail key: one Resend key only for Idea Map, permission "sending", domain `moinsen.dev`, stored in Secretariat as
   `moinsen/resend/idea-map`. The shared key has full access and must not go to the server.
3. File the Resend DPA and subprocessor list with the operator's records (`docs/09`).
4. Fresh backup, pulled to the Mac, SHA-256 and integrity checked (`deploy/README.md`).
5. On the server: copy `.env.production` to `.env.production.pre-contact`, then set
   `V2_PRIVACY_VERSION=privacy-2026-12-22-contact`, `V2_TERMS_VERSION=terms-2026-12-22-contact`,
   `CONTACT_MAIL_FROM="Idea Map <business@moinsen.dev>"` and `RESEND_API_KEY`. The app refuses to start with only one
   of the two mail values. If the release slips to another day, change the date in the legal texts and versions.
6. Code by `git archive` to `~/idea-map`, build the image as `idea-map-app:develop-<commit>`, restart only `app`.
7. Check: container healthy, `user_version=12`, integrity ok, 18 ideas; `/`, `/live`, `/api/ideas`, `/api/stats`,
   `/api/landscape`, `/llms.txt`, `/datenschutz` 200; the search still answers; mail values set (names only).
8. Uli signs in, confirms the changed terms and privacy text, and marks the own projects under "My ideas". Until then
   all 16 published ideas are closed for contact.

## Going back

The previous image refuses a schema-12 database. Going back therefore means: stop `app`, restore the backup from step
4, put `.env.production.pre-contact` back, start `develop-23d6bab`. Everything written after that backup is lost, and
newer rights requests must be replayed (`deploy/README.md`). A pure mail problem needs no way back: empty both mail
values and restart; requests keep working without the notice.
