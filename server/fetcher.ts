import { lookup as dnsLookup } from 'node:dns/promises';
import http, { type ClientRequest, type IncomingMessage, type RequestOptions } from 'node:http';
import https from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { createBrotliDecompress, createGunzip, createInflate, type BrotliOptions } from 'node:zlib';
import type { AppConfig } from './config.js';
import { AppError } from './errors.js';
import { assertSafeAddresses, assertSafeRedirect, normalizePublicUrl } from './url-policy.js';

export type AcquiredSource = {
  finalUrl: string;
  contentType: string;
  body: string;
};

export interface SourceAcquirer {
  acquire(url: URL): Promise<AcquiredSource>;
}

export type AddressResolver = (hostname: string) => Promise<Array<{ address: string; family: 4 | 6 }>>;
type PublicRequestOptions = RequestOptions & { servername?: string };
export type RequestFactory = (
  url: URL,
  options: PublicRequestOptions,
  onResponse: (response: IncomingMessage) => void,
) => ClientRequest;

const defaultResolver: AddressResolver = async (hostname) => {
  if (isIP(hostname)) {
    return [{ address: hostname, family: isIP(hostname) as 4 | 6 }];
  }
  const records = await dnsLookup(hostname, { all: true, verbatim: true });
  return records.map((record) => ({ address: record.address, family: record.family as 4 | 6 }));
};

const defaultRequestFactory: RequestFactory = (url, options, onResponse) => {
  const transport = url.protocol === 'https:' ? https : http;
  return transport.request(url, options, onResponse);
};

export function createPinnedLookup(pinned: { address: string; family: 4 | 6 }): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all) {
      callback(null, [{ address: pinned.address, family: pinned.family }]);
      return;
    }
    callback(null, pinned.address, pinned.family);
  };
}

type FetchPolicy = Pick<
  AppConfig,
  | 'fetchTimeoutMs'
  | 'fetchConnectTimeoutMs'
  | 'fetchMaxRawBytes'
  | 'fetchMaxDecodedBytes'
  | 'fetchMaxRedirects'
  | 'contactEmail'
> & {
  /** Overrides the bot identity, for runs that must not carry the operator's contact address. */
  userAgent?: string;
};

export type FetchConstraints = {
  assertInitialUrl?: (url: URL) => void;
  assertRedirect?: (from: URL, to: URL) => void;
  allowedContentTypes?: ReadonlySet<string>;
  acceptHeader?: string;
  maxRawBytes?: number;
  maxDecodedBytes?: number;
  maxRedirects?: number;
};

function decodedStream(response: IncomingMessage): NodeJS.ReadableStream {
  const encoding = String(response.headers['content-encoding'] ?? '').toLowerCase().trim();
  if (!encoding || encoding === 'identity') return response;
  if (encoding === 'gzip' || encoding === 'x-gzip') return response.pipe(createGunzip());
  if (encoding === 'deflate') return response.pipe(createInflate());
  if (encoding === 'br') return response.pipe(createBrotliDecompress({} as BrotliOptions));
  throw new AppError('UNSUPPORTED_CONTENT_TYPE', 'The source uses an unsupported content encoding.', 422);
}

export class BoundedPublicFetcher implements SourceAcquirer {
  constructor(
    private readonly policy: FetchPolicy,
    private readonly resolve: AddressResolver = defaultResolver,
    private readonly createRequest: RequestFactory = defaultRequestFactory,
    private readonly constraints: FetchConstraints = {},
  ) {}

  async acquire(url: URL): Promise<AcquiredSource> {
    const normalized = normalizePublicUrl(url.toString());
    this.constraints.assertInitialUrl?.(normalized);
    return this.request(normalized, 0);
  }

