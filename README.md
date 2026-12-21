# Idea Map

A nonprofit, self-hosted live map of concrete apps, tools, automations, and
experiments discovered from public links. Extraction and classification use a
local Ollama model; the app has no paid AI, analytics, geocoding, or map API.

## Local development

Requirements: Node.js 22+, npm, and optionally Docker Desktop.

```bash
npm install
cp .env.example .env
npm run dev
```

The web UI is available at `http://localhost:5173`; Vite proxies `/api` to the
Node service on port 3000.

For a direct Apple-silicon host run, select the native MLX artifact explicitly:

```bash
OLLAMA_URL=http://127.0.0.1:11434 \
OLLAMA_MODEL=qwen3.5:4b-mlx \
npm run dev
```

The default local config keeps account actions unavailable. Deterministic
fixture identity is confined to non-production verification and requires both
`AUTH_MODE=fixture` and `IDEA_MAP_FIXTURES=1`; set `PUBLIC_ORIGIN` to the exact
browser origin when exercising CSRF-protected account mutations.

### Read-only founder corpus audit

Point the local audit at a folder of projects to inventory workspace-level
README proposals before any import or publication:

```bash
npm run corpus:audit -- /path/to/project-folder --format=summary
```

An optional `idea-map.json` beside each root README supplies explicit `name`,
`summary`, `source`, `link`, and `responsible` fields. The command discovers
repository/project roots, does not index their nested support READMEs, follows
no symlinks, uses no network or AI, writes nothing, and publishes nothing. Its
JSON result keeps the private folder identity separate from the editable public
proposal and groups public-source candidates, private drafts, missing sources,
and canonical duplicates.

An active local account additionally provides a browser-only folder review.
The user can edit and explicitly approve individual proposals, then export a
local manifest. Folder contents are not uploaded and the export does not
publish. The exact metadata and approval contract is in
`docs/17-founder-first-acceptance.md`.

## Docker

Create a strong application secret before any public use:

```bash
export CLIENT_HASH_SECRET="$(openssl rand -hex 32)"
export CONTACT_EMAIL="business@moinsen.dev"
docker compose --profile setup run --rm ollama-pull
docker compose up --build -d
```

Open `http://localhost:3000`. Inspect health with:

```bash
curl --fail http://localhost:3000/api/health
```

The setup profile downloads the open-weight Gemma 4 E2B model (`gemma4-e2b-ax41`, built from `deploy/ollama/gemma4-e2b-ax41.Modelfile`) once into
the `ollama-data` volume. Normal starts do not redownload it. Ollama itself is
pinned by version and registry digest, and its cloud features are disabled with
`OLLAMA_NO_CLOUD=1`. This fully containerized path is intended
for an accelerated Linux server and must pass the 20/20 corpus plus publication
smoke on the actual target before release. A CPU-only Linux container on the
development Mac exceeded the 90-second per-job boundary; use the macOS adapter
below on Apple silicon.

### Faster macOS development

Docker Desktop on macOS does not pass Metal acceleration into Linux
containers. Keep the application and SQLite in Docker, but use the free Ollama
Mac app for inference:

```bash
ollama pull qwen3.5:4b-mlx
export CLIENT_HASH_SECRET="$(openssl rand -hex 32)"
export CONTACT_EMAIL="business@moinsen.dev"
docker compose -f compose.mac.yaml up --build -d
```

