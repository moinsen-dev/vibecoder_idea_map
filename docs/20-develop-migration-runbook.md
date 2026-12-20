# Runbook: move the AX41 from the schema-3 line to `develop` (schema 8)

Status: **executed 2026-12-20** (see `STATE.md`); the sections below record the plan and the pre-checks. Production still runs the schema-3
line (tag `schema3-v1-live-20261220b`, database schema 3, three ideas). Executing
this runbook changes the public site and its database and needs the user's explicit
go, plus the gates in `docs/11-v2-trust-gate-implementation-plan.md` (T6).

## What the move brings

- Verified member accounts for publishing (Cloudflare Access on `/api/account/*`),
  creator/project proof, appeals, trust center, account deletion.
- City-level display positions (schema 8): the model names a city, coordinates come
  from the offline GeoNames table. The three existing ideas get their city from the
  operator (`set-idea-city … DE Hamburg`).
- Livelier globe, English interface (already live through the backport).

## Rehearsal evidence (2026-12-20)

| Check | Result |
| --- | --- |
| Local `npm run check` (146 tests) and `npm run test:e2e` (42 passed) | green |
| `npm run release:rehearse-v2` (disposable schema-3 copy → 8, backup, manifest SHA-256, restore, rights replay twice) | green |
| Candidate image built on the AX41 from `git archive` of `develop` (separate folder `~/idea-map-v2-rehearsal`, no live container touched) | built; Dockerfile now compiles `better-sqlite3` 13 in the build stage |
| Copy of the **real** production database migrated 3 → 8 inside that image | 8 checksummed migrations, `integrity_check=ok`, foreign keys ok, 3 ideas / 3 revisions kept, 0 demo rows |
| `set-idea-city … DE Hamburg` on the copy | all three ideas resolve to 53.55 / 9.99 |
| Corpus (`ai:eval`) with the new prompt (city field) on the AX41, `gemma4-e2b-ax41` | 20/20 |
| City probe on the AX41 model | Berlin, Hamburg, Lisbon named and resolved; "Built in France" (no city stated) returns no city |

## Gate status (checked 2026-12-20)

| Gate | State | Owner |
| --- | --- | --- |
| Access application for `ideamap.moinsen.dev/api/account/*` | **Verified** through the Cloudflare API: one self-hosted app, 24 h session, one allow policy "Verified email users", one one-time-pin identity provider; its AUD equals `CLOUDFLARE_ACCESS_AUD` in the server's `.env.production`; team domain is set. A real Email-OTP login was proven on 2026-08-09 against the earlier host. | done |
| Variables `CLOUDFLARE_ACCESS_TEAM_DOMAIN`, `CLOUDFLARE_ACCESS_AUD`, `PUBLIC_ORIGIN`, Turnstile, hash secret | **Present** on the server | done |
| Variables `V2_TERMS_VERSION`, `V2_PRIVACY_VERSION`, `V2_ADULT_VERSION` | **Missing**; `compose.production.yaml` refuses to start without them. Proposed values: `terms-2026-12-20`, `privacy-2026-12-20`, `adult-v1` (a new string asks members to re-accept; there are none yet). Added at execution time. | agent |
| Legal texts cover accounts, retention, deletion, appeals, city-level location, GeoNames | **In the code** (`LegalPage.tsx`, `docs/09`) | done |
| Qualified reviewer/operator release decision and date, recorded outside Git (`docs/14` last box) | **Open** | user |
| Go for the maintenance window and the deploy | **Open** | user |
| Real Email-OTP activation on the released system | Only after deploy: the user types the one-time code (an agent never enters it) | user, after deploy |
| One controlled authenticated publication, restore and rights-replay drill on the AX41 | After deploy | agent, after the OTP step |
| `ai:publication` on the container topology | After deploy, with the same synthetic source | agent |

## Execution steps (after the go)

1. Announce a mutation-closed window (stop `app`; browsing may stay on the old page).
2. Backup: `VACUUM INTO` copy plus manifest, then off-host copy; record row counts.
3. Sync source: `git archive <develop commit> | ssh … tar -x -C ~/idea-map-next`
   (never `rsync --delete-excluded`; never touch `.env.production`, `backups/`).
4. Append the three `V2_*_VERSION` variables to `.env.production` (not secrets; never print the file).
5. `docker compose -p idea-map -f compose.production.yaml --env-file .env.production up -d --build --no-deps app`.
6. Verify: `/api/health`, `user_version=8`, `schema_migrations` has 8 rows,
   `integrity_check=ok`, idea and revision counts unchanged, no demo rows.
7. Set cities: `node dist-server/privacy-ops.js set-idea-city IDEA_ID DE Hamburg`
   for each of the three ideas; check the public globe.
8. Reopen publication only after the Access OTP check (gate 1) passed.

## Rollback

Application rollback alone is not accepted after migrations 4–8. If the new runtime
cannot operate safely: close mutations, restore the pre-migration snapshot with the
matching old image (`schema3-v1-live-20261220b`), replay every newer rights/removal
action, verify integrity, reopen. No destructive SQL downgrade.

## Cleanup of the rehearsal

Done on 2026-12-20: the rehearsal source folder, the copy of the production database
and both candidate images were removed from the AX41 after the checks. The live
containers were never touched.
