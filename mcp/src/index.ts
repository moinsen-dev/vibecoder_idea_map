#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { hostname } from 'node:os';
import { z } from 'zod';
import { IdeaMapClient, IdeaMapError } from './client.js';

const NEEDS = [
  'looking_for_testers', 'looking_for_collaborator', 'looking_for_design_partner',
  'looking_for_first_customer', 'looking_for_integration',
  'offering_testing', 'offering_feedback', 'offering_distribution',
  'offering_technical_help', 'offering_integration',
] as const;
const RELATIONS = ['own', 'found'] as const;
const TYPES = ['app', 'tool', 'automation', 'experiment', 'other'] as const;

const baseUrl = (process.env.IDEA_MAP_URL ?? 'https://ideamap.moinsen.dev').replace(/\/+$/, '');
const client = new IdeaMapClient(baseUrl);
const server = new McpServer(
  { name: 'idea-map', version: '0.1.0' },
  {
    instructions: [
      'Idea Map is a public map of concrete apps, tools, automations and experiments, each read from a public link by a local AI.',
      'Reading (search_ideas, get_idea, map_stats) needs no sign-in, and neither does suggest_link: the local AI reads the link like any submission and publishes only concrete ideas.',
      'To act for the user (submit links, correct, withdraw, say what an idea looks for), call sign_in: it returns a link and a code the user must open and approve in the browser; then call sign_in again to finish.',
      'Never invent facts about an idea. Never try to contact other members: introductions are double opt-in and only people send them in the browser.',
    ].join(' '),
  },
);

type Content = { content: Array<{ type: 'text'; text: string }>; isError?: boolean };
const reply = (value: unknown): Content => ({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }] });

async function run(action: () => Promise<unknown>): Promise<Content> {
  try {
    return reply(await action());
  } catch (error) {
    const message = error instanceof IdeaMapError
      ? `${error.message}${error.retryAfter ? ` Retry after ${error.retryAfter} seconds.` : ''}`
      : error instanceof Error ? error.message : 'Unknown error';
    return { ...reply(message), isError: true };
  }
}

type Idea = { id: string; title: string; summary: string; tags: string[]; country: string | null; city: string | null; url?: string };
type Submission = { id: string; url: string; status: string; reason: string | null; relation: 'own' | 'found' | null; ideas: Array<Idea & { visibility: string; canManage: boolean; isMaker: boolean; needs: string[] }> };

const ideaLink = (id: string) => `${baseUrl}/i/${encodeURIComponent(id)}`;

server.registerTool('search_ideas', {
  title: 'Search the Idea Map',
  description: 'Search published ideas (newest first). All filters are optional and combine.',
  inputSchema: {
    q: z.string().max(100).optional().describe('Free text over title, summary, category, tags, city and source domain'),
    type: z.enum(TYPES).optional(),
    category: z.string().max(40).optional(),
    country: z.string().max(4).optional().describe('ISO 3166-1 alpha-2 code, or "none"'),
    city: z.string().max(80).optional(),
    tag: z.string().max(28).optional(),
    need: z.enum(NEEDS).optional().describe('Only ideas whose maker declared this need or offer'),
    limit: z.number().int().min(1).max(200).optional(),
  },
  annotations: { readOnlyHint: true, openWorldHint: true },
}, (args) => run(async () => {
  const query = new URLSearchParams(Object.entries(args).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]));
  const body = await client.read<{ ideas: Idea[] }>(`/api/ideas${query.size ? `?${query}` : ''}`);
  return body.ideas.map((idea) => ({ ...idea, url: ideaLink(idea.id) }));
}));

server.registerTool('get_idea', {
  title: 'Read one idea',
  description: 'One published idea with its source, what its maker looks for or offers, similar ideas with the reasons they match, and whether its maker accepts contact requests.',
  inputSchema: { id: z.string().min(1).max(80) },
  annotations: { readOnlyHint: true, openWorldHint: true },
}, ({ id }) => run(() => client.read(`/api/ideas/${encodeURIComponent(id)}`)));

