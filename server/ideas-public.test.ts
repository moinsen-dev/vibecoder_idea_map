import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createIdeaMap } from './app.js';
import { loadConfig } from './config.js';

type Runtime = ReturnType<typeof createIdeaMap>;
type Session = { actor: { id: string }; policyVersions: { terms: string; privacy: string; adult: string }; csrfToken: string };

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

afterEach(async () => {
  await Promise.all(runtimes.splice(0).map((entry) => entry.close()));
});

describe('public reading for people and agents', () => {
  it('filters ideas, explains similar ideas and counts the whole database', async () => {
    const target = runtime();
    await publish(target, 'author', 'family-recipes');
    await publish(target, 'author', 'no-location');

    const all = (await request(target.app).get('/api/ideas').expect(200)).body.ideas;
    expect(all).toHaveLength(3);
    expect((await request(target.app).get('/api/ideas?country=DE').expect(200)).body.ideas).toHaveLength(2);
    expect((await request(target.app).get('/api/ideas?country=none').expect(200)).body.ideas[0].title).toBe('Device-only focus timer');
    expect((await request(target.app).get('/api/ideas?tag=FAMILY').expect(200)).body.ideas).toHaveLength(2);
    expect((await request(target.app).get('/api/ideas?q=pantry').expect(200)).body.ideas.map((idea: { title: string }) => idea.title))
      .toEqual(expect.arrayContaining(['Family Pantry List']));
    expect((await request(target.app).get('/api/ideas?q=100%25').expect(200)).body.ideas).toEqual([]);
    await request(target.app).get('/api/ideas?type=robot').expect(400);

    const pantry = all.find((idea: { title: string }) => idea.title === 'Family Pantry List');
    const detail = await request(target.app).get(`/api/ideas/${pantry.id}`).expect(200);
    expect(detail.headers['access-control-allow-origin']).toBe('*');
    expect(detail.body.idea.url).toBe(`${ORIGIN}/i/${pantry.id}`);
    expect(detail.body.similar[0]).toMatchObject({ title: 'Leftover Recipe Planner' });
    expect(detail.body.similar[0].reasons.join(' ')).toContain('family');

    const stats = (await request(target.app).get('/api/stats').expect(200)).body;
    expect(stats).toMatchObject({ totalIdeas: 3, countries: 1, unlocated: 1, thisWeek: 3 });
    expect(stats.byType).toEqual([{ key: 'app', count: 3 }]);
    expect(stats.topTags[0]).toEqual({ key: 'family', count: 2 });
    expect(stats.weekly).toHaveLength(12);
    expect(stats.weekly.at(-1).count).toBe(3);
  });

  it('serves llms.txt, robots.txt, a sitemap, a feed and readable idea pages without JavaScript', async () => {
    const target = runtime();
    await publish(target, 'author', 'family-recipes');
    const [idea] = (await request(target.app).get('/api/ideas?q=leftover')).body.ideas;

    const llms = await request(target.app).get('/llms.txt').expect(200).expect('Content-Type', /text\/plain/);
    expect(llms.text).toContain('# Idea Map');
    expect(llms.text).toContain(`${ORIGIN}/i/${idea.id}`);
    expect((await request(target.app).get('/robots.txt').expect(200)).text).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
    expect((await request(target.app).get('/sitemap.xml').expect(200)).text).toContain(`<loc>${ORIGIN}/i/${idea.id}</loc>`);
    expect((await request(target.app).get('/feed.xml').expect(200)).text).toContain('<title>Leftover Recipe Planner</title>');
    expect((await request(target.app).get('/openapi.json').expect(200)).body.paths['/api/ideas']).toBeDefined();
    expect(llms.text).toContain(`${ORIGIN}/skill.md`);
    const skill = await request(target.app).get('/skill.md').expect(200).expect('Content-Type', /text\/markdown/);
    expect(skill.text).toMatch(/^---\nname: submit-to-ideamap\n/);
    expect((await request(target.app).get('/skills/submit-to-ideamap/SKILL.md').expect(200)).text).toBe(skill.text);

    const page = await request(target.app).get(`/i/${idea.id}`).set('Accept', 'text/html').expect(200);
    expect(page.text).toContain('<h1>Leftover Recipe Planner</h1>');
    expect(page.text).toContain('og:title');
    expect(page.text).toContain('https://fixture.ideamap.local/family-recipes');
    const json = await request(target.app).get(`/i/${idea.id}`).set('Accept', 'application/json').expect(200);
    expect(json.body.idea.id).toBe(idea.id);
    await request(target.app).get('/i/unknown').set('Accept', 'text/html').expect(404);
  });

  it('opens only the public read surface to other origins and to its rate limit', async () => {
    const target = runtime();
    const open = await request(target.app).get('/api/ideas').expect(200);
    expect(open.headers['access-control-allow-origin']).toBe('*');
    const account = await request(target.app).get('/api/account/session').set('X-Idea-Map-Fixture-Actor', 'cors-probe').expect(200);
    expect(account.headers['access-control-allow-origin']).toBeUndefined();
    // Account reads do not spend the public read budget.
    for (let index = 0; index < 245; index += 1) {
      await request(target.app).get('/api/account/session').set('X-Idea-Map-Fixture-Actor', 'cors-probe').expect(200);
    }
    await request(target.app).get('/api/stats').expect(200);
  });
});

