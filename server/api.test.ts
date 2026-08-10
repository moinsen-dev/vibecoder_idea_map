import type { Server } from 'node:http';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createIdeaMap } from './app.js';
import { loadConfig } from './config.js';
import { AppError } from './errors.js';

type Runtime = ReturnType<typeof createIdeaMap>;
const runtimes: Runtime[] = [];
const servers: Server[] = [];

function fixtureRuntime() {
  const config = loadConfig({
    NODE_ENV: 'test', IDEA_MAP_FIXTURES: '1', IDEA_MAP_SEED: '0',
    CLIENT_HASH_SECRET: 'test-client-hash-secret-at-least-32',
    DATABASE_PATH: ':memory:', HOURLY_LIMIT: '50', DAILY_LIMIT: '100',
  });
  const runtime = createIdeaMap({ config });
  runtimes.push(runtime);
  return runtime;
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
  await Promise.all(runtimes.splice(0).map((runtime) => runtime.close()));
});

async function submitAndFinish(runtime: Runtime, url: string) {
  const accepted = await request(runtime.app).post('/api/submissions').send({ url }).expect(202);
  expect(accepted.body).toMatchObject({ submission: { status: 'queued' } });
  await runtime.processor.idle();
  return request(runtime.app).get(`/api/submissions/${accepted.body.submission.id}`).expect(200);
}

