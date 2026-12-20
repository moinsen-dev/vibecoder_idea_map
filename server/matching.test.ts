import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createIdeaMap } from './app.js';
import { loadConfig } from './config.js';

type Runtime = ReturnType<typeof createIdeaMap>;
type Session = { actor: { id: string }; policyVersions: { terms: string; privacy: string; adult: string }; csrfToken: string };
type Idea = { id: string; title: string; needs: string[] };

const ORIGIN = 'http://127.0.0.1:45173';
const runtimes: Runtime[] = [];

function runtime() {
  const config = loadConfig({
    NODE_ENV: 'test', IDEA_MAP_FIXTURES: '1', IDEA_MAP_SEED: '0', AUTH_MODE: 'fixture',
    PUBLIC_ORIGIN: ORIGIN, CLIENT_HASH_SECRET: 'test-client-hash-secret-at-least-32',
    DATABASE_PATH: ':memory:', HOURLY_LIMIT: '50', DAILY_LIMIT: '100',
  });
  const created = createIdeaMap({ config });
  runtimes.push(created);
  return created;
}

const headers = (session: Session, actor: string) => ({
  'X-Idea-Map-Fixture-Actor': actor,
  Origin: ORIGIN,
  'Sec-Fetch-Site': 'same-origin',
  'X-Idea-Map-CSRF': session.csrfToken,
});

async function activate(app: Runtime['app'], actor: string): Promise<Session> {
  const pending = (await request(app).get('/api/account/session').set('X-Idea-Map-Fixture-Actor', actor).expect(200)).body.session as Session;
  return (await request(app).post('/api/account/activation').set(headers(pending, actor)).send({
    termsAccepted: true, privacyAcknowledged: true, adultDeclared: true, versions: pending.policyVersions,
  }).expect(200)).body.session as Session;
}

async function publish(target: Runtime, actor: string, path: string) {
  const session = await activate(target.app, actor);
  await request(target.app).post('/api/account/submissions').set(headers(session, actor))
    .send({ url: `https://fixture.ideamap.local/${path}` }).expect(202);
  await target.processor.idle();
  return session;
}

async function ideaByTitle(target: Runtime, title: string): Promise<Idea> {
  const ideas = (await request(target.app).get('/api/ideas').expect(200)).body.ideas as Idea[];
  return ideas.find((idea) => idea.title === title)!;
}

afterEach(async () => {
  await Promise.all(runtimes.splice(0).map((entry) => entry.close()));
});

