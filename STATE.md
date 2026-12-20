# Idea Map Project State — Schema-3 release branch

Last updated: 2026-08-10, Europe/Berlin.

## Übergabe

Stand 2026-12-20 (AX41, `release/schema3-v1`, lokal committet, nicht gepusht): Modell auf `gemma4-e2b-ax41` umgestellt (Ollama 0.40.22, max. 3 Ideen, 800 Token, 12 000 Zeichen). Stack `app` + `ollama` läuft auf dem AX41 (healthy, kein Tunnel, DNS unverändert). Korpus im Container: 20/20 (Schwelle 18). Vorher: Quellcode-Sicherung `~/idea-map-src-backup-20261220.tgz`, DB-Kopie `backups/pre-gemma-20261220.sqlite` (gehört root). Rückfall: `OLLAMA_MODEL=qwen2.5:3b` in `.env.production` und den alten Stand aus der Sicherung.

Stand 2026-12-19 (`release/schema3-v1`, nicht gepusht):

- Sicherheits-Lockfile eingespielt (`ec9156e`): `npm audit` 0, `npm run check` 79/79, e2e 26 passed / 2 skipped.
- Migrationsprobe mit dem Live-Backup vom 2026-08-21: Schema 2 → 3, Ideen und Revisionen unverändert, neues Backup mit Manifest, SHA-256 und `integrity_check` ok.
- Alter Tunnel `idea-map-headscale` wurde am 2026-08-22 gelöscht. Neuer, lokal verwalteter Tunnel `idea-map-ax41` (`650fda1f-8c51-4eb4-9900-edd4d4e6e25c`); `cloudflared` bekommt den Ursprung per `--url http://app:3000` (`98c7fb8`). DNS für `ideamap.moinsen.dev` zeigt noch nicht darauf: Live-Änderung, erst nach Rechtsfreigabe.
- Secrets in Secretariat `moinsen/idea-map/production` (tunnel_token, turnstile_secret, client_hash_secret neu erzeugt), Profil `idea-map`. Turnstile-Widget „Idea Map submissions“ und Access-App „Idea Map account actions“ existieren weiter.
- AX41 läuft nicht-öffentlich (2026-12-19): Stack unter `~/idea-map` (Benutzer udi, kein root nötig), `.env.production` per `secretariat inject` (0600), nur `app` und `ollama` gestartet, `cloudflared` aus. App auf `127.0.0.1:3110`, Health ok, Live-Backup vom 2026-08-21 eingespielt und auf Schema 3 migriert (1 Idee, 1 Revision, integrity ok), Host-Backup in `~/idea-map/backups`.
- Falle: Compose-Volumes heißen fest `idea-map-data` / `idea-map-ollama-data` (nicht `idea-map_…`). Restore immer in `idea-map-data`.
- KI auf AX41-CPU: `qwen2.5:3b` im Container 20/20 im Korpus, zweimal, ca. 19 s je Fall (372 s gesamt), Ollama 2,6 GB RAM. Modellwahl für später: Recherche-Sitzung `docs/research/…-ax41-lokales-modell.md`.
- Operator-Import (`80ec248`): `printf '%s\n' URL… | docker exec -i idea-map-app-1 node dist-server/operator-ingest.js enqueue`, danach `docker restart idea-map-app-1`; Stand mit `… operator-ingest.js status`. Probelauf 2026-12-19 mit 10 eigenen Live-Seiten: Abruf ok, Analyse mit `qwen2.5:3b` überall `ai_timeout` (echte Seiten bis 40 000 Zeichen, Korpus-Fälle kurz; parallel lief die Modellmessung). Ein Befehl zum erneuten Einreihen von `ai_unavailable` fehlt noch; Modell- und Textgrenzen-Entscheidung kommt aus der Recherche.
- Backups: Host-Cron von udi täglich 03:17 (`# idea-map-backup`, Log `~/idea-map/backups/backup.log`); Mac-LaunchAgent zieht vom AX41 (`033b8cc`), erster Lauf verifiziert. Achtung: Der Puller löscht Mac-Kopien älter als 35 Tage — dabei sind die Original-August-Dateien (Schema 2) verschwunden. Inhalt ist erhalten (migrierte Kopie unter `…/Idea Map Backup/archive/`, Ideen/Revisionen geprüft identisch).
- Livegang danach: Rechtsfreigabe → Textänderungen → DNS `ideamap.moinsen.dev` auf Tunnel `idea-map-ax41` → `up -d cloudflared` → öffentliche Prüfung.
- Rechtliche Entscheidungen offen: `docs/19-rechtliche-entscheidungsvorlage.md`.

