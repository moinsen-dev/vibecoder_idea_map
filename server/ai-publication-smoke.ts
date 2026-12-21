import assert from 'node:assert/strict';
import { latestSchemaVersion } from './migrations.js';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OllamaProvider, PROMPT_VERSION } from './ai.js';
import { createIdeaMap } from './app.js';
import { loadConfig } from './config.js';
import type { SourceAcquirer } from './fetcher.js';

const origin = 'http://127.0.0.1:45173';
const sourceUrl = 'https://publication-smoke.ideamap.test/quiet-route';
const actorHeader = { 'X-Idea-Map-Fixture-Actor': 'local-ai-publication-smoke' };
const sourceBody = `<!doctype html><html><head><title>Quiet Route field test</title></head><body><article>
  <h1>A calmer route planner</h1>
  <p>Our team in Germany built and tested a route planner that favors quiet streets and low-sensory paths.</p>
  <p>People choose a destination and receive a calmer walking route for their daily commute.</p>
</article></body></html>`;

const acquirer: SourceAcquirer = {
  async acquire(url) {
    assert.equal(url.toString(), sourceUrl);
    return { finalUrl: sourceUrl, contentType: 'text/html', body: sourceBody };
  },
};

const temporaryDirectory = mkdtempSync(join(tmpdir(), 'idea-map-ai-publication-'));
const databasePath = join(temporaryDirectory, 'publication.sqlite');
const ollamaUrl = process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434';
const ollamaModel = process.env.OLLAMA_MODEL ?? 'gemma4-e2b-ax41';
const aiTimeoutMs = process.env.AI_TIMEOUT_MS ?? '90000';
const config = loadConfig({
  NODE_ENV: 'test',
  IDEA_MAP_FIXTURES: '1',
  IDEA_MAP_SEED: '0',
  AUTH_MODE: 'fixture',
  PUBLIC_ORIGIN: origin,
  CLIENT_HASH_SECRET: 'local-ai-publication-smoke-secret',
  DATABASE_PATH: databasePath,
  OLLAMA_URL: ollamaUrl,
  OLLAMA_MODEL: ollamaModel,
  AI_TIMEOUT_MS: aiTimeoutMs,
  HOURLY_LIMIT: '10',
  DAILY_LIMIT: '10',
  GLOBAL_DAILY_INFERENCE_LIMIT: '10',
});
const runtime = createIdeaMap({
  config,
  acquirer,
  ai: new OllamaProvider(config),
});
const server = runtime.app.listen(0, '127.0.0.1');
await new Promise<void>((resolve, reject) => {
  server.once('listening', resolve);
  server.once('error', reject);
});
const address = server.address() as AddressInfo;
const baseUrl = `http://127.0.0.1:${address.port}`;

async function jsonRequest(
  path: string,
  expectedStatus: number,
  init: RequestInit = {},
): Promise<Record<string, any>> {
  const response = await fetch(`${baseUrl}${path}`, init);
  const body = await response.json() as Record<string, any>;
  assert.equal(response.status, expectedStatus, JSON.stringify(body));
  return body;
}

try {
  const health = await jsonRequest('/api/health', 200);
  assert.deepEqual(health.model, {
    ready: true,
    provider: 'ollama',
    model: ollamaModel,
  });

  const pending = await jsonRequest('/api/account/session', 200, { headers: actorHeader });
  const mutationHeaders = {
    ...actorHeader,
    Origin: origin,
    'Sec-Fetch-Site': 'same-origin',
    'X-Idea-Map-CSRF': String(pending.session.csrfToken),
    'Content-Type': 'application/json',
  };
  const activated = await jsonRequest('/api/account/activation', 200, {
    method: 'POST',
    headers: mutationHeaders,
    body: JSON.stringify({
      termsAccepted: true,
      privacyAcknowledged: true,
      adultDeclared: true,
      versions: pending.session.policyVersions,
    }),
  });
  assert.equal(activated.session.canPublish, true);

  const accepted = await jsonRequest('/api/account/submissions', 202, {
    method: 'POST',
    headers: mutationHeaders,
    body: JSON.stringify({ url: sourceUrl }),
  });
  assert.equal(accepted.submission.status, 'queued');
  await runtime.processor.idle();

  const completed = await jsonRequest(
    `/api/account/submissions/${accepted.submission.id}`,
    200,
    { headers: actorHeader },
  );
  assert.equal(completed.submission.status, 'published');
  assert.equal(completed.submission.decision, 'publish');
  assert.ok(completed.submission.ideas.length >= 1);

  const publicFeed = await jsonRequest('/api/ideas', 200);
  assert.ok(publicFeed.ideas.length >= 1);
  assert.ok(publicFeed.ideas.every((idea: { trust: Record<string, string> }) => (
    idea.trust.submission === 'verified_member_submitter'
      && idea.trust.interpretation === 'ai_generated'
      && idea.trust.claim === 'unclaimed'
  )));
  assert.equal(JSON.stringify(publicFeed).includes('@example.test'), false);
  assert.equal(JSON.stringify(publicFeed).includes(actorHeader['X-Idea-Map-Fixture-Actor']), false);

  const schemaVersion = runtime.database.raw.pragma('user_version', { simple: true }) as number;
  const integrity = runtime.database.raw.pragma('integrity_check') as Array<{ integrity_check: string }>;
  const counts = runtime.database.raw.prepare(`
    SELECT
      (SELECT COUNT(*) FROM ideas) AS ideas,
      (SELECT COUNT(*) FROM idea_revisions) AS revisions,
      (SELECT COUNT(*) FROM ideas WHERE record_kind = 'demo') AS demo_ideas
  `).get() as { ideas: number; revisions: number; demo_ideas: number };
  const provenance = runtime.database.raw.prepare(`
    SELECT model_name, prompt_version, extractor_version, source_fingerprint
    FROM ideas ORDER BY published_at, id LIMIT 1
  `).get() as {
    model_name: string;
    prompt_version: string;
    extractor_version: string;
    source_fingerprint: string;
  };

  assert.equal(schemaVersion, latestSchemaVersion);
  assert.deepEqual(integrity, [{ integrity_check: 'ok' }]);
  assert.ok(counts.ideas >= 1);
  assert.equal(counts.revisions, counts.ideas);
  assert.equal(counts.demo_ideas, 0);
  assert.equal(provenance.model_name, ollamaModel);
  assert.equal(provenance.prompt_version, PROMPT_VERSION);
  assert.equal(provenance.extractor_version, 'readability-v1');
  assert.match(provenance.source_fingerprint, /^[a-f0-9]{64}$/);

  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  await runtime.close();
  const rawSourceBodyPersisted = readFileSync(databasePath)
    .includes(Buffer.from(sourceBody));
  assert.equal(rawSourceBodyPersisted, false);

  process.stdout.write(`${JSON.stringify({
    model: ollamaModel,
    modelReady: true,
    submission: { status: 'published', ideaCount: counts.ideas },
    database: {
      schemaVersion,
      integrity: 'ok',
      ideas: counts.ideas,
      revisions: counts.revisions,
      demoIdeas: counts.demo_ideas,
    },
    provenance: {
      modelName: provenance.model_name,
      promptVersion: provenance.prompt_version,
      extractorVersion: provenance.extractor_version,
      sourceFingerprintRecorded: true,
    },
    privacy: {
      rawSourceBodyPersisted,
      privateIdentityInPublicPayload: false,
    },
  }, null, 2)}\n`);
} finally {
  if (server.listening) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (runtime.database.raw.open) await runtime.close();
  rmSync(temporaryDirectory, { recursive: true, force: true });
}
