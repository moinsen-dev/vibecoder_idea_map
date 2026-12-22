import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { gzipSync } from 'node:zlib';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { BoundedPublicFetcher, createPinnedLookup, FixtureAwareAcquirer, type RequestFactory } from './fetcher.js';

const policy = {
  // Generous: only the timeout test below is about time, and it sets its own limit.
  fetchTimeoutMs: 2_000,
  fetchConnectTimeoutMs: 50,
  fetchMaxRawBytes: 1000,
  fetchMaxDecodedBytes: 2000,
  fetchMaxRedirects: 2,
  contactEmail: 'test@example.org',
};

const publicResolver = async () => [{ address: '93.184.216.34', family: 4 as const }];

function incoming(statusCode: number, headers: Record<string, string>, chunks: Buffer[] = []): IncomingMessage {
  return Object.assign(Readable.from(chunks), { statusCode, headers }) as unknown as IncomingMessage;
}

function requestFactory(responses: IncomingMessage[]): RequestFactory {
  return (_url, _options, onResponse) => {
    const request = new EventEmitter() as EventEmitter & {
      destroy: ReturnType<typeof vi.fn>;
      end: () => void;
    };
    request.destroy = vi.fn();
    request.end = () => queueMicrotask(() => {
      const response = responses.shift();
      if (response) onResponse(response);
    });
    return request as unknown as ClientRequest;
  };
}

describe('source acquisition boundary', () => {
  it('returns the pinned address in both Node lookup callback modes', () => {
    const lookup = createPinnedLookup({ address: '93.184.216.34', family: 4 });
    const allCallback = vi.fn();
    const singleCallback = vi.fn();

    lookup('example.test', { all: true }, allCallback);
    lookup('example.test', { all: false }, singleCallback);

    expect(allCallback).toHaveBeenCalledWith(null, [{ address: '93.184.216.34', family: 4 }]);
    expect(singleCallback).toHaveBeenCalledWith(null, '93.184.216.34', 4);
  });

  it('rejects DNS rebinding-style mixed public/private answers before connecting', async () => {
    const fetcher = new BoundedPublicFetcher(policy, async () => [
      { address: '93.184.216.34', family: 4 },
      { address: '127.0.0.1', family: 4 },
    ]);
    await expect(fetcher.acquire(new URL('https://example.test')))
      .rejects.toMatchObject({ code: 'URL_POLICY_BLOCKED' });
  });

  it('rejects disallowed MIME types before reading the body', async () => {
    const fetcher = new BoundedPublicFetcher(
      policy,
      publicResolver,
      requestFactory([incoming(200, { 'content-type': 'application/json' }, [Buffer.from('{}')])]),
    );
    await expect(fetcher.acquire(new URL('http://example.test/file.json')))
      .rejects.toMatchObject({ code: 'UNSUPPORTED_CONTENT_TYPE' });
  });

  it('enforces declared and streamed raw byte limits', async () => {
    const declared = new BoundedPublicFetcher(
      { ...policy, fetchMaxRawBytes: 10 },
      publicResolver,
      requestFactory([incoming(200, { 'content-type': 'text/html', 'content-length': '11' })]),
    );
    await expect(declared.acquire(new URL('http://example.test/declared')))
      .rejects.toMatchObject({ code: 'SOURCE_TOO_LARGE' });

    const streamed = new BoundedPublicFetcher(
      { ...policy, fetchMaxRawBytes: 10 },
      publicResolver,
      requestFactory([incoming(200, { 'content-type': 'text/html' }, [Buffer.alloc(6), Buffer.alloc(6)])]),
    );
    await expect(streamed.acquire(new URL('http://example.test/streamed')))
      .rejects.toMatchObject({ code: 'SOURCE_TOO_LARGE' });
  });

  it('enforces the decoded byte limit for compressed responses', async () => {
    const compressed = gzipSync(Buffer.alloc(128, 97));
    const fetcher = new BoundedPublicFetcher(
      { ...policy, fetchMaxRawBytes: 100, fetchMaxDecodedBytes: 64 },
      publicResolver,
      requestFactory([incoming(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' }, [compressed])]),
    );
    await expect(fetcher.acquire(new URL('http://example.test/compressed')))
      .rejects.toMatchObject({ code: 'SOURCE_TOO_LARGE' });
  });

  it('stops redirect chains at the configured limit', async () => {
    const fetcher = new BoundedPublicFetcher(
      { ...policy, fetchMaxRedirects: 1 },
      publicResolver,
      requestFactory([
        incoming(302, { location: '/again' }),
        incoming(302, { location: '/again' }),
      ]),
    );
    await expect(fetcher.acquire(new URL('http://example.test/start')))
      .rejects.toMatchObject({ code: 'UNREADABLE_SOURCE' });
  });

  it('times out a response that never arrives', async () => {
    const neverRespond: RequestFactory = () => {
      const request = new EventEmitter() as EventEmitter & {
        destroy: ReturnType<typeof vi.fn>;
        end: () => void;
      };
      request.destroy = vi.fn();
      request.end = () => undefined;
      return request as unknown as ClientRequest;
    };
    const fetcher = new BoundedPublicFetcher(
      { ...policy, fetchTimeoutMs: 5 },
      publicResolver,
      neverRespond,
    );
    await expect(fetcher.acquire(new URL('http://example.test/slow')))
      .rejects.toMatchObject({ code: 'FETCH_TIMEOUT' });
  });

  it('provides only the explicit fixture pages without network access', async () => {
    const fallback = { acquire: async () => { throw new Error('network must not run'); } };
    const fetcher = new FixtureAwareAcquirer(fallback);
    const source = await fetcher.acquire(new URL('https://fixture.ideamap.local/family-recipes'));
    expect(source.body).toContain('leftover recipe planner');
    await expect(fetcher.acquire(new URL('https://fixture.ideamap.local/missing')))
      .rejects.toMatchObject({ code: 'UNREADABLE_SOURCE' });
    await expect(fetcher.acquire(new URL('https://example.org'))).rejects.toThrow('network must not run');
  });
});
