import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createIdeaMap } from './app.js';
import { loadConfig } from './config.js';
import { IdeaDatabase } from './database.js';
import { FixtureEmbeddingProvider } from './embeddings.js';
import { FixtureRelationJudge, IdeaFinder, NEIGHBOUR_COUNT, OllamaRelationJudge, projectAt, verdictFor, type RelationJudge } from './finder.js';

const runtimes: Array<ReturnType<typeof createIdeaMap>> = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  await Promise.all(runtimes.splice(0).map((runtime) => runtime.close()));
});

const TOPICS = [
  ['Receipt price memory', 'Photographs grocery receipts and remembers product prices per store.', ['groceries', 'prices']],
  ['Garden watering diary', 'Records rainfall and reminds gardeners when beds need watering.', ['garden', 'weather']],
  ['Chess opening trainer', 'Drills chess openings with spaced repetition and short puzzles.', ['chess', 'learning']],
] as const;

async function runtime(judge?: RelationJudge, copies = 1) {
  const config = loadConfig({
    NODE_ENV: 'test', IDEA_MAP_FIXTURES: '1', IDEA_MAP_SEED: '0', DATABASE_PATH: ':memory:', PUBLIC_ORIGIN: 'http://127.0.0.1:3000',
  });
  const database = new IdeaDatabase(':memory:', false);
  for (let copy = 0; copy < copies; copy += 1) {
    TOPICS.forEach(([title, summary, tags], index) => {
      const url = `https://example.org/${copy}-${index}`;
      const submission = database.createSubmission(url, 'example.org', 'test');
      database.publish(submission.id, {
        decision: 'publish', reason_code: 'concrete_idea', is_spam: false,
        ideas: [{ title: `${title}${copy ? ` ${copy}` : ''}`, summary, category: 'Tools', type: 'app', tags: [...tags], country: null, location_confidence: 0, confidence: 0.9 }],
      });
    });
  }
  const app = createIdeaMap({ config, database, startProcessor: false, ...(judge ? { relationJudge: judge } : {}) });
  runtimes.push(app);
  await app.indexer.sync();
  return app;
}

