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

On 2026-12-19 `npm audit` had drifted to 15 advisories (9 production,
including critical `proxy-addr` IPv4-mapped-IPv6 trust bypass affecting the
HMAC client key behind `trust proxy`, and critical `maplibre-gl`
`DOM.sanitize()` bypass). All were fixed within the existing semver ranges
(express 5.3.0, maplibre-gl 5.24.2, compression 1.8.2, zod 4.6.7, vite 7.3.8,
vitest 4.1.12). The npm 10.9.8 arborist crashes on this tree
(`reading 'edgesOut'`); `npx npm@11 audit fix` produced the lockfile, and a
clean `npm ci` with npm 10 then reports zero known vulnerabilities (full tree).
Re-run `npm audit` at every release gate: advisories drift without code changes.
URL-policy, privacy, rate-limit, model-failure, and security
header behavior are covered by the repository tests.
