import type { Server } from 'node:http';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createIdeaMap } from './app.js';
import { loadConfig } from './config.js';
import { IdeaDatabase } from './database.js';
import { AppError } from './errors.js';

type Runtime = ReturnType<typeof createIdeaMap>;
type Session = {
  actor: { id: string; email: string };
  account: { status: string };
  policies: { terms: boolean; privacy: boolean; adult: boolean };
  policyVersions: { terms: string; privacy: string; adult: string };
  canPublish: boolean;
  csrfToken: string;
};

const ORIGIN = 'http://127.0.0.1:45173';
const DEFAULT_ACTOR = 'browser-member';
const runtimes: Runtime[] = [];
const servers: Server[] = [];

function fixtureRuntime(overrides: NodeJS.ProcessEnv = {}) {
  const config = loadConfig({
    NODE_ENV: 'test', IDEA_MAP_FIXTURES: '1', IDEA_MAP_SEED: '0', AUTH_MODE: 'fixture',
    PUBLIC_ORIGIN: ORIGIN,
    CLIENT_HASH_SECRET: 'test-client-hash-secret-at-least-32',
    DATABASE_PATH: ':memory:', HOURLY_LIMIT: '50', DAILY_LIMIT: '100',
    ...overrides,
  });
  const runtime = createIdeaMap({ config });
  runtimes.push(runtime);
  return runtime;
}

function identityHeaders(actor = DEFAULT_ACTOR) {
  return { 'X-Idea-Map-Fixture-Actor': actor };
}

function mutationHeaders(session: Session, actor = DEFAULT_ACTOR) {
  return {
    ...identityHeaders(actor),
    Origin: ORIGIN,
    'Sec-Fetch-Site': 'same-origin',
    'X-Idea-Map-CSRF': session.csrfToken,
  };
}

async function getSession(runtime: Runtime, actor = DEFAULT_ACTOR): Promise<Session> {
  const result = await request(runtime.app).get('/api/account/session').set(identityHeaders(actor)).expect(200);
  return result.body.session as Session;
}

async function activate(runtime: Runtime, actor = DEFAULT_ACTOR): Promise<Session> {
  const pending = await getSession(runtime, actor);
  const result = await request(runtime.app).post('/api/account/activation')
    .set(mutationHeaders(pending, actor))
    .send({
      termsAccepted: true,
      privacyAcknowledged: true,
      adultDeclared: true,
      versions: pending.policyVersions,
    }).expect(200);
  return result.body.session as Session;
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
  await Promise.all(runtimes.splice(0).map((runtime) => runtime.close()));
});

