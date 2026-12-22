import express, { type Request } from 'express';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import type { AppConfig } from './config.js';
import { NEED_KINDS, SUGGESTIONS_PER_NETWORK_PER_DAY, type IdeaDatabase, type IdeaQuery, type PublicIdea } from './database.js';
import { AppError } from './errors.js';
import { projectAt, type IdeaFinder } from './finder.js';
import { deriveClientKey } from './ip.js';
import { normalizePublicUrl } from './url-policy.js';

/**
 * Everything a person or an agent needs to read Idea Map without JavaScript, a browser or an account:
 * server-rendered idea pages, llms.txt, robots.txt, a sitemap, an RSS feed and an OpenAPI description.
 * Only public idea fields ever appear here.
 */

const ideaQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  before: z.string().max(40).optional(),
  since: z.string().max(40).optional(),
  type: z.enum(['app', 'tool', 'automation', 'experiment', 'other']).optional(),
  category: z.string().trim().min(1).max(40).optional(),
  country: z.string().trim().regex(/^([A-Za-z]{2}|none)$/).optional(),
  city: z.string().trim().min(1).max(80).optional(),
  tag: z.string().trim().min(1).max(28).optional(),
  need: z.enum(NEED_KINDS).optional(),
  q: z.string().trim().min(1).max(100).optional(),
});

const findBodySchema = z.union([
  z.object({ text: z.string().trim().min(8).max(400) }).strict(),
  z.object({ ideaId: z.string().min(1).max(64) }).strict(),
]);

const findProjectSchema = z.object({ url: z.string().min(1).max(2048) }).strict();

export function parseIdeaQuery(query: Request['query']): IdeaQuery {
  const parsed = ideaQuerySchema.safeParse(query);
  if (!parsed.success) throw new AppError('INVALID_INPUT', 'Invalid ideas query.', 400);
  const time = (value: string | undefined) => {
    if (value === undefined) return undefined;
    const parsedTime = Date.parse(value);
    if (!Number.isFinite(parsedTime)) throw new AppError('INVALID_INPUT', 'Invalid ideas query.', 400);
    return parsedTime;
  };
  const { before, since, ...rest } = parsed.data;
  return { ...rest, before: time(before), since: time(since) };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!);
}

function countryName(code: string | null): string | null {
  if (!code) return null;
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code; } catch { return code; }
}

function placeLabel(idea: PublicIdea): string {
  const country = countryName(idea.country);
  if (!country) return 'Worldwide / not stated';
  return idea.city ? `${idea.city}, ${country}` : country;
}

const trustText: Record<string, string> = {
  verified_member_submitter: 'Submitted by a verified member',
  legacy_unverified_submitter: 'Submitted before account verification',
  found_publicly: 'Found on the public web, not added by its maker',
  reviewed_anonymous_suggestion: 'Suggested without an account, checked by the local AI',
  ai_generated: 'Text written by the local AI from the source',
  submitter_edited: 'Text edited by the person who submitted it',
  unclaimed: 'Not claimed by its creator',
  pending: 'Creator claim pending',
  verified_creator: 'Verified creator',
  verified_organization: 'Verified organization',
  revoked: 'Claim revoked',
};

/** Simple fixed-window limit for anonymous reads, keyed by the same HMAC as every other limit; nothing is stored. */
class ReadLimiter {
  private windowStart = 0;
  private readonly counts = new Map<string, number>();

  constructor(private readonly perMinute: number) {}

  take(key: string, now = Date.now()): boolean {
    if (now - this.windowStart >= 60_000) {
      this.windowStart = now;
      this.counts.clear();
    }
    const next = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, next);
    return next <= this.perMinute;
  }
}

