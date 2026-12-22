# ideamap-mcp

MCP server for [Idea Map](https://ideamap.moinsen.dev), a public map of concrete apps, tools,
automations and experiments, each read from a public link by a local AI.

## Install

Claude Code:

```bash
claude mcp add -s user idea-map -- npx -y ideamap-mcp
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.idea-map]
command = "npx"
args = ["-y", "ideamap-mcp"]
```

Cursor and other clients: run `npx -y ideamap-mcp` as a stdio server.

The skill `submit-to-ideamap` sets this up for you and puts the current project on the map:

```bash
npx skills add moinsen-dev/vibecoder_idea_map --skill submit-to-ideamap
```

## What it can do

- Without signing in: `search_ideas`, `get_idea`, `map_stats`, and `suggest_link` (one public link,
  checked by the local AI, 3 per network and day).
- After `sign_in`: `submit_links`, `set_relation`, `submission_status`, `my_ideas`, `edit_idea`, `refresh_idea`,
  `withdraw_idea`, `restore_idea`, `set_needs`, `set_matching`, `my_matches`, `my_contact_requests`, `sign_out`.

`sign_in` returns a link and a short code. Open the link, sign in with your email code and click
**Allow**; then call `sign_in` again. The token is valid for 90 days and is stored only in
`~/.config/idea-map/credentials.json` (mode 600). The program can never contact other members:
introductions are double opt-in and only people send them in the browser.

Members may submit 3 links per hour and 10 per day.

## Settings

| Variable | Default |
|---|---|
| `IDEA_MAP_URL` | `https://ideamap.moinsen.dev` |
| `IDEA_MAP_CREDENTIALS` | `~/.config/idea-map/credentials.json` |

MIT licensed. Privacy: https://ideamap.moinsen.dev/datenschutz