`compose.mac.yaml` deliberately uses `qwen3.5:4b-mlx`, independently of the
Docker `OLLAMA_MODEL` value. Set `MAC_OLLAMA_MODEL` only for an explicit local
A/B run. Keep cloud features disabled in the native Ollama app using Ollama's
[official local-only setting](https://docs.ollama.com/faq#how-do-i-disable-ollamas-cloud-features).
Idea Map configures no remote AI endpoint or paid provider in this adapter.
Stop it with
`docker compose -f compose.mac.yaml down`; the `idea-map-data` volume remains.

## Data model and backup

Product data lives in the `idea-map-data` Docker volume. The schema uses
checksum-tracked, additive migrations and keeps immutable idea revisions,
source provenance, stable internal actors, creator claims, and tester intents.
Privacy reports are linked by stable idea ID and cascade safely with their
idea. Demo rows are marked separately and are hidden in production.

Create a verified SQLite hot backup without stopping the app:

```bash
docker run --rm --volumes-from vibecoder_idea_map-app-1 \
  -v "$PWD/backups:/backup" \
  -e DATABASE_PATH=/data/idea-map.db -e BACKUP_DIR=/backup \
  vibecoder_idea_map-app node dist-server/backup.js
```

The command produces a standalone mode-0600 database plus a checksum manifest
with schema version, row counts, and `integrity_check`. It contains submissions,
published ideas, revisions, pseudonymous account links, rate-limit state, and
event history. It never intentionally contains raw IP addresses or full fetched
page documents.

Set `BACKUP_RETENTION_DAYS=35` in production to prune only verified snapshot
files older than the policy after a fresh integrity-checked backup succeeds.

## Agents and the MCP server

`mcp/` holds a stdio MCP server, packaged as `ideamap-mcp` for npm. It reads the public map
without an account and, after a device login, manages the member's own ideas:
submit links, edit, refresh, withdraw, restore, say what an idea looks for and
offers, and read suggestions and contact requests. It cannot contact other
members; people send contact requests only in the browser.

```bash
claude mcp add -s user idea-map -- npx -y ideamap-mcp      # once the package is on npm
cd mcp && npm install && npm run build                       # from this repo instead
claude mcp add idea-map -- node "$PWD/dist/index.js"
```

The agent skill `skills/submit-to-ideamap/SKILL.md` puts the current project on
the map: it finds the public link, asks for confirmation, installs the MCP
server if needed, signs in once and submits. It is served at `/skill.md` and
installs with `npx skills add moinsen-dev/vibecoder_idea_map --skill submit-to-ideamap`.
Publishing a new package version: `cd mcp && npm version patch && npm publish`
(needs the npm account `moinsen-developer`).

`IDEA_MAP_URL` (default `https://ideamap.moinsen.dev`) selects the server;
credentials are stored with mode 0600 in `~/.config/idea-map/credentials.json`
(override with `IDEA_MAP_CREDENTIALS`). Sign-in: the tool `sign_in` shows a
code and a `/connect?code=…` link; the member signs in with the email code and
presses Allow; calling `sign_in` again finishes it. Tokens last 90 days and are
listed and revoked under My ideas → Connected programs.

## Legal and privacy operations

The public SPA routes `/impressum`, `/datenschutz`, and
`/nutzungsbedingungen` are linked from every view. Each idea offers a bounded
correction/removal report. Retention, report handling, account deletion, and
the processing record are documented in `docs/09-privacy-compliance.md`; the
operator commands are listed in `deploy/README.md`.

## Cloudflare production edge

Production uses the outbound Tunnel for `ideamap.moinsen.dev`; the origin port
binds only to loopback and remains reachable privately over Headscale. Browsing,
source opening, stats, events, and public correction/rights reports stay public.
New publication and private job status use `/api/account/*`, protected by
Cloudflare Access Email OTP while the origin also validates the Access JWT.
An active member with a non-disposable email address, exact current policy
records, same-origin CSRF, member limits, and pseudonymous network limits must
all pass before a source is queued. Members see, correct, re-read and withdraw
their own submissions under "My ideas". Agents read the map without a browser
through `/llms.txt`, `/api/ideas`, `/api/stats`, `/i/<id>`, `/sitemap.xml`,
`/feed.xml` and `/openapi.json`. See `deploy/README.md` and `compose.production.yaml`.

## Verification

```bash
npm run check
npm run test:e2e
OLLAMA_URL=http://127.0.0.1:11434 OLLAMA_MODEL=qwen3.5:4b-mlx npm run ai:eval
OLLAMA_URL=http://127.0.0.1:11434 OLLAMA_MODEL=qwen3.5:4b-mlx npm run ai:publication
CLIENT_HASH_SECRET=test-only-secret-change-me CONTACT_EMAIL=business@moinsen.dev docker compose config
CLIENT_HASH_SECRET=test-only-secret-change-me CONTACT_EMAIL=business@moinsen.dev docker compose -f compose.mac.yaml config
CLIENT_HASH_SECRET=test-only-secret-change-me CONTACT_EMAIL=business@moinsen.dev docker compose --profile verify run --rm ai-eval
```

The complete evidence contract is in `docs/03-acceptance.md`.

## License

Idea Map's project-authored source code and documentation are available under
the [MIT License](LICENSE). Third-party packages, data, fonts, and separately
downloaded model weights remain under their respective licenses. Qwen model
weights are not included in this repository and are not relicensed by Idea
Map's MIT license.

The current local-model baseline and the evidence-gated refresh candidates are
documented in `docs/18-local-model-refresh.md`.
