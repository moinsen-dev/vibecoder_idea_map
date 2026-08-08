import { describe, expect, it } from 'vitest';
import { CsrfService } from './csrf.js';
import type { AccessIdentity } from './auth.js';

const identity: AccessIdentity = {
  provider: 'cloudflare-access',
  issuer: 'https://moinsen.cloudflareaccess.com',
  subject: 'stable-subject',
  email: 'member@example.org',
};

describe('actor-bound CSRF tokens', () => {
  it('accepts the matching identity before expiry', () => {
    const service = new CsrfService({
      secret: 'csrf-secret-at-least-32-characters',
      publicOrigin: 'https://ideamap.example',
      csrfTtlSeconds: 600,
    });
    const token = service.issue(identity, 1_000);
    expect(() => service.verify(token, identity, 600_999)).not.toThrow();
    expect(() => service.verify(token, identity, 601_000)).toThrow(/Refresh/);
  });

  it('rejects expiry, tampering, and a different subject', () => {
    const service = new CsrfService({
      secret: 'csrf-secret-at-least-32-characters',
      publicOrigin: 'https://ideamap.example',
      csrfTtlSeconds: 60,
    });
    const token = service.issue(identity, 1_000);
    expect(() => service.verify(token, identity, 61_001)).toThrow(/Refresh/);
    expect(() => service.verify(`${token}x`, identity, 2_000)).toThrow(/Refresh/);
    expect(() => service.verify(token, { ...identity, subject: 'other' }, 2_000)).toThrow(/Refresh/);
  });
});