export function publicReadRouter(
  database: IdeaDatabase,
  config: Pick<AppConfig, 'publicOrigin' | 'secret' | 'trustProxy' | 'readLimitPerMinute'>,
  clientAddress: (request: Request) => string,
  contactAvailable: (ideaId: string) => boolean = () => false,
  finder?: IdeaFinder,
) {
  const router = express.Router();
  const origin = config.publicOrigin.replace(/\/+$/, '');
  const limiter = new ReadLimiter(config.readLimitPerMinute);
  const indexPath = resolve(process.cwd(), 'dist', 'index.html');
  const indexTemplate = () => (existsSync(indexPath) ? readFileSync(indexPath, 'utf8') : null);
  const ideaUrl = (id: string) => `${origin}/i/${encodeURIComponent(id)}`;

  // Only the public read surface is limited and opened to other origins; account routes keep same-origin rules.
  const publicPath = /^\/(api\/ideas(\/[^/]+)?|api\/stats|api\/metrics|api\/landscape|robots\.txt|llms\.txt|sitemap\.xml|feed\.xml|openapi\.json|i\/[^/]+)\/?$/;
  router.use((request, response, next) => {
    if ((request.method !== 'GET' && request.method !== 'HEAD') || !publicPath.test(request.path)) {
      next();
      return;
    }
    const key = deriveClientKey(clientAddress(request), config.secret);
    if (!limiter.take(key)) {
      next(new AppError('RATE_LIMITED', `Too many read requests. Slow down to ${config.readLimitPerMinute} per minute.`, 429, 60));
      return;
    }
    // Public reads carry no credentials, so any origin (and any agent) may use them.
    response.setHeader('Access-Control-Allow-Origin', '*');
    next();
  });

  router.get('/api/ideas', (request, response) => {
    response.setHeader('Cache-Control', 'public, max-age=30');
    response.json({ ideas: database.searchIdeas(parseIdeaQuery(request.query)) });
  });

  router.get('/api/ideas/:id', (request, response) => {
    const idea = database.getPublicIdea(request.params.id);
    if (!idea) throw new AppError('NOT_FOUND', 'Idea not found.', 404);
    response.setHeader('Cache-Control', 'public, max-age=30');
    response.json({
      idea: { ...idea, url: ideaUrl(idea.id) },
      similar: database.similarIdeas(idea.id),
      contact: { available: contactAvailable(idea.id) },
    });
  });

  if (finder) {
    // The description travels in the body, never in the address, so it stays out of access logs and history.
    const perMinute = config.readLimitPerMinute > 1000 ? config.readLimitPerMinute : 12;
    const findLimiter = new ReadLimiter(perMinute);
    const checkLimiter = new ReadLimiter(perMinute);
    const ask = (request: Request, limit: ReadLimiter) => {
      const body = findBodySchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', 'Describe the idea in 8 to 400 characters.', 400);
      if (!limit.take(deriveClientKey(clientAddress(request), config.secret))) {
        throw new AppError('RATE_LIMITED', 'That was a lot of questions. Try again in a minute.', 429, 60);
      }
      if ('text' in body.data) return { description: body.data.text, exceptId: undefined };
      const description = finder.describe(body.data.ideaId);
      if (!description) throw new AppError('NOT_FOUND', 'Idea not found.', 404);
      return { description, exceptId: body.data.ideaId };
    };
    router.post('/api/find', async (request, response) => {
      const { description, exceptId } = ask(request, findLimiter);
      response.setHeader('Cache-Control', 'no-store');
      response.json({ neighbours: await finder.nearest(description, exceptId) });
    });
    // A pasted project link: is this project on the map already?
    router.post('/api/find/project', (request, response) => {
      const body = findProjectSchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', 'Provide exactly one URL.', 400);
      if (!findLimiter.take(deriveClientKey(clientAddress(request), config.secret))) {
        throw new AppError('RATE_LIMITED', 'That was a lot of questions. Try again in a minute.', 429, 60);
      }
      const project = projectAt(normalizePublicUrl(body.data.url), database.allPublicIdeas());
      response.setHeader('Cache-Control', 'no-store');
      response.json({ project: project ? { id: project.id, title: project.title } : null });
    });
    // Second step of the same question: slower, because the local AI reads every neighbour.
    router.post('/api/find/check', async (request, response) => {
      const { description, exceptId } = ask(request, checkLimiter);
      response.setHeader('Cache-Control', 'no-store');
      response.json(await finder.check(description, exceptId));
    });
    router.get('/api/landscape', (_request, response) => {
      response.setHeader('Cache-Control', 'public, max-age=30');
      response.json(finder.landscape());
    });
  }

  const statsHandler: express.RequestHandler = (_request, response) => {
    response.setHeader('Cache-Control', 'public, max-age=30');
    response.json(database.detailedStats());
  };
  router.get('/api/stats', statsHandler);
  router.get('/api/metrics', statsHandler);

  router.get('/robots.txt', (_request, response) => {
    response.type('text/plain').send([
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/account/',
      '',
      `Sitemap: ${origin}/sitemap.xml`,
      '',
    ].join('\n'));
  });

  // The agent skill "submit-to-ideamap", served as plain Markdown so any agent can fetch and install it.
  const skillPath = [
    resolve(process.cwd(), 'skills', 'submit-to-ideamap', 'SKILL.md'),
    resolve(process.cwd(), 'dist-server', 'skills', 'submit-to-ideamap', 'SKILL.md'),
  ].find((candidate) => existsSync(candidate));
  router.get(['/skill.md', '/skills/submit-to-ideamap/SKILL.md'], (_request, response, next) => {
    if (!skillPath) return next(new AppError('NOT_FOUND', 'Skill not found.', 404));
    response.type('text/markdown').setHeader('Cache-Control', 'public, max-age=300');
    response.send(readFileSync(skillPath, 'utf8'));
  });

  router.get('/llms.txt', (_request, response) => {
    const stats = database.detailedStats();
    const latest = database.searchIdeas({ limit: 20 });
    response.type('text/plain').setHeader('Cache-Control', 'public, max-age=300');
    response.send([
      '# Idea Map',
      '',
      '> A free, public world map of concrete apps, tools, automations and experiments people build with AI.',
      '> Each entry is read from a public link by a local AI model and points back to its original source.',
      '',
      `Currently ${stats.totalIdeas} published ideas from ${stats.countries} countries.`,
      'Reading is free and needs no account or API key. Please stay below 240 requests per minute.',
      '',
      '## Read the data',
      '',
      `- [Ideas as JSON](${origin}/api/ideas): newest first. Filters: \`q\` (text), \`type\` (app, tool, automation, experiment, other), \`category\`, \`country\` (ISO code or \`none\`), \`city\`, \`tag\`, \`need\` (for example looking_for_testers or offering_feedback), \`since\`/\`before\` (ISO date), \`limit\` (1-200).`,
      `- [One idea as JSON](${origin}/api/ideas/{id}): the idea plus similar ideas with the reason they match.`,
      `- [Statistics as JSON](${origin}/api/stats): totals, ideas per week, per type, category, country, city and tag.`,
      `- [RSS feed](${origin}/feed.xml): the 50 newest ideas.`,
      `- [OpenAPI description](${origin}/openapi.json)`,
      `- Human-readable page per idea: ${origin}/i/{id}`,
      '',
      '## Suggest a link without an account',
      '',
      `- POST ${origin}/api/suggestions with JSON \`{"url": "https://..."}\` suggests one public project link. No account is needed; the local AI reads it like any submission and publishes only concrete ideas. Poll \`GET ${origin}/api/suggestions/{id}\` for the outcome. Limit: ${SUGGESTIONS_PER_NETWORK_PER_DAY} per network and day.`,
      '',
      '## Act for a member',
      '',
      '- Members can let an agent manage their own ideas: the Idea Map MCP server (`npx -y ideamap-mcp`) signs in with a device code the member approves in the browser, then uses a personal access token on `/api/agent/*`.',
      `- Agent skill that puts the current project on the map: ${origin}/skill.md (or \`npx skills add moinsen-dev/vibecoder_idea_map --skill submit-to-ideamap\`).`,
      '- Agents cannot contact other members. Introductions are double opt-in and sent by people in the browser.',
      '',
      '## Rules for citing',
      '',
      '- Titles and summaries are AI interpretations of the source (or corrections by the person who submitted it); the source link is the authority.',
      '- Idea Map does not publish who submitted an idea. A "verified creator" label means the creator proved control of the source.',
      '',
      '## Newest ideas',
      '',
      ...latest.map((idea) => `- [${idea.title}](${ideaUrl(idea.id)}): ${idea.summary} (${idea.type}, ${placeLabel(idea)})`),
      '',
    ].join('\n'));
  });

  router.get('/sitemap.xml', (_request, response) => {
    const ideas = database.searchIdeas({ limit: 200 });
    response.type('application/xml').setHeader('Cache-Control', 'public, max-age=300');
    response.send([
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      `  <url><loc>${origin}/</loc><changefreq>hourly</changefreq></url>`,
      ...ideas.map((idea) => `  <url><loc>${escapeHtml(ideaUrl(idea.id))}</loc><lastmod>${idea.publishedAt.slice(0, 10)}</lastmod></url>`),
      '</urlset>',
      '',
    ].join('\n'));
  });

  router.get('/feed.xml', (_request, response) => {
    const ideas = database.searchIdeas({ limit: 50 });
    response.type('application/rss+xml').setHeader('Cache-Control', 'public, max-age=300');
    response.send([
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<rss version="2.0"><channel>',
      '<title>Idea Map — newest ideas</title>',
      `<link>${origin}/</link>`,
      '<description>Concrete apps, tools and automations people build with AI.</description>',
      ...ideas.map((idea) => [
        '<item>',
        `<title>${escapeHtml(idea.title)}</title>`,
        `<link>${escapeHtml(ideaUrl(idea.id))}</link>`,
        `<guid isPermaLink="true">${escapeHtml(ideaUrl(idea.id))}</guid>`,
        `<description>${escapeHtml(`${idea.summary} — Source: ${idea.sourceUrl}`)}</description>`,
        `<category>${escapeHtml(idea.category)}</category>`,
        `<pubDate>${new Date(idea.publishedAt).toUTCString()}</pubDate>`,
        '</item>',
      ].join('')),
      '</channel></rss>',
      '',
    ].join('\n'));
  });

  router.get('/openapi.json', (_request, response) => {
    response.json(openApi(origin));
  });

  router.get('/i/:id', (request, response) => {
    const idea = database.getPublicIdea(request.params.id);
    if (!idea) {
      response.status(404);
      if (request.accepts(['html', 'json']) === 'json') throw new AppError('NOT_FOUND', 'Idea not found.', 404);
      response.type('html').send(standalonePage('Idea not found · Idea Map', '<h1>Idea not found</h1><p>It may have been withdrawn. <a href="/">Back to the map</a></p>', ''));
      return;
    }
    if (request.accepts(['html', 'json']) === 'json') {
      response.json({ idea: { ...idea, url: ideaUrl(idea.id) }, similar: database.similarIdeas(idea.id) });
      return;
    }
    const similar = database.similarIdeas(idea.id);
    const title = `${idea.title} · Idea Map`;
    const head = [
      `<title>${escapeHtml(title)}</title>`,
      `<meta name="description" content="${escapeHtml(idea.summary)}" />`,
      `<link rel="canonical" href="${escapeHtml(ideaUrl(idea.id))}" />`,
      `<link rel="alternate" type="application/json" href="${escapeHtml(`${origin}/api/ideas/${encodeURIComponent(idea.id)}`)}" />`,
      '<meta property="og:type" content="article" />',
      `<meta property="og:title" content="${escapeHtml(idea.title)}" />`,
      `<meta property="og:description" content="${escapeHtml(idea.summary)}" />`,
      `<meta property="og:url" content="${escapeHtml(ideaUrl(idea.id))}" />`,
      '<meta property="og:site_name" content="Idea Map" />',
      '<meta name="twitter:card" content="summary" />',
      `<script type="application/ld+json">${JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'CreativeWork',
        name: idea.title,
        description: idea.summary,
        url: ideaUrl(idea.id),
        genre: idea.category,
        keywords: idea.tags.join(', '),
        datePublished: idea.publishedAt,
        isBasedOn: idea.sourceUrl,
        ...(idea.country ? { locationCreated: { '@type': 'Place', name: placeLabel(idea) } } : {}),
      }).replace(/</g, '\\u003c')}</script>`,
    ].join('\n    ');
    const article = [
      '<article class="prerendered-idea" data-idea-id="' + escapeHtml(idea.id) + '">',
      `<p>${escapeHtml(idea.type)} · ${escapeHtml(idea.category)} · ${escapeHtml(placeLabel(idea))}</p>`,
      `<h1>${escapeHtml(idea.title)}</h1>`,
      `<p>${escapeHtml(idea.summary)}</p>`,
      idea.tags.length ? `<p>Tags: ${idea.tags.map(escapeHtml).join(', ')}</p>` : '',
      `<p>Source: <a href="${escapeHtml(idea.sourceUrl)}" rel="noopener nofollow">${escapeHtml(idea.sourceDomain)}</a></p>`,
      `<p>Published ${escapeHtml(idea.publishedAt.slice(0, 10))} · ${escapeHtml(trustText[idea.trust.submission] ?? '')} · ${escapeHtml(trustText[idea.trust.interpretation] ?? '')} · ${escapeHtml(trustText[idea.trust.claim] ?? '')}</p>`,
      similar.length ? `<h2>Similar ideas</h2><ul>${similar.map((item) => `<li><a href="${escapeHtml(ideaUrl(item.id))}">${escapeHtml(item.title)}</a> — ${escapeHtml(item.reasons.join('; '))}</li>`).join('')}</ul>` : '',
      '<p><a href="/">Open the live map</a></p>',
      '</article>',
    ].join('\n');
    response.setHeader('Cache-Control', 'no-cache');
    const template = indexTemplate();
    if (!template) {
      response.type('html').send(standalonePage(title, article, head));
      return;
    }
    // The SPA mounts into #root and replaces the article; agents and link previews read it as is.
    const html = template
      .replace(/<title>[\s\S]*?<\/title>/, '')
      .replace(/<meta\s+name="description"[\s\S]*?\/>/, '')
      .replace('</head>', `    ${head}\n  </head>`)
      .replace('<div id="root"></div>', `<div id="root">${article}</div>`);
    response.type('html').send(html);
  });

  return router;
}

