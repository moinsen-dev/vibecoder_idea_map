import { describe, expect, it } from 'vitest';
import { AppError } from './errors.js';
import { assertSafeAddresses, assertSafeRedirect, isSafeAddress, normalizePublicUrl } from './url-policy.js';

describe('URL policy', () => {
  it('canonicalizes safe URLs and removes tracking data', () => {
    expect(normalizePublicUrl('HTTPS://Example.COM:443/path?utm_source=x&b=2&a=1#part').toString())
      .toBe('https://example.com/path?a=1&b=2');
  });

  it.each([
    'http://user:password@example.com',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'not a url',
  ])('rejects disallowed URL %s', (value) => {
    expect(() => normalizePublicUrl(value)).toThrow(AppError);
  });

  it.each([
    '127.0.0.1', '0.0.0.0', '10.1.2.3', '172.16.9.1', '192.168.1.1',
    '169.254.169.254', '224.0.0.1', '192.0.2.1', '::', '::1', 'fe80::1',
    'fc00::1', 'ff02::1', '2001:db8::1', '::ffff:127.0.0.1',
  ])('rejects non-public address %s', (address) => {
    expect(isSafeAddress(address)).toBe(false);
  });

  it.each(['1.1.1.1', '8.8.8.8', '2606:4700:4700::1111'])('accepts public address %s', (address) => {
    expect(isSafeAddress(address)).toBe(true);
  });

  it('rejects a DNS answer set if any result is unsafe', () => {
    expect(() => assertSafeAddresses(['93.184.216.34', '127.0.0.1'])).toThrowError(/non-public/);
    expect(() => assertSafeAddresses([])).toThrowError(/non-public/);
  });

  it('rejects HTTPS downgrade redirects', () => {
    expect(() => assertSafeRedirect(new URL('https://example.com'), new URL('http://example.com')))
      .toThrowError(/may not redirect/);
    expect(() => assertSafeRedirect(new URL('http://example.com'), new URL('https://example.com')))
      .not.toThrow();
  });
});