server.registerTool('map_stats', {
  title: 'Idea Map statistics',
  description: 'Totals, ideas per week, per type, category, country, city and tag.',
  inputSchema: {},
  annotations: { readOnlyHint: true, openWorldHint: true },
}, () => run(() => client.read('/api/stats')));

server.registerTool('sign_in', {
  title: 'Sign in to act for the user',
  description: 'First call: returns a link and a code. Show both to the user; they open the link, sign in with their email code and press Allow. Second call: waits up to wait_seconds for that approval and stores the access token locally (readable only by this user).',
  inputSchema: {
    wait_seconds: z.number().int().min(0).max(120).optional().describe('How long the second call waits for the approval (default 60)'),
  },
  annotations: { openWorldHint: true },
}, ({ wait_seconds }) => run(async () => {
  const result = await client.signIn(`MCP on ${hostname().split('.')[0]}`.slice(0, 60), wait_seconds ?? 60);
  if (result.state === 'open_browser') {
    return `Ask the user to open ${result.url} and check that the code ${result.userCode} is shown, then press Allow. The code expires in ${result.expiresInMinutes} minutes. Call sign_in again after they approved.`;
  }
  if (result.state === 'signed_in') return `Signed in as ${result.email}. You can now use the my_* tools.`;
  return result.state === 'denied' ? 'The user refused this sign-in.' : 'The code expired. Call sign_in to start again.';
}));

server.registerTool('sign_out', {
  title: 'Sign out',
  description: 'Revokes this program\'s access token on the server and deletes it locally.',
  inputSchema: {},
  annotations: { destructiveHint: true, openWorldHint: true },
}, () => run(async () => ((await client.signOut()) ? 'Signed out; the token is revoked.' : 'Was not signed in.')));

server.registerTool('my_ideas', {
  title: 'My submissions and ideas',
  description: 'Every link the user submitted, its processing status, and the ideas it produced, with ids for the other my_* tools.',
  inputSchema: {},
  annotations: { readOnlyHint: true, openWorldHint: true },
}, () => run(async () => {
  const body = await client.member<{ submissions: Submission[]; managedIdeas: Idea[] }>('/api/agent/submissions');
  return {
    submissions: body.submissions.map((submission) => ({
      ...submission,
      ideas: submission.ideas.map((idea) => ({ ...idea, url: ideaLink(idea.id) })),
    })),
    ideasManagedAsVerifiedCreator: body.managedIdeas,
  };
}));

