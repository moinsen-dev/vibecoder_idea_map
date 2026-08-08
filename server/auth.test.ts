import { describe, expect, it } from 'vitest';
import { verifiedEmail } from './auth.js';

describe('verified Access email normalization', () => {
  it('normalizes a bounded mailbox claim', () => {
    expect(verifiedEmail(' Member@Example.ORG ')).toBe('member@example.org');
  });

  it('rejects missing and malformed mailbox claims', () => {
    expect(() => verifiedEmail(null)).toThrow(/verified email/i);
    expect(() => verifiedEmail('not-an-email')).toThrow(/verified email/i);
    expect(() => verifiedEmail(`${'a'.repeat(250)}@example.org`)).toThrow(/verified email/i);
  });
});