function standalonePage(title: string, body: string, head: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    ${head || `<title>${escapeHtml(title)}</title>`}
  </head>
  <body>
    ${body}
  </body>
</html>
`;
}

function openApi(origin: string) {
  const idea = {
    type: 'object',
    properties: {
      id: { type: 'string' },
      title: { type: 'string' },
      summary: { type: 'string' },
      category: { type: 'string' },
      type: { type: 'string', enum: ['app', 'tool', 'automation', 'experiment', 'other'] },
      tags: { type: 'array', items: { type: 'string' } },
      country: { type: ['string', 'null'], description: 'ISO 3166-1 alpha-2' },
      city: { type: ['string', 'null'] },
      latitude: { type: ['number', 'null'] },
      longitude: { type: ['number', 'null'] },
      sourceUrl: { type: 'string' },
      sourceDomain: { type: 'string' },
      publishedAt: { type: 'string', format: 'date-time' },
      trust: { type: 'object' },
      needs: { type: 'array', items: { type: 'string', enum: [...NEED_KINDS] }, description: 'What the maker looks for or offers, declared by them' },
    },
  };
  const filter = (name: string, description: string, schema: object = { type: 'string' }) => ({
    name, in: 'query', required: false, description, schema,
  });
  return {
    openapi: '3.1.0',
    info: {
      title: 'Idea Map public read API',
      version: '1',
      description: 'Free, read-only, no key. Please stay below 240 requests per minute.',
    },
    servers: [{ url: origin }],
    paths: {
      '/api/ideas': {
        get: {
          summary: 'Search published ideas, newest first',
          parameters: [
            filter('q', 'Free text over title, summary, category, tags, city and source domain'),
            filter('type', 'Idea type', { type: 'string', enum: ['app', 'tool', 'automation', 'experiment', 'other'] }),
            filter('category', 'Exact category, case-insensitive'),
            filter('country', 'ISO 3166-1 alpha-2 code, or "none" for unlocated ideas'),
            filter('city', 'City name'),
            filter('tag', 'One tag'),
            filter('need', 'A declared need or offer', { type: 'string', enum: [...NEED_KINDS] }),
            filter('since', 'Published at or after (ISO date)'),
            filter('before', 'Published before (ISO date), for paging'),
            filter('limit', '1-200, default 50', { type: 'integer', minimum: 1, maximum: 200 }),
          ],
          responses: { 200: { description: 'Ideas', content: { 'application/json': { schema: { type: 'object', properties: { ideas: { type: 'array', items: idea } } } } } } },
        },
      },
      '/api/ideas/{id}': {
        get: {
          summary: 'One published idea with similar ideas and the reasons they match',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Idea' }, 404: { description: 'Not found or withdrawn' } },
        },
      },
      '/api/stats': {
        get: {
          summary: 'Totals and distributions over all published ideas',
          responses: { 200: { description: 'Statistics' } },
        },
      },
      '/api/suggestions': {
        post: {
          summary: 'Suggest one public project link without an account; the local AI reads it and publishes only concrete ideas',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { type: 'object', required: ['url'], properties: { url: { type: 'string', format: 'uri' } } } } },
          },
          responses: {
            202: { description: 'Suggestion stored as pending' },
            409: { description: 'Already submitted or suggested' },
            429: { description: `More than ${SUGGESTIONS_PER_NETWORK_PER_DAY} suggestions from this network today` },
          },
        },
      },
      '/api/suggestions/{id}': {
        get: {
          summary: 'Review and processing state of a suggestion',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Suggestion state' }, 404: { description: 'Unknown or expired' } },
        },
      },
    },
  };
}
