import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import type { Request } from 'express';
import type { AccessIdentity } from './auth.js';
import type { IdeaDatabase } from './database.js';
import { AppError } from './errors.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const DEVICE_TTL = 10 * MINUTE;
const POLL_INTERVAL_SECONDS = 5;
export const TOKEN_TTL_DAYS = 90;
const MAX_ACTIVE_TOKENS = 10;
const USER_CODE_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ23456789';

export type ApiTokenView = {
  id: string;
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string;
};

type DeviceRow = {
  id: string;
  user_code: string;
  client_label: string;
  status: 'pending' | 'approved' | 'denied' | 'consumed';
  actor_id: string | null;
  identity_id: string | null;
  created_at: number;
  expires_at: number;
  last_polled_at: number | null;
};

function userCode(): string {
  const bytes = randomBytes(8);
  const chars = [...bytes].map((byte) => USER_CODE_ALPHABET[byte % USER_CODE_ALPHABET.length]);
  return `${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`;
}

export function normalizeUserCode(value: string): string {
  const compact = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return compact.length === 8 ? `${compact.slice(0, 4)}-${compact.slice(4)}` : '';
}

/**
 * Lets a program such as the Idea Map MCP server act for a member without ever seeing their login: the program
 * starts a device login, the member approves it in the browser after the usual email code, and the program then
 * receives a personal access token. Only keyed hashes of device codes and tokens are stored.
 */
export class AgentAccess {
  private readonly starts = new Map<string, { windowStart: number; count: number }>();

  constructor(private readonly database: IdeaDatabase, private readonly secret: string) {}

  private get raw() {
    return this.database.raw;
  }

  private hash(kind: string, value: string): string {
    return createHmac('sha256', this.secret).update(`${kind}\0${value}`).digest('hex');
  }

  /** Ten device logins per client network and hour; kept in memory only. */
  private limitStart(clientKey: string, now: number): void {
    const entry = this.starts.get(clientKey);
    if (!entry || now - entry.windowStart > 60 * MINUTE) {
      this.starts.set(clientKey, { windowStart: now, count: 1 });
      if (this.starts.size > 10_000) this.starts.clear();
      return;
    }
    entry.count += 1;
    if (entry.count > 10) throw new AppError('RATE_LIMITED', 'Too many sign-in attempts. Try again later.', 429, 600);
  }

  startDevice(clientLabel: string, clientKey: string, now = Date.now()) {
    this.limitStart(clientKey, now);
    this.raw.prepare("DELETE FROM device_authorizations WHERE expires_at < ?").run(now - DAY);
    const deviceCode = randomBytes(32).toString('base64url');
    let code = userCode();
    while (this.raw.prepare('SELECT 1 FROM device_authorizations WHERE user_code = ?').get(code)) code = userCode();
    this.raw.prepare(`
      INSERT INTO device_authorizations (id, device_code_hash, user_code, client_label, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(randomUUID(), this.hash('device', deviceCode), code, clientLabel, now, now + DEVICE_TTL);
    return { deviceCode, userCode: code, expiresIn: DEVICE_TTL / 1000, interval: POLL_INTERVAL_SECONDS };
  }

  private deviceByUserCode(value: string, now: number): DeviceRow {
    const code = normalizeUserCode(value);
    const row = code
      ? this.raw.prepare('SELECT * FROM device_authorizations WHERE user_code = ?').get(code) as DeviceRow | undefined
      : undefined;
    if (!row || row.expires_at < now) throw new AppError('NOT_FOUND', 'This code is unknown or expired. Start the sign-in again.', 404);
    return row;
  }

  describeDevice(value: string, now = Date.now()) {
    const row = this.deviceByUserCode(value, now);
    return {
      userCode: row.user_code,
      clientLabel: row.client_label,
      status: row.status,
      expiresAt: new Date(row.expires_at).toISOString(),
    };
  }

  decideDevice(value: string, actorId: string, identity: AccessIdentity, approve: boolean, now = Date.now()) {
    const row = this.deviceByUserCode(value, now);
    if (row.status !== 'pending') throw new AppError('DEVICE_ALREADY_DECIDED', 'This sign-in was already answered.', 409);
    const identityRow = this.raw.prepare(`
      SELECT id FROM auth_identities WHERE provider = ? AND issuer = ? AND subject = ? AND actor_id = ?
    `).get(identity.provider, identity.issuer, identity.subject, actorId) as { id: string } | undefined;
    if (!identityRow) throw new AppError('ACCOUNT_UNAVAILABLE', 'The account could not be loaded.', 503);
    this.raw.prepare(`
      UPDATE device_authorizations SET status = ?, actor_id = ?, identity_id = ? WHERE id = ?
    `).run(approve ? 'approved' : 'denied', approve ? actorId : null, approve ? identityRow.id : null, row.id);
    return this.describeDevice(value, now);
  }

  /** The program's poll: pending, denied, expired, or once approved the token, which is returned exactly once. */
  pollDevice(deviceCode: string, now = Date.now()):
    | { status: 'pending' | 'denied' | 'expired' }
    | { status: 'approved'; accessToken: string; expiresAt: string } {
    const row = this.raw.prepare('SELECT * FROM device_authorizations WHERE device_code_hash = ?')
      .get(this.hash('device', deviceCode)) as DeviceRow | undefined;
    if (!row || row.status === 'consumed' || row.expires_at < now) return { status: 'expired' };
    if (row.last_polled_at && now - row.last_polled_at < (POLL_INTERVAL_SECONDS - 1) * 1000) {
      throw new AppError('RATE_LIMITED', 'Poll every five seconds.', 429, POLL_INTERVAL_SECONDS);
    }
    this.raw.prepare('UPDATE device_authorizations SET last_polled_at = ? WHERE id = ?').run(now, row.id);
    if (row.status === 'pending') return { status: 'pending' };
    if (row.status === 'denied') return { status: 'denied' };
    const token = `imt_${randomBytes(32).toString('base64url')}`;
    const expiresAt = now + TOKEN_TTL_DAYS * DAY;
    this.raw.transaction(() => {
      const active = this.raw.prepare(`
        SELECT id FROM api_tokens WHERE actor_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY created_at
      `).all(row.actor_id, now) as Array<{ id: string }>;
      for (const old of active.slice(0, Math.max(0, active.length - MAX_ACTIVE_TOKENS + 1))) {
        this.raw.prepare('UPDATE api_tokens SET revoked_at = ? WHERE id = ?').run(now, old.id);
      }
      this.raw.prepare(`
        INSERT INTO api_tokens (id, actor_id, identity_id, label, token_hash, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(randomUUID(), row.actor_id, row.identity_id, row.client_label, this.hash('token', token), now, expiresAt);
      this.raw.prepare("UPDATE device_authorizations SET status = 'consumed' WHERE id = ?").run(row.id);
    })();
    return { status: 'approved', accessToken: token, expiresAt: new Date(expiresAt).toISOString() };
  }