describe('needs, matches and double-opt-in introductions', () => {
  it('matches complementary needs and reveals contact only after acceptance', async () => {
    const target = runtime();
    const alice = await publish(target, 'alice', 'family-recipes');
    const bob = await publish(target, 'bob', 'no-location');
    const pantry = await ideaByTitle(target, 'Family Pantry List');
    const timer = await ideaByTitle(target, 'Device-only focus timer');

    await request(target.app).put(`/api/account/ideas/${pantry.id}/needs`).set(headers(alice, 'alice'))
      .send({ needs: ['looking_for_testers'] }).expect(200);
    await request(target.app).put(`/api/account/ideas/${timer.id}/needs`).set(headers(alice, 'alice'))
      .send({ needs: ['offering_testing'] }).expect(403);
    await request(target.app).put(`/api/account/ideas/${timer.id}/needs`).set(headers(bob, 'bob'))
      .send({ needs: ['offering_testing', 'nonsense'] }).expect(400);
    await request(target.app).put(`/api/account/ideas/${timer.id}/needs`).set(headers(bob, 'bob'))
      .send({ needs: ['offering_testing'] }).expect(200);

    expect((await ideaByTitle(target, 'Device-only focus timer')).needs).toEqual(['offering_testing']);
    expect((await request(target.app).get('/api/ideas?need=offering_testing').expect(200)).body.ideas.map((idea: Idea) => idea.title))
      .toEqual(['Device-only focus timer']);

    const matching = (await request(target.app).get('/api/account/matching').set(headers(alice, 'alice')).expect(200)).body;
    const match = matching.matches.find((entry: { idea: Idea }) => entry.idea.id === timer.id);
    expect(match.reasons).toContain('offers testing, which you are looking for');
    expect(match.suggestedIntent).toBe('testing');
    expect(matching.matches.some((entry: { idea: Idea }) => entry.idea.title === 'Leftover Recipe Planner')).toBe(false);

    expect((await request(target.app).get(`/api/ideas/${timer.id}`).expect(200)).body.contact).toEqual({ available: true });

    const sent = (await request(target.app).post('/api/account/connections').set(headers(alice, 'alice')).send({
      recipientIdeaId: timer.id, requesterIdeaId: pantry.id, intent: 'testing', message: 'Would you test our pantry list?',
    }).expect(201)).body.connection;
    expect(sent).toMatchObject({ direction: 'outgoing', status: 'pending', contact: null });
    await request(target.app).post('/api/account/connections').set(headers(alice, 'alice')).send({
      recipientIdeaId: timer.id, requesterIdeaId: null, intent: 'general', message: null,
    }).expect(409);
    await request(target.app).post('/api/account/connections').set(headers(bob, 'bob')).send({
      recipientIdeaId: timer.id, requesterIdeaId: null, intent: 'general', message: null,
    }).expect(409);

    expect((await request(target.app).get('/api/account/matching').set(headers(bob, 'bob')).expect(200)).body.matches
      .some((entry: { idea: Idea }) => entry.idea.id === pantry.id)).toBe(false);
    expect((await request(target.app).get(`/api/account/ideas/${pantry.id}/contact`).set(headers(bob, 'bob')).expect(200)).body.reason).toBe('asked_you');

    const incoming = (await request(target.app).get('/api/account/connections').set(headers(bob, 'bob')).expect(200)).body.connections;
    expect(incoming).toHaveLength(1);
    expect(incoming[0]).toMatchObject({ direction: 'incoming', status: 'pending', message: 'Would you test our pantry list?', contact: null });
    expect(JSON.stringify(incoming)).not.toContain('alice@');

    await request(target.app).post(`/api/account/connections/${sent.id}/withdraw`).set(headers(bob, 'bob')).send({}).expect(409);
    await request(target.app).post(`/api/account/connections/${sent.id}/accept`).set(headers(bob, 'bob')).send({}).expect(200);
    const afterAlice = (await request(target.app).get('/api/account/connections').set(headers(alice, 'alice')).expect(200)).body.connections[0];
    const afterBob = (await request(target.app).get('/api/account/connections').set(headers(bob, 'bob')).expect(200)).body.connections[0];
    expect(afterAlice.contact.email).toMatch(/bob/);
    expect(afterBob.contact.email).toMatch(/alice/);

    await request(target.app).post(`/api/account/connections/${sent.id}/revoke`).set(headers(alice, 'alice')).send({}).expect(200);
    expect((await request(target.app).get('/api/account/connections').set(headers(bob, 'bob')).expect(200)).body.connections).toHaveLength(0);
  });

  it('does not resurface blocked people and honours a maker who turned matching off', async () => {
    const target = runtime();
    const bob = await publish(target, 'bob', 'no-location');
    const carol = await publish(target, 'carol', 'family-recipes');
    const timer = await ideaByTitle(target, 'Device-only focus timer');

    const sent = (await request(target.app).post('/api/account/connections').set(headers(carol, 'carol')).send({
      recipientIdeaId: timer.id, requesterIdeaId: null, intent: 'general', message: 'Hello',
    }).expect(201)).body.connection;
    await request(target.app).post(`/api/account/connections/${sent.id}/report`).set(headers(bob, 'bob')).send({}).expect(200);
    expect(target.connections.reported()).toHaveLength(1);
    await request(target.app).post('/api/account/connections').set(headers(carol, 'carol')).send({
      recipientIdeaId: timer.id, requesterIdeaId: null, intent: 'general', message: 'Again',
    }).expect(409);
    expect((await request(target.app).get(`/api/account/ideas/${timer.id}/contact`).set(headers(carol, 'carol')).expect(200)).body)
      .toMatchObject({ available: false, reason: 'not_available' });

    await request(target.app).put(`/api/account/ideas/${timer.id}/matching`).set(headers(bob, 'bob')).send({ enabled: false }).expect(200);
    expect((await request(target.app).get(`/api/ideas/${timer.id}`).expect(200)).body).toMatchObject({ similar: [], contact: { available: false } });
  });

  it('explains embedding similarity as a reason, never as a score', async () => {
    const target = runtime();
    await publish(target, 'alice', 'family-recipes');
    await publish(target, 'bob', 'no-location');
    const pantry = await ideaByTitle(target, 'Family Pantry List');
    const timer = await ideaByTitle(target, 'Device-only focus timer');
    const same = new Float32Array([1, 0, 0]);
    target.database.storeEmbedding(pantry.id, 'test', same, 'a');
    target.database.storeEmbedding(timer.id, 'test', same, 'b');
    const similar = (await request(target.app).get(`/api/ideas/${pantry.id}`).expect(200)).body.similar as Array<Idea & { reasons: string[] }>;
    expect(similar.find((idea) => idea.id === timer.id)?.reasons).toEqual(['described alike', 'also an app']);
    expect(JSON.stringify(similar)).not.toMatch(/score|closeness/);
  });

  it('indexes public text with the local embedding provider', async () => {
    const target = runtime();
    await publish(target, 'alice', 'family-recipes');
    await target.indexer.sync();
    expect(target.database.embeddingHashes().size).toBe(2);
  });
});

