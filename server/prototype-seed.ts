import { createHash, createHmac } from 'node:crypto';
import { PROMPT_VERSION, OllamaProvider } from './ai.js';
import type { AiIdea } from './ai-schema.js';
import { loadConfig } from './config.js';
import { IdeaDatabase, type PublicIdea } from './database.js';
import { extractReadableDocument } from './extract.js';
import { BoundedPublicFetcher } from './fetcher.js';
import { normalizePublicUrl } from './url-policy.js';

/**
 * PROTOTYPE ONLY (docs/22): fills a local throwaway database with real public projects, so "Does it already
 * exist?" can be tried on something larger than the live map. It copies the live map's public ideas and reads
 * recent Show HN links through the normal fetch limits and the local AI. Never run it against production:
 * publishing found sources needs the decision, legal review and privacy text named in docs/22.
 */
const USER_AGENT = 'IdeaMapPrototype/0.1';
const SKIP_HOSTS = /(^|\.)(github\.com|gitlab\.com|codeberg\.org|gist\.github\.com|youtube\.com|youtu\.be|x\.com|twitter\.com|reddit\.com|medium\.com|substack\.com|arxiv\.org|news\.ycombinator\.com|docs\.google\.com|npmjs\.com|pypi\.org|huggingface\.co)$/;
const WEEK = 7 * 24 * 60 * 60;

const config = loadConfig();
if (config.nodeEnv === 'production' || !/prototype/.test(config.dbPath)) {
  throw new Error('The prototype seed only writes to a database whose path contains "prototype", never in production.');
}
const target = Number(process.argv[2] ?? 150);
const weeks = Number(process.argv[3] ?? 8);
const database = new IdeaDatabase(config.dbPath, false);
const fetcher = new BoundedPublicFetcher({ ...config, userAgent: USER_AGENT });
const ai = new OllamaProvider(config);
const key = createHmac('sha256', config.secret).update('idea-map-prototype-seed').digest('hex');

async function json<T>(url: string, attempts = 3): Promise<T> {
  try {
    const response = await fetch(url, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    return await response.json() as T;
  } catch (error) {
    if (attempts <= 1) throw error;
    return json(url, attempts - 1);
  }
}

const liveSources = new Set<string>();

/** Everything that is neither on the live map nor pasted in by someone here was found by this script. */
function markFound(): number {
  database.raw.exec('CREATE TABLE IF NOT EXISTS prototype_found (submission_id TEXT PRIMARY KEY)');
  const rows = database.raw.prepare(`
    SELECT s.id, s.canonical_url AS url FROM submissions s
    WHERE s.status = 'published' AND s.client_key != '__seed__'
      AND NOT EXISTS (SELECT 1 FROM anonymous_suggestions a WHERE a.submission_id = s.id)
  `).all() as Array<{ id: string; url: string }>;
  const insert = database.raw.prepare('INSERT OR IGNORE INTO prototype_found VALUES (?)');
  const found = rows.filter((row) => !liveSources.has(row.url));
  for (const row of found) insert.run(row.id);
  return found.length;
}

async function copyLiveMap(): Promise<void> {
  const { ideas } = await json<{ ideas: PublicIdea[] }>('https://ideamap.moinsen.dev/api/ideas?limit=200');
  for (const idea of ideas) liveSources.add(idea.sourceUrl);
  const bySource = new Map<string, PublicIdea[]>();
  for (const idea of ideas) bySource.set(idea.sourceUrl, [...(bySource.get(idea.sourceUrl) ?? []), idea]);
  for (const [source, group] of bySource) {
    if (database.findSubmissionByUrl(source)) continue;
    const submission = database.createSubmission(source, new URL(source).hostname, key);
    database.publish(submission.id, {
      decision: 'publish', reason_code: 'concrete_idea', is_spam: false,
      ideas: group.map((idea): AiIdea => ({
        title: idea.title, summary: idea.summary, category: idea.category, type: idea.type, tags: idea.tags,
        country: idea.country, city: idea.city, location_confidence: idea.locationConfidence ?? 0, confidence: idea.confidence ?? 0.9,
      })),
    }, Date.parse(group[0].publishedAt));
  }
}

/** Honours a plain "Disallow: /" for everyone; anything finer belongs to the production design. */
async function allowed(url: URL): Promise<boolean> {
  try {
    const robots = await fetch(new URL('/robots.txt', url), { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(6000) });
    if (!robots.ok || !(robots.headers.get('content-type') ?? '').includes('text/plain')) return true;
    const everyone = (await robots.text()).split(/^user-agent:/im).filter((block) => block.trim().startsWith('*'));
    return !everyone.some((block) => /^disallow:\s*\/\s*$/im.test(block));
  } catch {
    return true;
  }
}

type Hit = { url?: string; points?: number; created_at_i: number };

async function recentLaunches(): Promise<Array<{ url: string; at: number }>> {
  const now = Math.floor(Date.now() / 1000);
  const hits: Hit[] = [];
  for (let week = 0; week < weeks; week += 1) {
    hits.push(...(await json<{ hits: Hit[] }>(
      `https://hn.algolia.com/api/v1/search_by_date?tags=show_hn&hitsPerPage=300&numericFilters=points>4,created_at_i>${now - (week + 1) * WEEK},created_at_i<=${now - week * WEEK}`,
    )).hits);
  }
  return hits
    .filter((hit): hit is Hit & { url: string } => {
      try { return Boolean(hit.url) && !SKIP_HOSTS.test(new URL(hit.url!).hostname); } catch { return false; }
    })
    .sort((a, b) => (b.points ?? 0) - (a.points ?? 0))
    .map((hit) => ({ url: hit.url, at: hit.created_at_i * 1000 }));
}

await copyLiveMap();
let published = 0;
const outcome = new Map<string, number>();
const count = (name: string) => outcome.set(name, (outcome.get(name) ?? 0) + 1);
for (const launch of target > 0 ? await recentLaunches() : []) {
  if (published >= target) break;
  let label = 'failed';
  try {
    const url = normalizePublicUrl(launch.url);
    if (database.findSubmissionByUrl(url.toString())) { count('known'); continue; }
    if (!await allowed(url)) { count('robots'); continue; }
    const submission = database.createSubmission(url.toString(), url.hostname, key, launch.at);
    database.setSubmissionStatus(submission.id, 'processing');
    try {
      const document = extractReadableDocument(await fetcher.acquire(url));
      const output = await ai.analyze(document);
      if (output.decision === 'publish') {
        // One entry per source: a map of projects, not of a project's features.
        database.publish(submission.id, { ...output, ideas: output.ideas.slice(0, 1) }, launch.at, {
          modelName: config.ollamaModel, promptVersion: PROMPT_VERSION, extractorVersion: 'readability-v1',
          sourceFingerprint: createHash('sha256').update(document.text).digest('hex'),
        });
        published += 1;
        label = 'published';
      } else {
        database.setSubmissionStatus(submission.id, 'rejected', { decision: output.decision, reasonCode: output.reason_code });
        label = output.reason_code;
      }
    } catch (error) {
      label = (error as { code?: string }).code ?? 'failed';
      database.setSubmissionStatus(submission.id, 'unreadable', { errorCode: label });
    }
  } catch { /* an unusable link is simply skipped */ }
  count(label);
  process.stdout.write(`${new Date().toISOString().slice(11, 19)} ${published}/${target} ${label} ${launch.url.slice(0, 80)}\n`);
}
process.stdout.write(`${markFound()} marked as found publicly\n`);
process.stdout.write(`${JSON.stringify(Object.fromEntries(outcome))}\n`);
database.close();