  /** Resolves `Authorization: Bearer imt_…` to the member's verified identity, as if they had signed in. */
  authenticate(request: Request, now = Date.now()): AccessIdentity {
    const header = request.get('authorization') ?? '';
    const match = /^Bearer (imt_[A-Za-z0-9_-]{20,80})$/.exec(header);
    if (!match) throw new AppError('TOKEN_REQUIRED', 'Send a personal access token: Authorization: Bearer imt_…', 401);
    const row = this.raw.prepare(`
      SELECT t.id, t.last_used_at, i.provider, i.issuer, i.subject, i.verified_email FROM api_tokens t
      JOIN auth_identities i ON i.id = t.identity_id
      WHERE t.token_hash = ? AND t.revoked_at IS NULL AND t.expires_at > ?
    `).get(this.hash('token', match[1]), now) as {
      id: string; last_used_at: number | null; provider: string; issuer: string; subject: string; verified_email: string | null;
    } | undefined;
    if (!row || !row.verified_email) {
      throw new AppError('TOKEN_INVALID', 'This access token is unknown, expired or revoked. Sign in again.', 401);
    }
    if (!row.last_used_at || now - row.last_used_at > MINUTE) {
      this.raw.prepare('UPDATE api_tokens SET last_used_at = ? WHERE id = ?').run(now, row.id);
    }
    return {
      provider: row.provider as AccessIdentity['provider'],
      issuer: row.issuer,
      subject: row.subject,
      email: row.verified_email,
    };
  }

  /** Revokes the token this request presents; used by a program to sign itself out. */
  revokePresented(request: Request, now = Date.now()): boolean {
    const match = /^Bearer (imt_[A-Za-z0-9_-]{20,80})$/.exec(request.get('authorization') ?? '');
    if (!match) return false;
    return this.raw.prepare('UPDATE api_tokens SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL')
      .run(now, this.hash('token', match[1])).changes === 1;
  }

  listTokens(actorId: string, now = Date.now()): ApiTokenView[] {
    return (this.raw.prepare(`
      SELECT id, label, created_at, last_used_at, expires_at FROM api_tokens
      WHERE actor_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY created_at DESC
    `).all(actorId, now) as Array<{ id: string; label: string; created_at: number; last_used_at: number | null; expires_at: number }>)
      .map((row) => ({
        id: row.id,
        label: row.label,
        createdAt: new Date(row.created_at).toISOString(),
        lastUsedAt: row.last_used_at ? new Date(row.last_used_at).toISOString() : null,
        expiresAt: new Date(row.expires_at).toISOString(),
      }));
  }

  revokeToken(actorId: string, tokenId: string, now = Date.now()): boolean {
    return this.raw.prepare('UPDATE api_tokens SET revoked_at = ? WHERE id = ? AND actor_id = ? AND revoked_at IS NULL')
      .run(now, tokenId, actorId).changes === 1;
  }

  /** Revoked and expired tokens are removed after 30 days; finished device logins after a day. */
  applyRetention(now = Date.now()): void {
    this.raw.prepare('DELETE FROM api_tokens WHERE COALESCE(revoked_at, expires_at) < ?').run(now - 30 * DAY);
    this.raw.prepare('DELETE FROM device_authorizations WHERE expires_at < ?').run(now - DAY);
  }
}
