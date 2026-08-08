import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import type { AccessIdentity } from './auth.js';
import type { AppConfig } from './config.js';
import { AppError } from './errors.js';

type CsrfPayload = {
  v: 1;
  issuer: string;
  subject: string;
  expiresAt: number;
  nonce: string;
};

function signature(secret: string, payload: string): Buffer {
  return createHmac('sha256', secret).update('idea-map-csrf-v1\0').update(payload).digest();
}

function reject(): never {
  throw new AppError('CSRF_INVALID', 'Refresh the account session and try again.', 403);
}

export class CsrfService {
  private readonly secret: string;
  private readonly publicOrigin: string;
  private readonly ttlMs: number;

  constructor(config: Pick<AppConfig, 'secret' | 'publicOrigin' | 'csrfTtlSeconds'>) {
    this.secret = config.secret;
    this.publicOrigin = config.publicOrigin;
    this.ttlMs = config.csrfTtlSeconds * 1000;
  }

  issue(identity: AccessIdentity, now = Date.now()): string {
    const payload: CsrfPayload = {
      v: 1,
      issuer: identity.issuer,
      subject: identity.subject,
      expiresAt: now + this.ttlMs,
      nonce: randomBytes(16).toString('base64url'),
    };
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    return `${encoded}.${signature(this.secret, encoded).toString('base64url')}`;
  }

  verify(token: string | undefined, identity: AccessIdentity, now = Date.now()): void {
    if (!token || token.length > 4096) reject();
    const [encoded, provided, extra] = token.split('.');
    if (!encoded || !provided || extra) reject();
    let providedSignature: Buffer;
    let payload: CsrfPayload;
    try {
      providedSignature = Buffer.from(provided, 'base64url');
      payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as CsrfPayload;
    } catch {
      reject();
    }
    const expected = signature(this.secret, encoded);
    if (providedSignature.length !== expected.length || !timingSafeEqual(providedSignature, expected)) reject();
    if (payload.v !== 1 || payload.issuer !== identity.issuer || payload.subject !== identity.subject
      || !Number.isFinite(payload.expiresAt) || payload.expiresAt <= now
      || typeof payload.nonce !== 'string' || payload.nonce.length < 16) reject();
  }

  assertMutation(request: Request, identity: AccessIdentity, now = Date.now()): void {
    if (!request.is('application/json')) {
      throw new AppError('JSON_REQUIRED', 'Account changes require JSON.', 415);
    }
    if (request.get('Origin') !== this.publicOrigin || request.get('Sec-Fetch-Site') !== 'same-origin') {
      throw new AppError('ORIGIN_INVALID', 'Account changes must come from the configured Idea Map origin.', 403);
    }
    this.verify(request.get('X-Idea-Map-CSRF'), identity, now);
  }
}