async function submitAndFinish(runtime: Runtime, url: string, actor = DEFAULT_ACTOR) {
  const session = await activate(runtime, actor);
  const accepted = await request(runtime.app).post('/api/account/submissions')
    .set(mutationHeaders(session, actor)).send({ url }).expect(202);
  expect(accepted.body).toMatchObject({ submission: { status: 'queued' } });
  await runtime.processor.idle();
  return request(runtime.app).get(`/api/account/submissions/${accepted.body.submission.id}`)
    .set(identityHeaders(actor)).expect(200);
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

  it('publishes attributed fixture ideas and exposes only bounded public trust labels', async () => {
    const runtime = fixtureRuntime();
    const result = await submitAndFinish(runtime, 'https://fixture.ideamap.local/family-recipes?utm_source=e2e');
    expect(result.body.submission).toMatchObject({ status: 'published', decision: 'publish' });
    expect(result.body.submission.ideas.map((idea: { title: string }) => idea.title))
      .toEqual(['Leftover Recipe Planner', 'Family Pantry List']);

    const feed = await request(runtime.app).get('/api/ideas').expect(200);
    expect(feed.body.ideas).toHaveLength(2);
    expect(feed.body.ideas.every((idea: { country: string }) => idea.country === 'DE')).toBe(true);
    expect(feed.body.ideas.every((idea: { trust: Record<string, string> }) => (
      idea.trust.submission === 'verified_member_submitter'
      && idea.trust.interpretation === 'ai_generated'
      && idea.trust.claim === 'unclaimed'
    ))).toBe(true);
    expect(JSON.stringify(feed.body)).not.toContain('@example.test');
    const metrics = await request(runtime.app).get('/api/metrics').expect(200);
    expect(metrics.body).toMatchObject({ totalIdeas: 2, countries: 1, today: 2 });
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

  it('fails anonymous submission closed before limits or queue writes', async () => {
    const runtime = fixtureRuntime();

    await request(runtime.app).post('/api/submissions')
      .send({ url: 'https://fixture.ideamap.local/no-idea' })
      .expect(401).expect(({ body }) => expect(body.error.code).toBe('AUTH_REQUIRED'));
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM submissions').get()).toEqual({ count: 0 });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM client_limits').get()).toEqual({ count: 0 });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM member_limits').get()).toEqual({ count: 0 });
  });

  it('lets the local AI read an account-free suggestion at once and publishes only what it accepts', async () => {
    const runtime = fixtureRuntime();
    const created = await request(runtime.app).post('/api/suggestions')
      .send({ url: 'https://fixture.ideamap.local/family-recipes?utm_source=e2e' })
      .expect(202);
    const id = created.body.suggestion.id as string;
    expect(created.body.suggestion.status).toBe('approved');
    const stored = runtime.database.raw.prepare('SELECT * FROM anonymous_suggestions').all() as Array<Record<string, unknown>>;
    expect(stored).toHaveLength(1);
    expect(JSON.stringify(stored)).not.toContain('127.0.0.1');
    expect(stored[0]!.client_key).toMatch(/^[a-f0-9]{64}$/);

    await request(runtime.app).post('/api/suggestions')
      .send({ url: 'https://fixture.ideamap.local/family-recipes' })
      .expect(409).expect(({ body }) => expect(body.error.code).toBe('DUPLICATE_SUBMISSION'));

    await runtime.processor.idle();
    const status = await request(runtime.app).get(`/api/suggestions/${id}`).expect(200);
    expect(status.body.suggestion).toMatchObject({ status: 'approved', processing: 'published' });
    expect(status.body.suggestion.ideas.map((idea: { title: string }) => idea.title))
      .toEqual(['Leftover Recipe Planner', 'Family Pantry List']);
    const feed = await request(runtime.app).get('/api/ideas').expect(200);
    expect(feed.body.ideas.every((idea: { trust: { submission: string } }) => (
      idea.trust.submission === 'reviewed_anonymous_suggestion'
    ))).toBe(true);
    expect(runtime.database.reviewAnonymousSuggestion(id, 'reject')).toEqual({ outcome: 'not_pending' });

    // The same AI gate rejects a suggestion without a concrete idea: nothing is published.
    const rejected = await request(runtime.app).post('/api/suggestions')
      .send({ url: 'https://fixture.ideamap.local/no-idea' }).expect(202);
    await runtime.processor.idle();
    const outcome = await request(runtime.app).get(`/api/suggestions/${rejected.body.suggestion.id}`).expect(200);
    expect(outcome.body.suggestion.ideas).toEqual([]);
    expect(outcome.body.suggestion.processing).not.toBe('published');
  });

  it('limits account-free suggestions per network', async () => {
    const runtime = fixtureRuntime();
    for (const path of ['a', 'b', 'c']) {
      await request(runtime.app).post('/api/suggestions').send({ url: `https://fixture.ideamap.local/no-idea?s=${path}` }).expect(202);
    }
    await request(runtime.app).post('/api/suggestions').send({ url: 'https://fixture.ideamap.local/no-idea?s=d' })
      .expect(429).expect(({ body }) => expect(body.error.code).toBe('RATE_LIMITED'));
    await request(runtime.app).post('/api/suggestions').send({ url: 'not a url' }).expect(400);
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM submissions').get()).toEqual({ count: 3 });
    await request(runtime.app).get('/api/suggestions/unknown').expect(404);
  });

  it('requires exact activation policies and same-origin CSRF before account mutations', async () => {
    const runtime = fixtureRuntime();
    const pending = await getSession(runtime, 'policy-member');
    expect(pending).toMatchObject({ account: { status: 'pending' }, canPublish: false });

    await request(runtime.app).post('/api/account/submissions')
      .set(mutationHeaders(pending, 'policy-member'))
      .send({ url: 'https://fixture.ideamap.local/no-idea' })
      .expect(403).expect(({ body }) => expect(body.error.code).toBe('ACCOUNT_ACTIVATION_REQUIRED'));
    await request(runtime.app).post('/api/account/activation')
      .set({ ...mutationHeaders(pending, 'policy-member'), Origin: 'https://evil.example' })
      .send({ termsAccepted: true, privacyAcknowledged: true, adultDeclared: true, versions: pending.policyVersions })
      .expect(403).expect(({ body }) => expect(body.error.code).toBe('ORIGIN_INVALID'));
    await request(runtime.app).post('/api/account/activation')
      .set(mutationHeaders(pending, 'policy-member'))
      .send({
        termsAccepted: true, privacyAcknowledged: true, adultDeclared: true,
        versions: { ...pending.policyVersions, terms: 'stale-terms' },
      }).expect(409).expect(({ body }) => expect(body.error.code).toBe('POLICY_VERSION_MISMATCH'));

    const active = await activate(runtime, 'policy-member');
    expect(active).toMatchObject({
      account: { status: 'active' },
      policies: { terms: true, privacy: true, adult: true },
      canPublish: true,
    });
  });

  it('shows a bounded account restriction and keeps its appeal private', async () => {
    const runtime = fixtureRuntime();
    const session = await activate(runtime, 'suspended-member');
    expect(runtime.database.suspendMember(
      session.actor.id, 'risk_review', Date.now() + 24 * 60 * 60 * 1000,
    )).toBe(true);

    const suspended = await getSession(runtime, 'suspended-member');
    expect(suspended).toMatchObject({
      account: { status: 'suspended', suspensionReasonCode: 'risk_review' },
      canPublish: false,
    });
    const created = await request(runtime.app).post('/api/account/appeals')
      .set(mutationHeaders(suspended, 'suspended-member'))
      .send({ reason: 'decision_incorrect' }).expect(202);
    expect(created.body.appeal).toMatchObject({
      targetKind: 'account',
      targetId: session.actor.id,
      appellantActorId: session.actor.id,
      reasonCode: 'decision_incorrect',
      status: 'pending',
    });
    const duplicate = await request(runtime.app).post('/api/account/appeals')
      .set(mutationHeaders(suspended, 'suspended-member'))
      .send({ reason: 'new_evidence' }).expect(202);
    expect(duplicate.body.appeal.id).toBe(created.body.appeal.id);
    const privateAppeals = await request(runtime.app).get('/api/account/appeals')
      .set(identityHeaders('suspended-member')).expect(200);
    expect(privateAppeals.body.appeals).toHaveLength(1);
    const publicIdeas = await request(runtime.app).get('/api/ideas').expect(200);
    expect(JSON.stringify(publicIdeas.body)).not.toContain(created.body.appeal.id);
  });

  it('returns from Access sign-in only to a validated same-origin relative path', async () => {
    const runtime = fixtureRuntime();
    await request(runtime.app).get('/api/account/session?returnTo=/explore?from=account')
      .set(identityHeaders('redirect-member')).set('Accept', 'text/html')
      .expect(303).expect('Location', '/explore?from=account');
    await request(runtime.app).get('/api/account/session?returnTo=https://evil.example/steal')
      .set(identityHeaders('redirect-member')).set('Accept', 'text/html')
      .expect(303).expect('Location', '/');
    await request(runtime.app).get('/api/account/session?returnTo=//evil.example/steal')
      .set(identityHeaders('redirect-member')).set('Accept', 'text/html')
      .expect(303).expect('Location', '/');
  });

  it('keeps attributed job status private to its owning account', async () => {
    const runtime = fixtureRuntime();
    const owner = await activate(runtime, 'job-owner');
    const accepted = await request(runtime.app).post('/api/account/submissions')
      .set(mutationHeaders(owner, 'job-owner'))
      .send({ url: 'https://fixture.ideamap.local/no-idea' }).expect(202);
    await activate(runtime, 'different-member');
    await request(runtime.app).get(`/api/account/submissions/${accepted.body.submission.id}`)
      .set(identityHeaders('different-member')).expect(404);
    await request(runtime.app).get(`/api/submissions/${accepted.body.submission.id}`).expect(404);
  });

  it('blocks a suspended member before queue side effects', async () => {
    const config = loadConfig({
      NODE_ENV: 'test', IDEA_MAP_FIXTURES: '1', IDEA_MAP_SEED: '0', AUTH_MODE: 'fixture',
      PUBLIC_ORIGIN: ORIGIN, CLIENT_HASH_SECRET: 'test-client-hash-secret-at-least-32', DATABASE_PATH: ':memory:',
    });
    const runtime = createIdeaMap({ config });
    runtimes.push(runtime);
    const session = await activate(runtime, 'suspended-member');
    expect(runtime.database.suspendMember(session.actor.id, 'risk_review', Date.now() + 86_400_000)).toBe(true);

    await request(runtime.app).post('/api/account/submissions')
      .set(mutationHeaders(session, 'suspended-member'))
      .send({ url: 'https://fixture.ideamap.local/no-idea' })
      .expect(403).expect(({ body }) => expect(body.error.code).toBe('ACCOUNT_SUSPENDED'));
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM submissions').get()).toEqual({ count: 0 });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM member_limits').get()).toEqual({ count: 0 });
  });

  it('returns bounded errors for malformed, missing, and duplicate submissions', async () => {
    const runtime = fixtureRuntime();
    const session = await activate(runtime);
    await request(runtime.app).post('/api/account/submissions').set(mutationHeaders(session))
      .send({ url: 'file:///etc/passwd' })
      .expect(400).expect(({ body }) => expect(body.error.code).toBe('INVALID_URL'));
    await request(runtime.app).post('/api/account/submissions').set(mutationHeaders(session))
      .send({ nope: true })
      .expect(400).expect(({ body }) => expect(body.error.code).toBe('INVALID_INPUT'));
    await request(runtime.app).get('/api/account/submissions/missing').set(identityHeaders())
      .expect(404).expect(({ body }) => expect(body.error.code).toBe('NOT_FOUND'));
    await submitAndFinish(runtime, 'https://fixture.ideamap.local/no-idea');
    await request(runtime.app).post('/api/account/submissions').set(mutationHeaders(session))
      .send({ url: 'https://fixture.ideamap.local/no-idea' })
      .expect(409).expect(({ body }) => expect(body.error.code).toBe('DUPLICATE_SUBMISSION'));
    expect((runtime.database.raw.prepare('SELECT abuse_score FROM client_limits').get() as { abuse_score: number }).abuse_score)
      .toBeGreaterThan(0);
  });

  it('lets a member queue a source again after a technical failure but not after a judged one', async () => {
    const runtime = fixtureRuntime();
    const session = await activate(runtime, 'retry-member');
    const first = await request(runtime.app).post('/api/account/submissions').set(mutationHeaders(session, 'retry-member'))
      .send({ url: 'https://fixture.ideamap.local/no-idea' }).expect(202);
    await runtime.processor.idle();
    const id = first.body.submission.id as string;

    // A model timeout judged nothing about the source: the same row is requeued.
    runtime.database.raw.prepare("UPDATE submissions SET status = 'ai_unavailable', reason_code = NULL, error_code = 'ai_timeout' WHERE id = ?").run(id);
    const retry = await request(runtime.app).post('/api/account/submissions').set(mutationHeaders(session, 'retry-member'))
      .send({ url: 'https://fixture.ideamap.local/no-idea' }).expect(202);
    expect(retry.body.submission).toMatchObject({ id, status: 'queued' });
    await runtime.processor.idle();
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM submissions').get()).toEqual({ count: 1 });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM submission_actors WHERE submission_id = ?').get(id))
      .toEqual({ count: 1 });

    // A real decision (here: the fixture rejected it) still blocks a repeat.
    await request(runtime.app).post('/api/account/submissions').set(mutationHeaders(session, 'retry-member'))
      .send({ url: 'https://fixture.ideamap.local/no-idea' })
      .expect(409).expect(({ body }) => expect(body.error.code).toBe('DUPLICATE_SUBMISSION'));
  });

  it('enforces member and network limits as independent conjunctive gates', async () => {
    const runtime = fixtureRuntime({ HOURLY_LIMIT: '1', DAILY_LIMIT: '10' });
    const session = await activate(runtime, 'limited-member');
    await request(runtime.app).post('/api/account/submissions').set(mutationHeaders(session, 'limited-member'))
      .send({ url: 'https://fixture.ideamap.local/no-idea' }).expect(202);
    await request(runtime.app).post('/api/account/submissions').set(mutationHeaders(session, 'limited-member'))
      .send({ url: 'https://fixture.ideamap.local/spam' })
      .expect(429).expect(({ body }) => expect(body.error.code).toBe('RATE_LIMITED'));
    expect(runtime.database.raw.prepare('SELECT hour_count FROM member_limits').get()).toEqual({ hour_count: 1 });
  });

  it('enforces the new-member limit even when the client network still has capacity', async () => {
    const runtime = fixtureRuntime({ HOURLY_LIMIT: '100', DAILY_LIMIT: '100' });
    const session = await activate(runtime, 'member-cap');
    for (const suffix of ['one', 'two', 'three']) {
      await request(runtime.app).post('/api/account/submissions').set(mutationHeaders(session, 'member-cap'))
        .send({ url: `https://fixture.ideamap.local/no-idea?member=${suffix}` }).expect(202);
    }
    await request(runtime.app).post('/api/account/submissions').set(mutationHeaders(session, 'member-cap'))
      .send({ url: 'https://fixture.ideamap.local/no-idea?member=four' })
      .expect(429).expect(({ body }) => expect(body.error.code).toBe('MEMBER_RATE_LIMITED'));
    expect(runtime.database.raw.prepare('SELECT hour_count FROM member_limits').get()).toEqual({ hour_count: 3 });
    expect(runtime.database.raw.prepare('SELECT hour_count FROM client_limits').get()).toEqual({ hour_count: 3 });
  });

  it('lets verified members of an operator domain skip member and network limits only', async () => {
    const runtime = fixtureRuntime({ HOURLY_LIMIT: '1', DAILY_LIMIT: '1', UNLIMITED_SUBMITTER_DOMAINS: ' @Example.Test ' });
    const session = await activate(runtime, 'operator-member');
    for (const suffix of ['one', 'two', 'three', 'four', 'five']) {
      await request(runtime.app).post('/api/account/submissions').set(mutationHeaders(session, 'operator-member'))
        .send({ url: `https://fixture.ideamap.local/no-idea?operator=${suffix}` }).expect(202);
    }
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM member_limits').get()).toEqual({ count: 0 });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM client_limits').get()).toEqual({ count: 0 });
    await request(runtime.app).post('/api/account/submissions').set(mutationHeaders(session, 'operator-member'))
      .send({ url: 'https://fixture.ideamap.local/no-idea?operator=one' })
      .expect(409).expect(({ body }) => expect(body.error.code).toBe('DUPLICATE_SUBMISSION'));

    const other = fixtureRuntime({ HOURLY_LIMIT: '1', DAILY_LIMIT: '1', UNLIMITED_SUBMITTER_DOMAINS: 'moinsen.dev' });
    const regular = await activate(other, 'regular-member');
    await request(other.app).post('/api/account/submissions').set(mutationHeaders(regular, 'regular-member'))
      .send({ url: 'https://fixture.ideamap.local/no-idea?regular=one' }).expect(202);
    await request(other.app).post('/api/account/submissions').set(mutationHeaders(regular, 'regular-member'))
      .send({ url: 'https://fixture.ideamap.local/no-idea?regular=two' }).expect(429);
    expect(other.members.isUnlimitedSubmitter('member@moinsen.dev')).toBe(true);
    expect(other.members.isUnlimitedSubmitter('uli@evil-moinsen.dev')).toBe(false);
    expect(other.members.isUnlimitedSubmitter('moinsen.dev@example.org')).toBe(false);
    expect(other.members.isUnlimitedSubmitter('moinsen.dev')).toBe(false);
  });

  it('never persists or returns the raw client address', async () => {
    const runtime = fixtureRuntime({ IDEA_MAP_TRUST_PROXY: '1' });
    const session = await activate(runtime);
    await request(runtime.app).post('/api/account/submissions')
      .set(mutationHeaders(session)).set('CF-Connecting-IP', '198.51.100.42')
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

  it('refuses to activate or publish with a disposable email address', async () => {
    const config = loadConfig({
      NODE_ENV: 'test', IDEA_MAP_FIXTURES: '1', IDEA_MAP_SEED: '0', AUTH_MODE: 'fixture',
      PUBLIC_ORIGIN: ORIGIN, CLIENT_HASH_SECRET: 'test-client-hash-secret-at-least-32', DATABASE_PATH: ':memory:',
    });
    const runtime = createIdeaMap({
      config,
      authenticator: {
        enabled: true,
        authenticate: async () => ({
          provider: 'cloudflare-access', issuer: 'https://fixture.ideamap.local',
          subject: 'throwaway', email: 'someone@mailinator.com',
        }),
      },
    });
    runtimes.push(runtime);
    const pending = await getSession(runtime);
    await request(runtime.app).post('/api/account/activation')
      .set(mutationHeaders(pending))
      .send({ termsAccepted: true, privacyAcknowledged: true, adultDeclared: true, versions: pending.policyVersions })
      .expect(422).expect(({ body }) => expect(body.error.code).toBe('DISPOSABLE_EMAIL'));
    expect(runtime.database.raw.prepare("SELECT status FROM member_accounts").get()).toEqual({ status: 'pending' });
  });

  it('maps a verified identity to durable creator records and deletes private account data', async () => {
    const config = loadConfig({
      NODE_ENV: 'test', IDEA_MAP_FIXTURES: '1', IDEA_MAP_SEED: '0',
      CLIENT_HASH_SECRET: 'test-client-hash-secret-at-least-32', DATABASE_PATH: ':memory:',
      HOURLY_LIMIT: '50', DAILY_LIMIT: '100', PUBLIC_ORIGIN: ORIGIN,
    });
    const database = new IdeaDatabase(':memory:', false);
    const runtime = createIdeaMap({
      config,
      database,
      claimProofAcquirer: {
        acquire: async (proofUrl) => {
          const pendingChallenge = database.raw.prepare(`
            SELECT token_digest FROM claim_challenges WHERE status = 'pending'
          `).get() as { token_digest: string } | undefined;
          if (!pendingChallenge) throw new Error('Expected a pending claim challenge');
          return { digest: pendingChallenge.token_digest, finalUrl: proofUrl.toString() };
        },
      },
      authenticator: {
        enabled: true,
        authenticate: async () => ({
          provider: 'cloudflare-access', issuer: 'https://moinsen.cloudflareaccess.com',
          subject: 'stable-external-subject', email: 'creator@example.org',
        }),
      },
    });
    runtimes.push(runtime);
    const pending = await getSession(runtime);
    const activated = await request(runtime.app).post('/api/account/activation')
      .set(mutationHeaders(pending))
      .send({ termsAccepted: true, privacyAcknowledged: true, adultDeclared: true, versions: pending.policyVersions })
      .expect(200);
    const session = activated.body.session as Session;
    const accepted = await request(runtime.app).post('/api/account/submissions').set(mutationHeaders(session))
      .send({ url: 'https://fixture.ideamap.local/family-recipes' }).expect(202);
    await runtime.processor.idle();
    const published = await request(runtime.app).get(`/api/account/submissions/${accepted.body.submission.id}`).expect(200);
    const ideaId = published.body.submission.ideas[0].id as string;
    const me = await request(runtime.app).get('/api/account/me').expect(200);
    const claim = await request(runtime.app).post(`/api/account/ideas/${ideaId}/claims`)
      .set(mutationHeaders(session)).send({ role: 'creator' }).expect(202);
    const challenge = await request(runtime.app).post(`/api/account/claims/${claim.body.claim.id}/challenge`)
      .set(mutationHeaders(session)).send({}).expect(201);
    expect(challenge.body.token).toMatch(/^idea-map-verification=[A-Za-z0-9_-]{43}$/);
    const storedChallenge = runtime.database.raw.prepare(`
      SELECT token_digest, proof_url, status FROM claim_challenges WHERE id = ?
    `).get(challenge.body.challenge.id);
    expect(JSON.stringify(storedChallenge)).not.toContain(challenge.body.token);
    const verified = await request(runtime.app).post(`/api/account/claims/${claim.body.claim.id}/verify`)
      .set(mutationHeaders(session)).send({}).expect(200);
    expect(verified.body).toMatchObject({
      outcome: 'verified',
      claim: { id: claim.body.claim.id, status: 'verified', method: 'well_known_https' },
    });
    const claims = await request(runtime.app).get('/api/account/claims').expect(200);
    expect(claims.body.claims).toContainEqual(expect.objectContaining({
      id: claim.body.claim.id,
      claimantActorId: me.body.session.actor.id,
      status: 'verified',
    }));
    await request(runtime.app).post(`/api/account/ideas/${ideaId}/connections`)
      .set(mutationHeaders(session)).send({ intent: 'test' }).expect(404);
    expect(claim.body.claim).toMatchObject({
      ideaId, claimantActorId: me.body.session.actor.id, claimantKind: 'person', status: 'pending',
    });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM connection_intents').get())
      .toEqual({ count: 0 });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM actors').get()).toEqual({ count: 1 });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM auth_identities').get()).toEqual({ count: 1 });
    expect(runtime.database.raw.prepare(`SELECT id, status, method FROM project_claims_v2 WHERE id = ?`).get(claim.body.claim.id))
      .toEqual({ id: claim.body.claim.id, status: 'verified', method: 'well_known_https' });
    const verifiedFeed = await request(runtime.app).get('/api/ideas').expect(200);
    expect(verifiedFeed.body.ideas[0].trust.claim).toBe('verified_creator');
    await request(runtime.app).delete('/api/account/me').set(mutationHeaders(session)).send({}).expect(204);
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM actors').get()).toEqual({ count: 0 });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM auth_identities').get()).toEqual({ count: 0 });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM idea_claims').get()).toEqual({ count: 0 });
    expect(runtime.database.raw.prepare('SELECT COUNT(*) count FROM connection_intents').get()).toEqual({ count: 0 });
    expect(runtime.database.raw.prepare(`
      SELECT claimant_actor_id, status, decision_code FROM project_claims_v2 WHERE id = ?
    `).get(claim.body.claim.id)).toEqual({
      claimant_actor_id: null, status: 'revoked', decision_code: 'account_deleted',
    });
    const publicFeed = await request(runtime.app).get('/api/ideas').expect(200);
    expect(publicFeed.body.ideas[0].trust.submission).toBe('verified_member_submitter');
    expect(publicFeed.body.ideas[0].trust.claim).toBe('revoked');
    expect(JSON.stringify(publicFeed.body)).not.toContain('creator@example.org');
  });

  it('keeps claim withdrawal, double-opt-in transfer, revocation, and appeal private and bounded', async () => {
    const runtime = fixtureRuntime();
    const owner = await activate(runtime, 'claim-owner');
    const recipient = await activate(runtime, 'claim-recipient');
    const outsider = await activate(runtime, 'claim-outsider');
    const accepted = await request(runtime.app).post('/api/account/submissions')
      .set(mutationHeaders(owner, 'claim-owner'))
      .send({ url: 'https://fixture.ideamap.local/family-recipes' }).expect(202);
    await runtime.processor.idle();
    const publication = await request(runtime.app)
      .get(`/api/account/submissions/${accepted.body.submission.id}`)
      .set(identityHeaders('claim-owner')).expect(200);
    const [transferIdea, withdrawalIdea] = publication.body.submission.ideas as Array<{ id: string }>;

    const source = await request(runtime.app).post(`/api/account/ideas/${transferIdea!.id}/claims`)
      .set(mutationHeaders(owner, 'claim-owner')).send({}).expect(202);
    runtime.database.setProjectClaimStatus(
      source.body.claim.id,
      'verified',
      'operator_fixture',
      'operator',
      null,
      'manual_official_url',
    );
    const pending = await request(runtime.app).post(`/api/account/ideas/${transferIdea!.id}/claims`)
      .set(mutationHeaders(recipient, 'claim-recipient')).send({}).expect(202);
    const transfer = await request(runtime.app).post(`/api/account/claims/${source.body.claim.id}/transfers`)
      .set(mutationHeaders(owner, 'claim-owner'))
      .send({ targetActorId: recipient.actor.id }).expect(202);

    const recipientTransfers = await request(runtime.app).get('/api/account/claim-transfers')
      .set(identityHeaders('claim-recipient')).expect(200);
    expect(recipientTransfers.body.transfers).toContainEqual(expect.objectContaining({
      id: transfer.body.transfer.id,
      sourceClaimId: source.body.claim.id,
      targetActorId: recipient.actor.id,
      status: 'pending',
    }));
    await request(runtime.app).post(`/api/account/claim-transfers/${transfer.body.transfer.id}/accept`)
      .set(mutationHeaders(outsider, 'claim-outsider'))
      .send({ targetActorId: recipient.actor.id })
      .expect(409)
      .expect(({ body }) => expect(body.error.code).toBe('CLAIM_TRANSFER_NOT_ALLOWED'));
    const acceptedTransfer = await request(runtime.app)
      .post(`/api/account/claim-transfers/${transfer.body.transfer.id}/accept`)
      .set(mutationHeaders(recipient, 'claim-recipient'))
      .send({ targetActorId: recipient.actor.id }).expect(200);
    expect(acceptedTransfer.body.claim).toMatchObject({
      id: pending.body.claim.id,
      claimantActorId: recipient.actor.id,
      status: 'verified',
      method: 'transfer',
    });
    expect(runtime.database.getProjectClaim(source.body.claim.id)).toMatchObject({
      status: 'revoked', decisionCode: 'transferred',
    });
    const verifiedIdeas = (await request(runtime.app).get('/api/ideas').expect(200)).body.ideas as Array<{
      id: string;
      trust: { claim: string };
    }>;
    expect(verifiedIdeas.find((idea) => idea.id === transferIdea!.id)?.trust.claim).toBe('verified_creator');

    const revoked = await request(runtime.app).delete(`/api/account/claims/${pending.body.claim.id}`)
      .set(mutationHeaders(recipient, 'claim-recipient')).send({}).expect(200);
    expect(revoked.body).toMatchObject({ action: 'revoked', claim: { status: 'revoked' } });
    const appeal = await request(runtime.app).post(`/api/account/claims/${pending.body.claim.id}/appeals`)
      .set(mutationHeaders(recipient, 'claim-recipient'))
      .send({ reason: 'new_evidence' }).expect(202);
    expect(appeal.body.appeal).toMatchObject({
      targetKind: 'claim', targetId: pending.body.claim.id, reasonCode: 'new_evidence', status: 'pending',
    });
    const publicAfterRevocation = await request(runtime.app).get('/api/ideas').expect(200);
    expect(JSON.stringify(publicAfterRevocation.body)).not.toContain(recipient.actor.id);

    const pendingWithdrawal = await request(runtime.app)
      .post(`/api/account/ideas/${withdrawalIdea!.id}/claims`)
      .set(mutationHeaders(owner, 'claim-owner')).send({}).expect(202);
    const withdrawn = await request(runtime.app).delete(`/api/account/claims/${pendingWithdrawal.body.claim.id}`)
      .set(mutationHeaders(owner, 'claim-owner')).send({}).expect(200);
    expect(withdrawn.body).toMatchObject({ action: 'withdrawn', claim: { status: 'withdrawn' } });
    await request(runtime.app).post(`/api/account/claims/${pendingWithdrawal.body.claim.id}/appeals`)
      .set(mutationHeaders(owner, 'claim-owner')).send({ reason: 'other' })
      .expect(409)
      .expect(({ body }) => expect(body.error.code).toBe('APPEAL_NOT_ALLOWED'));

    const replacement = await request(runtime.app)
      .post(`/api/account/ideas/${withdrawalIdea!.id}/claims`)
      .set(mutationHeaders(owner, 'claim-owner')).send({}).expect(202);
    runtime.database.setProjectClaimStatus(
      replacement.body.claim.id,
      'verified',
      'operator_fixture',
      'operator',
      null,
      'manual_official_url',
    );
    const declinedTransfer = await request(runtime.app)
      .post(`/api/account/claims/${replacement.body.claim.id}/transfers`)
      .set(mutationHeaders(owner, 'claim-owner'))
      .send({ targetActorId: recipient.actor.id }).expect(202);
    await request(runtime.app)
      .post(`/api/account/claim-transfers/${declinedTransfer.body.transfer.id}/decline`)
      .set(mutationHeaders(recipient, 'claim-recipient'))
      .send({ targetActorId: recipient.actor.id }).expect(204);
    expect(runtime.database.getClaimTransfer(declinedTransfer.body.transfer.id)?.status).toBe('declined');

    const cancelledTransfer = await request(runtime.app)
      .post(`/api/account/claims/${replacement.body.claim.id}/transfers`)
      .set(mutationHeaders(owner, 'claim-owner'))
      .send({ targetActorId: recipient.actor.id }).expect(202);
    await request(runtime.app).delete(`/api/account/claim-transfers/${cancelledTransfer.body.transfer.id}`)
      .set(mutationHeaders(owner, 'claim-owner')).send({}).expect(204);
    expect(runtime.database.getClaimTransfer(cancelledTransfer.body.transfer.id)?.status).toBe('cancelled');
    const outsiderTransfers = await request(runtime.app).get('/api/account/claim-transfers')
      .set(identityHeaders('claim-outsider')).expect(200);
    expect(outsiderTransfers.body.transfers).toEqual([]);
  });

  it('requires accountable membership and domain proof before an organization can claim a project', async () => {
    const config = loadConfig({
      NODE_ENV: 'test', IDEA_MAP_FIXTURES: '1', IDEA_MAP_SEED: '0', AUTH_MODE: 'fixture',
      CLIENT_HASH_SECRET: 'test-client-hash-secret-at-least-32', DATABASE_PATH: ':memory:',
      HOURLY_LIMIT: '50', DAILY_LIMIT: '100', PUBLIC_ORIGIN: ORIGIN,
    });
    const database = new IdeaDatabase(':memory:', false);
    const runtime = createIdeaMap({
      config,
      database,
      claimProofAcquirer: {
        acquire: async (proofUrl) => {
          const claimChallenge = database.raw.prepare(`
            SELECT token_digest AS digest FROM claim_challenges WHERE status = 'pending' LIMIT 1
          `).get() as { digest: string } | undefined;
          const organizationChallenge = database.raw.prepare(`
            SELECT proof_digest AS digest FROM organization_verifications
            WHERE status = 'pending' AND proof_digest IS NOT NULL
            ORDER BY created_at DESC LIMIT 1
          `).get() as { digest: string } | undefined;
          const challenge = claimChallenge ?? organizationChallenge;
          if (!challenge) throw new Error('Expected a pending organization or project challenge');
          return { digest: challenge.digest, finalUrl: proofUrl.toString() };
        },
      },
    });
    runtimes.push(runtime);
    const owner = await activate(runtime, 'organization-owner');
    const admin = await activate(runtime, 'organization-admin');
    const outsider = await activate(runtime, 'organization-outsider');
    const accepted = await request(runtime.app).post('/api/account/submissions')
      .set(mutationHeaders(owner, 'organization-owner'))
      .send({ url: 'https://fixture.ideamap.local/family-recipes' }).expect(202);
    await runtime.processor.idle();
    const publication = await request(runtime.app)
      .get(`/api/account/submissions/${accepted.body.submission.id}`)
      .set(identityHeaders('organization-owner')).expect(200);
    const ideaId = publication.body.submission.ideas[0].id as string;

    const created = await request(runtime.app).post('/api/account/organizations')
      .set(mutationHeaders(owner, 'organization-owner'))
      .send({ displayName: 'Fixture Cooperative' }).expect(201);
    const organizationId = created.body.organization.id as string;
    await request(runtime.app).post(`/api/account/organizations/${organizationId}/members`)
      .set(mutationHeaders(owner, 'organization-owner'))
      .send({ memberActorId: admin.actor.id, role: 'admin' }).expect(204);
    const adminOrganizations = await request(runtime.app).get('/api/account/organizations')
      .set(identityHeaders('organization-admin')).expect(200);
    expect(adminOrganizations.body.organizations).toContainEqual(expect.objectContaining({
      id: organizationId, displayName: 'Fixture Cooperative', role: 'admin', verification: null,
    }));

    await request(runtime.app).post(`/api/account/ideas/${ideaId}/claims`)
      .set(mutationHeaders(owner, 'organization-owner'))
      .send({ claimantActorId: organizationId })
      .expect(409)
      .expect(({ body }) => expect(body.error.code).toBe('CLAIM_ACTION_NOT_ALLOWED'));
    const challenge = await request(runtime.app)
      .post(`/api/account/organizations/${organizationId}/verifications`)
      .set(mutationHeaders(owner, 'organization-owner'))
      .send({ domain: 'example.org' }).expect(201);
    expect(challenge.body.token).toMatch(/^idea-map-organization-verification=[A-Za-z0-9_-]{43}$/);
    const stored = database.raw.prepare(`
      SELECT proof_digest, status FROM organization_verifications WHERE id = ?
    `).get(challenge.body.verification.id);
    expect(JSON.stringify(stored)).not.toContain(challenge.body.token);
    await request(runtime.app)
      .post(`/api/account/organization-verifications/${challenge.body.verification.id}/verify`)
      .set(mutationHeaders(admin, 'organization-admin')).send({}).expect(200);

    const claim = await request(runtime.app).post(`/api/account/ideas/${ideaId}/claims`)
      .set(mutationHeaders(admin, 'organization-admin'))
      .send({ claimantActorId: organizationId }).expect(202);
    const projectChallenge = await request(runtime.app)
      .post(`/api/account/claims/${claim.body.claim.id}/challenge`)
      .set(mutationHeaders(admin, 'organization-admin')).send({}).expect(201);
    await request(runtime.app).post(`/api/account/claims/${claim.body.claim.id}/verify`)
      .set(mutationHeaders(admin, 'organization-admin')).send({}).expect(200);
    const publicIdeas = (await request(runtime.app).get('/api/ideas').expect(200)).body.ideas as Array<{
      id: string;
      trust: { claim: string };
    }>;
    expect(publicIdeas.find((idea) => idea.id === ideaId)?.trust.claim).toBe('verified_organization');
    expect(JSON.stringify(publicIdeas)).not.toContain(organizationId);
    const privateOrganizations = await request(runtime.app).get('/api/account/organizations')
      .set(identityHeaders('organization-owner')).expect(200);
    expect(JSON.stringify(privateOrganizations.body)).not.toContain(challenge.body.token);
    expect(JSON.stringify(privateOrganizations.body)).not.toContain(projectChallenge.body.token);
    expect(JSON.stringify(privateOrganizations.body)).not.toContain('proof_digest');

    await request(runtime.app).post(`/api/account/organizations/${organizationId}/members`)
      .set(mutationHeaders(outsider, 'organization-outsider'))
      .send({ memberActorId: outsider.actor.id, role: 'admin' })
      .expect(409)
      .expect(({ body }) => expect(body.error.code).toBe('ORGANIZATION_ACTION_NOT_ALLOWED'));
  });

  it('accepts bounded public idea reports without exposing reporter data', async () => {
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
    await request(runtime.app).post('/api/ideas/missing/reports').send({ kind: 'incorrect' }).expect(404);
    await request(runtime.app).post(`/api/ideas/${ideaId}/reports`).send({ kind: 'not-a-kind' }).expect(400);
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