describe('Idea Map HTTP API', () => {
  it('serves a temporary exact-host claim proof as non-cacheable plain text', async () => {
    const token = `idea-map-verification=${'A'.repeat(43)}`;
    const config = loadConfig({
      NODE_ENV: 'test', IDEA_MAP_SEED: '0', DATABASE_PATH: ':memory:',
      CLIENT_HASH_SECRET: 'claim-response-test-secret-at-least-32',
      PUBLIC_ORIGIN: 'https://ideamap.moinsen.dev',
    });
    const runtime = createIdeaMap({
      config,
      claimProofResponseToken: () => token,
      startProcessor: false,
    });
    runtimes.push(runtime);

    await request(runtime.app).get('/.well-known/idea-map-verification.txt')
      .set('Host', 'ideamap.moinsen.dev')
      .expect('Content-Type', /text\/plain/)
      .expect('Cache-Control', 'no-store, max-age=0')
      .expect(200, token);

    await request(runtime.app).get('/.well-known/idea-map-verification.txt')
      .set('Host', 'other.example')
      .set('Accept', 'text/html')
      .expect('Content-Type', /text\/plain/)
      .expect(404)
      .expect(({ text }) => expect(text).not.toContain(token));

    const invalidRuntime = createIdeaMap({
      config,
      claimProofResponseToken: () => 'unvalidated-token',
      startProcessor: false,
    });
    runtimes.push(invalidRuntime);
    await request(invalidRuntime.app).get('/.well-known/idea-map-verification.txt')
      .set('Host', 'ideamap.moinsen.dev')
      .expect(404, 'Not found');
  });

  it('returns a non-cacheable plain-text 404 when no proof is installed', async () => {
    const config = loadConfig({
      NODE_ENV: 'test', IDEA_MAP_SEED: '0', DATABASE_PATH: ':memory:',
      CLIENT_HASH_SECRET: 'claim-response-test-secret-at-least-32',
      PUBLIC_ORIGIN: 'https://ideamap.moinsen.dev',
    });
    const runtime = createIdeaMap({
      config,
      claimProofResponseToken: () => null,
      startProcessor: false,
    });
    runtimes.push(runtime);

    await request(runtime.app).get('/.well-known/idea-map-verification.txt')
      .set('Host', 'ideamap.moinsen.dev')
      .set('Accept', 'text/html')
      .expect('Content-Type', /text\/plain/)
      .expect('Cache-Control', 'no-store, max-age=0')
      .expect(404, 'Not found');
  });

  it('publishes two fixture ideas through acquisition, extraction, validation and persistence', async () => {
    const runtime = fixtureRuntime();
    const result = await submitAndFinish(runtime, 'https://fixture.ideamap.local/family-recipes?utm_source=e2e');
    expect(result.body.submission).toMatchObject({ status: 'published', decision: 'publish' });
    expect(result.body.submission.ideas.map((idea: { title: string }) => idea.title))
      .toEqual(['Leftover Recipe Planner', 'Family Pantry List']);

    const feed = await request(runtime.app).get('/api/ideas').expect(200);
    expect(feed.body.ideas).toHaveLength(2);
    expect(feed.body.ideas.every((idea: { country: string }) => idea.country === 'DE')).toBe(true);
    expect(feed.body.ideas.every((idea: { interpretation: string }) => idea.interpretation === 'ai_generated')).toBe(true);
    const metrics = await request(runtime.app).get('/api/metrics').expect(200);
    expect(metrics.body).toEqual({ totalIdeas: 2, countries: 1, today: 2 });
    await request(runtime.app).get('/api/stats').expect(200, metrics.body);
  });

  it('keeps rejected and spam fixture sources out of the public feed', async () => {
    const runtime = fixtureRuntime();
    const rejected = await submitAndFinish(runtime, 'https://fixture.ideamap.local/no-idea');
    expect(rejected.body.submission).toMatchObject({ status: 'rejected', decision: 'reject', reason: 'no_concrete_idea' });
    const spam = await submitAndFinish(runtime, 'https://fixture.ideamap.local/spam');
    expect(spam.body.submission).toMatchObject({ status: 'rejected', reason: 'spam' });
    expect((await request(runtime.app).get('/api/ideas')).body.ideas).toEqual([]);
  });

  it('returns bounded errors for malformed, missing, and duplicate submissions', async () => {
    const runtime = fixtureRuntime();
    await request(runtime.app).post('/api/submissions').send({ url: 'file:///etc/passwd' })
      .expect(400).expect(({ body }) => expect(body.error.code).toBe('INVALID_URL'));
    await request(runtime.app).post('/api/submissions').send({ nope: true })
      .expect(400).expect(({ body }) => expect(body.error.code).toBe('INVALID_INPUT'));
    await request(runtime.app).get('/api/submissions/missing')
      .expect(404).expect(({ body }) => expect(body.error.code).toBe('NOT_FOUND'));
    await submitAndFinish(runtime, 'https://fixture.ideamap.local/no-idea');
    await request(runtime.app).post('/api/submissions').send({ url: 'https://fixture.ideamap.local/no-idea' })
      .expect(409).expect(({ body }) => expect(body.error.code).toBe('DUPLICATE_SUBMISSION'));
  });

  it('never persists or returns the raw client address', async () => {
    const runtime = fixtureRuntime();
    await request(runtime.app).post('/api/submissions')
      .set('X-Forwarded-For', '198.51.100.42')
      .send({ url: 'https://fixture.ideamap.local/no-idea' }).expect(202);
    await runtime.processor.idle();
    const rows = JSON.stringify({
      submissions: runtime.database.raw.prepare('SELECT * FROM submissions').all(),
      limits: runtime.database.raw.prepare('SELECT * FROM client_limits').all(),
    });
    expect(rows).not.toContain('198.51.100.42');
    const api = JSON.stringify((await request(runtime.app).get('/api/ideas')).body);
    expect(api).not.toContain('198.51.100.42');
  });

  it('replays missed publication events from Last-Event-ID', async () => {
    const runtime = fixtureRuntime();
    await submitAndFinish(runtime, 'https://fixture.ideamap.local/family-recipes');
    const server = runtime.app.listen(0, '127.0.0.1');
    servers.push(server);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No TCP address');
    const controller = new AbortController();
    const response = await fetch(`http://127.0.0.1:${address.port}/api/events`, {
      headers: { 'Last-Event-ID': '0' }, signal: controller.signal,
    });
    expect(response.status).toBe(200);
    const reader = response.body!.getReader();
    const chunk = new TextDecoder().decode((await reader.read()).value);
    controller.abort();
    expect(chunk).toContain('event: ideas.published');
    expect(chunk).toContain('Leftover Recipe Planner');
  });

  it('reports database and local model readiness separately', async () => {
    const runtime = fixtureRuntime();
    const result = await request(runtime.app).get('/api/health').expect(200);
    expect(result.body).toEqual({
      status: 'ok', database: { ready: true },
      model: { ready: true, provider: 'fixture', model: 'deterministic-v1' },
    });
  });

  it('reports a missing local model as degraded and unhealthy', async () => {
    const config = loadConfig({
      NODE_ENV: 'test', IDEA_MAP_SEED: '0', DATABASE_PATH: ':memory:',
      CLIENT_HASH_SECRET: 'test-client-hash-secret-at-least-32',
    });
    const runtime = createIdeaMap({
      config,
      ai: {
        health: async () => ({ ready: false, provider: 'ollama', model: 'qwen2.5:3b' }),
        analyze: async () => { throw new Error('not called'); },
      },
    });
    runtimes.push(runtime);

    const result = await request(runtime.app).get('/api/health').expect(503);
    expect(result.body).toEqual({
      status: 'degraded', database: { ready: true },
      model: { ready: false, provider: 'ollama', model: 'qwen2.5:3b' },
    });
  });

  it('gates submissions through the injected human verifier', async () => {
    const config = loadConfig({
      NODE_ENV: 'test', IDEA_MAP_FIXTURES: '1', IDEA_MAP_SEED: '0',
      CLIENT_HASH_SECRET: 'test-client-hash-secret-at-least-32', DATABASE_PATH: ':memory:',
    });
    const verify = vi.fn(async (token: string | undefined) => {
      if (token !== 'human-token') throw new AppError('HUMAN_CHECK_FAILED', 'failed', 403);
    });
    const runtime = createIdeaMap({
      config,
      humanVerifier: { required: true, verify },
    });
    runtimes.push(runtime);
    await request(runtime.app).post('/api/submissions')
      .send({ url: 'https://fixture.ideamap.local/no-idea' }).expect(403);
    await request(runtime.app).post('/api/submissions')
      .send({ url: 'https://fixture.ideamap.local/no-idea', turnstileToken: 'human-token' }).expect(202);
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it('maps a verified Access identity to durable creator and tester records', async () => {
    const config = loadConfig({
      NODE_ENV: 'test', IDEA_MAP_FIXTURES: '1', IDEA_MAP_SEED: '0',
      CLIENT_HASH_SECRET: 'test-client-hash-secret-at-least-32', DATABASE_PATH: ':memory:',
      HOURLY_LIMIT: '50', DAILY_LIMIT: '100',
    });
    const runtime = createIdeaMap({
      config,
      authenticator: {
        enabled: true,
        authenticate: async () => ({
          provider: 'cloudflare-access', issuer: 'https://moinsen.cloudflareaccess.com',
          subject: 'stable-external-subject', email: 'creator@example.org',
        }),
      },
    });
    runtimes.push(runtime);
    const published = await submitAndFinish(runtime, 'https://fixture.ideamap.local/family-recipes');
    const ideaId = published.body.submission.ideas[0].id as string;
    const me = await request(runtime.app).get('/api/account/me').expect(200);
    const claim = await request(runtime.app).post(`/api/account/ideas/${ideaId}/claims`)
      .send({ role: 'creator' }).expect(202);
    const connection = await request(runtime.app).post(`/api/account/ideas/${ideaId}/connections`)
      .send({ intent: 'test' }).expect(202);
    expect(claim.body.claim).toMatchObject({ ideaId, actorId: me.body.actor.id, status: 'pending' });
    expect(connection.body.connection).toMatchObject({ ideaId, actorId: me.body.actor.id, consentStatus: 'granted' });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM actors').get()).toEqual({ count: 1 });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM auth_identities').get()).toEqual({ count: 1 });
    await request(runtime.app).delete('/api/account/me').expect(204);
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM actors').get()).toEqual({ count: 0 });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM auth_identities').get()).toEqual({ count: 0 });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM idea_claims').get()).toEqual({ count: 0 });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM connection_intents').get()).toEqual({ count: 0 });
  });

  it('accepts bounded idea reports without exposing reporter data', async () => {
    const runtime = fixtureRuntime();
    const published = await submitAndFinish(runtime, 'https://fixture.ideamap.local/family-recipes');
    const ideaId = published.body.submission.ideas[0].id as string;

    const result = await request(runtime.app).post(`/api/ideas/${ideaId}/reports`).send({
      kind: 'incorrect', details: 'The summary needs a correction.', email: 'reader@example.org',
    }).expect(202);
    expect(result.body.report).toMatchObject({ ideaId, kind: 'incorrect', status: 'pending' });
    expect(JSON.stringify(result.body)).not.toContain('reader@example.org');
    expect(runtime.database.raw.prepare('SELECT kind, details, reporter_email FROM idea_reports').get())
      .toEqual({ kind: 'incorrect', details: 'The summary needs a correction.', reporter_email: 'reader@example.org' });

    await request(runtime.app).post(`/api/ideas/${ideaId}/reports`).send({ kind: 'other' })
      .expect(409).expect(({ body }) => expect(body.error.code).toBe('DUPLICATE_REPORT'));
    await request(runtime.app).post('/api/ideas/missing/reports').send({ kind: 'incorrect' })
      .expect(404);
    await request(runtime.app).post(`/api/ideas/${ideaId}/reports`).send({ kind: 'not-a-kind' })
      .expect(400);
  });

  it('validates and stores structured unlawful-content notices', async () => {
    const runtime = fixtureRuntime();
    const published = await submitAndFinish(runtime, 'https://fixture.ideamap.local/family-recipes');
    const [firstIdea, secondIdea] = published.body.submission.ideas as Array<{ id: string }>;

    await request(runtime.app).post(`/api/ideas/${firstIdea.id}/reports`).send({
      kind: 'illegal', details: 'The linked page appears to impersonate another service.',
    }).expect(400);

    const result = await request(runtime.app).post(`/api/ideas/${firstIdea.id}/reports`).send({
      kind: 'illegal',
      details: 'The linked page appears to impersonate another service.',
      name: 'Alex Example',
      email: 'alex@example.org',
      goodFaith: true,
      sensitiveOffence: false,
    }).expect(202);
    expect(result.body.report).toMatchObject({ ideaId: firstIdea.id, kind: 'illegal', status: 'pending' });
    expect(JSON.stringify(result.body)).not.toContain('Alex Example');
    expect(JSON.stringify(result.body)).not.toContain('alex@example.org');

    const stored = runtime.database.raw.prepare(
      'SELECT details, reporter_email FROM idea_reports WHERE idea_id = ?',
    ).get(firstIdea.id) as { details: string; reporter_email: string };
    expect(JSON.parse(stored.details)).toEqual({
      format: 'dsa-notice-v1',
      reporterName: 'Alex Example',
      goodFaith: true,
      sensitiveOffence: false,
      notice: 'The linked page appears to impersonate another service.',
    });
    expect(stored.reporter_email).toBe('alex@example.org');

    await request(runtime.app).post(`/api/ideas/${secondIdea.id}/reports`).send({
      kind: 'illegal',
      details: 'Suspected child sexual abuse material at the linked location.',
      goodFaith: true,
      sensitiveOffence: true,
    }).expect(202);
    const sensitive = runtime.database.raw.prepare(
      'SELECT details, reporter_email FROM idea_reports WHERE idea_id = ?',
    ).get(secondIdea.id) as { details: string; reporter_email: string | null };
    expect(JSON.parse(sensitive.details)).toMatchObject({
      format: 'dsa-notice-v1', reporterName: null, goodFaith: true, sensitiveOffence: true,
    });
    expect(sensitive.reporter_email).toBeNull();
  });
});