async function waitForSubmission(id: string, seconds: number) {
  const deadline = Date.now() + seconds * 1000;
  for (;;) {
    const body = await client.member<{ submission: { id: string; status: string; reason?: string; ideas?: Idea[] } }>(
      `/api/agent/submissions/${encodeURIComponent(id)}`,
    );
    if (!['queued', 'processing'].includes(body.submission.status) || Date.now() > deadline) {
      return { ...body.submission, ideas: body.submission.ideas?.map((idea) => ({ ...idea, url: ideaLink(idea.id) })) };
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}

server.registerTool('submit_links', {
  title: 'Put links on the map',
  description: 'Submits one or more public links (for example the user\'s own live apps or projects). The server reads each page with its local AI and publishes the concrete ideas it finds. Members may submit 3 links per hour and 10 per day (accounts on the operator domain have no limit); the tool stops at a limit and says when to continue. Set relation only from what the user said: it decides whether other people may ask them for contact.',
  inputSchema: {
    urls: z.array(z.string().url()).min(1).max(10),
    relation: z.enum(RELATIONS).optional().describe('"own" if the user said these are their own projects, "found" if they only came across them. Ask when unclear; never guess. Submit own and found links in separate calls.'),
    wait_seconds: z.number().int().min(0).max(180).optional().describe('How long to wait for each reading (default 90)'),
  },
  annotations: { openWorldHint: true },
}, ({ urls, relation, wait_seconds }) => run(async () => {
  const results: unknown[] = [];
  for (const url of urls) {
    try {
      const created = await client.member<{ submission: { id: string } }>('/api/agent/submissions', { method: 'POST', body: { url, ...(relation ? { relation } : {}) } });
      results.push({ url, ...(await waitForSubmission(created.submission.id, wait_seconds ?? 90)) });
    } catch (error) {
      if (error instanceof IdeaMapError && error.status === 429) {
        results.push({ url, status: 'not_submitted', reason: error.message, retryAfterSeconds: error.retryAfter });
        results.push(...urls.slice(urls.indexOf(url) + 1).map((rest) => ({ url: rest, status: 'not_submitted', reason: 'Stopped at the rate limit.' })));
        break;
      }
      results.push({ url, status: 'error', reason: error instanceof Error ? error.message : 'Unknown error' });
    }
  }
  return results;
}));

server.registerTool('set_relation', {
  title: 'Own project or something found',
  description: 'Stores the user\'s own statement about one submission: "own" opens contact requests for its ideas, "found" closes them and removes declared needs and open requests. Use it only after the user said which one it is; never infer it.',
  inputSchema: { submission_id: z.string().min(1).max(80).describe('Submission id from my_ideas'), relation: z.enum(RELATIONS) },
  annotations: { idempotentHint: true, destructiveHint: true, openWorldHint: true },
}, ({ submission_id, relation }) => run(() => client.member(`/api/agent/submissions/${encodeURIComponent(submission_id)}/relation`, { method: 'PUT', body: { relation } })));

server.registerTool('suggest_link', {
  title: 'Suggest a link without an account',
  description: 'Suggests one public project link without signing in. The local AI reads the page like any submission and publishes only concrete ideas. 3 suggestions per network and day. Call again with suggestion_id to see the outcome. Signed-in members should use submit_links instead, which publishes directly.',
  inputSchema: {
    url: z.string().url().optional(),
    suggestion_id: z.string().min(1).max(80).optional().describe('Check an earlier suggestion instead of sending a new one'),
  },
  annotations: { openWorldHint: true },
}, ({ url, suggestion_id }) => run(async () => {
  if (suggestion_id) {
    const body = await client.read<{ suggestion: { status: string; processing: string | null; ideas: Array<{ id: string; title: string }> } }>(
      `/api/suggestions/${encodeURIComponent(suggestion_id)}`,
    );
    return { ...body.suggestion, ideas: body.suggestion.ideas.map((idea) => ({ ...idea, url: ideaLink(idea.id) })) };
  }
  if (!url) throw new Error('Give a url to suggest or a suggestion_id to check.');
  const created = await client.post<{ suggestion: { id: string; status: string } }>('/api/suggestions', { url });
  return { ...created.suggestion, next: 'The local AI is reading it. Check in a few minutes with suggestion_id.' };
}));

server.registerTool('submission_status', {
  title: 'Status of one submission',
  description: 'Current status of a submitted link and the ideas it produced.',
  inputSchema: { id: z.string().min(1).max(80) },
  annotations: { readOnlyHint: true, openWorldHint: true },
}, ({ id }) => run(() => waitForSubmission(id, 0)));

server.registerTool('edit_idea', {
  title: 'Correct one of my ideas',
  description: 'Saves a new revision of an idea the user submitted (or verifiably created). Only the given fields change. The public page then says the text was edited by its submitter.',
  inputSchema: {
    id: z.string().min(1).max(80),
    title: z.string().min(3).max(90).optional(),
    summary: z.string().min(12).max(280).optional(),
    tags: z.array(z.string().min(1).max(28)).max(6).optional(),
    country: z.string().regex(/^[A-Z]{2}$/).nullable().optional().describe('Two-letter country code, or null for no location'),
    city: z.string().min(2).max(80).nullable().optional().describe('City in that country (city level only), or null'),
  },
  annotations: { idempotentHint: true, openWorldHint: true },
}, ({ id, ...changes }) => run(async () => {
  const body = await client.member<{ submissions: Submission[]; managedIdeas: Idea[] }>('/api/agent/submissions');
  const current = [...body.submissions.flatMap((submission) => submission.ideas), ...body.managedIdeas].find((idea) => idea.id === id);
  if (!current) throw new IdeaMapError('This is not one of your ideas.', 404);
  const next = {
    title: changes.title ?? current.title,
    summary: changes.summary ?? current.summary,
    tags: changes.tags ?? current.tags,
    country: changes.country === undefined ? current.country : changes.country,
    city: changes.city === undefined ? (changes.country === null ? null : current.city) : changes.city,
  };
  return client.member(`/api/agent/ideas/${encodeURIComponent(id)}`, { method: 'PATCH', body: next });
}));

for (const [name, path, title, description] of [
  ['refresh_idea', 'refresh', 'Read the source again', 'Queues a fresh AI reading of the idea\'s source. Replaces edits by the submitter; failures leave the idea as it is.'],
  ['withdraw_idea', 'withdraw', 'Withdraw from the map', 'Hides the idea from the public map. It can be restored.'],
  ['restore_idea', 'restore', 'Restore a withdrawn idea', 'Puts an idea the user withdrew back on the map.'],
] as const) {
  server.registerTool(name, {
    title,
    description,
    inputSchema: { id: z.string().min(1).max(80) },
    annotations: { destructiveHint: name === 'withdraw_idea', openWorldHint: true },
  }, ({ id }) => run(() => client.member(`/api/agent/ideas/${encodeURIComponent(id)}/${path}`, { method: 'POST', body: {} })));
}

server.registerTool('set_needs', {
  title: 'Say what an idea looks for and offers',
  description: 'Replaces the declared needs and offers of one of the user\'s ideas. They are public, expire after 90 days, and drive suggestions. Only for the user\'s own projects (isMaker in my_ideas). Pass an empty list to clear them.',
  inputSchema: { id: z.string().min(1).max(80), needs: z.array(z.enum(NEEDS)).max(NEEDS.length) },
  annotations: { idempotentHint: true, openWorldHint: true },
}, ({ id, needs }) => run(() => client.member(`/api/agent/ideas/${encodeURIComponent(id)}/needs`, { method: 'PUT', body: { needs } })));

server.registerTool('set_matching', {
  title: 'Suggest an idea to others, or not',
  description: 'Turns suggestions and contact requests for one of the user\'s ideas on or off.',
  inputSchema: { id: z.string().min(1).max(80), enabled: z.boolean() },
  annotations: { idempotentHint: true, openWorldHint: true },
}, ({ id, enabled }) => run(() => client.member(`/api/agent/ideas/${encodeURIComponent(id)}/matching`, { method: 'PUT', body: { enabled } })));

server.registerTool('my_matches', {
  title: 'Who works on similar things',
  description: 'Suggestions for the user\'s ideas: similar ideas from other people and complementary needs and offers, each with its reasons. To ask for an introduction, give the user the idea link; they send the request in the browser.',
  inputSchema: {},
  annotations: { readOnlyHint: true, openWorldHint: true },
}, () => run(async () => {
  const body = await client.member<{ enabled: boolean; matches: Array<{ idea: Idea }> }>('/api/agent/matching');
  return { ...body, matches: body.matches.map((match) => ({ ...match, link: ideaLink(match.idea.id) })) };
}));

server.registerTool('my_contact_requests', {
  title: 'Contact requests',
  description: 'Introduction requests to and from the user, with their state. Emails appear only for accepted ones. Answering happens in the browser under My ideas.',
  inputSchema: {},
  annotations: { readOnlyHint: true, openWorldHint: true },
}, () => run(() => client.member('/api/agent/connections')));

await server.connect(new StdioServerTransport());