describe('managing your own ideas', () => {
  it('lists submissions, edits as a new revision, re-reads the source, withdraws and restores', async () => {
    const target = runtime();
    const session = await publish(target, 'author', 'family-recipes');
    const mine = (await request(target.app).get('/api/account/submissions').set('X-Idea-Map-Fixture-Actor', 'author').expect(200)).body;
    expect(mine.submissions).toHaveLength(1);
    expect(mine.submissions[0]).toMatchObject({ status: 'published', url: 'https://fixture.ideamap.local/family-recipes' });
    const idea = mine.submissions[0].ideas[0];
    expect(idea).toMatchObject({ canManage: true, revision: 1, visibility: 'published' });

    const edited = await request(target.app).patch(`/api/account/ideas/${idea.id}`).set(headers(session, 'author')).send({
      title: 'Leftover Dinner Planner', summary: 'Turns what is left in the fridge into a dinner plan.',
      tags: ['Recipes', 'recipes', 'kitchen'], country: 'DE', city: 'Hamburg',
    }).expect(200);
    expect(edited.body.idea).toMatchObject({
      title: 'Leftover Dinner Planner', revision: 2, tags: ['recipes', 'kitchen'], city: 'Hamburg',
      trust: { interpretation: 'submitter_edited' },
    });
    expect(edited.body.idea.latitude).toBeCloseTo(53.55, 1);
    await request(target.app).patch(`/api/account/ideas/${idea.id}`).set(headers(session, 'author')).send({
      title: 'Leftover Dinner Planner', summary: 'Turns what is left in the fridge into a dinner plan.',
      tags: [], country: 'DE', city: 'Atlantis',
    }).expect(400);

    await request(target.app).post(`/api/account/ideas/${idea.id}/refresh`).set(headers(session, 'author')).send({}).expect(202);
    await request(target.app).post(`/api/account/ideas/${idea.id}/refresh`).set(headers(session, 'author')).send({})
      .expect((response) => expect([202, 409]).toContain(response.status));
    await target.processor.idle();
    const refreshed = (await request(target.app).get('/api/account/submissions').set('X-Idea-Map-Fixture-Actor', 'author')).body.submissions[0];
    expect(refreshed.refresh).toMatchObject({ status: 'updated' });
    expect(refreshed.ideas[0]).toMatchObject({ title: 'Leftover Recipe Planner', trust: { interpretation: 'ai_generated' } });
    expect(refreshed.ideas[0].revision).toBeGreaterThanOrEqual(3);
    const revisions = target.database.raw.prepare(
      'SELECT revision, revision_source FROM idea_revisions WHERE idea_id = ? ORDER BY revision',
    ).all(idea.id) as Array<{ revision: number; revision_source: string }>;
    expect(revisions.slice(0, 3).map((row) => row.revision_source)).toEqual(['ai', 'submitter', 'ai']);

    await request(target.app).post(`/api/account/ideas/${idea.id}/withdraw`).set(headers(session, 'author')).send({}).expect(200);
    await request(target.app).get(`/api/ideas/${idea.id}`).expect(404);
    expect((await request(target.app).get('/api/stats')).body.totalIdeas).toBe(1);
    await request(target.app).post(`/api/account/ideas/${idea.id}/restore`).set(headers(session, 'author')).send({}).expect(200);
    await request(target.app).get(`/api/ideas/${idea.id}`).expect(200);

    target.database.archiveIdea(idea.id);
    await request(target.app).post(`/api/account/ideas/${idea.id}/restore`).set(headers(session, 'author')).send({}).expect(409);
  });

  it('keeps other members and a submitter facing a verified creator out', async () => {
    const target = runtime();
    await publish(target, 'author', 'family-recipes');
    const author = await activate(target.app, 'author');
    const stranger = await activate(target.app, 'stranger');
    const [idea] = (await request(target.app).get('/api/ideas?q=pantry')).body.ideas;

    await request(target.app).post(`/api/account/ideas/${idea.id}/withdraw`).set(headers(stranger, 'stranger')).send({})
      .expect(403).expect(({ body }) => expect(body.error.code).toBe('IDEA_ACTION_NOT_ALLOWED'));

    const now = Date.now();
    target.database.raw.prepare(`
      INSERT INTO project_claims_v2 (id, idea_id, claimant_actor_id, claimant_kind, claim_kind, status, created_at, updated_at, verified_at)
      VALUES ('claim-1', ?, ?, 'person', 'creator', 'verified', ?, ?, ?)
    `).run(idea.id, stranger.actor.id, now, now, now);
    await request(target.app).post(`/api/account/ideas/${idea.id}/withdraw`).set(headers(author, 'author')).send({}).expect(403);
    const managed = (await request(target.app).get('/api/account/submissions').set('X-Idea-Map-Fixture-Actor', 'stranger')).body.managedIdeas;
    expect(managed.map((entry: { id: string }) => entry.id)).toEqual([idea.id]);
    await request(target.app).post(`/api/account/ideas/${idea.id}/withdraw`).set(headers(stranger, 'stranger')).send({}).expect(200);
  });
});
