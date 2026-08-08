import { afterEach, describe, expect, it } from 'vitest';
import { createIdeaMap } from './app.js';
import { loadConfig } from './config.js';
import { AppError } from './errors.js';
import { FixtureAiProvider } from './ai.js';

const runtimes: Array<ReturnType<typeof createIdeaMap>> = [];
afterEach(async () => Promise.all(runtimes.splice(0).map((runtime) => runtime.close())));

function config() {
  return loadConfig({
    NODE_ENV: 'test', DATABASE_PATH: ':memory:', IDEA_MAP_SEED: '0',
    CLIENT_HASH_SECRET: 'test-client-hash-secret-at-least-32',
    HOURLY_LIMIT: '50', DAILY_LIMIT: '100',
  });
}

describe('submission processing failures', () => {
  it('marks an unreadable source explicitly and never publishes it', async () => {
    const runtime = createIdeaMap({
      config: config(), ai: new FixtureAiProvider(),
      acquirer: { acquire: async () => { throw new AppError('FETCH_TIMEOUT', 'timeout', 422); } },
    });
    runtimes.push(runtime);
    const submission = runtime.database.createSubmission('https://example.org/slow', 'example.org', 'client');
    runtime.processor.wake();
    await runtime.processor.idle();
    expect(runtime.database.getSubmissionRow(submission.id)).toMatchObject({ status: 'unreadable', error_code: 'FETCH_TIMEOUT' });
    expect(runtime.database.listIdeas()).toEqual([]);
  });

  it('keeps model failure distinct from successful processing', async () => {
    const runtime = createIdeaMap({
      config: config(),
      acquirer: { acquire: async (url) => ({
        finalUrl: url.toString(), contentType: 'text/html',
        body: '<html><body><article><h1>Idea</h1><p>' + 'A concrete useful product idea. '.repeat(10) + '</p></article></body></html>',
      }) },
      ai: {
        health: async () => ({ ready: false, provider: 'test' }),
        analyze: async () => { throw new AppError('INVALID_AI_OUTPUT', 'invalid', 503); },
      },
    });
    runtimes.push(runtime);
    const submission = runtime.database.createSubmission('https://example.org/invalid-ai', 'example.org', 'client');
    runtime.processor.wake();
    await runtime.processor.idle();
    expect(runtime.database.getSubmissionRow(submission.id)).toMatchObject({ status: 'ai_unavailable', error_code: 'INVALID_AI_OUTPUT' });
    expect(runtime.database.listIdeas()).toEqual([]);
  });
});