## Executive state

This branch is the isolated V1/schema-3 release candidate. It was reconstructed
from the last accepted V1 runtime on top of local baseline `19092e0` and does
not contain the schema-4-through-7 V2.1 account/publication runtime from
`develop`. The only new runtime change in this release line makes the backup
tool safe to run against the last verified live schema-2 database before the
additive schema-3 migration.

The current candidate additionally standardizes the legal/runtime contact on
`business@moinsen.dev`, requires an exact HTTPS `PUBLIC_ORIGIN`, adds a
schema-neutral temporary responder for the Idea Map well-known claim path,
marks every public interpretation machine-readably, and implements a
conservative structured notice path for alleged unlawful content. Local image
`idea-map-schema3:20260810-founder-rc03` at digest
`sha256:465afbd9ebd86516becfde20375082e5293a78d4677d0b714de2c4b29bab691f`
has repeated the full disposable schema-2 backup, 2→3 migration, restart,
public-route, responder, and schema-2 rollback rehearsal. It is a local
technical candidate, not a legal approval. It has not been pushed, deployed,
or publicly verified. Production has not changed. The last verified public
database remains schema 2 with one published idea and one immutable revision;
public legal pages, reporting, and the schema-3 retention/privacy operations
are therefore not yet publicly verified.

The local `develop` branch is separately at `3a7e16a` plus an uncommitted
founder-first/contact/claim-responder worktree with the non-live schema-7 V2.1
implementation and completed browser acceptance. Schemas 4–7 remain excluded
from this release line so schema 3 can be deployed and rolled back
independently.

A fresh read-only public check on 2026-08-08 found healthy database and Ollama
status, one published idea, and a `302` Access challenge on
`/api/account/me`. The legal URLs return the generic HTTP 200 SPA shell, but the
currently served `index-DqNq8vlo.js` bundle contains none of the
`Impressum`, `Datenschutzerklärung`, `Nutzungsbedingungen`, or
`Report or correct` markers. This confirms that the schema-3 legal/report UI
has not been deployed; a 200 shell response is not release evidence.

On 2026-08-09, Tailscale SSH and the real Access Email OTP/protected-origin
request passed. A fresh production snapshot
`idea-map-20260809T093242Z.sqlite` was created without changing code, schema, or
public content. The FileVault Mac pulled and independently verified it for
SHA-256, manifest counts, schema 2, `integrity_check=ok`, one idea, and one
immutable revision. Hourly LaunchAgent
`dev.moinsen.idea-map-offhost-backup` last exited `0` and implements 35-day
catch-up retention while the Mac is online.

## Local versus live

| Area | Schema-3 release candidate | Last verified public deployment |
| --- | --- | --- |
| Git | isolated local release branch based on `19092e0` | no Git-based deployment evidence |
| Database | schema ceiling 3 | schema 2 |
| Core map, feed, Explore, Stats | implemented and verified | deployed and previously exercised |
| Public URL submission | account-free, Turnstile-protected in production | deployed without the schema-3 follow-up |
| Legal routes and footer | implemented and browser-verified | not verified live |
| Canonical contact | `business@moinsen.dev` rendered and production-enforced in the local candidate | old deployed bundle; not verified live |
| Well-known claim response | exact-host, temporary, terminal-only responder tested; no V2 claim issuer/verifier on this branch | old SPA shell at the path |
| Correction/removal reports | general report path plus conservative structured unlawful-content notice and receipt reference implemented and browser-verified | not verified live |
| Retention and privacy CLI | implemented and unit-tested | not verified live |
| Backup | schema-2 and schema-3 compatible; local restore proof green; Mac puller regression-tested | fresh schema-2 copy independently verified on FileVault Mac; hourly catch-up job exit 0 |
| Optional Access account routes | origin JWT validation implemented | real Email OTP and protected-origin request green |
| V2.1 verified publishing | deliberately absent | absent |

