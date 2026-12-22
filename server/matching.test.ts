import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createIdeaMap } from './app.js';
import { loadConfig } from './config.js';
import { ContactNotifier, FixtureMailSender, ResendMailSender, type ContactMail, type MailOutcome } from './contact-mail.js';

type Runtime = ReturnType<typeof createIdeaMap>;
type Session = { actor: { id: string }; policyVersions: { terms: string; privacy: string; adult: string }; csrfToken: string };
type Idea = { id: string; title: string; needs: string[] };

const ORIGIN = 'http://127.0.0.1:45173';
const runtimes: Runtime[] = [];

function runtime(mail: FixtureMailSender | null = new FixtureMailSender()) {
  const config = loadConfig({
    NODE_ENV: 'test', IDEA_MAP_FIXTURES: '1', IDEA_MAP_SEED: '0', AUTH_MODE: 'fixture',
    PUBLIC_ORIGIN: ORIGIN, CLIENT_HASH_SECRET: 'test-client-hash-secret-at-least-32',
    DATABASE_PATH: ':memory:', HOURLY_LIMIT: '50', DAILY_LIMIT: '100',
  });
  const created = createIdeaMap({ config, mail });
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

async function publish(target: Runtime, actor: string, path: string, relation: 'own' | 'found' | null = 'own') {
  const session = await activate(target.app, actor);
  await request(target.app).post('/api/account/submissions').set(headers(session, actor))
    .send({ url: `https://fixture.ideamap.local/${path}`, ...(relation ? { relation } : {}) }).expect(202);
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

describe('own projects, found links and the mail notice', () => {
  const ask = async (target: Runtime, session: Session, actor: string, ideaId: string, own: string | null = null) =>
    request(target.app).post('/api/account/connections').set(headers(session, actor)).send({
      recipientIdeaId: ideaId, requesterIdeaId: own, intent: 'general', message: 'A private note',
    });
  const submissionOf = async (target: Runtime, session: Session, actor: string) =>
    (await request(target.app).get('/api/account/submissions').set(headers(session, actor)).expect(200)).body.submissions[0];

  it.each([null, 'found'] as const)('keeps contact closed for a link submitted as %s', async (relation) => {
    const target = runtime();
    const bob = await publish(target, 'bob', 'no-location', relation);
    const carol = await publish(target, 'carol', 'family-recipes');
    const timer = await ideaByTitle(target, 'Device-only focus timer');

    expect((await request(target.app).get(`/api/ideas/${timer.id}`).expect(200)).body.contact).toEqual({ available: false });
    expect((await request(target.app).get(`/api/account/ideas/${timer.id}/contact`).set(headers(carol, 'carol')).expect(200)).body)
      .toMatchObject({ available: false, reason: 'no_known_maker' });
    await ask(target, carol, 'carol', timer.id).then((response) => expect(response.status).toBe(409));
    await request(target.app).put(`/api/account/ideas/${timer.id}/needs`).set(headers(bob, 'bob'))
      .send({ needs: ['looking_for_testers'] }).expect(409);
    const pantry = await ideaByTitle(target, 'Family Pantry List');
    await ask(target, bob, 'bob', pantry.id, timer.id).then((response) => expect(response.status).toBe(400));
    expect(await submissionOf(target, bob, 'bob')).toMatchObject({ relation, ideas: [{ canManage: true, isMaker: false }] });
  });

  it('opens contact once the submitter says the project is theirs, and closes it again', async () => {
    const target = runtime();
    const bob = await publish(target, 'bob', 'no-location', null);
    const carol = await publish(target, 'carol', 'family-recipes');
    const timer = await ideaByTitle(target, 'Device-only focus timer');
    const submission = await submissionOf(target, bob, 'bob');
    const declare = (session: Session, actor: string, relation: string) =>
      request(target.app).put(`/api/account/submissions/${submission.id}/relation`).set(headers(session, actor)).send({ relation });

    await declare(carol, 'carol', 'own').expect(404);
    await declare(bob, 'bob', 'mine').expect(400);
    await declare(bob, 'bob', 'own').expect(200, { relation: 'own' });
    await request(target.app).put(`/api/account/ideas/${timer.id}/needs`).set(headers(bob, 'bob'))
      .send({ needs: ['looking_for_testers'] }).expect(200);
    expect((await request(target.app).get(`/api/account/ideas/${timer.id}/contact`).set(headers(carol, 'carol')).expect(200)).body)
      .toMatchObject({ available: true, makerVerified: false });
    await ask(target, carol, 'carol', timer.id).then((response) => expect(response.status).toBe(201));
    const waiting = async () => (await request(target.app).get('/api/account/session')
      .set('X-Idea-Map-Fixture-Actor', 'bob').expect(200)).body.session.openContactRequests;
    expect(await waiting()).toBe(1);

    await declare(bob, 'bob', 'found').expect(200);
    expect(await waiting()).toBe(0);
    expect((await ideaByTitle(target, 'Device-only focus timer')).needs).toEqual([]);
    expect((await request(target.app).get('/api/account/connections').set(headers(carol, 'carol')).expect(200)).body.connections[0])
      .toMatchObject({ status: 'expired', contact: null });
  });

  it('mails only the fact of a request, never the sender or the note', async () => {
    const mail = new FixtureMailSender();
    const target = runtime(mail);
    await publish(target, 'bob', 'no-location');
    const carol = await publish(target, 'carol', 'family-recipes');
    const timer = await ideaByTitle(target, 'Device-only focus timer');
    await ask(target, carol, 'carol', timer.id).then((response) => expect(response.status).toBe(201));
    await target.notifier.idle();

    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]).toMatchObject({ to: 'bob@example.test', subject: 'Someone wants to connect about “Device-only focus timer”' });
    expect(mail.sent[0].text).toContain(`${ORIGIN}/mine`);
    expect(JSON.stringify(mail.sent)).not.toMatch(/carol|private note|Family Pantry/i);
    await target.notifier.flush();
    expect(mail.sent).toHaveLength(1);
  });

  it('sends no mail after the opt-out, but still shows the request', async () => {
    const mail = new FixtureMailSender();
    const target = runtime(mail);
    const bob = await publish(target, 'bob', 'no-location');
    const carol = await publish(target, 'carol', 'family-recipes');
    const timer = await ideaByTitle(target, 'Device-only focus timer');
    await request(target.app).put('/api/account/contact-email').set(headers(bob, 'bob')).send({ enabled: false })
      .expect(200, { contactEmail: { available: true, enabled: false } });
    expect((await request(target.app).get('/api/account/matching').set(headers(bob, 'bob')).expect(200)).body.enabled).toBe(true);
    await ask(target, carol, 'carol', timer.id).then((response) => expect(response.status).toBe(201));
    await target.notifier.idle();
    expect(mail.sent).toHaveLength(0);
    expect((await request(target.app).get('/api/account/connections').set(headers(bob, 'bob')).expect(200)).body.connections).toHaveLength(1);
  });

  it('keeps the request when mail fails, waits between attempts and gives up after five', async () => {
    const target = runtime(null);
    await publish(target, 'bob', 'no-location');
    const carol = await publish(target, 'carol', 'family-recipes');
    const timer = await ideaByTitle(target, 'Device-only focus timer');
    await ask(target, carol, 'carol', timer.id).then((response) => expect(response.status).toBe(201));
    const state = () => target.database.raw.prepare('SELECT status, notice_state, notice_attempts FROM connection_requests').get();
    expect(state()).toEqual({ status: 'pending', notice_state: 'none', notice_attempts: 0 });

    target.database.raw.prepare("UPDATE connection_requests SET notice_state = 'pending'").run();
    const tried: ContactMail[] = [];
    const broken = { send: async (entry: ContactMail): Promise<MailOutcome> => { tried.push(entry); return 'retry'; } };
    const notifier = new ContactNotifier(target.connections, broken, ORIGIN);
    let now = Date.now() + 1000;
    await notifier.flush(now);
    await notifier.flush(now + 60_000);
    expect(tried).toHaveLength(1);
    for (let hour = 1; hour <= 8; hour += 1) await notifier.flush(now += 13 * 60 * 60 * 1000);
    expect(tried).toHaveLength(5);
    expect(new Set(tried.map((entry) => entry.text)).size).toBe(1);
    expect(state()).toEqual({ status: 'pending', notice_state: 'failed', notice_attempts: 5 });
  });

  it('sends at most three mails per person and day', async () => {
    const mail = new FixtureMailSender();
    const target = runtime(mail);
    await publish(target, 'bob', 'no-location');
    const timer = await ideaByTitle(target, 'Device-only focus timer');
    for (const actor of ['carol', 'dave', 'erin', 'frank']) {
      const session = await activate(target.app, actor);
      await ask(target, session, actor, timer.id).then((response) => expect(response.status).toBe(201));
    }
    await target.notifier.idle();
    expect(mail.sent).toHaveLength(3);
  });

  it('talks to Resend with an idempotency key and sorts its answers', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const answering = (status: number) => new ResendMailSender({ apiKey: 'test-key', from: 'Idea Map <a@example.org>' },
      (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response('{}', { status }); }) as unknown as typeof fetch);
    const entry = { id: 'request-1', to: 'bob@example.test', subject: 'S', text: 'T' };
    expect(await answering(200).send(entry)).toBe('sent');
    expect(await answering(422).send(entry)).toBe('failed');
    expect(await answering(429).send(entry)).toBe('retry');
    expect(await answering(503).send(entry)).toBe('retry');
    expect(calls[0].url).toBe('https://api.resend.com/emails');
    expect(calls[0].init.headers).toMatchObject({ Authorization: 'Bearer test-key', 'Idempotency-Key': 'contact-request/request-1' });
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ from: 'Idea Map <a@example.org>', to: ['bob@example.test'], subject: 'S', text: 'T' });
  });
});