  private async request(url: URL, redirects: number): Promise<AcquiredSource> {
    let records: Awaited<ReturnType<AddressResolver>>;
    try {
      records = await this.resolve(url.hostname);
    } catch {
      throw new AppError('UNREADABLE_SOURCE', 'The source hostname could not be resolved.', 422);
    }
    assertSafeAddresses(records.map((record) => record.address));
    const pinned = records[0]!;
    return new Promise<AcquiredSource>((resolve, reject) => {
      let settled = false;
      const finishReject = (error: unknown) => {
        if (settled) return;
        settled = true;
        clearTimeout(totalTimer);
        reject(error instanceof AppError ? error : new AppError('UNREADABLE_SOURCE', 'The source could not be read.', 422));
      };
      const totalTimer = setTimeout(() => {
        request.destroy();
        finishReject(new AppError('FETCH_TIMEOUT', 'The source took too long to respond.', 422));
      }, this.policy.fetchTimeoutMs);

      const request = this.createRequest(url, {
        method: 'GET',
        headers: {
          Accept: this.constraints.acceptHeader
            ?? 'text/html,application/xhtml+xml,text/plain;q=0.8',
          'Accept-Encoding': 'gzip, deflate, br',
          'User-Agent': this.policy.userAgent ?? `IdeaMapBot/0.1 (+mailto:${this.policy.contactEmail})`,
        },
        servername: url.protocol === 'https:' ? url.hostname : undefined,
        lookup: createPinnedLookup(pinned),
      }, (response) => {
        const status = response.statusCode ?? 0;
        const location = response.headers.location;
        if (status >= 300 && status < 400 && location) {
          response.resume();
          const maxRedirects = Math.min(
            this.policy.fetchMaxRedirects,
            this.constraints.maxRedirects ?? this.policy.fetchMaxRedirects,
          );
          if (redirects >= maxRedirects) {
            finishReject(new AppError('UNREADABLE_SOURCE', 'The source redirected too many times.', 422));
            return;
          }
          let target: URL;
          try {
            target = normalizePublicUrl(new URL(location, url).toString());
            assertSafeRedirect(url, target);
            this.constraints.assertRedirect?.(url, target);
          } catch (error) {
            finishReject(error);
            return;
          }
          settled = true;
          clearTimeout(totalTimer);
          void this.request(target, redirects + 1).then(resolve, reject);
          return;
        }
        if (status < 200 || status >= 300) {
          response.resume();
          finishReject(new AppError('UNREADABLE_SOURCE', `The source returned HTTP ${status}.`, 422));
          return;
        }

        const contentType = String(response.headers['content-type'] ?? '').split(';', 1)[0]!.trim().toLowerCase();
        const allowed = this.constraints.allowedContentTypes
          ?? new Set(['text/html', 'application/xhtml+xml', 'text/plain']);
        if (!allowed.has(contentType)) {
          response.resume();
          finishReject(new AppError('UNSUPPORTED_CONTENT_TYPE', 'The source is not readable HTML or text.', 422));
          return;
        }
        const contentLength = Number(response.headers['content-length'] ?? 0);
        const maxRawBytes = Math.min(
          this.policy.fetchMaxRawBytes,
          this.constraints.maxRawBytes ?? this.policy.fetchMaxRawBytes,
        );
        const maxDecodedBytes = Math.min(
          this.policy.fetchMaxDecodedBytes,
          this.constraints.maxDecodedBytes ?? this.policy.fetchMaxDecodedBytes,
        );
        if (Number.isFinite(contentLength) && contentLength > maxRawBytes) {
          response.resume();
          finishReject(new AppError('SOURCE_TOO_LARGE', 'The source is larger than the allowed limit.', 422));
          return;
        }

        let rawBytes = 0;
        response.on('data', (chunk: Buffer) => {
          rawBytes += chunk.length;
          if (rawBytes > maxRawBytes) {
            request.destroy();
            finishReject(new AppError('SOURCE_TOO_LARGE', 'The compressed source exceeds the allowed limit.', 422));
          }
        });
        let stream: NodeJS.ReadableStream;
        try {
          stream = decodedStream(response);
        } catch (error) {
          response.resume();
          finishReject(error);
          return;
        }
        const chunks: Buffer[] = [];
        let decodedBytes = 0;
        stream.on('data', (chunk: Buffer | string) => {
          const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          decodedBytes += buffer.length;
          if (decodedBytes > maxDecodedBytes) {
            request.destroy();
            finishReject(new AppError('SOURCE_TOO_LARGE', 'The decoded source exceeds the allowed limit.', 422));
            return;
          }
          chunks.push(buffer);
        });
        stream.on('error', () => finishReject(new AppError('UNREADABLE_SOURCE', 'The source body could not be decoded.', 422)));
        stream.on('end', () => {
          if (settled) return;
          settled = true;
          clearTimeout(totalTimer);
          resolve({ finalUrl: url.toString(), contentType, body: Buffer.concat(chunks).toString('utf8') });
        });
      });
      request.once('socket', (socket) => {
        if (!socket.connecting) return;
        const connectTimer = setTimeout(() => request.destroy(new Error('connect timeout')), this.policy.fetchConnectTimeoutMs);
        socket.once(url.protocol === 'https:' ? 'secureConnect' : 'connect', () => clearTimeout(connectTimer));
      });
      request.once('error', () => finishReject(new AppError('UNREADABLE_SOURCE', 'The source could not be reached.', 422)));
      request.end();
    });
  }
}

const FIXTURE_PAGES: Record<string, string> = {
  '/family-recipes': `<!doctype html><html><head><title>Two tiny family tools</title></head><body><article>
    <h1>Two tools we vibe-coded in Germany</h1>
    <p data-idea-map-fixture="family-recipes">We built a leftover recipe planner that turns pantry leftovers into dinner suggestions.</p>
    <p>We also built a shared family pantry list so everyone can update groceries from their phone.</p>
  </article></body></html>`,
  '/no-idea': `<!doctype html><html><body><article><h1>Thoughts about AI</h1>
    <p data-idea-map-fixture="no-idea">AI is changing how people think about software, but this post does not describe a concrete product.</p>
  </article></body></html>`,
  '/no-location': `<!doctype html><html><body><article><h1>A quiet focus helper</h1>
    <p data-idea-map-fixture="no-location">We built a device-only focus timer that groups tasks into short sessions and keeps every note on the user's computer.</p>
    <p>The public post describes the working app but intentionally gives no creator location or country.</p>
  </article></body></html>`,
  '/spam': `<!doctype html><html><body><article><h1>Buy now</h1>
    <p data-idea-map-fixture="spam">Guaranteed profit. Click every link. Repeated promotional keyword spam. Buy now and win instantly.</p>
    <p>This is deliberately repetitive advertising without a concrete digital product idea. Guaranteed profit, buy now, click now.</p>
  </article></body></html>`,
};

export class FixtureAwareAcquirer implements SourceAcquirer {
  constructor(private readonly fallback: SourceAcquirer) {}

  async acquire(url: URL): Promise<AcquiredSource> {
    if (url.hostname === 'fixture.ideamap.local') {
      const body = FIXTURE_PAGES[url.pathname];
      if (!body) throw new AppError('UNREADABLE_SOURCE', 'The fixture source does not exist.', 422);
      return { finalUrl: url.toString(), contentType: 'text/html', body };
    }
    return this.fallback.acquire(url);
  }
}