describe('Does it already exist?', () => {
  it('finds the nearest project first and lets the judge decide whether it does the job', async () => {
    const { app } = await runtime();
    const text = 'Remember grocery prices from photographed receipts per store';
    const found = await request(app).post('/api/find').send({ text }).expect(200).expect('Cache-Control', 'no-store');
    expect(found.body.neighbours[0]).toMatchObject({ title: 'Receipt price memory' });
    expect(found.body.neighbours[0].closeness).toBeGreaterThan(found.body.neighbours[1].closeness);

    const checked = await request(app).post('/api/find/check').send({ text }).expect(200);
    expect(checked.body.verdict).toBe('exists');
    expect(checked.body.judgements[0]).toEqual({ id: found.body.neighbours[0].id, relation: 'same' });
  });

  it('reports an open spot when nothing does the job, however close the vectors are', async () => {
    const { app } = await runtime({ judge: async (_text, candidates) => candidates.map(() => 'different' as const) });
    const checked = await request(app).post('/api/find/check').send({ text: 'Find a babysitter at short notice' }).expect(200);
    expect(checked.body.verdict).toBe('open');
  });

  it('shows a project its neighbours without listing the project itself', async () => {
    const { app, database } = await runtime();
    const own = database.allPublicIdeas().find((idea) => idea.title === 'Chess opening trainer')!;
    const found = await request(app).post('/api/find').send({ ideaId: own.id }).expect(200);
    expect(found.body.neighbours).toHaveLength(2);
    expect(found.body.neighbours.map((idea: { id: string }) => idea.id)).not.toContain(own.id);
    await request(app).post('/api/find').send({ ideaId: 'missing' }).expect(404);
  });

  it('leaves withdrawn projects out of answers and off the map', async () => {
    const { app, database } = await runtime();
    const hidden = database.allPublicIdeas().find((idea) => idea.title === 'Receipt price memory')!;
    database.raw.prepare("UPDATE ideas SET visibility_status = 'archived' WHERE id = ?").run(hidden.id);
    const found = await request(app).post('/api/find').send({ text: 'grocery receipts and prices' }).expect(200);
    expect(found.body.neighbours.map((idea: { id: string }) => idea.id)).not.toContain(hidden.id);
    const landscape = await request(app).get('/api/landscape').expect(200);
    expect(landscape.body.points.map((point: { id: string }) => point.id)).not.toContain(hidden.id);
  });

  it('never takes another project on a shared host for the pasted one', () => {
    const ideas = [{ sourceUrl: 'https://github.com/a/one' }, { sourceUrl: 'https://www.bonblick.app/de/' }];
    const find = (url: string) => projectAt(new URL(url), ideas)?.sourceUrl;
    expect(find('http://www.github.com/a/one/#readme')).toBe('https://github.com/a/one');
    expect(find('https://github.com/b/two')).toBeUndefined();
    expect(find('https://github.com/a/one?item=2')).toBeUndefined();
    expect(find('https://bonblick.app')).toBe('https://www.bonblick.app/de/');
  });

  it('answers whether a pasted link is on the map, also beyond the first pages', async () => {
    const { app } = await runtime(undefined, 70);
    const known = await request(app).post('/api/find/project').send({ url: 'https://example.org/0-1' }).expect(200);
    expect(known.body.project).toMatchObject({ title: 'Garden watering diary' });
    const unknown = await request(app).post('/api/find/project').send({ url: 'https://example.org/none' }).expect(200);
    expect(unknown.body.project).toBeNull();
    await request(app).post('/api/find/project').send({ url: 'ftp://example.org/x' }).expect(400);
  });

  it('marks projects their makers never added', () => {
    const database = new IdeaDatabase(':memory:', false);
    database.raw.exec('CREATE TABLE prototype_found (submission_id TEXT PRIMARY KEY)');
    const publish = (path: string) => {
      const submission = database.createSubmission(`https://example.org/${path}`, 'example.org', 'test');
      const [title, summary, tags] = TOPICS[0];
      database.publish(submission.id, {
        decision: 'publish', reason_code: 'concrete_idea', is_spam: false,
        ideas: [{ title, summary, category: 'Tools', type: 'app', tags: [...tags], country: null, location_confidence: 0, confidence: 0.9 }],
      });
      return submission.id;
    };
    database.raw.prepare('INSERT INTO prototype_found VALUES (?)').run(publish('found'));
    publish('added');
    const origin = new Map(database.allPublicIdeas().map((idea) => [idea.sourceUrl, idea.trust.submission]));
    expect(origin.get('https://example.org/found')).toBe('found_publicly');
    expect(origin.get('https://example.org/added')).toBe('legacy_unverified_submitter');
    database.close();
  });

  it('refuses unusable questions and limits how often one network may ask', async () => {
    const { app } = await runtime();
    await request(app).post('/api/find').send({ text: 'short' }).expect(400);
    await request(app).post('/api/find').send({ text: 'x'.repeat(401) }).expect(400);
    await request(app).post('/api/find').send({ text: 'a valid question', extra: true }).expect(400);
    for (let index = 0; index < 12; index += 1) await request(app).post('/api/find').send({ text: 'a valid question' }).expect(200);
    await request(app).post('/api/find').send({ text: 'a valid question' }).expect(429);
  });

  it('keeps nothing a visitor typed', async () => {
    const { app, database } = await runtime();
    const text = 'zebrafinch secret plan nobody should keep';
    await request(app).post('/api/find').send({ text }).expect(200);
    await request(app).post('/api/find/check').send({ text }).expect(200);
    expect(database.raw.serialize().includes(Buffer.from('zebrafinch'))).toBe(false);
  });

  it('places the same projects in the same spots every time', async () => {
    const { database } = await runtime(undefined, 7);
    const build = () => new IdeaFinder(database, new FixtureEmbeddingProvider(), new FixtureRelationJudge()).landscape();
    const first = build();
    expect(first.points).toHaveLength(21);
    expect(first.points.every((point) => point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1)).toBe(true);
    expect(build()).toEqual(first);
  });
});

describe('OllamaRelationJudge', () => {
  const judge = new OllamaRelationJudge({ ollamaUrl: 'http://ollama.test', ollamaModel: 'm', aiTimeoutMs: 1000 });
  const candidates = [{ title: 'A', summary: 'a' }, { title: 'B', summary: 'b' }];
  const confirmed = (value: string) => ({ visitor_wants: 'x', project_does: 'y', answer: value });
  const answers = (...bodies: object[]) => {
    const queue = bodies.map((body) => JSON.stringify(body));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ message: { content: queue.shift() } }))));
  };
  const answer = (content: string) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ message: { content } }))));

  it('never presents a project the model skipped as a match', async () => {
    answers({ results: [{ number: 2, what_it_does: 'b', relation: 'same' }, { number: 9, what_it_does: 'x', relation: 'same' }] }, confirmed('yes'));
    expect(await judge.judge('text', candidates)).toEqual(['different', 'same']);
  });

  it('only calls a project the same after a second look at it alone', async () => {
    const both = { results: [{ number: 1, what_it_does: 'a', relation: 'related' }, { number: 2, what_it_does: 'b', relation: 'same' }] };
    answers(both, confirmed('no'), confirmed('partly'));
    expect(await judge.judge('text', candidates)).toEqual(['different', 'related']);
  });

  it('reports unusable model output instead of guessing', async () => {
    answer('not json');
    await expect(judge.judge('text', candidates)).rejects.toMatchObject({ code: 'INVALID_AI_OUTPUT' });
  });

  it('counts matches into a verdict', () => {
    const of = (...relations: Array<'same' | 'related' | 'different'>) => verdictFor(relations.map((relation) => ({ relation })));
    expect([of('same'), of('same', 'same', 'same'), of('related', 'different'), of('different'), of()])
      .toEqual(['exists', 'crowded', 'related', 'open', 'open']);
    expect(NEIGHBOUR_COUNT).toBe(6);
  });
});
