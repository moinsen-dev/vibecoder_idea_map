import { afterEach, describe, expect, it } from 'vitest';
import { AbuseGuard } from './abuse.js';
import { IdeaDatabase } from './database.js';
import { AppError } from './errors.js';
import { deriveClientKey, normalizeClientAddress } from './ip.js';

const databases: IdeaDatabase[] = [];
function db() {
  const database = new IdeaDatabase(':memory:', false);
  databases.push(database);
  return database;
}
afterEach(() => databases.splice(0).forEach((database) => database.close()));

describe('privacy-preserving client limits', () => {
  it('normalizes IPv6 clients to a stable /64 HMAC key', () => {
    const secret = 'a-test-secret-that-is-long-enough';
    expect(normalizeClientAddress('2001:db8:1234:5678::abcd')).toBe('2001:db8:1234:5678:0:0:0:0/64');
    expect(deriveClientKey('2001:db8:1234:5678::1', secret))
      .toBe(deriveClientKey('2001:db8:1234:5678:ffff::2', secret));
    expect(deriveClientKey('2001:db8:1234:5678::1', secret))
      .not.toContain('2001:db8');
  });

  it('blocks the fourth hourly request and exposes retry timing', () => {
    const guard = new AbuseGuard(db(), { hourlyLimit: 3, dailyLimit: 10 });
    const now = Date.UTC(2026, 7, 7);
    for (let index = 0; index < 3; index += 1) guard.checkAndConsume('client', now + index);
    expect(() => guard.checkAndConsume('client', now + 3)).toThrowError(AppError);
    try {
      guard.checkAndConsume('client', now + 3);
    } catch (error) {
      expect(error).toMatchObject({ code: 'RATE_LIMITED', status: 429 });
      expect((error as AppError).retryAfterSeconds).toBeGreaterThan(0);
    }
  });

  it('blocks the eleventh daily request when the hourly allowance is larger', () => {
    const guard = new AbuseGuard(db(), { hourlyLimit: 20, dailyLimit: 10 });
    const now = Date.UTC(2026, 7, 7);
    for (let index = 0; index < 10; index += 1) guard.checkAndConsume('client', now + index);
    expect(() => guard.checkAndConsume('client', now + 10)).toThrowError(/daily/);
  });

  it('escalates repeated abuse to expiring 24-hour and 7-day blocks', () => {
    const database = db();
    const guard = new AbuseGuard(database, { hourlyLimit: 20, dailyLimit: 20 });
    const now = Date.UTC(2026, 7, 7);
    guard.addAbuse('client', 3, now);
    const first = database.getClientLimit('client')!;
    expect(first.block_level).toBe(1);
    expect(first.blocked_until).toBe(now + 24 * 60 * 60 * 1000);
    expect(() => guard.checkAndConsume('client', now + 1)).toThrowError(/temporarily paused/);

    guard.addAbuse('client', 3, first.blocked_until! + 1);
    const second = database.getClientLimit('client')!;
    expect(second.block_level).toBe(2);
    expect(second.blocked_until).toBe(first.blocked_until! + 1 + 7 * 24 * 60 * 60 * 1000);
  });

  it('stores only the HMAC, never the source IP', () => {
    const database = db();
    const guard = new AbuseGuard(database, { hourlyLimit: 3, dailyLimit: 10 });
    const rawIp = '203.0.113.77';
    const key = deriveClientKey(rawIp, 'another-secret-that-is-long-enough');
    guard.checkAndConsume(key);
    const stored = JSON.stringify(database.raw.prepare('SELECT * FROM client_limits').all());
    expect(stored).not.toContain(rawIp);
    expect(stored).toContain(key);
  });
});