describe('device login and personal access tokens for agents', () => {
  it('lets a member approve a program in the browser and then act through /api/agent', async () => {
    const target = runtime();
    const alice = await publish(target, 'alice', 'no-location');
    const timer = await ideaByTitle(target, 'Device-only focus timer');
    const resetPoll = () => target.database.raw.prepare('UPDATE device_authorizations SET last_polled_at = NULL').run();

    const started = (await request(target.app).post('/api/device/start').send({ clientLabel: 'Claude Code (test)' }).expect(201)).body;
    expect(started.userCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(started.verificationUriComplete).toBe(`${ORIGIN}/connect?code=${started.userCode}`);
    expect(JSON.stringify(target.database.raw.prepare('SELECT * FROM device_authorizations').all())).not.toContain(started.deviceCode);

    expect((await request(target.app).post('/api/device/token').send({ deviceCode: started.deviceCode }).expect(200)).body).toEqual({ status: 'pending' });
    await request(target.app).post('/api/device/token').send({ deviceCode: started.deviceCode }).expect(429);

    const described = (await request(target.app).get(`/api/account/device/${started.userCode.toLowerCase().replace('-', '')}`)
      .set(headers(alice, 'alice')).expect(200)).body.device;
    expect(described).toMatchObject({ clientLabel: 'Claude Code (test)', status: 'pending' });
    await request(target.app).post(`/api/account/device/${started.userCode}/approve`).set({ 'X-Idea-Map-Fixture-Actor': 'alice' }).send({}).expect(403);
    await request(target.app).post(`/api/account/device/${started.userCode}/approve`).set(headers(alice, 'alice')).send({}).expect(200);

    resetPoll();
    const granted = (await request(target.app).post('/api/device/token').send({ deviceCode: started.deviceCode }).expect(200)).body;
    expect(granted.status).toBe('approved');
    expect(granted.accessToken).toMatch(/^imt_/);
    resetPoll();
    expect((await request(target.app).post('/api/device/token').send({ deviceCode: started.deviceCode }).expect(200)).body).toEqual({ status: 'expired' });
    expect(JSON.stringify(target.database.raw.prepare('SELECT * FROM api_tokens').all())).not.toContain(granted.accessToken);

    const bearer = { Authorization: `Bearer ${granted.accessToken}` };
    expect((await request(target.app).get('/api/agent/me').set(bearer).expect(200)).body).toMatchObject({ canPublish: true, account: 'active' });
    const mine = (await request(target.app).get('/api/agent/submissions').set(bearer).expect(200)).body;
    expect(mine.submissions[0].ideas[0].title).toBe('Device-only focus timer');
    await request(target.app).patch(`/api/agent/ideas/${timer.id}`).set(bearer).send({
      title: 'Local focus timer', summary: 'A private focus timer that groups local tasks into short work sessions.',
      tags: ['focus'], country: null, city: null,
    }).expect(200);
    await request(target.app).put(`/api/agent/ideas/${timer.id}/needs`).set(bearer).send({ needs: ['looking_for_testers'] }).expect(200);
    expect((await request(target.app).get('/api/agent/matching').set(bearer).expect(200)).body.ideas).toEqual([
      { id: timer.id, matching: true, needs: ['looking_for_testers'] },
    ]);
    await request(target.app).post('/api/agent/connections').set(bearer).send({}).expect(404);
    await request(target.app).get('/api/agent/me').set({ Authorization: 'Bearer imt_wrongwrongwrongwrongwrong' }).expect(401);
    await request(target.app).get('/api/agent/me').expect(401);

    const second = (await request(target.app).post('/api/device/start').send({ clientLabel: 'Second tool' }).expect(201)).body;
    await request(target.app).post(`/api/account/device/${second.userCode}/approve`).set(headers(alice, 'alice')).send({}).expect(200);
    const secondToken = (await request(target.app).post('/api/device/token').send({ deviceCode: second.deviceCode }).expect(200)).body.accessToken;
    expect((await request(target.app).delete('/api/agent/token').set({ Authorization: `Bearer ${secondToken}` }).expect(200)).body).toEqual({ revoked: true });
    await request(target.app).get('/api/agent/me').set({ Authorization: `Bearer ${secondToken}` }).expect(401);

    const tokens = (await request(target.app).get('/api/account/tokens').set(headers(alice, 'alice')).expect(200)).body.tokens;
    expect(tokens).toHaveLength(1);
    expect(tokens[0]).toMatchObject({ label: 'Claude Code (test)' });
    await request(target.app).delete(`/api/account/tokens/${tokens[0].id}`).set(headers(alice, 'alice')).send({}).expect(200);
    await request(target.app).get('/api/agent/me').set(bearer).expect(401);
  });

  it('lets a member deny a device login', async () => {
    const target = runtime();
    const alice = await activate(target.app, 'alice');
    const started = (await request(target.app).post('/api/device/start').send({ clientLabel: 'Unknown tool' }).expect(201)).body;
    await request(target.app).post(`/api/account/device/${started.userCode}/deny`).set(headers(alice, 'alice')).send({}).expect(200);
    await request(target.app).post(`/api/account/device/${started.userCode}/approve`).set(headers(alice, 'alice')).send({}).expect(409);
    expect((await request(target.app).post('/api/device/token').send({ deviceCode: started.deviceCode }).expect(200)).body).toEqual({ status: 'denied' });
  });
});
