import type { AppConfig } from './config.js';
import type { ClientLimitRow, IdeaDatabase } from './database.js';
import { AppError } from './errors.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const RETENTION_MS = 32 * DAY_MS;

export class AbuseGuard {
  constructor(
    private readonly database: IdeaDatabase,
    private readonly policy: Pick<AppConfig, 'hourlyLimit' | 'dailyLimit'>,
  ) {}

  private row(clientKey: string, now: number): ClientLimitRow {
    const stored = this.database.getClientLimit(clientKey);
    if (!stored) {
      return {
        client_key: clientKey,
        hour_started_at: now,
        hour_count: 0,
        day_started_at: now,
        day_count: 0,
        abuse_score: 0,
        block_level: 0,
        blocked_until: null,
        expires_at: now + RETENTION_MS,
      };
    }
    if (now - stored.hour_started_at >= HOUR_MS) {
      stored.hour_started_at = now;
      stored.hour_count = 0;
    }
    if (now - stored.day_started_at >= DAY_MS) {
      stored.day_started_at = now;
      stored.day_count = 0;
    }
    return stored;
  }

  checkAndConsume(clientKey: string, now = Date.now()): void {
    const row = this.row(clientKey, now);
    if (row.blocked_until !== null && row.blocked_until > now) {
      throw new AppError(
        'TEMPORARILY_BLOCKED',
        'Submissions from this network are temporarily paused because of repeated abuse.',
        429,
        Math.max(1, Math.ceil((row.blocked_until - now) / 1000)),
      );
    }
    if (row.hour_count >= this.policy.hourlyLimit) {
      throw new AppError(
        'RATE_LIMITED',
        'The hourly submission limit has been reached.',
        429,
        Math.max(1, Math.ceil((row.hour_started_at + HOUR_MS - now) / 1000)),
      );
    }
    if (row.day_count >= this.policy.dailyLimit) {
      throw new AppError(
        'RATE_LIMITED',
        'The daily submission limit has been reached.',
        429,
        Math.max(1, Math.ceil((row.day_started_at + DAY_MS - now) / 1000)),
      );
    }
    row.hour_count += 1;
    row.day_count += 1;
    row.expires_at = now + RETENTION_MS;
    this.database.putClientLimit(row);
  }

  addAbuse(clientKey: string, points = 1, now = Date.now()): ClientLimitRow {
    const row = this.row(clientKey, now);
    row.abuse_score += Math.max(0, Math.floor(points));
    if (row.block_level === 0 && row.abuse_score >= 3) {
      row.block_level = 1;
      row.blocked_until = now + DAY_MS;
    } else if (row.block_level === 1 && row.abuse_score >= 6) {
      row.block_level = 2;
      row.blocked_until = now + 7 * DAY_MS;
    }
    row.expires_at = now + RETENTION_MS;
    this.database.putClientLimit(row);
    return row;
  }

  rewardPublication(clientKey: string, now = Date.now()): void {
    const row = this.database.getClientLimit(clientKey);
    if (!row) return;
    row.abuse_score = Math.max(0, row.abuse_score - 1);
    row.expires_at = now + RETENTION_MS;
    this.database.putClientLimit(row);
  }
}
