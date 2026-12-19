import { describe, expect, it } from 'vitest';
import { IdeaDatabase } from './database.js';
import { enqueueOperatorSources, operatorClientKey, operatorStatus, OPERATOR_BATCH_LIMIT } from './operator-ingest.js';

const options = { secret: 'test-secret-with-enough-length-0000', queueLimit: 25 };

describe('operator ingest', () => {
  it('queues public sources once and keeps URL policy and deduplication', () => {
    const database = new IdeaDatabase(':memory:', false);
    const results = enqueueOperatorSources(database, [
      'https://example.org/project',
      'https://example.org/project#readme',
      'ftp://example.org/file',
      '# comment',
      '',
    ], options);
    expect(results.map((result) => result.status)).toEqual(['queued', 'duplicate', 'invalid']);
    expect(results[2].error).toBeTruthy();
    expect(database.countActiveQueue()).toBe(1);
    const status = operatorStatus(database, options.secret) as Array<{ status: string }>;
    expect(status).toHaveLength(1);
    expect(status[0].status).toBe('queued');
    database.close();
  });

  it('uses a keyed pseudonymous client key and bounds batch and queue size', () => {
    const database = new IdeaDatabase(':memory:', false);
    expect(operatorClientKey(options.secret)).toMatch(/^[0-9a-f]{64}$/);
    const tooMany = Array.from({ length: OPERATOR_BATCH_LIMIT + 1 }, (_, index) => `https://example.org/p${index}`);
    expect(() => enqueueOperatorSources(database, tooMany, options)).toThrow(/At most/);
    const results = enqueueOperatorSources(database, ['https://a.example.org/', 'https://b.example.org/'], { ...options, queueLimit: 1 });
    expect(results.map((result) => result.error ?? result.status)).toEqual(['queued', 'QUEUE_FULL']);
    database.close();
  });
});