## Fresh release evidence

- The 2026-08-10 RC03 candidate passed `npm run check`: TypeScript
  client/server checks, 13 Vitest files and 79 tests, and both builds passed.
  Vite emitted only the known
  non-blocking large-bundle warning.
- `npm run test:e2e`: 26 tests passed across desktop and mobile; two
  viewport-specific tests were intentionally skipped by project design. The
  legal flow rendered the canonical `business@moinsen.dev` mail link at both
  widths.
- Desktop and 390 px mobile screenshots were inspected visually, including
  `output/schema3-unlawful-report-desktop.png` and
  `output/schema3-unlawful-report-mobile.png`. The first mobile capture exposed
  a report heading hidden by scroll alignment; the final capture verifies the
  corrected scroll margin.
- Normal, macOS, and production Compose expansion passed with obvious
  process-local syntax-only values, including the exact HTTPS public origin.
- The agentic browser audit's confirmed modal-focus finding is fixed in this
  branch; the regression test proves focus containment, Escape close, and
  trigger restoration at both widths.
- Local image `idea-map-schema3:20260808-rc03` was built with digest
  `sha256:fc084d0a50a97caf6af2176ea8c17933e2e955c511e555950af433fa9be6398e`.
- Current image `idea-map-schema3:20260810-founder-rc03` was built at digest
  `sha256:465afbd9ebd86516becfde20375082e5293a78d4677d0b714de2c4b29bab691f`.
  The build reported only the known large-bundle warning and Docker's heuristic
  warning for the intentionally public Turnstile site key build argument.
- RC03 backed up a disposable schema-2 database containing one published
  idea and one immutable revision. The mode-`0600` snapshot and manifest
  reported schema 2, `integrity_check=ok`, matching SHA-256 and counts, with
  `reports=null` because migration 3 had not yet created that table.
- The same image migrated the database to schema 3, preserved the idea and
  revision, created `idea_reports`, served the preserved public idea, and kept
  it after a container restart. The isolated app health response was
  `503 degraded` only because that container could not reach the private Ollama
  service; its database component was ready and direct
  `integrity_check` remained `ok`. This is not represented as a green
  production/model health proof.
- Inside RC03 the response route passed absent 404, private
  temporary token installation, exact 65-byte `text/plain` 200 with
  `no-store`, wrong-host 404, explicit removal, and restart. No raw token was
  printed or retained.
- Restoring the checked snapshot produced schema 2 again with the idea and
  revision intact, no schema-3 report table, `integrity_check=ok`, and a byte
  hash matching the manifest.
- The added Mac off-host puller passed two focused cases for hash/database/
  revision verification, abandoned-lock recovery, pruning isolation, and
  fail-closed behavior on a bad hash.

Detailed evidence and the exact release boundary are in
`docs/13-schema3-release-candidate.md`.

## Open production gates

1. Complete the bounded decisions in
   `docs/14-schema3-legal-release-review.md`. The implementation is not legal
   advice and green tests are not a compliance certificate.
2. Keep the local technical freeze explicitly separate from legal approval.
   If legal/operator review changes executable content, rebuild and repeat the
   relevant checks and full rehearsal before deployment.
3. Deploy only after gates 1–2, then verify health, schema 3, preserved public
   content, legal pages, Turnstile submission/reporting, privacy operations,
   restart persistence, and rollback readiness from the public origin.

## Next exact action

Complete the legal/operator decisions in
`docs/14-schema3-legal-release-review.md`, including a manual delivery/reply
test for `business@moinsen.dev`. The code-frozen local technical candidate must
remain `LEGAL_REVIEW_OPEN` until those records exist. Do not deploy, change
Cloudflare, install a real claim token, or advance production to schemas 4–7
before that gate passes and deployment is explicitly authorized.
