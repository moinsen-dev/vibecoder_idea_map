import type { AccessIdentity } from './auth.js';
import type { AppConfig } from './config.js';
import type { PublicActor, SourceRelation, SubmissionRow } from './database.js';
import { IdeaDatabase } from './database.js';
import type { AbuseGuard } from './abuse.js';
import { isDisposableEmail } from 'disposable-email-domains-js';
import { AppError } from './errors.js';
import type { MemberAccount, MemberLimitRow } from './trust-types.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const RETENTION_MS = 32 * DAY_MS;

export type PrivateMemberSession = {
  actor: { id: string; email: string };
  account: MemberAccount;
  policies: { terms: boolean; privacy: boolean; adult: boolean };
  policyVersions: AppConfig['policyVersions'];
  canPublish: boolean;
};

/** Accounts are only as strong as their inbox: addresses from known throwaway providers never activate or publish. */
export function assertPersonalEmail(email: string): void {
  if (isDisposableEmail(email)) {
    throw new AppError(
      'DISPOSABLE_EMAIL',
      'Disposable email addresses cannot be used for an account. Sign in with a personal or work address.',
      422,
    );
  }
}

export class MemberService {
  constructor(
    private readonly database: IdeaDatabase,
    private readonly abuse: AbuseGuard,
    private readonly config: Pick<AppConfig, 'policyVersions' | 'queueLimit' | 'unlimitedSubmitterDomains'>,
  ) {}

  session(actor: PublicActor, identity: AccessIdentity): PrivateMemberSession {
    const account = this.database.getMemberAccount(actor.id);
    if (!account) throw new AppError('ACCOUNT_UNAVAILABLE', 'The account could not be loaded.', 503);
    const rows = this.database.raw.prepare(`
      SELECT event_type, policy_version FROM account_policy_events
      WHERE actor_id = ? AND event_type IN ('terms_accepted', 'privacy_acknowledged', 'adult_declared')
    `).all(actor.id) as Array<{ event_type: string; policy_version: string }>;
    const accepted = new Set(rows.map((row) => `${row.event_type}\0${row.policy_version}`));
    const policies = {
      terms: accepted.has(`terms_accepted\0${this.config.policyVersions.terms}`),
      privacy: accepted.has(`privacy_acknowledged\0${this.config.policyVersions.privacy}`),
      adult: accepted.has(`adult_declared\0${this.config.policyVersions.adult}`),
    };
    return {
      actor: { id: actor.id, email: identity.email },
      account,
      policies,
      policyVersions: this.config.policyVersions,
      canPublish: account.status === 'active' && policies.terms && policies.privacy && policies.adult,
    };
  }

  activate(actor: PublicActor, identity: AccessIdentity, versions: AppConfig['policyVersions'], now = Date.now()): PrivateMemberSession {
    if (versions.terms !== this.config.policyVersions.terms
      || versions.privacy !== this.config.policyVersions.privacy
      || versions.adult !== this.config.policyVersions.adult) {
      throw new AppError('POLICY_VERSION_MISMATCH', 'Refresh the account setup and accept the current policies.', 409);
    }
    assertPersonalEmail(identity.email);
    try {
      this.database.activateMember(actor.id, versions, now);
    } catch (error) {
      throw new AppError('ACCOUNT_NOT_ACTIVATABLE', error instanceof Error ? error.message : 'The account cannot be activated.', 409);
    }
    return this.session(actor, identity);
  }

  requirePublishable(actor: PublicActor, identity: AccessIdentity): PrivateMemberSession {
    const session = this.session(actor, identity);
    assertPersonalEmail(identity.email);
    if (session.account.status === 'suspended') {
      throw new AppError('ACCOUNT_SUSPENDED', 'This account is paused. Review or appeal the account restriction.', 403);
    }
    if (!session.canPublish) {
      throw new AppError('ACCOUNT_ACTIVATION_REQUIRED', 'Accept the current account policies before publishing.', 403);
    }
    return session;
  }

  private memberLimit(actorId: string, now: number): MemberLimitRow {
    const stored = this.database.getMemberLimit(actorId);
    if (!stored) {
      return {
        actor_id: actorId,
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

  private consumeMemberLimit(account: MemberAccount, now: number): void {
    const row = this.memberLimit(account.actorId, now);
    const limits = account.limitTier === 'restricted'
      ? { hour: 1, day: 3 }
      : { hour: 3, day: 10 };
    if (row.blocked_until !== null && row.blocked_until > now) {
      throw new AppError(
        'MEMBER_TEMPORARILY_BLOCKED',
        'This member account is temporarily paused from submitting.',
        429,
        Math.max(1, Math.ceil((row.blocked_until - now) / 1000)),
      );
    }
    if (row.hour_count >= limits.hour) {
      throw new AppError(
        'MEMBER_RATE_LIMITED',
        'The member hourly submission limit has been reached.',
        429,
        Math.max(1, Math.ceil((row.hour_started_at + HOUR_MS - now) / 1000)),
      );
    }
    if (row.day_count >= limits.day) {
      throw new AppError(
        'MEMBER_RATE_LIMITED',
        'The member daily submission limit has been reached.',
        429,
        Math.max(1, Math.ceil((row.day_started_at + DAY_MS - now) / 1000)),
      );
    }
    row.hour_count += 1;
    row.day_count += 1;
    row.expires_at = now + RETENTION_MS;
    this.database.putMemberLimit(row);
  }

  /** The operator's own verified addresses skip rate limits; the queue, model budget and duplicate checks still apply. */
  isUnlimitedSubmitter(email: string): boolean {
    const domain = email.trim().toLowerCase().split('@').at(-1) ?? '';
    return email.includes('@') && this.config.unlimitedSubmitterDomains.includes(domain);
  }

  queueSubmission(input: {
    actor: PublicActor;
    identity: AccessIdentity;
    canonicalUrl: string;
    sourceDomain: string;
    clientKey: string;
    relation?: SourceRelation | null;
    now?: number;
  }): SubmissionRow {
    const now = input.now ?? Date.now();
    const session = this.requirePublishable(input.actor, input.identity);
    const existing = this.database.findSubmissionByUrl(input.canonicalUrl);
    const retryable = existing?.status === 'ai_unavailable' || existing?.status === 'failed';
    if (existing && !retryable) {
      // Duplicate pressure is a network-abuse signal even though no member or
      // queue capacity is consumed. Keep it outside the successful enqueue
      // transaction so throwing the public conflict does not roll it back.
      this.abuse.addAbuse(input.clientKey, 1, now);
      throw new AppError('DUPLICATE_SUBMISSION', 'This source has already been submitted.', 409);
    }
    return this.database.raw.transaction(() => {
      if (this.database.countActiveQueue() >= this.config.queueLimit) {
        throw new AppError('QUEUE_FULL', 'The local processing queue is full. Try again later.', 503, 60);
      }
      if (!this.isUnlimitedSubmitter(input.identity.email)) {
        this.abuse.checkAndConsume(input.clientKey, now);
        this.consumeMemberLimit(session.account, now);
      }
      if (existing) {
        return this.database.requeueFailedSubmissionForActor(existing.id, input.clientKey, input.actor.id, now, input.relation ?? null);
      }
      return this.database.createSubmissionForActor(
        input.canonicalUrl,
        input.sourceDomain,
        input.clientKey,
        input.actor.id,
        now,
        input.relation ?? null,
      );
    })();
  }
}
