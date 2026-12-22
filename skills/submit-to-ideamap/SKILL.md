---
name: submit-to-ideamap
description: Put the current project on Idea Map (ideamap.moinsen.dev), the public map of concrete apps, tools, automations and experiments. Finds the project's public link, confirms it with the user, sets up the Idea Map MCP server if it is missing, signs in once with an email code and submits. Use when the user says "submit to ideamap", "put this on the idea map", "add this project to Idea Map", "trag das in die Ideenkarte ein", "auf die Idea Map damit", or asks to show the project on Idea Map.
---

# Submit to Idea Map

Idea Map reads a **public** link with a local AI and publishes the concrete ideas it finds. You hand
it the link; it writes title, summary and tags itself. Nothing private leaves the machine except the
link the user confirms.

## 1. Find the public link

Look, in this order, and collect candidates:

1. `package.json` → `homepage`; `pubspec.yaml` → `homepage`; `Cargo.toml` / `pyproject.toml` → homepage or
   documentation URL; `app.json` / `app.config.*` → store or web URL.
2. `README.md`: the first link to a live site, an App Store / Play Store page or a public demo.
3. `.kajuto` (if present): the landing page.
4. Only if nothing else exists: the public repository URL from `git remote get-url origin`
   (rewrite `git@github.com:owner/repo.git` to `https://github.com/owner/repo`).

Drop `localhost`, private IPs, staging or preview hosts, links with tokens or query secrets, and
anything that needs a login. Prefer the live product page over the repository.

Show the user the link you would submit (one line each if several) and **wait for a yes**. Never
submit a link the user has not confirmed.

Ask in the same message whether it is **their own project** or something they found. Do not infer it from the
repository: only the user can say it. "Own" lets other people ask them for contact (they decide each time).

## 2. Check it is not on the map yet

Use the MCP tool `search_ideas` with the domain as `q`, or without MCP:

```bash
curl -s "https://ideamap.moinsen.dev/api/ideas?q=DOMAIN&limit=5"
```

If an idea from that link already exists, show its page (`https://ideamap.moinsen.dev/i/<id>`) and stop
unless the user wants it re-read (`refresh_idea`, only for their own ideas).

## 3. Make sure the MCP server is there

If the tools `sign_in` and `submit_links` of the server `idea-map` are available, go to step 4.

Otherwise install it for the user's client and say that the tools appear in the **next** session:

- Claude Code: `claude mcp add -s user idea-map -- npx -y ideamap-mcp`
- Codex: add to `~/.codex/config.toml`
  ```toml
  [mcp_servers.idea-map]
  command = "npx"
  args = ["-y", "ideamap-mcp"]
  ```
- Other clients: a stdio server started with `npx -y ideamap-mcp`.

If the user does not want to wait for a new session or has no account yet, offer the account-free
path instead: one suggestion, checked by the same local AI, 3 per network and day:

```bash
curl -s -X POST https://ideamap.moinsen.dev/api/suggestions \
  -H 'content-type: application/json' -d '{"url":"CONFIRMED_LINK"}'
```

Report the returned `id`; the outcome is at `https://ideamap.moinsen.dev/api/suggestions/<id>`.

## 4. Sign in (once, then 90 days)

Call `sign_in`. It returns a link and a short code. Give the user the link and ask them to open it,
sign in with the email code and click **Allow**. When they say done, call `sign_in` again. Never ask
for the email code or a password yourself.

## 5. Submit

Call `submit_links` with the confirmed link(s) (up to 10 at once) and `relation` set to `own` or `found` as the
user said; use separate calls when the links differ. If the tool has no `relation` field yet, tell the user to
answer the question under "My ideas" in the browser. Members may submit 3 links per hour
and 10 per day; the tool says when to continue. Report for each link: published (with the idea pages),
rejected (with the reason) or still reading (check later with `submission_status`).

Afterwards, offer once: "Should the idea say what it looks for or offers (testers, feedback, a
collaborator …)?" and use `set_needs` only on a yes.

## Rules

- Only public links the user confirmed. No secrets, no private repositories, no unreleased URLs.
- Do not write or rewrite the idea text yourself; Idea Map's AI reads the page. Corrections go through
  `edit_idea` and only on the user's request.
- Never contact other members; introductions are double opt-in and people send them in the browser.
