# Security review

The current SlopGuard report is retained in `.slopguard-reports/security/`.
It passes with no critical or high findings and a security exposure score of
14/100.

The two remaining medium heuristic findings are the same false positive in the
TypeScript source and compiled JavaScript. `IdeaDatabase.migrate()` calls
`better-sqlite3`'s `Database.exec()` with a static SQL schema string. The
application does not import `node:child_process`, execute a shell, or interpolate
request data into that migration. Runtime SQL values are bound through prepared
statements.

The initial scan also flagged a static `innerHTML` assignment used to create the
globe pulse. It contained no external data, but was removed and replaced with
explicit `document.createElement()` calls. The finding is absent from the
retest.

`npm audit --omit=dev` reports zero known production dependency
vulnerabilities. URL-policy, privacy, rate-limit, model-failure, and security
header behavior are covered by the repository tests.
