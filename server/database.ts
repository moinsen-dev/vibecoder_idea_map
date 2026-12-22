import Database from 'better-sqlite3';
import { resolveCity } from './places.js';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { AiIdea, AiOutput } from './ai-schema.js';
import type { AccessIdentity } from './auth.js';
import { runMigrations } from './migrations.js';
import { cosine } from './embeddings.js';

/**
 * Cosine closeness of EmbeddingGemma vectors, measured 2026-12-20 on hand-labelled pairs: the same idea in other
 * words 0.83-0.87 (also across German and English), a related problem 0.67-0.69, unrelated ideas 0.45-0.56.
 */
export const SIMILAR_DESCRIPTION = 0.78;
export const RELATED_DESCRIPTION = 0.65;
import type {
  AccountPolicyEventType,
  ActorDeletionResult,
  ClaimChallenge,
  ClaimTransfer,
  MemberAccount,
  MemberLimitRow,
  ModerationAppeal,
  ProjectClaim,
  ProjectClaimStatus,
} from './trust-types.js';

export type SubmissionStatus =
  | 'queued'
  | 'processing'
  | 'published'
  | 'rejected'
  | 'insufficient_content'
  | 'unreadable'
  | 'ai_unavailable'
  | 'failed';

export type PublicIdea = {
  id: string;
  title: string;
  summary: string;
  category: string;
  type: AiIdea['type'];
  tags: string[];
  country: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  locationConfidence: number;
  confidence: number;
  sourceUrl: string;
  sourceDomain: string;
  publishedAt: string;
  trust: {
    submission: 'legacy_unverified_submitter' | 'verified_member_submitter' | 'reviewed_anonymous_suggestion' | 'found_publicly';
    interpretation: 'ai_generated' | 'submitter_edited';
    claim: 'unclaimed' | 'pending' | 'verified_creator' | 'verified_organization' | 'revoked';
  };
  /** Explicit, time-bounded needs and offers the idea's manager declared; never inferred. */
  needs: NeedKind[];
};

export const NEED_KINDS = [
  'looking_for_testers', 'looking_for_collaborator', 'looking_for_design_partner',
  'looking_for_first_customer', 'looking_for_integration',
  'offering_testing', 'offering_feedback', 'offering_distribution',
  'offering_technical_help', 'offering_integration',
] as const;
export type NeedKind = typeof NEED_KINDS[number];

export type SimilarIdea = PublicIdea & { reasons: string[] };

export type PublicStats = { totalIdeas: number; countries: number; today: number };

export type CountBucket = { key: string; count: number };

/** Database-wide public statistics: every number is a count over published live ideas, nothing about visitors. */
export type PublicStatsDetail = PublicStats & {
  cities: number;
  thisWeek: number;
  byType: CountBucket[];
  byCategory: CountBucket[];
  byCountry: CountBucket[];
  byCity: Array<CountBucket & { country: string }>;
  topTags: CountBucket[];
  weekly: Array<{ weekStart: string; count: number }>;
  newestCountries: Array<{ country: string; firstSeenAt: string }>;
  unlocated: number;
};

export type IdeaQuery = {
  limit?: number;
  before?: number;
  since?: number;
  type?: string;
  category?: string;
  country?: string;
  city?: string;
  tag?: string;
  need?: NeedKind;
  q?: string;
};

export type IdeaEdit = {
  title: string;
  summary: string;
  tags: string[];
  country: string | null;
  city: string | null;
};

export type MemberIdea = PublicIdea & {
  visibility: 'published' | 'archived';
  archivedBy: 'operator' | 'submitter' | null;
  revision: number;
  canManage: boolean;
  /** Speaks for the project: declared it their own, or holds a verified claim. Only then is contact open. */
  isMaker: boolean;
};

export type MemberSubmission = {
  id: string;
  url: string;
  sourceDomain: string;
  status: SubmissionStatus;
  reason: string | null;
  relation: SourceRelation | null;
  createdAt: string;
  updatedAt: string;
  ideas: MemberIdea[];
  refresh: { status: RefreshStatus; resultCode: string | null; updatedAt: string } | null;
};

export type RefreshStatus = 'queued' | 'processing' | 'updated' | 'unchanged' | 'failed';

export type RefreshRequestRow = {
  id: string;
  submission_id: string;
  actor_id: string | null;
  status: RefreshStatus;
  canonical_url: string;
};

/** Escapes LIKE wildcards so a visitor's search text matches literally. */
function likePattern(value: string): string {
  return `%${value.toLowerCase().replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}

type IdeaRow = {
  id: string;
  submission_id: string;
  title: string;
  summary: string;
  category: string;
  type: AiIdea['type'];
  tags_json: string;
  country: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  location_confidence: number;
  confidence: number;
  source_url: string;
  source_domain: string;
  published_at: number;
  interpretation?: 'ai_generated' | 'submitter_edited';
};

export type SubmissionRow = {
  id: string;
  canonical_url: string;
  source_domain: string;
  client_key: string;
  status: SubmissionStatus;
  decision: AiOutput['decision'] | null;
  reason_code: string | null;
  error_code: string | null;
  /** The submitter's own statement about the linked project; null when they have not said. */
  source_relation: SourceRelation | null;
  created_at: number;
  updated_at: number;
};

export type SourceRelation = 'own' | 'found';

export type ClientLimitRow = {
  client_key: string;
  hour_started_at: number;
  hour_count: number;
  day_started_at: number;
  day_count: number;
  abuse_score: number;
  block_level: number;
  blocked_until: number | null;
  expires_at: number;
};

export type PublicationEvent = {
  id: number;
  type: 'ideas.published';
  data: { ideas: PublicIdea[]; stats: PublicStats };
  createdAt: string;
};

export type PublicActor = {
  id: string;
  displayName: string | null;
  email: string | null;
};

export type IdeaClaim = {
  id: string;
  ideaId: string;
  actorId: string;
  role: 'creator';
  status: 'pending' | 'verified' | 'rejected' | 'revoked';
  createdAt: string;
};

export type ConnectionIntent = {
  id: string;
  ideaId: string;
  actorId: string;
  intent: 'test';
  consentStatus: 'granted' | 'revoked';
  createdAt: string;
};

export type IdeaReportKind = 'personal_data' | 'incorrect' | 'rights' | 'illegal' | 'other';

export type IdeaReport = {
  id: string;
  ideaId: string;
  kind: IdeaReportKind;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt: string;
};

export type PendingIdeaReport = IdeaReport & {
  ideaTitle: string;
  sourceUrl: string;
  details: string | null;
  email: string | null;
};

export type ClaimProofContext = {
  claim: ProjectClaim;
  sourceUrl: string;
  sourceDomain: string;
};

export type PendingClaimChallengeRecord = {
  id: string;
  claimId: string;
  method: ClaimChallenge['method'];
  proofUrl: string;
  tokenDigest: string;
  expiresAt: number;
  attempts: number;
};

export type ClaimChallengeFailure = {
  status: 'pending' | 'failed' | 'expired';
  attempts: number;
};

export type ClaimChallengeCompletion = {
  outcome: 'verified' | 'conflict';
  claim: ProjectClaim;
};

export type OrganizationVerificationRecord = {
  id: string;
  organizationActorId: string;
  domain: string;
  method: 'well_known_https' | 'manual_official_url';
  status: 'pending' | 'verified' | 'rejected' | 'revoked';
  decisionCode: string | null;
  createdAt: string;
  updatedAt: string;
  verifiedAt: string | null;
  revokedAt: string | null;
};

export type OrganizationProofContext = {
  verification: OrganizationVerificationRecord;
  proofDigest: string;
  createdAt: number;
};

export type MemberOrganization = {
  id: string;
  displayName: string;
  role: 'owner' | 'admin';
  verification: OrganizationVerificationRecord | null;
};

export type PrivacyHoldRecord = {
  id: string;
  targetKind: 'actor' | 'claim' | 'appeal';
  targetId: string;
  reasonCode: string;
  reviewAt: string;
  expiresAt: string;
  releasedAt: string | null;
  createdAt: string;
};

/** Account-free suggestions per pseudonymous network and day, and the most that may wait unreviewed. */
export const SUGGESTIONS_PER_NETWORK_PER_DAY = 3;
export const SUGGESTION_QUEUE_LIMIT = 200;

export type SuggestionStatus = 'pending' | 'approved' | 'rejected';

export type AnonymousSuggestion = {
  id: string;
  url: string;
  sourceDomain: string;
  status: SuggestionStatus;
  submissionId: string | null;
  createdAt: string;
  reviewedAt: string | null;
};

export type SuggestionReview =
  | { outcome: 'approved'; suggestion: AnonymousSuggestion; submissionId: string }
  | { outcome: 'rejected'; suggestion: AnonymousSuggestion }
  | { outcome: 'duplicate'; suggestion: AnonymousSuggestion; submissionId: string }
  | { outcome: 'not_pending' };

type SuggestionRow = {
  id: string;
  canonical_url: string;
  source_domain: string;
  client_key: string;
  status: SuggestionStatus;
  submission_id: string | null;
  created_at: number;
  reviewed_at: number | null;
};

function toSuggestion(row: SuggestionRow): AnonymousSuggestion {
  return {
    id: row.id,
    url: row.canonical_url,
    sourceDomain: row.source_domain,
    status: row.status,
    submissionId: row.submission_id,
    createdAt: new Date(row.created_at).toISOString(),
    reviewedAt: row.reviewed_at === null ? null : new Date(row.reviewed_at).toISOString(),
  };
}

export type RetentionResult = {
  deletedSubmissions: number;
  anonymizedPublishedSubmissions: number;
  deletedEvents: number;
  deletedInferenceDays: number;
  deletedReports: number;
  deletedClientLimits: number;
  deletedMemberLimits: number;
  deletedClaimChallenges: number;
  redactedClaimEvidence: number;
  redactedOrganizationEvidence: number;
  expiredClaimTransfers: number;
  deletedTerminalClaimTransfers: number;
  deletedTerminalClaims: number;
  deletedTerminalOrganizationVerifications: number;
  deletedRevokedOrganizationMemberships: number;
  deletedAppeals: number;
  deletedAccountActions: number;
  purgedHeldActorTombstones: number;
  deletedOrphanedOrganizations: number;
  deletedPrivacyHolds: number;
  deletedSuggestions: number;
  anonymizedSuggestions: number;
};

function toIdea(row: IdeaRow, trust: PublicIdea['trust'], needs: NeedKind[] = []): PublicIdea {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    category: row.category,
    type: row.type,
    tags: JSON.parse(row.tags_json) as string[],
    country: row.country,
    city: row.city,
    latitude: row.latitude,
    longitude: row.longitude,
    locationConfidence: row.location_confidence,
    confidence: row.confidence,
    sourceUrl: row.source_url,
    sourceDomain: row.source_domain,
    publishedAt: new Date(row.published_at).toISOString(),
    trust,
    needs,
  };
}

function iso(value: number | null): string | null {
  return value === null ? null : new Date(value).toISOString();
}

function toMemberAccount(row: {
  actor_id: string;
  status: MemberAccount['status'];
  limit_tier: MemberAccount['limitTier'];
  suspension_reason_code: string | null;
  suspended_at: number | null;
  created_at: number;
  updated_at: number;
}): MemberAccount {
  return {
    actorId: row.actor_id,
    status: row.status,
    limitTier: row.limit_tier,
    suspensionReasonCode: row.suspension_reason_code,
    suspendedAt: iso(row.suspended_at),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function toProjectClaim(row: {
  id: string;
  idea_id: string;
  claimant_actor_id: string | null;
  claimant_kind: ProjectClaim['claimantKind'];
  claim_kind: ProjectClaim['claimKind'];
  status: ProjectClaimStatus;
  method: string | null;
  decision_code: string | null;
  created_at: number;
  updated_at: number;
  verified_at: number | null;
  revoked_at: number | null;
}): ProjectClaim {
  return {
    id: row.id,
    ideaId: row.idea_id,
    claimantActorId: row.claimant_actor_id,
    claimantKind: row.claimant_kind,
    claimKind: row.claim_kind,
    status: row.status,
    method: row.method,
    decisionCode: row.decision_code,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    verifiedAt: iso(row.verified_at),
    revokedAt: iso(row.revoked_at),
  };
}

function toClaimTransfer(row: {
  id: string;
  source_claim_id: string;
  target_actor_id: string | null;
  status: ClaimTransfer['status'];
  expires_at: number;
  accepted_at: number | null;
  created_at: number;
  updated_at: number;
}): ClaimTransfer {
  return {
    id: row.id,
    sourceClaimId: row.source_claim_id,
    targetActorId: row.target_actor_id,
    status: row.status,
    expiresAt: new Date(row.expires_at).toISOString(),
    acceptedAt: iso(row.accepted_at),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function toOrganizationVerification(row: {
  id: string;
  organization_actor_id: string;
  domain: string;
  method: OrganizationVerificationRecord['method'];
  status: OrganizationVerificationRecord['status'];
  decision_code: string | null;
  created_at: number;
  updated_at: number;
  verified_at: number | null;
  revoked_at: number | null;
}): OrganizationVerificationRecord {
  return {
    id: row.id,
    organizationActorId: row.organization_actor_id,
    domain: row.domain,
    method: row.method,
    status: row.status,
    decisionCode: row.decision_code,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    verifiedAt: iso(row.verified_at),
    revokedAt: iso(row.revoked_at),
  };
}

export class IdeaDatabase {
  readonly raw: Database.Database;
  private readonly includeDemoData: boolean;
  private hasFoundTable: boolean | undefined;

  constructor(path: string, seedData = false) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.raw = new Database(path);
    this.includeDemoData = seedData;
    this.raw.pragma('journal_mode = WAL');
    this.raw.pragma('foreign_keys = ON');
    runMigrations(this.raw);
    if (seedData) this.seed();
  }

  private seed(): void {
    // Match the fixed seed IDs: retention later replaces the '__seed__' client key with 'expired:<id>'.
    const exists = this.raw.prepare("SELECT 1 FROM submissions WHERE id LIKE 'seed-submission-%' LIMIT 1").get();
    if (exists) return;
    const seeds: Array<AiIdea & { url: string }> = [
      {
        title: 'Neighborhood tool library',
        summary: 'A lightweight lending board that helps neighbors share rarely used tools.',
        category: 'Community', type: 'app', tags: ['sharing', 'local'], country: 'DE', city: 'Berlin',
        location_confidence: 0.92, confidence: 0.94, url: 'https://example.org/ideas/tool-library',
      },
      {
        title: 'Quiet route finder',
        summary: 'A route planner that favors calm streets and lower sensory load.',
        category: 'Mobility', type: 'tool', tags: ['maps', 'accessibility'], country: 'NL', city: 'Amsterdam',
        location_confidence: 0.88, confidence: 0.91, url: 'https://example.org/ideas/quiet-routes',
      },
      {
        title: 'Community fridge tracker',
        summary: 'A tiny inventory app for keeping public food-sharing fridges useful.',
        category: 'Climate', type: 'app', tags: ['food', 'sharing'], country: 'BR', city: 'São Paulo',
        location_confidence: 0.9, confidence: 0.93, url: 'https://example.org/ideas/fridge-tracker',
      },
      {
        title: 'Plain-language letter helper',
        summary: 'A private assistant that rewrites official letters into clear everyday language.',
        category: 'Accessibility', type: 'tool', tags: ['language', 'civic'], country: 'GB', city: 'London',
        location_confidence: 0.85, confidence: 0.9, url: 'https://example.org/ideas/letter-helper',
      },
      {
        title: 'Rainwater garden journal',
        summary: 'A simple garden log that estimates collected rainwater and plant needs.',
        category: 'Climate', type: 'experiment', tags: ['garden', 'water'], country: 'US', city: 'Portland',
        location_confidence: 0.84, confidence: 0.89, url: 'https://example.org/ideas/rain-journal',
      },
      {
        title: 'Shared school-run planner',
        summary: 'A privacy-minded coordination board for rotating school-run duties.',
        category: 'Family', type: 'app', tags: ['family', 'coordination'], country: 'SE', city: 'Stockholm',
        location_confidence: 0.91, confidence: 0.92, url: 'https://example.org/ideas/school-run',
      },
    ];
    const insertSubmission = this.raw.prepare(`
      INSERT INTO submissions
        (id, canonical_url, source_domain, client_key, status, decision, reason_code, created_at, updated_at)
      VALUES (?, ?, ?, '__seed__', 'published', 'publish', 'concrete_idea', ?, ?)
    `);
    const insertIdea = this.raw.prepare(`
      INSERT INTO ideas
        (id, submission_id, title, summary, category, type, tags_json, country,
         location_confidence, confidence, source_url, source_domain, published_at, record_kind,
         city, latitude, longitude)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo', ?, ?, ?)
    `);
    const insertRevision = this.raw.prepare(`
      INSERT INTO idea_revisions
        (idea_id, revision, title, summary, category, type, tags_json, country,
         location_confidence, confidence, model_name, prompt_version,
         extractor_version, source_fingerprint, created_at)
      VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 'seed', 'seed-v1', 'seed-v1', NULL, ?)
    `);
    const seedTransaction = this.raw.transaction(() => {
      seeds.forEach((seed, index) => {
        const submissionId = `seed-submission-${index + 1}`;
        const publishedAt = Date.now() - index * 18 * 60 * 1000;
        insertSubmission.run(submissionId, seed.url, new URL(seed.url).hostname, publishedAt, publishedAt);
        insertIdea.run(
          `seed-idea-${index + 1}`, submissionId, seed.title, seed.summary, seed.category,
          seed.type, JSON.stringify(seed.tags), seed.country, seed.location_confidence,
          seed.confidence, seed.url, new URL(seed.url).hostname, publishedAt,
          ...((place) => [place?.city ?? null, place?.latitude ?? null, place?.longitude ?? null] as const)(
            resolveCity(seed.country, seed.city ?? null),
          ),
        );
        insertRevision.run(
          `seed-idea-${index + 1}`, seed.title, seed.summary, seed.category, seed.type,
          JSON.stringify(seed.tags), seed.country, seed.location_confidence, seed.confidence, publishedAt,
        );
      });
    });
    seedTransaction();
  }

  ping(): boolean {
    return (this.raw.prepare('SELECT 1 AS ok').get() as { ok: number }).ok === 1;
  }

  close(): void {
    this.raw.close();
  }

  countActiveQueue(): number {
    const row = this.raw.prepare(`
      SELECT (SELECT COUNT(*) FROM submissions WHERE status IN ('queued','processing'))
        + (SELECT COUNT(*) FROM idea_refresh_requests WHERE status IN ('queued','processing')) AS count
    `).get() as { count: number };
    return row.count;
  }

  findSubmissionByUrl(canonicalUrl: string): SubmissionRow | undefined {
    return this.raw.prepare('SELECT * FROM submissions WHERE canonical_url = ?').get(canonicalUrl) as SubmissionRow | undefined;
  }

  createSubmission(canonicalUrl: string, sourceDomain: string, clientKey: string, now = Date.now()): SubmissionRow {
    const id = randomUUID();
    this.raw.prepare(`
      INSERT INTO submissions
        (id, canonical_url, source_domain, client_key, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'queued', ?, ?)
    `).run(id, canonicalUrl, sourceDomain, clientKey, now, now);
    return this.getSubmissionRow(id)!;
  }

  /** A visitor's link suggestion; the app approves it at once, the operator can still reject a pending one. */
  createAnonymousSuggestion(canonicalUrl: string, sourceDomain: string, clientKey: string, now = Date.now()): AnonymousSuggestion {
    const id = randomUUID();
    this.raw.prepare(`
      INSERT INTO anonymous_suggestions (id, canonical_url, source_domain, client_key, status, created_at)
      VALUES (?, ?, ?, ?, 'pending', ?)
    `).run(id, canonicalUrl, sourceDomain, clientKey, now);
    return this.getAnonymousSuggestion(id)!;
  }

  getAnonymousSuggestion(id: string): AnonymousSuggestion | null {
    const row = this.raw.prepare('SELECT * FROM anonymous_suggestions WHERE id = ?').get(id) as SuggestionRow | undefined;
    return row ? toSuggestion(row) : null;
  }

  findPendingSuggestionByUrl(canonicalUrl: string): AnonymousSuggestion | null {
    const row = this.raw.prepare(`
      SELECT * FROM anonymous_suggestions WHERE canonical_url = ? AND status = 'pending'
    `).get(canonicalUrl) as SuggestionRow | undefined;
    return row ? toSuggestion(row) : null;
  }

  countRecentSuggestions(clientKey: string, since: number): number {
    return (this.raw.prepare(`
      SELECT COUNT(*) AS count FROM anonymous_suggestions WHERE client_key = ? AND created_at >= ?
    `).get(clientKey, since) as { count: number }).count;
  }

  countPendingSuggestions(): number {
    return (this.raw.prepare(`
      SELECT COUNT(*) AS count FROM anonymous_suggestions WHERE status = 'pending'
    `).get() as { count: number }).count;
  }

  listPendingSuggestions(): AnonymousSuggestion[] {
    return (this.raw.prepare(`
      SELECT * FROM anonymous_suggestions WHERE status = 'pending' ORDER BY created_at
    `).all() as SuggestionRow[]).map(toSuggestion);
  }

  /**
   * Operator decision on a pending suggestion. Approval queues an ordinary submission under the suggester's
   * pseudonymous network key, so abuse signals from processing still land on that network.
   */
  reviewAnonymousSuggestion(id: string, decision: 'approve' | 'reject', now = Date.now()): SuggestionReview {
    return this.raw.transaction((): SuggestionReview => {
      const row = this.raw.prepare(`
        SELECT * FROM anonymous_suggestions WHERE id = ? AND status = 'pending'
      `).get(id) as SuggestionRow | undefined;
      if (!row) return { outcome: 'not_pending' };
      const settle = (status: SuggestionStatus, submissionId: string | null) => {
        this.raw.prepare(`
          UPDATE anonymous_suggestions SET status = ?, submission_id = ?, reviewed_at = ? WHERE id = ?
        `).run(status, submissionId, now, id);
        return this.getAnonymousSuggestion(id)!;
      };
      if (decision === 'reject') return { outcome: 'rejected', suggestion: settle('rejected', null) };
      const existing = this.findSubmissionByUrl(row.canonical_url);
      if (existing) return { outcome: 'duplicate', suggestion: settle('rejected', null), submissionId: existing.id };
      const submission = this.createSubmission(row.canonical_url, row.source_domain, row.client_key, now);
      return { outcome: 'approved', suggestion: settle('approved', submission.id), submissionId: submission.id };
    })();
  }

  createSubmissionForActor(
    canonicalUrl: string,
    sourceDomain: string,
    clientKey: string,
    actorId: string,
    now = Date.now(),
    relation: SourceRelation | null = null,
  ): SubmissionRow {
    return this.raw.transaction(() => {
      const member = this.raw.prepare(`
        SELECT status FROM member_accounts WHERE actor_id = ?
      `).get(actorId) as { status: MemberAccount['status'] } | undefined;
      if (member?.status !== 'active') throw new Error('Active member account required');
      const submission = this.createSubmission(canonicalUrl, sourceDomain, clientKey, now);
      this.raw.prepare(`
        INSERT INTO submission_actors (submission_id, actor_id, relationship, created_at)
        VALUES (?, ?, 'submitter', ?)
      `).run(submission.id, actorId, now);
      this.raw.prepare(`
        INSERT INTO submission_accountability (submission_id, trust_gate, recorded_at)
        VALUES (?, 'verified_member', ?)
      `).run(submission.id, now);
      if (relation) this.setSourceRelation(submission.id, actorId, relation);
      return submission;
    })();
  }

  /**
   * A submission that ended in a technical failure (model unavailable/timed out, internal error) published
   * nothing and judged nothing about the source, so the same member may queue it again: the row is reused
   * (canonical_url is unique) and attributed to the new submitter.
   */
  requeueFailedSubmissionForActor(
    id: string,
    clientKey: string,
    actorId: string,
    now = Date.now(),
    relation: SourceRelation | null = null,
  ): SubmissionRow {
    return this.raw.transaction(() => {
      const member = this.raw.prepare('SELECT status FROM member_accounts WHERE actor_id = ?')
        .get(actorId) as { status: MemberAccount['status'] } | undefined;
      if (member?.status !== 'active') throw new Error('Active member account required');
      const changed = this.raw.prepare(`
        UPDATE submissions SET status = 'queued', client_key = ?, decision = NULL, reason_code = NULL,
          error_code = NULL, source_relation = ?, created_at = ?, updated_at = ?
        WHERE id = ? AND status IN ('ai_unavailable', 'failed')
      `).run(clientKey, relation, now, now, id).changes;
      if (changed !== 1) throw new Error('Submission is not retryable');
      this.raw.prepare(`
        INSERT INTO submission_actors (submission_id, actor_id, relationship, created_at)
        VALUES (?, ?, 'submitter', ?)
        ON CONFLICT(submission_id) DO UPDATE SET actor_id = excluded.actor_id, created_at = excluded.created_at
      `).run(id, actorId, now);
      this.raw.prepare(`
        INSERT INTO submission_accountability (submission_id, trust_gate, recorded_at)
        VALUES (?, 'verified_member', ?)
        ON CONFLICT(submission_id) DO UPDATE SET recorded_at = excluded.recorded_at
      `).run(id, now);
      return this.getSubmissionRow(id)!;
    })();
  }

  /** Stores the submitter's own statement about the linked project; false when it is not their submission. */
  setSourceRelation(submissionId: string, actorId: string, relation: SourceRelation): boolean {
    return this.raw.prepare(`
      UPDATE submissions SET source_relation = ?
      WHERE id = (SELECT submission_id FROM submission_actors WHERE submission_id = ? AND actor_id = ?)
    `).run(relation, submissionId, actorId).changes === 1;
  }

  /** Whether this member speaks for the project: a verified claim they control, or their own declared submission. */
  answersForIdea(ideaId: string, actorId: string): boolean {
    if (!this.canManageIdea(ideaId, actorId)) return false;
    return Boolean(this.raw.prepare(`
      SELECT 1 FROM ideas i LEFT JOIN submissions s ON s.id = i.submission_id
      WHERE i.id = ? AND (s.source_relation = 'own'
        OR EXISTS (SELECT 1 FROM project_claims_v2 c WHERE c.idea_id = i.id AND c.status = 'verified'))
    `).get(ideaId));
  }

  getSubmissionForActor(id: string, actorId: string): SubmissionRow | undefined {
    return this.raw.prepare(`
      SELECT s.id, s.canonical_url, s.source_domain, s.client_key, s.status,
             s.decision, s.reason_code, s.error_code, s.source_relation, s.created_at, s.updated_at
      FROM submissions s
      JOIN submission_actors sa ON sa.submission_id = s.id
      WHERE s.id = ? AND sa.actor_id = ?
    `).get(id, actorId) as SubmissionRow | undefined;
  }

  submissionActorId(id: string): string | null {
    const row = this.raw.prepare(`
      SELECT actor_id FROM submission_actors WHERE submission_id = ?
    `).get(id) as { actor_id: string } | undefined;
    return row?.actor_id ?? null;
  }

  getSubmissionRow(id: string): SubmissionRow | undefined {
    return this.raw.prepare(`
      SELECT id, canonical_url, source_domain, client_key, status, decision, reason_code, error_code,
             created_at, updated_at
      FROM submissions WHERE id = ?
    `).get(id) as SubmissionRow | undefined;
  }

  nextQueuedSubmission(): SubmissionRow | undefined {
    return this.raw.prepare("SELECT * FROM submissions WHERE status = 'queued' ORDER BY created_at LIMIT 1").get() as SubmissionRow | undefined;
  }

  recoverInterruptedSubmissions(now = Date.now()): number {
    this.raw.prepare("UPDATE idea_refresh_requests SET status = 'queued', updated_at = ? WHERE status = 'processing'").run(now);
    return this.raw.prepare("UPDATE submissions SET status = 'queued', updated_at = ? WHERE status = 'processing'").run(now).changes;
  }

  setSubmissionStatus(
    id: string,
    status: SubmissionStatus,
    options: { decision?: AiOutput['decision']; reasonCode?: string; errorCode?: string } = {},
    now = Date.now(),
  ): void {
    this.raw.prepare(`
      UPDATE submissions SET status = ?, decision = COALESCE(?, decision),
        reason_code = COALESCE(?, reason_code), error_code = COALESCE(?, error_code), updated_at = ?
      WHERE id = ?
    `).run(status, options.decision ?? null, options.reasonCode ?? null, options.errorCode ?? null, now, id);
  }

  listIdeas(limit = 50, before?: number): PublicIdea[] {
    const safeLimit = Math.max(1, Math.min(limit, 100));
    const visibility = this.includeDemoData
      ? "visibility_status = 'published'"
      : "record_kind = 'live' AND visibility_status = 'published'";
    const rows = (before
      ? this.raw.prepare(`SELECT * FROM ideas WHERE ${visibility} AND published_at < ? ORDER BY published_at DESC LIMIT ?`).all(before, safeLimit)
      : this.raw.prepare(`SELECT * FROM ideas WHERE ${visibility} ORDER BY published_at DESC LIMIT ?`).all(safeLimit)) as IdeaRow[];
    return rows.map((row) => this.publicIdea(row));
  }

  private publicVisibility(alias = 'ideas'): string {
    return this.includeDemoData
      ? `${alias}.visibility_status = 'published'`
      : `${alias}.record_kind = 'live' AND ${alias}.visibility_status = 'published'`;
  }

  /** Public search used by the map, Explore, the JSON API and agents. All filters are optional and combine with AND. */
  searchIdeas(query: IdeaQuery = {}): PublicIdea[] {
    const where = [this.publicVisibility()];
    const values: Array<string | number> = [];
    if (query.before !== undefined) { where.push('ideas.published_at < ?'); values.push(query.before); }
    if (query.since !== undefined) { where.push('ideas.published_at >= ?'); values.push(query.since); }
    if (query.type) { where.push('ideas.type = ?'); values.push(query.type); }
    if (query.category) { where.push('lower(ideas.category) = lower(?)'); values.push(query.category); }
    if (query.country) {
      if (query.country === 'none') where.push('ideas.country IS NULL');
      else { where.push('ideas.country = ?'); values.push(query.country.toUpperCase()); }
    }
    if (query.city) { where.push('lower(ideas.city) = lower(?)'); values.push(query.city); }
    if (query.tag) {
      where.push('EXISTS (SELECT 1 FROM json_each(ideas.tags_json) WHERE lower(json_each.value) = lower(?))');
      values.push(query.tag);
    }
    if (query.need) {
      where.push('EXISTS (SELECT 1 FROM idea_needs n WHERE n.idea_id = ideas.id AND n.kind = ? AND n.expires_at > ?)');
      values.push(query.need, Date.now());
    }
    if (query.q) {
      where.push(`(lower(ideas.title) LIKE ? ESCAPE '\\' OR lower(ideas.summary) LIKE ? ESCAPE '\\'
        OR lower(ideas.category) LIKE ? ESCAPE '\\' OR lower(ideas.tags_json) LIKE ? ESCAPE '\\'
        OR lower(COALESCE(ideas.city, '')) LIKE ? ESCAPE '\\' OR lower(ideas.source_domain) LIKE ? ESCAPE '\\')`);
      const pattern = likePattern(query.q);
      values.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }
    const limit = Math.max(1, Math.min(query.limit ?? 50, 200));
    const rows = this.raw.prepare(`
      SELECT * FROM ideas WHERE ${where.join(' AND ')} ORDER BY ideas.published_at DESC LIMIT ?
    `).all(...values, limit) as IdeaRow[];
    return rows.map((row) => this.publicIdea(row));
  }

  getPublicIdea(id: string): PublicIdea | null {
    const row = this.raw.prepare(`SELECT * FROM ideas WHERE id = ? AND ${this.publicVisibility()}`).get(id) as IdeaRow | undefined;
    return row ? this.publicIdea(row) : null;
  }

  /** Every public idea, newest first, for the embedding index. */
  allPublicIdeas(): PublicIdea[] {
    return (this.raw.prepare(`SELECT * FROM ideas WHERE ${this.publicVisibility()} ORDER BY published_at DESC`).all() as IdeaRow[])
      .map((row) => this.publicIdea(row));
  }

  embeddingHashes(): Map<string, string> {
    return new Map((this.raw.prepare('SELECT idea_id, source_hash FROM idea_embeddings').all() as Array<{
      idea_id: string; source_hash: string;
    }>).map((row) => [row.idea_id, row.source_hash]));
  }

  storeEmbedding(ideaId: string, model: string, vector: Float32Array, sourceHash: string, now = Date.now()): void {
    this.raw.prepare(`
      INSERT INTO idea_embeddings (idea_id, model, dimensions, vector, source_hash, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(idea_id) DO UPDATE SET model = excluded.model, dimensions = excluded.dimensions,
        vector = excluded.vector, source_hash = excluded.source_hash, created_at = excluded.created_at
    `).run(ideaId, model, vector.length, Buffer.from(vector.buffer, vector.byteOffset, vector.byteLength), sourceHash, now);
  }

  /** Vectors of public ideas whose manager has not turned matching off, all from the same model. */
  matchableVectors(): Map<string, Float32Array> {
    const rows = this.raw.prepare(`
      SELECT e.idea_id, e.model, e.vector FROM idea_embeddings e JOIN ideas ON ideas.id = e.idea_id
      WHERE ${this.publicVisibility()} AND ideas.matching_disabled = 0
    `).all() as Array<{ idea_id: string; model: string; vector: Buffer }>;
    const models = new Map<string, number>();
    for (const row of rows) models.set(row.model, (models.get(row.model) ?? 0) + 1);
    const model = [...models.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    return new Map(rows.filter((row) => row.model === model).map((row) => [
      row.idea_id,
      new Float32Array(row.vector.buffer.slice(row.vector.byteOffset, row.vector.byteOffset + row.vector.byteLength)),
    ]));
  }

  isMatchable(ideaId: string): boolean {
    return Boolean(this.raw.prepare(`SELECT 1 FROM ideas WHERE id = ? AND ${this.publicVisibility()} AND matching_disabled = 0`).get(ideaId));
  }

  /**
   * Ideas worth a look next to this one, each with the reasons it was picked: descriptions the local embedding
   * model finds alike, shared tags, the same category, the same type. Ideas whose manager turned matching off
   * neither appear here nor get suggestions.
   */
  similarIdeas(id: string, limit = 4, vectors = this.matchableVectors()): SimilarIdea[] {
    const idea = this.getPublicIdea(id);
    if (!idea || !this.isMatchable(id)) return [];
    const own = vectors.get(id);
    const tags = idea.tags.map((tag) => tag.toLowerCase());
    const disabled = new Set((this.raw.prepare('SELECT id FROM ideas WHERE matching_disabled = 1').all() as Array<{ id: string }>)
      .map((row) => row.id));
    const candidates = this.allPublicIdeas().filter((candidate) => candidate.id !== id && !disabled.has(candidate.id));
    return candidates.map((candidate) => {
      const reasons: string[] = [];
      const other = vectors.get(candidate.id);
      const closeness = own && other ? cosine(own, other) : 0;
      if (closeness >= SIMILAR_DESCRIPTION) reasons.push('described alike');
      else if (closeness >= RELATED_DESCRIPTION) reasons.push('works on a related problem');
      const shared = candidate.tags.filter((tag) => tags.includes(tag.toLowerCase()));
      if (shared.length) reasons.push(`shared tag${shared.length > 1 ? 's' : ''}: ${shared.join(', ')}`);
      const sameCategory = candidate.category.toLowerCase() === idea.category.toLowerCase();
      if (sameCategory) reasons.push(`same category: ${idea.category}`);
      if (candidate.type === idea.type) reasons.push(`also a${/^[aeiou]/.test(idea.type) ? 'n' : ''} ${idea.type}`);
      const score = (closeness >= RELATED_DESCRIPTION ? (closeness - 0.5) * 20 : 0) + shared.length * 3 + (sameCategory ? 2 : 0)
        + (candidate.type === idea.type ? 1 : 0);
      const relevant = closeness >= RELATED_DESCRIPTION || shared.length > 0 || sameCategory;
      return { candidate, reasons, score, relevant };
    })
      .filter((entry) => entry.relevant && entry.score >= 2)
      .sort((a, b) => b.score - a.score || b.candidate.publishedAt.localeCompare(a.candidate.publishedAt))
      .slice(0, limit)
      .map((entry) => ({ ...entry.candidate, reasons: entry.reasons }));
  }

  activeNeeds(ideaId: string, now = Date.now()): NeedKind[] {
    return (this.raw.prepare('SELECT kind FROM idea_needs WHERE idea_id = ? AND expires_at > ? ORDER BY kind')
      .all(ideaId, now) as Array<{ kind: NeedKind }>).map((row) => row.kind);
  }

  private publicIdea(row: IdeaRow): PublicIdea {
    return toIdea(row, this.publicTrust(row), this.activeNeeds(row.id));
  }

  detailedStats(now = Date.now()): PublicStatsDetail {
    const base = this.stats(now);
    const visible = this.publicVisibility();
    const day = 24 * 60 * 60 * 1000;
    const buckets = (column: string, limit: number) => (this.raw.prepare(`
      SELECT ${column} AS key, COUNT(*) AS count FROM ideas
      WHERE ${visible} AND ${column} IS NOT NULL
      GROUP BY ${column} ORDER BY count DESC, key ASC LIMIT ?
    `).all(limit) as CountBucket[]);
    const byCity = this.raw.prepare(`
      SELECT city AS key, country, COUNT(*) AS count FROM ideas
      WHERE ${visible} AND city IS NOT NULL AND country IS NOT NULL
      GROUP BY city, country ORDER BY count DESC, key ASC LIMIT 20
    `).all() as Array<CountBucket & { country: string }>;
    const topTags = this.raw.prepare(`
      SELECT lower(json_each.value) AS key, COUNT(*) AS count FROM ideas, json_each(ideas.tags_json)
      WHERE ${visible}
      GROUP BY lower(json_each.value) ORDER BY count DESC, key ASC LIMIT 20
    `).all() as CountBucket[];
    // Twelve ISO weeks ending with the current one; weeks without ideas are reported as zero.
    const today = new Date(now);
    today.setUTCHours(0, 0, 0, 0);
    const weekStart = today.getTime() - ((today.getUTCDay() + 6) % 7) * day;
    const firstWeek = weekStart - 11 * 7 * day;
    const weeklyRows = this.raw.prepare(`
      SELECT CAST((published_at - ?) / ? AS INTEGER) AS week, COUNT(*) AS count FROM ideas
      WHERE ${visible} AND published_at >= ? GROUP BY week
    `).all(firstWeek, 7 * day, firstWeek) as Array<{ week: number; count: number }>;
    const weekly = Array.from({ length: 12 }, (_, index) => ({
      weekStart: new Date(firstWeek + index * 7 * day).toISOString().slice(0, 10),
      count: weeklyRows.find((row) => row.week === index)?.count ?? 0,
    }));
    const newestCountries = (this.raw.prepare(`
      SELECT country, MIN(published_at) AS first FROM ideas
      WHERE ${visible} AND country IS NOT NULL GROUP BY country ORDER BY first DESC LIMIT 5
    `).all() as Array<{ country: string; first: number }>)
      .map((row) => ({ country: row.country, firstSeenAt: new Date(row.first).toISOString() }));
    const extra = this.raw.prepare(`
      SELECT COUNT(DISTINCT CASE WHEN city IS NOT NULL THEN country || '|' || city END) AS cities,
        SUM(CASE WHEN published_at >= ? THEN 1 ELSE 0 END) AS thisWeek,
        SUM(CASE WHEN country IS NULL THEN 1 ELSE 0 END) AS unlocated
      FROM ideas WHERE ${visible}
    `).get(weekStart) as { cities: number; thisWeek: number | null; unlocated: number | null };
    return {
      ...base,
      cities: extra.cities,
      thisWeek: extra.thisWeek ?? 0,
      unlocated: extra.unlocated ?? 0,
      byType: buckets('type', 10),
      byCategory: buckets('category', 20),
      byCountry: buckets('country', 50),
      byCity,
      topTags,
      weekly,
      newestCountries,
    };
  }

  /** Who may change an idea: a verified claimant, or its submitter while nobody else holds a verified claim. */
  canManageIdea(ideaId: string, actorId: string): boolean {
    const row = this.raw.prepare(`
      SELECT i.id, sa.actor_id AS submitter FROM ideas i
      LEFT JOIN submission_actors sa ON sa.submission_id = i.submission_id
      WHERE i.id = ? AND i.record_kind = 'live'
    `).get(ideaId) as { id: string; submitter: string | null } | undefined;
    if (!row) return false;
    const verified = this.raw.prepare(`
      SELECT claimant_actor_id FROM project_claims_v2 WHERE idea_id = ? AND status = 'verified'
    `).get(ideaId) as { claimant_actor_id: string | null } | undefined;
    if (verified) {
      if (verified.claimant_actor_id === actorId) return true;
      return Boolean(verified.claimant_actor_id && this.raw.prepare(`
        SELECT 1 FROM organization_memberships
        WHERE organization_actor_id = ? AND member_actor_id = ? AND status = 'active'
      `).get(verified.claimant_actor_id, actorId));
    }
    return row.submitter === actorId;
  }

  private memberIdea(row: IdeaRow & {
    visibility_status: 'published' | 'archived';
    archived_by: 'operator' | 'submitter' | null;
    current_revision: number;
  }, actorId: string): MemberIdea {
    return {
      ...this.publicIdea(row),
      visibility: row.visibility_status,
      archivedBy: row.archived_by,
      revision: row.current_revision,
      canManage: this.canManageIdea(row.id, actorId),
      isMaker: this.answersForIdea(row.id, actorId),
    };
  }

  /** The member's own submissions, newest first, with their ideas (also withdrawn ones) and the last refresh. */
  listSubmissionsForActor(actorId: string, limit = 100): MemberSubmission[] {
    const rows = this.raw.prepare(`
      SELECT s.* FROM submissions s
      JOIN submission_actors sa ON sa.submission_id = s.id
      WHERE sa.actor_id = ?
      ORDER BY s.created_at DESC LIMIT ?
    `).all(actorId, Math.max(1, Math.min(limit, 200))) as SubmissionRow[];
    return rows.map((row) => this.memberSubmission(row, actorId));
  }

  /** Ideas the member may manage but did not submit themselves (verified claims). */
  listManagedIdeasForActor(actorId: string): MemberIdea[] {
    const rows = this.raw.prepare(`
      SELECT i.* FROM ideas i
      JOIN project_claims_v2 c ON c.idea_id = i.id AND c.status = 'verified'
      LEFT JOIN submission_actors sa ON sa.submission_id = i.submission_id
      WHERE i.record_kind = 'live' AND (sa.actor_id IS NULL OR sa.actor_id != ?)
      ORDER BY i.published_at DESC
    `).all(actorId) as Array<Parameters<IdeaDatabase['memberIdea']>[0]>;
    return rows.map((row) => this.memberIdea(row, actorId)).filter((idea) => idea.canManage);
  }

  private memberSubmission(row: SubmissionRow, actorId: string): MemberSubmission {
    const ideas = (this.raw.prepare(`
      SELECT * FROM ideas WHERE submission_id = ? AND record_kind = 'live' ORDER BY rowid
    `).all(row.id) as Array<Parameters<IdeaDatabase['memberIdea']>[0]>).map((idea) => this.memberIdea(idea, actorId));
    const refresh = this.raw.prepare(`
      SELECT status, result_code, updated_at FROM idea_refresh_requests
      WHERE submission_id = ? ORDER BY created_at DESC LIMIT 1
    `).get(row.id) as { status: RefreshStatus; result_code: string | null; updated_at: number } | undefined;
    return {
      id: row.id,
      url: row.canonical_url,
      sourceDomain: row.source_domain,
      status: row.status,
      reason: row.reason_code ?? row.error_code ?? null,
      relation: row.source_relation,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
      ideas,
      refresh: refresh
        ? { status: refresh.status, resultCode: refresh.result_code, updatedAt: new Date(refresh.updated_at).toISOString() }
        : null,
    };
  }

  getMemberIdea(ideaId: string, actorId: string): MemberIdea | null {
    const row = this.raw.prepare("SELECT * FROM ideas WHERE id = ? AND record_kind = 'live'")
      .get(ideaId) as Parameters<IdeaDatabase['memberIdea']>[0] | undefined;
    return row ? this.memberIdea(row, actorId) : null;
  }

  /** A manual correction becomes a new revision; location coordinates still come only from the gazetteer. */
  editIdea(ideaId: string, actorId: string, edit: IdeaEdit, now = Date.now()): MemberIdea {
    return this.raw.transaction(() => {
      if (!this.canManageIdea(ideaId, actorId)) throw new Error('not_allowed');
      const current = this.raw.prepare(`
        SELECT * FROM ideas WHERE id = ? AND record_kind = 'live' AND visibility_status = 'published'
      `).get(ideaId) as (IdeaRow & { current_revision: number; model_name: string | null; prompt_version: string | null;
        extractor_version: string | null; source_fingerprint: string | null }) | undefined;
      if (!current) throw new Error('not_published');
      let place: { city: string; latitude: number; longitude: number } | null = null;
      if (edit.city) {
        if (!edit.country) throw new Error('city_without_country');
        place = resolveCity(edit.country, edit.city);
        if (!place) throw new Error('city_unknown');
      }
      const revision = current.current_revision + 1;
      const tags = JSON.stringify(edit.tags);
      const locationConfidence = edit.country ? 1 : 0;
      this.raw.prepare(`
        UPDATE ideas SET title = ?, summary = ?, tags_json = ?, country = ?, city = ?, latitude = ?, longitude = ?,
          location_confidence = ?, current_revision = ?, interpretation = 'submitter_edited', updated_at = ?
        WHERE id = ?
      `).run(edit.title, edit.summary, tags, edit.country, place?.city ?? null, place?.latitude ?? null,
        place?.longitude ?? null, locationConfidence, revision, now, ideaId);
      this.raw.prepare(`
        INSERT INTO idea_revisions
          (idea_id, revision, title, summary, category, type, tags_json, country, location_confidence, confidence,
           model_name, prompt_version, extractor_version, source_fingerprint, created_at, revision_source, city, actor_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitter', ?, ?)
      `).run(ideaId, revision, edit.title, edit.summary, current.category, current.type, tags, edit.country,
        locationConfidence, current.confidence, current.model_name, current.prompt_version,
        current.extractor_version, current.source_fingerprint, now, place?.city ?? null, actorId);
      return this.getMemberIdea(ideaId, actorId)!;
    })();
  }

  withdrawIdea(ideaId: string, actorId: string, now = Date.now()): boolean {
    return this.raw.transaction(() => {
      if (!this.canManageIdea(ideaId, actorId)) throw new Error('not_allowed');
      return this.raw.prepare(`
        UPDATE ideas SET visibility_status = 'archived', archived_at = ?, archived_by = 'submitter', updated_at = ?
        WHERE id = ? AND record_kind = 'live' AND visibility_status = 'published'
      `).run(now, now, ideaId).changes === 1;
    })();
  }

  /** Only the submitter's own withdrawal can be undone; an operator or rights archive stays in force. */
  restoreIdea(ideaId: string, actorId: string, now = Date.now()): boolean {
    return this.raw.transaction(() => {
      if (!this.canManageIdea(ideaId, actorId)) throw new Error('not_allowed');
      return this.raw.prepare(`
        UPDATE ideas SET visibility_status = 'published', archived_at = NULL, archived_by = NULL, updated_at = ?
        WHERE id = ? AND record_kind = 'live' AND visibility_status = 'archived' AND archived_by = 'submitter'
      `).run(now, ideaId).changes === 1;
    })();
  }

  requestRefresh(ideaId: string, actorId: string, now = Date.now()): { id: string; status: RefreshStatus } {
    return this.raw.transaction(() => {
      if (!this.canManageIdea(ideaId, actorId)) throw new Error('not_allowed');
      const idea = this.raw.prepare(`
        SELECT submission_id FROM ideas WHERE id = ? AND record_kind = 'live' AND visibility_status = 'published'
      `).get(ideaId) as { submission_id: string } | undefined;
      if (!idea) throw new Error('not_published');
      const active = this.raw.prepare(`
        SELECT 1 FROM idea_refresh_requests WHERE submission_id = ? AND status IN ('queued', 'processing')
      `).get(idea.submission_id);
      if (active) throw new Error('refresh_pending');
      const id = randomUUID();
      this.raw.prepare(`
        INSERT INTO idea_refresh_requests (id, submission_id, actor_id, status, created_at, updated_at)
        VALUES (?, ?, ?, 'queued', ?, ?)
      `).run(id, idea.submission_id, actorId, now, now);
      return { id, status: 'queued' as const };
    })();
  }

  countRecentRefreshes(actorId: string, since: number): number {
    return (this.raw.prepare(`
      SELECT COUNT(*) AS count FROM idea_refresh_requests WHERE actor_id = ? AND created_at >= ?
    `).get(actorId, since) as { count: number }).count;
  }

  nextRefreshRequest(): RefreshRequestRow | undefined {
    return this.raw.prepare(`
      SELECT r.id, r.submission_id, r.actor_id, r.status, s.canonical_url FROM idea_refresh_requests r
      JOIN submissions s ON s.id = r.submission_id
      WHERE r.status = 'queued' ORDER BY r.created_at LIMIT 1
    `).get() as RefreshRequestRow | undefined;
  }

  setRefreshStatus(id: string, status: RefreshStatus, resultCode: string | null = null, now = Date.now()): void {
    this.raw.prepare('UPDATE idea_refresh_requests SET status = ?, result_code = ?, updated_at = ? WHERE id = ?')
      .run(status, resultCode, now, id);
  }

  /**
   * A fresh AI reading of the same source replaces the text of the submission's published ideas, matched by
   * position, as new revisions. New extra ideas are not added and nothing is removed: a refresh never changes
   * which ideas exist, only what they say.
   */
  applyRefresh(
    requestId: string,
    output: AiOutput,
    now = Date.now(),
    provenance: { modelName?: string; promptVersion?: string; extractorVersion?: string; sourceFingerprint?: string } = {},
  ): number {
    return this.raw.transaction(() => {
      const request = this.raw.prepare('SELECT submission_id FROM idea_refresh_requests WHERE id = ?')
        .get(requestId) as { submission_id: string } | undefined;
      if (!request) throw new Error('Refresh request not found');
      const existing = this.raw.prepare(`
        SELECT id, current_revision FROM ideas
        WHERE submission_id = ? AND record_kind = 'live' AND visibility_status = 'published' ORDER BY rowid
      `).all(request.submission_id) as Array<{ id: string; current_revision: number }>;
      let updated = 0;
      existing.forEach((row, index) => {
        const idea = output.ideas[index];
        if (!idea) return;
        const place = resolveCity(idea.country, idea.city ?? null);
        const revision = row.current_revision + 1;
        this.raw.prepare(`
          UPDATE ideas SET title = ?, summary = ?, category = ?, type = ?, tags_json = ?, country = ?, city = ?,
            latitude = ?, longitude = ?, location_confidence = ?, confidence = ?, current_revision = ?,
            interpretation = 'ai_generated', model_name = ?, prompt_version = ?, extractor_version = ?,
            source_fingerprint = ?, updated_at = ?
          WHERE id = ?
        `).run(idea.title, idea.summary, idea.category, idea.type, JSON.stringify(idea.tags), idea.country,
          place?.city ?? null, place?.latitude ?? null, place?.longitude ?? null, idea.location_confidence,
          idea.confidence, revision, provenance.modelName ?? null, provenance.promptVersion ?? null,
          provenance.extractorVersion ?? null, provenance.sourceFingerprint ?? null, now, row.id);
        this.raw.prepare(`
          INSERT INTO idea_revisions
            (idea_id, revision, title, summary, category, type, tags_json, country, location_confidence, confidence,
             model_name, prompt_version, extractor_version, source_fingerprint, created_at, revision_source, city)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ai', ?)
        `).run(row.id, revision, idea.title, idea.summary, idea.category, idea.type, JSON.stringify(idea.tags),
          idea.country, idea.location_confidence, idea.confidence, provenance.modelName ?? null,
          provenance.promptVersion ?? null, provenance.extractorVersion ?? null,
          provenance.sourceFingerprint ?? null, now, place?.city ?? null);
        updated += 1;
      });
      this.setRefreshStatus(requestId, updated ? 'updated' : 'unchanged', updated ? `updated_${updated}` : 'no_match', now);
      return updated;
    })();
  }

  ideasForSubmission(submissionId: string): PublicIdea[] {
    return (this.raw.prepare('SELECT * FROM ideas WHERE submission_id = ? ORDER BY rowid').all(submissionId) as IdeaRow[])
      .map((row) => this.publicIdea(row));
  }

  /**
   * PROTOTYPE (docs/22): only the prototype seed creates this table, so no other database ever reports the state.
   * Going live needs a proper migration instead.
   */
  private foundPublicly(submissionId: string): boolean {
    this.hasFoundTable ??= Boolean(this.raw.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'prototype_found'").get());
    return this.hasFoundTable && Boolean(this.raw.prepare('SELECT 1 FROM prototype_found WHERE submission_id = ?').get(submissionId));
  }

  private publicTrust(row: Pick<IdeaRow, 'id' | 'submission_id' | 'interpretation'>): PublicIdea['trust'] {
    const ideaId = row.id;
    const submissionId = row.submission_id;
    const verifiedMemberGate = Boolean(this.raw.prepare(`
      SELECT 1 FROM submission_accountability
      WHERE submission_id = ? AND trust_gate = 'verified_member' LIMIT 1
    `).get(submissionId));
    const claim = this.raw.prepare(`
      SELECT status, claimant_kind FROM project_claims_v2
      WHERE idea_id = ?
      ORDER BY
        CASE status
          WHEN 'verified' THEN 0
          WHEN 'pending' THEN 1
          WHEN 'needs_reverification' THEN 1
          WHEN 'revoked' THEN 2
          ELSE 3
        END,
        updated_at DESC
      LIMIT 1
    `).get(ideaId) as {
      status: ProjectClaimStatus;
      claimant_kind: 'person' | 'organization';
    } | undefined;
    const claimState: PublicIdea['trust']['claim'] = claim?.status === 'verified'
      ? claim.claimant_kind === 'organization' ? 'verified_organization' : 'verified_creator'
      : claim?.status === 'pending' || claim?.status === 'needs_reverification'
        ? 'pending'
        : claim?.status === 'revoked'
          ? 'revoked'
          : 'unclaimed';
    const reviewedSuggestion = !verifiedMemberGate && Boolean(this.raw.prepare(`
      SELECT 1 FROM anonymous_suggestions WHERE submission_id = ? AND status = 'approved' LIMIT 1
    `).get(submissionId));
    return {
      submission: this.foundPublicly(submissionId)
        ? 'found_publicly'
        : verifiedMemberGate
        ? 'verified_member_submitter'
        : reviewedSuggestion ? 'reviewed_anonymous_suggestion' : 'legacy_unverified_submitter',
      interpretation: row.interpretation ?? 'ai_generated',
      claim: claimState,
    };
  }

  stats(now = Date.now()): PublicStats {
    const start = new Date(now);
    start.setUTCHours(0, 0, 0, 0);
    const demoFilter = this.includeDemoData ? '' : "WHERE record_kind = 'live' AND visibility_status = 'published'";
    const row = this.raw.prepare(`
      SELECT COUNT(*) AS totalIdeas,
        COUNT(DISTINCT CASE WHEN country IS NOT NULL THEN country END) AS countries,
        SUM(CASE WHEN published_at >= ? THEN 1 ELSE 0 END) AS today
      FROM ideas
      ${demoFilter}
    `).get(start.getTime()) as { totalIdeas: number; countries: number; today: number | null };
    return { totalIdeas: row.totalIdeas, countries: row.countries, today: row.today ?? 0 };
  }

  publish(
    submissionId: string,
    output: AiOutput,
    now = Date.now(),
    provenance: { modelName?: string; promptVersion?: string; extractorVersion?: string; sourceFingerprint?: string } = {},
  ): PublicationEvent {
    const submission = this.getSubmissionRow(submissionId);
    if (!submission) throw new Error('Submission not found');
    if (!['queued', 'processing'].includes(submission.status)) {
      throw new Error(`Submission ${submissionId} is no longer publishable`);
    }
    const insertIdea = this.raw.prepare(`
      INSERT INTO ideas
        (id, submission_id, title, summary, category, type, tags_json, country,
         location_confidence, confidence, source_url, source_domain, published_at,
         model_name, prompt_version, extractor_version, source_fingerprint,
         city, latitude, longitude)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertRevision = this.raw.prepare(`
      INSERT INTO idea_revisions
        (idea_id, revision, title, summary, category, type, tags_json, country,
         location_confidence, confidence, model_name, prompt_version,
         extractor_version, source_fingerprint, created_at)
      VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    let event!: PublicationEvent;
    const transaction = this.raw.transaction(() => {
      const ids: string[] = [];
      for (const idea of output.ideas) {
        const id = randomUUID();
        ids.push(id);
        const place = resolveCity(idea.country, idea.city ?? null);
        insertIdea.run(
          id, submissionId, idea.title, idea.summary, idea.category, idea.type,
          JSON.stringify(idea.tags), idea.country, idea.location_confidence, idea.confidence,
          submission.canonical_url, submission.source_domain, now,
          provenance.modelName ?? null, provenance.promptVersion ?? null,
          provenance.extractorVersion ?? null, provenance.sourceFingerprint ?? null,
          place?.city ?? null, place?.latitude ?? null, place?.longitude ?? null,
        );
        insertRevision.run(
          id, idea.title, idea.summary, idea.category, idea.type, JSON.stringify(idea.tags),
          idea.country, idea.location_confidence, idea.confidence,
          provenance.modelName ?? null, provenance.promptVersion ?? null,
          provenance.extractorVersion ?? null, provenance.sourceFingerprint ?? null, now,
        );
      }
      this.setSubmissionStatus(submissionId, 'published', {
        decision: 'publish', reasonCode: output.reason_code,
      }, now);
      const ideas = this.ideasForSubmission(submissionId);
      const data = { ideas, stats: this.stats(now) };
      const result = this.raw.prepare(
        "INSERT INTO events (type, payload_json, created_at) VALUES ('ideas.published', ?, ?)",
      ).run(JSON.stringify(data), now);
      event = { id: Number(result.lastInsertRowid), type: 'ideas.published', data, createdAt: new Date(now).toISOString() };
    });
    transaction();
    return event;
  }

  eventsAfter(id: number, limit = 100): PublicationEvent[] {
    const rows = this.raw.prepare(
      'SELECT id, type, payload_json, created_at FROM events WHERE id > ? ORDER BY id LIMIT ?',
    ).all(Math.max(0, id), Math.min(500, Math.max(1, limit))) as Array<{
      id: number; type: 'ideas.published'; payload_json: string; created_at: number;
    }>;
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      data: JSON.parse(row.payload_json) as PublicationEvent['data'],
      createdAt: new Date(row.created_at).toISOString(),
    }));
  }

  getClientLimit(clientKey: string): ClientLimitRow | undefined {
    return this.raw.prepare('SELECT * FROM client_limits WHERE client_key = ?').get(clientKey) as ClientLimitRow | undefined;
  }

  putClientLimit(row: ClientLimitRow): void {
    this.raw.prepare(`
      INSERT INTO client_limits
        (client_key, hour_started_at, hour_count, day_started_at, day_count,
         abuse_score, block_level, blocked_until, expires_at)
      VALUES (@client_key, @hour_started_at, @hour_count, @day_started_at, @day_count,
              @abuse_score, @block_level, @blocked_until, @expires_at)
      ON CONFLICT(client_key) DO UPDATE SET
        hour_started_at=excluded.hour_started_at, hour_count=excluded.hour_count,
        day_started_at=excluded.day_started_at, day_count=excluded.day_count,
        abuse_score=excluded.abuse_score, block_level=excluded.block_level,
        blocked_until=excluded.blocked_until, expires_at=excluded.expires_at
    `).run(row);
  }

  consumeInference(now = Date.now(), limit = 100): boolean {
    const day = new Date(now).toISOString().slice(0, 10);
    const transaction = this.raw.transaction(() => {
      const current = this.raw.prepare('SELECT count FROM inference_days WHERE day = ?').get(day) as { count: number } | undefined;
      if ((current?.count ?? 0) >= limit) return false;
      this.raw.prepare(`
        INSERT INTO inference_days (day, count) VALUES (?, 1)
        ON CONFLICT(day) DO UPDATE SET count = count + 1
      `).run(day);
      return true;
    });
    return transaction();
  }

  pruneClientLimits(now = Date.now()): number {
    return this.raw.prepare('DELETE FROM client_limits WHERE expires_at < ? AND (blocked_until IS NULL OR blocked_until < ?)').run(now, now).changes;
  }

  applyRetention(
    policy: {
      rejectedSubmissionDays: number;
      eventDays: number;
      reportDays: number;
    },
    now = Date.now(),
  ): RetentionResult {
    const day = 24 * 60 * 60 * 1000;
    const rejectedCutoff = now - policy.rejectedSubmissionDays * day;
    const eventCutoff = now - policy.eventDays * day;
    const reportCutoff = now - policy.reportDays * day;
    const clientCutoff = now - 32 * day;
    const claimChallengeCutoff = now - 30 * day;
    const terminalClaimCutoff = now - 90 * day;
    const moderationCutoff = now - 180 * day;
    const inferenceCutoff = new Date(clientCutoff).toISOString().slice(0, 10);

    return this.raw.transaction(() => {
      const deletedSubmissions = this.raw.prepare(`
        DELETE FROM submissions
        WHERE updated_at < ?
          AND status IN ('rejected', 'insufficient_content', 'unreadable', 'ai_unavailable', 'failed')
      `).run(rejectedCutoff).changes;
      const anonymizedPublishedSubmissions = this.raw.prepare(`
        UPDATE submissions
        SET client_key = 'expired:' || id
        WHERE status = 'published' AND updated_at < ? AND client_key NOT LIKE 'expired:%'
      `).run(clientCutoff).changes;
      const deletedEvents = this.raw.prepare('DELETE FROM events WHERE created_at < ?').run(eventCutoff).changes;
      this.raw.prepare(`
        DELETE FROM idea_refresh_requests WHERE status IN ('updated', 'unchanged', 'failed') AND updated_at < ?
      `).run(eventCutoff);
      const deletedInferenceDays = this.raw.prepare('DELETE FROM inference_days WHERE day < ?').run(inferenceCutoff).changes;
      const deletedReports = this.raw.prepare(`
        DELETE FROM idea_reports
        WHERE status IN ('resolved', 'dismissed') AND COALESCE(resolved_at, updated_at) < ?
      `).run(reportCutoff).changes;
      const deletedClientLimits = this.pruneClientLimits(now);
      const deletedMemberLimits = this.raw.prepare(`
        DELETE FROM member_limits
        WHERE expires_at < ? AND (blocked_until IS NULL OR blocked_until < ?)
      `).run(now, now).changes;
      const deletedClaimChallenges = this.raw.prepare(`
        DELETE FROM claim_challenges
        WHERE COALESCE(consumed_at, expires_at) < ?
      `).run(claimChallengeCutoff).changes;
      const redactedClaimEvidence = this.raw.prepare(`
        UPDATE claim_evidence
        SET evidence_url = NULL, deleted_at = ?
        WHERE delete_after < ? AND deleted_at IS NULL
      `).run(now, now).changes;
      const redactedOrganizationEvidence = this.raw.prepare(`
        UPDATE organization_verifications
        SET proof_digest = NULL
        WHERE evidence_delete_after < ? AND proof_digest IS NOT NULL
      `).run(now).changes;
      const expiredClaimTransfers = this.raw.prepare(`
        UPDATE claim_transfers
        SET status = 'expired', updated_at = expires_at
        WHERE status = 'pending' AND expires_at < ?
      `).run(now).changes;
      const deletedTerminalClaimTransfers = this.raw.prepare(`
        DELETE FROM claim_transfers
        WHERE status IN ('accepted', 'declined', 'expired', 'cancelled')
          AND updated_at < ?
      `).run(terminalClaimCutoff).changes;
      const deletedTerminalClaims = this.raw.prepare(`
        DELETE FROM project_claims_v2
        WHERE status IN ('rejected', 'revoked', 'withdrawn') AND updated_at < ?
          AND NOT EXISTS (
            SELECT 1 FROM privacy_holds h
            WHERE h.target_kind = 'claim' AND h.target_id = project_claims_v2.id
              AND h.released_at IS NULL AND h.expires_at >= ?
          )
          AND NOT EXISTS (
            SELECT 1 FROM moderation_appeals a
            WHERE a.target_kind = 'claim' AND a.target_id = project_claims_v2.id
              AND a.status = 'pending'
          )
      `).run(terminalClaimCutoff, now).changes;
      const deletedTerminalOrganizationVerifications = this.raw.prepare(`
        DELETE FROM organization_verifications
        WHERE status IN ('rejected', 'revoked') AND updated_at < ?
      `).run(terminalClaimCutoff).changes;
      const deletedRevokedOrganizationMemberships = this.raw.prepare(`
        DELETE FROM organization_memberships
        WHERE status = 'revoked' AND COALESCE(revoked_at, updated_at) < ?
      `).run(terminalClaimCutoff).changes;
      const deletedAppeals = this.raw.prepare(`
        DELETE FROM moderation_appeals
        WHERE status IN ('resolved', 'rejected', 'withdrawn')
          AND COALESCE(resolved_at, updated_at) < ?
          AND NOT EXISTS (
            SELECT 1 FROM privacy_holds h
            WHERE h.target_kind = 'appeal' AND h.target_id = moderation_appeals.id
              AND h.released_at IS NULL AND h.expires_at >= ?
          )
      `).run(moderationCutoff, now).changes;
      const deletedAccountActions = this.raw.prepare(`
        DELETE FROM account_actions
        WHERE created_at < ?
          AND NOT EXISTS (
            SELECT 1 FROM privacy_holds h
            WHERE h.target_kind = 'actor' AND h.target_id = account_actions.actor_id
              AND h.released_at IS NULL AND h.expires_at >= ?
          )
      `).run(moderationCutoff, now).changes;
      const purgedHeldActorTombstones = this.raw.prepare(`
        DELETE FROM actors
        WHERE actor_type = 'person'
          AND id IN (
            SELECT actor_id FROM member_accounts WHERE status = 'deleted'
          )
          AND NOT EXISTS (
            SELECT 1 FROM privacy_holds h
            WHERE h.target_kind = 'actor' AND h.target_id = actors.id
              AND h.released_at IS NULL AND h.expires_at >= ?
          )
      `).run(now).changes;
      const deletedOrphanedOrganizations = this.raw.prepare(`
        DELETE FROM actors
        WHERE actor_type = 'organization'
          AND NOT EXISTS (
            SELECT 1 FROM organization_memberships m
            WHERE m.organization_actor_id = actors.id
          )
          AND NOT EXISTS (
            SELECT 1 FROM organization_verifications v
            WHERE v.organization_actor_id = actors.id
          )
          AND NOT EXISTS (
            SELECT 1 FROM project_claims_v2 c
            WHERE c.claimant_actor_id = actors.id
          )
          AND NOT EXISTS (
            SELECT 1 FROM claim_transfers t
            WHERE t.target_actor_id = actors.id
          )
          AND NOT EXISTS (
            SELECT 1 FROM privacy_holds h
            WHERE h.target_kind = 'actor' AND h.target_id = actors.id
              AND h.released_at IS NULL AND h.expires_at >= ?
          )
      `).run(now).changes;
      // Unreviewed and rejected suggestions expire with the pseudonymous client window; approved ones keep
      // only the link to their submission (for the public trust label) and lose the network key.
      const deletedSuggestions = this.raw.prepare(`
        DELETE FROM anonymous_suggestions
        WHERE (status IN ('pending', 'rejected') AND COALESCE(reviewed_at, created_at) < ?)
           OR (status = 'approved' AND submission_id IS NULL AND reviewed_at < ?)
      `).run(clientCutoff, clientCutoff).changes;
      const anonymizedSuggestions = this.raw.prepare(`
        UPDATE anonymous_suggestions SET client_key = 'expired:' || id
        WHERE status = 'approved' AND reviewed_at < ? AND client_key NOT LIKE 'expired:%'
      `).run(clientCutoff).changes;
      const deletedPrivacyHolds = this.raw.prepare(`
        DELETE FROM privacy_holds
        WHERE (released_at IS NOT NULL AND released_at < ?)
           OR (released_at IS NULL AND expires_at < ?)
      `).run(moderationCutoff, moderationCutoff).changes;
      return {
        deletedSubmissions,
        anonymizedPublishedSubmissions,
        deletedEvents,
        deletedInferenceDays,
        deletedReports,
        deletedClientLimits,
        deletedMemberLimits,
        deletedClaimChallenges,
        redactedClaimEvidence,
        redactedOrganizationEvidence,
        expiredClaimTransfers,
        deletedTerminalClaimTransfers,
        deletedTerminalClaims,
        deletedTerminalOrganizationVerifications,
        deletedRevokedOrganizationMemberships,
        deletedAppeals,
        deletedAccountActions,
        purgedHeldActorTombstones,
        deletedOrphanedOrganizations,
        deletedPrivacyHolds,
        deletedSuggestions,
        anonymizedSuggestions,
      };
    })();
  }

  previewRetention(
    policy: {
      rejectedSubmissionDays: number;
      eventDays: number;
      reportDays: number;
    },
    now = Date.now(),
  ): RetentionResult {
    const rollback = Symbol('retention-preview-rollback');
    let result: RetentionResult | null = null;
    try {
      this.raw.transaction(() => {
        result = this.applyRetention(policy, now);
        throw rollback;
      })();
    } catch (error) {
      if (error !== rollback) throw error;
    }
    if (!result) throw new Error('Retention preview did not complete');
    return result;
  }

  private addAccountAction(
    actorId: string,
    action: 'activated' | 'suspended' | 'reinstated' | 'deletion_requested' | 'deleted' | 'limit_tier_changed',
    source: 'member' | 'operator' | 'system',
    reasonCode: string,
    now: number,
    reviewAt: number | null = null,
  ): void {
    this.raw.prepare(`
      INSERT INTO account_actions
        (id, actor_id, action, source, reason_code, review_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(randomUUID(), actorId, action, source, reasonCode, reviewAt, now);
  }

  getMemberAccount(actorId: string): MemberAccount | null {
    const row = this.raw.prepare(`
      SELECT actor_id, status, limit_tier, suspension_reason_code, suspended_at,
             created_at, updated_at
      FROM member_accounts WHERE actor_id = ?
    `).get(actorId) as Parameters<typeof toMemberAccount>[0] | undefined;
    return row ? toMemberAccount(row) : null;
  }

  activateMember(
    actorId: string,
    versions: { terms: string; privacy: string; adult: string },
    now = Date.now(),
  ): MemberAccount {
    const normalized = {
      terms: versions.terms.trim(),
      privacy: versions.privacy.trim(),
      adult: versions.adult.trim(),
    };
    if (!normalized.terms || !normalized.privacy || !normalized.adult) {
      throw new Error('Current terms, privacy, and adult policy versions are required');
    }
    return this.raw.transaction(() => {
      const member = this.getMemberAccount(actorId);
      if (!member || member.status === 'deleted') throw new Error('Member account not found');
      if (member.status === 'suspended') throw new Error('Suspended member cannot be activated');
      const verifiedIdentity = this.raw.prepare(`
        SELECT 1 FROM auth_identities
        WHERE actor_id = ? AND verified_email IS NOT NULL AND trim(verified_email) <> ''
        LIMIT 1
      `).get(actorId);
      if (!verifiedIdentity) throw new Error('Verified email required');
      const events: Array<[AccountPolicyEventType, string]> = [
        ['terms_accepted', normalized.terms],
        ['privacy_acknowledged', normalized.privacy],
        ['adult_declared', normalized.adult],
      ];
      const insert = this.raw.prepare(`
        INSERT OR IGNORE INTO account_policy_events
          (id, actor_id, event_type, policy_version, created_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const [eventType, version] of events) {
        insert.run(randomUUID(), actorId, eventType, version, now);
      }
      this.raw.prepare(`
        UPDATE member_accounts
        SET status = 'active', suspension_reason_code = NULL, suspended_at = NULL, updated_at = ?
        WHERE actor_id = ?
      `).run(now, actorId);
      if (member.status !== 'active') {
        this.addAccountAction(actorId, 'activated', 'member', 'policies_accepted', now);
      }
      return this.getMemberAccount(actorId)!;
    })();
  }

  suspendMember(actorId: string, reasonCode: string, reviewAt: number, now = Date.now()): boolean {
    if (!/^[a-z0-9][a-z0-9_:-]{0,63}$/.test(reasonCode)
      || !Number.isFinite(reviewAt) || reviewAt <= now) {
      throw new Error('Suspension reason and future review date are required');
    }
    return this.raw.transaction(() => {
      const changed = this.raw.prepare(`
        UPDATE member_accounts
        SET status = 'suspended', suspension_reason_code = ?, suspended_at = ?, updated_at = ?
        WHERE actor_id = ? AND status IN ('pending', 'active')
      `).run(reasonCode, now, now, actorId).changes;
      if (changed === 1) this.addAccountAction(actorId, 'suspended', 'operator', reasonCode, now, reviewAt);
      return changed === 1;
    })();
  }

  reinstateMember(actorId: string, reasonCode: string, now = Date.now()): boolean {
    if (!/^[a-z0-9][a-z0-9_:-]{0,63}$/.test(reasonCode)) {
      throw new Error('Bounded reinstatement reason is required');
    }
    return this.raw.transaction(() => {
      const policyCount = (this.raw.prepare(`
        SELECT COUNT(DISTINCT event_type) AS count FROM account_policy_events
        WHERE actor_id = ? AND event_type IN ('terms_accepted', 'privacy_acknowledged', 'adult_declared')
      `).get(actorId) as { count: number }).count;
      const status = policyCount === 3 ? 'active' : 'pending';
      const changed = this.raw.prepare(`
        UPDATE member_accounts
        SET status = ?, suspension_reason_code = NULL, suspended_at = NULL, updated_at = ?
        WHERE actor_id = ? AND status = 'suspended'
      `).run(status, now, actorId).changes;
      if (changed === 1) this.addAccountAction(actorId, 'reinstated', 'operator', reasonCode, now);
      return changed === 1;
    })();
  }

  setMemberLimitTier(
    actorId: string,
    tier: MemberAccount['limitTier'],
    reasonCode: string,
    now = Date.now(),
  ): boolean {
    if (!reasonCode.trim()) throw new Error('Limit tier reason is required');
    return this.raw.transaction(() => {
      const changed = this.raw.prepare(`
        UPDATE member_accounts SET limit_tier = ?, updated_at = ?
        WHERE actor_id = ? AND status <> 'deleted' AND limit_tier <> ?
      `).run(tier, now, actorId, tier).changes;
      if (changed === 1) this.addAccountAction(actorId, 'limit_tier_changed', 'operator', reasonCode, now);
      return changed === 1;
    })();
  }

  getMemberLimit(actorId: string): MemberLimitRow | undefined {
    return this.raw.prepare(`
      SELECT * FROM member_limits WHERE actor_id = ?
    `).get(actorId) as MemberLimitRow | undefined;
  }

  putMemberLimit(row: MemberLimitRow): void {
    this.raw.prepare(`
      INSERT INTO member_limits
        (actor_id, hour_started_at, hour_count, day_started_at, day_count,
         abuse_score, block_level, blocked_until, expires_at)
      VALUES (@actor_id, @hour_started_at, @hour_count, @day_started_at, @day_count,
              @abuse_score, @block_level, @blocked_until, @expires_at)
      ON CONFLICT(actor_id) DO UPDATE SET
        hour_started_at = excluded.hour_started_at,
        hour_count = excluded.hour_count,
        day_started_at = excluded.day_started_at,
        day_count = excluded.day_count,
        abuse_score = excluded.abuse_score,
        block_level = excluded.block_level,
        blocked_until = excluded.blocked_until,
        expires_at = excluded.expires_at
    `).run(row);
  }

  upsertActor(identity: AccessIdentity, now = Date.now()): PublicActor {
    return this.raw.transaction(() => {
      const existing = this.raw.prepare(`
        SELECT a.id, a.display_name, i.verified_email
        FROM auth_identities i JOIN actors a ON a.id = i.actor_id
        WHERE i.provider = ? AND i.issuer = ? AND i.subject = ?
      `).get(identity.provider, identity.issuer, identity.subject) as {
        id: string; display_name: string | null; verified_email: string | null;
      } | undefined;
      if (existing) {
        this.raw.prepare(`
          UPDATE auth_identities SET verified_email = ?, last_seen_at = ?
          WHERE provider = ? AND issuer = ? AND subject = ?
        `).run(identity.email, now, identity.provider, identity.issuer, identity.subject);
        this.raw.prepare('UPDATE actors SET updated_at = ? WHERE id = ?').run(now, existing.id);
        this.raw.prepare(`
          INSERT INTO member_accounts (actor_id, status, limit_tier, created_at, updated_at)
          VALUES (?, 'pending', 'new', ?, ?)
          ON CONFLICT(actor_id) DO NOTHING
        `).run(existing.id, now, now);
        return { id: existing.id, displayName: existing.display_name, email: identity.email };
      }
      const actorId = randomUUID();
      this.raw.prepare(`
        INSERT INTO actors (id, display_name, actor_type, created_at, updated_at)
        VALUES (?, NULL, 'person', ?, ?)
      `).run(actorId, now, now);
      this.raw.prepare(`
        INSERT INTO auth_identities
          (id, actor_id, provider, issuer, subject, verified_email, created_at, last_seen_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(randomUUID(), actorId, identity.provider, identity.issuer, identity.subject, identity.email, now, now);
      this.raw.prepare(`
        INSERT INTO member_accounts (actor_id, status, limit_tier, created_at, updated_at)
        VALUES (?, 'pending', 'new', ?, ?)
      `).run(actorId, now, now);
      return { id: actorId, displayName: null, email: identity.email };
    })();
  }

  createOrganization(ownerActorId: string, displayName: string, now = Date.now()): PublicActor {
    const normalizedName = displayName.trim();
    if (!normalizedName || normalizedName.length > 120) throw new Error('Organization display name is required');
    return this.raw.transaction(() => {
      if (this.getMemberAccount(ownerActorId)?.status !== 'active') {
        throw new Error('Active member owner required');
      }
      const organizationId = randomUUID();
      this.raw.prepare(`
        INSERT INTO actors (id, display_name, actor_type, created_at, updated_at)
        VALUES (?, ?, 'organization', ?, ?)
      `).run(organizationId, normalizedName, now, now);
      this.raw.prepare(`
        INSERT INTO organization_memberships
          (organization_actor_id, member_actor_id, role, status, created_at, updated_at)
        VALUES (?, ?, 'owner', 'active', ?, ?)
      `).run(organizationId, ownerActorId, now, now);
      return { id: organizationId, displayName: normalizedName, email: null };
    })();
  }

  listOrganizationsForMember(memberActorId: string): MemberOrganization[] {
    const rows = this.raw.prepare(`
      SELECT a.id, a.display_name, m.role
      FROM organization_memberships m
      JOIN actors a ON a.id = m.organization_actor_id AND a.actor_type = 'organization'
      WHERE m.member_actor_id = ? AND m.status = 'active'
      ORDER BY lower(a.display_name), a.id
    `).all(memberActorId) as Array<{
      id: string;
      display_name: string;
      role: MemberOrganization['role'];
    }>;
    return rows.map((row) => {
      const verificationRow = this.raw.prepare(`
        SELECT id, organization_actor_id, domain, method, status, decision_code,
               created_at, updated_at, verified_at, revoked_at
        FROM organization_verifications
        WHERE organization_actor_id = ?
        ORDER BY CASE status WHEN 'verified' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END,
                 updated_at DESC
        LIMIT 1
      `).get(row.id) as Parameters<typeof toOrganizationVerification>[0] | undefined;
      return {
        id: row.id,
        displayName: row.display_name,
        role: row.role,
        verification: verificationRow ? toOrganizationVerification(verificationRow) : null,
      };
    });
  }

  addOrganizationMember(
    organizationActorId: string,
    memberActorId: string,
    role: 'owner' | 'admin',
    authorizedByActorId: string,
    now = Date.now(),
  ): boolean {
    return this.raw.transaction(() => {
      const authorization = this.raw.prepare(`
        SELECT role FROM organization_memberships
        WHERE organization_actor_id = ? AND member_actor_id = ?
          AND role IN ('owner', 'admin') AND status = 'active'
      `).get(organizationActorId, authorizedByActorId) as { role: 'owner' | 'admin' } | undefined;
      const existingMembership = this.raw.prepare(`
        SELECT role FROM organization_memberships
        WHERE organization_actor_id = ? AND member_actor_id = ?
      `).get(organizationActorId, memberActorId) as { role: 'owner' | 'admin' } | undefined;
      if (!authorization) throw new Error('Organization administrator required');
      if (authorization.role !== 'owner' && (role === 'owner' || existingMembership?.role === 'owner')) {
        throw new Error('Organization owner required for owner-role changes');
      }
      if (existingMembership?.role === 'owner' && role !== 'owner') {
        const otherOwners = (this.raw.prepare(`
          SELECT COUNT(*) AS count FROM organization_memberships
          WHERE organization_actor_id = ? AND member_actor_id <> ?
            AND role = 'owner' AND status = 'active'
        `).get(organizationActorId, memberActorId) as { count: number }).count;
        if (otherOwners === 0) throw new Error('Organization must retain an active owner');
      }
      if (this.getMemberAccount(memberActorId)?.status !== 'active') {
        throw new Error('Active member required');
      }
      this.raw.prepare(`
        INSERT INTO organization_memberships
          (organization_actor_id, member_actor_id, role, status, created_at, updated_at)
        VALUES (?, ?, ?, 'active', ?, ?)
        ON CONFLICT(organization_actor_id, member_actor_id) DO UPDATE SET
          role = excluded.role, status = 'active', revoked_at = NULL, updated_at = excluded.updated_at
      `).run(organizationActorId, memberActorId, role, now, now);
      return true;
    })();
  }

  createOrganizationVerification(
    organizationActorId: string,
    requestedByActorId: string,
    domain: string,
    method: 'well_known_https' | 'manual_official_url',
    proofDigest: string | null = null,
    now = Date.now(),
  ): string {
    const normalizedDomain = domain.trim().toLowerCase().replace(/\.$/, '');
    const domainLabels = normalizedDomain.split('.');
    if (!/^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/.test(normalizedDomain)
      || domainLabels.length < 2
      || domainLabels.some((label) => !label || label.length > 63 || label.startsWith('-') || label.endsWith('-'))) {
      throw new Error('Valid organization domain required');
    }
    if (proofDigest !== null && !/^[a-f0-9]{64}$/.test(proofDigest)) {
      throw new Error('SHA-256 organization proof digest required');
    }
    return this.raw.transaction(() => {
      const actor = this.raw.prepare(`
        SELECT actor_type FROM actors WHERE id = ?
      `).get(organizationActorId) as { actor_type: 'person' | 'organization' } | undefined;
      const membership = this.raw.prepare(`
        SELECT 1 FROM organization_memberships
        WHERE organization_actor_id = ? AND member_actor_id = ?
          AND role IN ('owner', 'admin') AND status = 'active'
      `).get(organizationActorId, requestedByActorId);
      if (actor?.actor_type !== 'organization' || !membership) {
        throw new Error('Organization administrator required');
      }
      const verified = this.raw.prepare(`
        SELECT 1 FROM organization_verifications
        WHERE organization_actor_id = ? AND lower(domain) = lower(?) AND status = 'verified'
      `).get(organizationActorId, normalizedDomain);
      if (verified) throw new Error('Organization domain is already verified');
      this.raw.prepare(`
        UPDATE organization_verifications
        SET status = 'rejected', decision_code = 'challenge_replaced',
            evidence_delete_after = ?, updated_at = ?
        WHERE organization_actor_id = ? AND lower(domain) = lower(?) AND status = 'pending'
      `).run(now + 30 * 24 * 60 * 60 * 1000, now, organizationActorId, normalizedDomain);
      const id = randomUUID();
      this.raw.prepare(`
        INSERT INTO organization_verifications
          (id, organization_actor_id, domain, method, status, proof_digest,
           created_at, updated_at)
        VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)
      `).run(id, organizationActorId, normalizedDomain, method, proofDigest, now, now);
      return id;
    })();
  }

  getOrganizationVerification(id: string): OrganizationVerificationRecord | null {
    const row = this.raw.prepare(`
      SELECT id, organization_actor_id, domain, method, status, decision_code,
             created_at, updated_at, verified_at, revoked_at
      FROM organization_verifications WHERE id = ?
    `).get(id) as Parameters<typeof toOrganizationVerification>[0] | undefined;
    return row ? toOrganizationVerification(row) : null;
  }

  listOrganizationVerificationsForOperator(
    status?: OrganizationVerificationRecord['status'],
  ): OrganizationVerificationRecord[] {
    const rows = (status
      ? this.raw.prepare(`
          SELECT id, organization_actor_id, domain, method, status, decision_code,
                 created_at, updated_at, verified_at, revoked_at
          FROM organization_verifications WHERE status = ?
          ORDER BY updated_at DESC, id
        `).all(status)
      : this.raw.prepare(`
          SELECT id, organization_actor_id, domain, method, status, decision_code,
                 created_at, updated_at, verified_at, revoked_at
          FROM organization_verifications
          ORDER BY updated_at DESC, id
        `).all()) as Array<Parameters<typeof toOrganizationVerification>[0]>;
    return rows.map(toOrganizationVerification);
  }

  manuallyVerifyOrganization(
    verificationId: string,
    evidenceDigest: string,
    decisionCode: string,
    now = Date.now(),
  ): OrganizationVerificationRecord {
    if (!/^[a-f0-9]{64}$/.test(evidenceDigest)) {
      throw new Error('SHA-256 organization proof digest required');
    }
    if (!/^[a-z0-9][a-z0-9_:-]{0,63}$/.test(decisionCode)) {
      throw new Error('Bounded organization decision code required');
    }
    return this.raw.transaction(() => {
      const current = this.getOrganizationVerification(verificationId);
      if (!current || current.status !== 'pending') {
        throw new Error('Pending organization verification required');
      }
      const changed = this.raw.prepare(`
        UPDATE organization_verifications
        SET method = 'manual_official_url', status = 'verified', proof_digest = ?,
            decision_code = ?, verified_at = ?, evidence_delete_after = ?, updated_at = ?
        WHERE id = ? AND status = 'pending'
      `).run(
        evidenceDigest,
        decisionCode,
        now,
        now + 30 * 24 * 60 * 60 * 1000,
        now,
        verificationId,
      ).changes;
      if (changed !== 1) throw new Error('Organization verification was already resolved');
      return this.getOrganizationVerification(verificationId)!;
    })();
  }

  getOrganizationProofContext(
    verificationId: string,
    requestedByActorId: string,
  ): OrganizationProofContext | null {
    const row = this.raw.prepare(`
      SELECT v.id, v.organization_actor_id, v.domain, v.method, v.status,
             v.decision_code, v.proof_digest, v.created_at, v.updated_at,
             v.verified_at, v.revoked_at
      FROM organization_verifications v
      JOIN organization_memberships m
        ON m.organization_actor_id = v.organization_actor_id
       AND m.member_actor_id = ?
       AND m.role IN ('owner', 'admin')
       AND m.status = 'active'
      WHERE v.id = ? AND v.status = 'pending' AND v.proof_digest IS NOT NULL
    `).get(requestedByActorId, verificationId) as (
      Parameters<typeof toOrganizationVerification>[0] & { proof_digest: string }
    ) | undefined;
    return row ? {
      verification: toOrganizationVerification(row),
      proofDigest: row.proof_digest,
      createdAt: row.created_at,
    } : null;
  }

  expireOrganizationVerification(id: string, now = Date.now()): boolean {
    return this.raw.prepare(`
      UPDATE organization_verifications
      SET status = 'rejected', decision_code = 'challenge_expired',
          evidence_delete_after = ?, updated_at = ?
      WHERE id = ? AND status = 'pending'
    `).run(now + 30 * 24 * 60 * 60 * 1000, now, id).changes === 1;
  }

  completeOrganizationVerification(
    verificationId: string,
    requestedByActorId: string,
    proofDigest: string,
    now = Date.now(),
  ): OrganizationVerificationRecord {
    if (!/^[a-f0-9]{64}$/.test(proofDigest)) throw new Error('SHA-256 organization proof digest required');
    let expired = false;
    const result = this.raw.transaction((): OrganizationVerificationRecord | null => {
      const context = this.getOrganizationProofContext(verificationId, requestedByActorId);
      if (!context) throw new Error('Pending organization verification required');
      if (context.createdAt + 24 * 60 * 60 * 1000 < now) {
        this.expireOrganizationVerification(verificationId, now);
        expired = true;
        return null;
      }
      if (context.proofDigest !== proofDigest) throw new Error('Organization proof digest mismatch');
      const changed = this.raw.prepare(`
        UPDATE organization_verifications
        SET status = 'verified', decision_code = 'well_known_match',
            verified_at = ?, evidence_delete_after = ?, updated_at = ?
        WHERE id = ? AND status = 'pending' AND proof_digest = ?
      `).run(now, now + 30 * 24 * 60 * 60 * 1000, now, verificationId, proofDigest).changes;
      if (changed !== 1) throw new Error('Organization verification was already resolved');
      return this.getOrganizationVerification(verificationId)!;
    })();
    if (expired) throw new Error('Organization verification challenge expired');
    return result!;
  }

  setOrganizationVerificationStatus(
    id: string,
    status: 'verified' | 'rejected' | 'revoked',
    decisionCode: string,
    now = Date.now(),
  ): boolean {
    if (!/^[a-z0-9][a-z0-9_:-]{0,63}$/.test(decisionCode)) {
      throw new Error('Bounded organization decision code required');
    }
    return this.raw.transaction(() => {
      const changed = this.raw.prepare(`
        UPDATE organization_verifications
        SET status = ?, decision_code = ?, updated_at = ?,
            verified_at = CASE WHEN ? = 'verified' THEN ? ELSE verified_at END,
            revoked_at = CASE WHEN ? = 'revoked' THEN ? ELSE revoked_at END,
            evidence_delete_after = ?
        WHERE id = ?
          AND ((status = 'pending' AND ? IN ('verified', 'rejected'))
            OR (status = 'verified' AND ? = 'revoked'))
      `).run(
        status, decisionCode, now, status, now, status, now,
        now + 30 * 24 * 60 * 60 * 1000, id, status, status,
      ).changes;
      if (changed !== 1) return false;
      if (status === 'revoked') {
        const verification = this.getOrganizationVerification(id)!;
        const stillVerified = this.raw.prepare(`
          SELECT 1 FROM organization_verifications
          WHERE organization_actor_id = ? AND status = 'verified'
          LIMIT 1
        `).get(verification.organizationActorId);
        if (!stillVerified) {
          const claims = this.raw.prepare(`
            SELECT id, status FROM project_claims_v2
            WHERE claimant_actor_id = ?
              AND status IN ('pending', 'needs_reverification', 'verified')
          `).all(verification.organizationActorId) as Array<{
            id: string;
            status: ProjectClaimStatus;
          }>;
          for (const claim of claims) {
            const nextStatus = claim.status === 'verified' ? 'revoked' : 'withdrawn';
            this.raw.prepare(`
              UPDATE project_claims_v2
              SET status = ?, decision_code = 'organization_verification_revoked',
                  revoked_at = ?, updated_at = ?
              WHERE id = ?
            `).run(nextStatus, now, now, claim.id);
            this.raw.prepare(`
              UPDATE claim_challenges SET status = 'failed'
              WHERE claim_id = ? AND status = 'pending'
            `).run(claim.id);
            this.raw.prepare(`
              INSERT INTO claim_events
                (id, claim_id, actor_id, source, from_status, to_status, reason_code, created_at)
              VALUES (?, ?, NULL, 'system', ?, ?, 'organization_verification_revoked', ?)
            `).run(randomUUID(), claim.id, claim.status, nextStatus, now);
          }
          this.raw.prepare(`
            UPDATE claim_transfers SET status = 'cancelled', updated_at = ?
            WHERE status = 'pending'
              AND (target_actor_id = ? OR source_claim_id IN (
                SELECT id FROM project_claims_v2 WHERE claimant_actor_id = ?
              ))
          `).run(now, verification.organizationActorId, verification.organizationActorId);
        }
      }
      return true;
    })();
  }

  getProjectClaim(id: string): ProjectClaim | null {
    const row = this.raw.prepare(`
      SELECT id, idea_id, claimant_actor_id, claimant_kind, claim_kind, status,
             method, decision_code, created_at, updated_at, verified_at, revoked_at
      FROM project_claims_v2 WHERE id = ?
    `).get(id) as Parameters<typeof toProjectClaim>[0] | undefined;
    return row ? toProjectClaim(row) : null;
  }

  listProjectClaimsForOperator(status?: ProjectClaimStatus): ProjectClaim[] {
    const rows = (status
      ? this.raw.prepare(`
          SELECT id, idea_id, claimant_actor_id, claimant_kind, claim_kind,
                 status, method, decision_code, created_at, updated_at,
                 verified_at, revoked_at
          FROM project_claims_v2 WHERE status = ?
          ORDER BY updated_at DESC, id
        `).all(status)
      : this.raw.prepare(`
          SELECT id, idea_id, claimant_actor_id, claimant_kind, claim_kind,
                 status, method, decision_code, created_at, updated_at,
                 verified_at, revoked_at
          FROM project_claims_v2
          ORDER BY updated_at DESC, id
        `).all()) as Array<Parameters<typeof toProjectClaim>[0]>;
    return rows.map(toProjectClaim);
  }

  listProjectClaimsForActor(actorId: string): ProjectClaim[] {
    const rows = this.raw.prepare(`
      SELECT DISTINCT c.id, c.idea_id, c.claimant_actor_id, c.claimant_kind,
             c.claim_kind, c.status, c.method, c.decision_code, c.created_at,
             c.updated_at, c.verified_at, c.revoked_at
      FROM project_claims_v2 c
      LEFT JOIN organization_memberships m
        ON m.organization_actor_id = c.claimant_actor_id
       AND m.member_actor_id = ? AND m.status = 'active'
      WHERE c.claimant_actor_id = ? OR m.member_actor_id = ?
      ORDER BY c.updated_at DESC, c.id
    `).all(actorId, actorId, actorId) as Array<Parameters<typeof toProjectClaim>[0]>;
    return rows.map(toProjectClaim);
  }

  getClaimProofContext(claimId: string, actorId: string): ClaimProofContext | null {
    const claim = this.getProjectClaim(claimId);
    if (!claim || !['pending', 'needs_reverification'].includes(claim.status)) return null;
    const personAuthorized = claim.claimantKind === 'person'
      && claim.claimantActorId === actorId;
    const organizationAuthorized = claim.claimantKind === 'organization'
      && Boolean(this.raw.prepare(`
        SELECT 1 FROM organization_memberships
        WHERE organization_actor_id = ? AND member_actor_id = ?
          AND role IN ('owner', 'admin') AND status = 'active'
      `).get(claim.claimantActorId, actorId));
    if (!personAuthorized && !organizationAuthorized) return null;
    const idea = this.raw.prepare(`
      SELECT source_url, source_domain FROM ideas
      WHERE id = ? AND record_kind = 'live' AND visibility_status = 'published'
    `).get(claim.ideaId) as { source_url: string; source_domain: string } | undefined;
    return idea ? { claim, sourceUrl: idea.source_url, sourceDomain: idea.source_domain } : null;
  }

  getPendingClaimChallenge(
    claimId: string,
    actorId: string,
    now = Date.now(),
  ): PendingClaimChallengeRecord | null {
    return this.raw.transaction(() => {
      if (!this.getClaimProofContext(claimId, actorId)) return null;
      this.raw.prepare(`
        UPDATE claim_challenges SET status = 'expired'
        WHERE claim_id = ? AND status = 'pending' AND expires_at < ?
      `).run(claimId, now);
      const row = this.raw.prepare(`
        SELECT id, claim_id, method, proof_url, token_digest, expires_at, attempts
        FROM claim_challenges
        WHERE claim_id = ? AND status = 'pending'
      `).get(claimId) as {
        id: string;
        claim_id: string;
        method: ClaimChallenge['method'];
        proof_url: string;
        token_digest: string;
        expires_at: number;
        attempts: number;
      } | undefined;
      return row ? {
        id: row.id,
        claimId: row.claim_id,
        method: row.method,
        proofUrl: row.proof_url,
        tokenDigest: row.token_digest,
        expiresAt: row.expires_at,
        attempts: row.attempts,
      } : null;
    })();
  }

  createProjectClaim(
    ideaId: string,
    claimantActorId: string,
    requestedByActorId: string,
    now = Date.now(),
  ): ProjectClaim | null {
    return this.raw.transaction(() => {
      const visible = this.raw.prepare(`
        SELECT id FROM ideas WHERE id = ? AND record_kind = 'live' AND visibility_status = 'published'
      `).get(ideaId);
      if (!visible) return null;
      if (this.getMemberAccount(requestedByActorId)?.status !== 'active') {
        throw new Error('Active requesting member required');
      }
      const claimant = this.raw.prepare(`
        SELECT actor_type FROM actors WHERE id = ?
      `).get(claimantActorId) as { actor_type: 'person' | 'organization' } | undefined;
      if (!claimant) throw new Error('Claimant not found');
      if (claimant.actor_type === 'person' && claimantActorId !== requestedByActorId) {
        throw new Error('A member can only create its own person claim');
      }
      if (claimant.actor_type === 'organization') {
        const authorized = this.raw.prepare(`
          SELECT 1 FROM organization_memberships
          WHERE organization_actor_id = ? AND member_actor_id = ?
            AND role IN ('owner', 'admin') AND status = 'active'
        `).get(claimantActorId, requestedByActorId);
        const verified = this.raw.prepare(`
          SELECT 1 FROM organization_verifications
          WHERE organization_actor_id = ? AND status = 'verified' LIMIT 1
        `).get(claimantActorId);
        if (!authorized || !verified) throw new Error('Verified organization administrator required');
      }
      const claimKind = claimant.actor_type === 'organization' ? 'organization' : 'creator';
      const existing = this.raw.prepare(`
        SELECT id FROM project_claims_v2
        WHERE idea_id = ? AND claimant_actor_id = ? AND claim_kind = ?
          AND status IN ('pending', 'needs_reverification', 'verified')
      `).get(ideaId, claimantActorId, claimKind) as { id: string } | undefined;
      if (existing) return this.getProjectClaim(existing.id);
      const id = randomUUID();
      this.raw.prepare(`
        INSERT INTO project_claims_v2
          (id, idea_id, claimant_actor_id, claimant_kind, claim_kind, status,
           created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
      `).run(id, ideaId, claimantActorId, claimant.actor_type, claimKind, now, now);
      this.raw.prepare(`
        INSERT INTO claim_events
          (id, claim_id, actor_id, source, from_status, to_status, reason_code, created_at)
        VALUES (?, ?, ?, 'member', NULL, 'pending', 'claim_created', ?)
      `).run(randomUUID(), id, requestedByActorId, now);
      return this.getProjectClaim(id);
    })();
  }

  setProjectClaimStatus(
    claimId: string,
    status: 'verified' | 'rejected' | 'revoked' | 'withdrawn',
    decisionCode: string,
    source: 'member' | 'operator' | 'system',
    actorId: string | null,
    method: string | null = null,
    now = Date.now(),
  ): ProjectClaim | null {
    if (!/^[a-z0-9][a-z0-9_:-]{0,63}$/.test(decisionCode)) {
      throw new Error('Bounded claim decision code required');
    }
    return this.raw.transaction(() => {
      const current = this.getProjectClaim(claimId);
      if (!current) return null;
      const allowed = (status === 'verified' || status === 'rejected')
        ? new Set<ProjectClaimStatus>(['pending', 'needs_reverification'])
        : status === 'revoked'
          ? new Set<ProjectClaimStatus>(['verified'])
          : new Set<ProjectClaimStatus>(['pending', 'needs_reverification']);
      if (!allowed.has(current.status)) throw new Error(`Invalid claim transition ${current.status} -> ${status}`);
      if (source === 'member') {
        if (!actorId || !['revoked', 'withdrawn'].includes(status)) {
          throw new Error('Members may only withdraw or revoke their own claim');
        }
        const personAuthorized = current.claimantKind === 'person'
          && current.claimantActorId === actorId;
        const organizationAuthorized = current.claimantKind === 'organization'
          && Boolean(this.raw.prepare(`
            SELECT 1 FROM organization_memberships
            WHERE organization_actor_id = ? AND member_actor_id = ?
              AND role IN ('owner', 'admin') AND status = 'active'
          `).get(current.claimantActorId, actorId));
        if (!personAuthorized && !organizationAuthorized) throw new Error('Claim controller required');
      }
      this.raw.prepare(`
        UPDATE project_claims_v2
        SET status = ?, method = COALESCE(?, method), decision_code = ?, updated_at = ?,
            verified_at = CASE WHEN ? = 'verified' THEN ? ELSE verified_at END,
            revoked_at = CASE WHEN ? IN ('revoked', 'withdrawn') THEN ? ELSE revoked_at END
        WHERE id = ?
      `).run(status, method, decisionCode, now, status, now, status, now, claimId);
      if (status !== 'verified') {
        this.raw.prepare(`
          UPDATE claim_challenges SET status = 'failed'
          WHERE claim_id = ? AND status = 'pending'
        `).run(claimId);
      }
      this.raw.prepare(`
        INSERT INTO claim_events
          (id, claim_id, actor_id, source, from_status, to_status, reason_code, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(randomUUID(), claimId, actorId, source, current.status, status, decisionCode, now);
      return this.getProjectClaim(claimId);
    })();
  }

  createClaimChallenge(
    claimId: string,
    requestedByActorId: string,
    input: {
      method: ClaimChallenge['method'];
      tokenDigest: string;
      proofUrl: string;
      expiresAt: number;
    },
    now = Date.now(),
  ): ClaimChallenge {
    if (!/^[a-f0-9]{64}$/.test(input.tokenDigest)) throw new Error('SHA-256 challenge digest required');
    const proofUrl = new URL(input.proofUrl);
    if (proofUrl.protocol !== 'https:') throw new Error('HTTPS proof URL required');
    if (input.expiresAt <= now || input.expiresAt > now + 24 * 60 * 60 * 1000) {
      throw new Error('Challenge expiry must be within 24 hours');
    }
    return this.raw.transaction(() => {
      const claim = this.getProjectClaim(claimId);
      if (!claim || !['pending', 'needs_reverification'].includes(claim.status)) {
        throw new Error('Pending claim required');
      }
      const personAuthorized = claim.claimantKind === 'person'
        && claim.claimantActorId === requestedByActorId;
      const organizationAuthorized = claim.claimantKind === 'organization'
        && Boolean(this.raw.prepare(`
          SELECT 1 FROM organization_memberships
          WHERE organization_actor_id = ? AND member_actor_id = ?
            AND role IN ('owner', 'admin') AND status = 'active'
        `).get(claim.claimantActorId, requestedByActorId));
      if (!personAuthorized && !organizationAuthorized) throw new Error('Claim controller required');
      this.raw.prepare(`
        UPDATE claim_challenges SET status = 'expired'
        WHERE claim_id = ? AND status = 'pending'
      `).run(claimId);
      const id = randomUUID();
      this.raw.prepare(`
        INSERT INTO claim_challenges
          (id, claim_id, method, token_digest, proof_url, status, expires_at,
           attempts, created_at)
        VALUES (?, ?, ?, ?, ?, 'pending', ?, 0, ?)
      `).run(id, claimId, input.method, input.tokenDigest, proofUrl.toString(), input.expiresAt, now);
      return {
        id,
        claimId,
        method: input.method,
        proofUrl: proofUrl.toString(),
        status: 'pending' as const,
        expiresAt: new Date(input.expiresAt).toISOString(),
        attempts: 0,
        consumedAt: null,
        createdAt: new Date(now).toISOString(),
      };
    })();
  }

  finishClaimChallenge(id: string, success: boolean, now = Date.now()): boolean {
    return this.raw.transaction(() => {
      const challenge = this.raw.prepare(`
        SELECT status, expires_at FROM claim_challenges WHERE id = ?
      `).get(id) as { status: ClaimChallenge['status']; expires_at: number } | undefined;
      if (!challenge || challenge.status !== 'pending') return false;
      if (challenge.expires_at < now) {
        this.raw.prepare(`
          UPDATE claim_challenges SET status = 'expired' WHERE id = ? AND status = 'pending'
        `).run(id);
        return false;
      }
      const status = success ? 'consumed' : 'failed';
      return this.raw.prepare(`
        UPDATE claim_challenges
        SET status = ?, attempts = attempts + 1,
            consumed_at = CASE WHEN ? = 'consumed' THEN ? ELSE consumed_at END
        WHERE id = ? AND status = 'pending'
      `).run(status, status, now, id).changes === 1;
    })();
  }

  failClaimChallengeAttempt(id: string, now = Date.now()): ClaimChallengeFailure | null {
    return this.raw.transaction(() => {
      const challenge = this.raw.prepare(`
        SELECT status, expires_at, attempts FROM claim_challenges WHERE id = ?
      `).get(id) as {
        status: ClaimChallenge['status'];
        expires_at: number;
        attempts: number;
      } | undefined;
      if (!challenge || challenge.status !== 'pending') return null;
      if (challenge.expires_at < now) {
        this.raw.prepare(`
          UPDATE claim_challenges SET status = 'expired' WHERE id = ? AND status = 'pending'
        `).run(id);
        return { status: 'expired' as const, attempts: challenge.attempts };
      }
      const attempts = challenge.attempts + 1;
      const status = attempts >= 3 ? 'failed' as const : 'pending' as const;
      this.raw.prepare(`
        UPDATE claim_challenges SET status = ?, attempts = ?
        WHERE id = ? AND status = 'pending'
      `).run(status, attempts, id);
      return { status, attempts };
    })();
  }

  completeClaimChallenge(
    claimId: string,
    challengeId: string,
    actorId: string,
    evidenceDigest: string,
    now = Date.now(),
  ): ClaimChallengeCompletion {
    if (!/^[a-f0-9]{64}$/.test(evidenceDigest)) throw new Error('SHA-256 evidence digest required');
    return this.raw.transaction(() => {
      const context = this.getClaimProofContext(claimId, actorId);
      if (!context) throw new Error('Pending claim controller required');
      const challenge = this.raw.prepare(`
        SELECT id, method, proof_url, token_digest, status, expires_at
        FROM claim_challenges WHERE id = ? AND claim_id = ?
      `).get(challengeId, claimId) as {
        id: string;
        method: ClaimChallenge['method'];
        proof_url: string;
        token_digest: string;
        status: ClaimChallenge['status'];
        expires_at: number;
      } | undefined;
      if (!challenge || challenge.status !== 'pending' || challenge.expires_at < now) {
        throw new Error('Pending unexpired challenge required');
      }
      if (challenge.token_digest !== evidenceDigest) throw new Error('Claim proof digest mismatch');
      const consumed = this.raw.prepare(`
        UPDATE claim_challenges
        SET status = 'consumed', attempts = attempts + 1, consumed_at = ?
        WHERE id = ? AND status = 'pending'
      `).run(now, challengeId).changes;
      if (consumed !== 1) throw new Error('Claim challenge was already consumed');

      const conflict = this.raw.prepare(`
        SELECT id FROM project_claims_v2
        WHERE idea_id = ? AND status = 'verified' AND id <> ?
        LIMIT 1
      `).get(context.claim.ideaId, claimId);
      const outcome = conflict ? 'conflict' as const : 'verified' as const;
      const decisionCode = conflict ? 'well_known_control_conflict' : 'well_known_match';
      this.raw.prepare(`
        INSERT INTO claim_evidence
          (id, claim_id, method, evidence_url, evidence_digest, decision_code,
           resolved_at, delete_after, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        randomUUID(), claimId, challenge.method, challenge.proof_url, evidenceDigest,
        decisionCode, now, now + 30 * 24 * 60 * 60 * 1000, now,
      );
      if (conflict) {
        this.raw.prepare(`
          UPDATE project_claims_v2
          SET method = ?, decision_code = ?, updated_at = ? WHERE id = ?
        `).run(challenge.method, decisionCode, now, claimId);
        this.raw.prepare(`
          INSERT INTO claim_events
            (id, claim_id, actor_id, source, from_status, to_status, reason_code, created_at)
          VALUES (?, ?, ?, 'system', ?, ?, ?, ?)
        `).run(
          randomUUID(), claimId, actorId, context.claim.status, context.claim.status,
          decisionCode, now,
        );
      } else {
        this.raw.prepare(`
          UPDATE project_claims_v2
          SET status = 'verified', method = ?, decision_code = ?,
              verified_at = ?, updated_at = ?
          WHERE id = ? AND status IN ('pending', 'needs_reverification')
        `).run(challenge.method, decisionCode, now, now, claimId);
        this.raw.prepare(`
          INSERT INTO claim_events
            (id, claim_id, actor_id, source, from_status, to_status, reason_code, created_at)
          VALUES (?, ?, ?, 'system', ?, 'verified', ?, ?)
        `).run(randomUUID(), claimId, actorId, context.claim.status, decisionCode, now);
      }
      return { outcome, claim: this.getProjectClaim(claimId)! };
    })();
  }

  recordClaimEvidence(
    claimId: string,
    input: { method: string; evidenceUrl: string | null; evidenceDigest: string; decisionCode: string },
    now = Date.now(),
  ): string {
    if (!/^[a-f0-9]{64}$/.test(input.evidenceDigest)) throw new Error('SHA-256 evidence digest required');
    if (!input.method.trim() || !input.decisionCode.trim()) {
      throw new Error('Evidence method and decision code are required');
    }
    const normalizedEvidenceUrl = input.evidenceUrl === null ? null : new URL(input.evidenceUrl);
    if (normalizedEvidenceUrl && normalizedEvidenceUrl.protocol !== 'https:') {
      throw new Error('HTTPS evidence URL required');
    }
    const id = randomUUID();
    this.raw.prepare(`
      INSERT INTO claim_evidence
        (id, claim_id, method, evidence_url, evidence_digest, decision_code,
         resolved_at, delete_after, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, claimId, input.method, normalizedEvidenceUrl?.toString() ?? null, input.evidenceDigest,
      input.decisionCode, now, now + 30 * 24 * 60 * 60 * 1000, now,
    );
    return id;
  }

  manuallyVerifyProjectClaim(
    claimId: string,
    evidenceUrl: string,
    evidenceDigest: string,
    decisionCode: string,
    now = Date.now(),
  ): ProjectClaim {
    if (!/^[a-z0-9][a-z0-9_:-]{0,63}$/.test(decisionCode)) {
      throw new Error('Bounded claim decision code required');
    }
    return this.raw.transaction(() => {
      const claim = this.getProjectClaim(claimId);
      if (!claim || !['pending', 'needs_reverification'].includes(claim.status)) {
        throw new Error('Pending claim required for manual verification');
      }
      this.recordClaimEvidence(claimId, {
        method: 'manual_official_url',
        evidenceUrl,
        evidenceDigest,
        decisionCode,
      }, now);
      return this.setProjectClaimStatus(
        claimId,
        'verified',
        decisionCode,
        'operator',
        null,
        'manual_official_url',
        now,
      )!;
    })();
  }

  createClaimTransfer(
    sourceClaimId: string,
    targetActorId: string,
    initiatedByActorId: string,
    expiresAt: number,
    now = Date.now(),
  ): ClaimTransfer {
    if (expiresAt <= now || expiresAt > now + 7 * 24 * 60 * 60 * 1000) {
      throw new Error('Transfer expiry must be within seven days');
    }
    return this.raw.transaction(() => {
      const claim = this.getProjectClaim(sourceClaimId);
      if (!claim || claim.status !== 'verified' || !claim.claimantActorId) {
        throw new Error('Verified source claim required');
      }
      const personAuthorized = claim.claimantKind === 'person'
        && claim.claimantActorId === initiatedByActorId;
      const organizationAuthorized = claim.claimantKind === 'organization'
        && Boolean(this.raw.prepare(`
          SELECT 1 FROM organization_memberships
          WHERE organization_actor_id = ? AND member_actor_id = ?
            AND role IN ('owner', 'admin') AND status = 'active'
        `).get(claim.claimantActorId, initiatedByActorId));
      if (!personAuthorized && !organizationAuthorized) throw new Error('Claim controller required');
      if (claim.claimantActorId === targetActorId) throw new Error('Claim already belongs to target');
      const target = this.raw.prepare(`SELECT actor_type FROM actors WHERE id = ?`).get(targetActorId);
      if (!target) throw new Error('Transfer target not found');
      this.raw.prepare(`
        UPDATE claim_transfers SET status = 'cancelled', updated_at = ?
        WHERE source_claim_id = ? AND status = 'pending'
      `).run(now, sourceClaimId);
      const id = randomUUID();
      this.raw.prepare(`
        INSERT INTO claim_transfers
          (id, source_claim_id, target_actor_id, status, expires_at, created_at, updated_at)
        VALUES (?, ?, ?, 'pending', ?, ?, ?)
      `).run(id, sourceClaimId, targetActorId, expiresAt, now, now);
      return this.getClaimTransfer(id)!;
    })();
  }

  getClaimTransfer(id: string): ClaimTransfer | null {
    const row = this.raw.prepare(`
      SELECT id, source_claim_id, target_actor_id, status, expires_at,
             accepted_at, created_at, updated_at
      FROM claim_transfers WHERE id = ?
    `).get(id) as Parameters<typeof toClaimTransfer>[0] | undefined;
    return row ? toClaimTransfer(row) : null;
  }

  listClaimTransfersForActor(actorId: string): ClaimTransfer[] {
    const rows = this.raw.prepare(`
      SELECT DISTINCT t.id, t.source_claim_id, t.target_actor_id, t.status,
             t.expires_at, t.accepted_at, t.created_at, t.updated_at
      FROM claim_transfers t
      JOIN project_claims_v2 source ON source.id = t.source_claim_id
      LEFT JOIN organization_memberships source_membership
        ON source_membership.organization_actor_id = source.claimant_actor_id
       AND source_membership.member_actor_id = ?
       AND source_membership.status = 'active'
      LEFT JOIN organization_memberships target_membership
        ON target_membership.organization_actor_id = t.target_actor_id
       AND target_membership.member_actor_id = ?
       AND target_membership.status = 'active'
      WHERE source.claimant_actor_id = ?
         OR source_membership.member_actor_id = ?
         OR t.target_actor_id = ?
         OR target_membership.member_actor_id = ?
      ORDER BY t.updated_at DESC, t.id
    `).all(actorId, actorId, actorId, actorId, actorId, actorId) as Array<Parameters<typeof toClaimTransfer>[0]>;
    return rows.map(toClaimTransfer);
  }

  acceptClaimTransfer(
    transferId: string,
    targetActorId: string,
    acceptedByActorId: string,
    now = Date.now(),
  ): ProjectClaim {
    let expired = false;
    const result = this.raw.transaction((): ProjectClaim | null => {
      const transfer = this.raw.prepare(`
        SELECT id, source_claim_id, target_actor_id, status, expires_at
        FROM claim_transfers WHERE id = ?
      `).get(transferId) as {
        id: string;
        source_claim_id: string;
        target_actor_id: string | null;
        status: ClaimTransfer['status'];
        expires_at: number;
      } | undefined;
      if (!transfer || transfer.status !== 'pending' || transfer.target_actor_id !== targetActorId) {
        throw new Error('Pending transfer for target required');
      }
      if (transfer.expires_at < now) {
        this.raw.prepare(`
          UPDATE claim_transfers SET status = 'expired', updated_at = ? WHERE id = ?
        `).run(now, transferId);
        expired = true;
        return null;
      }
      const target = this.raw.prepare(`
        SELECT actor_type FROM actors WHERE id = ?
      `).get(targetActorId) as { actor_type: 'person' | 'organization' } | undefined;
      if (!target) throw new Error('Transfer target not found');
      if (target.actor_type === 'person') {
        if (targetActorId !== acceptedByActorId || this.getMemberAccount(acceptedByActorId)?.status !== 'active') {
          throw new Error('Active target member required');
        }
      } else {
        const authorized = this.raw.prepare(`
          SELECT 1 FROM organization_memberships
          WHERE organization_actor_id = ? AND member_actor_id = ?
            AND role IN ('owner', 'admin') AND status = 'active'
        `).get(targetActorId, acceptedByActorId);
        const verified = this.raw.prepare(`
          SELECT 1 FROM organization_verifications
          WHERE organization_actor_id = ? AND status = 'verified' LIMIT 1
        `).get(targetActorId);
        if (!authorized || !verified) throw new Error('Verified organization administrator required');
      }
      const source = this.getProjectClaim(transfer.source_claim_id);
      if (!source || source.status !== 'verified') throw new Error('Verified source claim required');
      this.raw.prepare(`
        UPDATE project_claims_v2
        SET status = 'revoked', decision_code = 'transferred', revoked_at = ?, updated_at = ?
        WHERE id = ?
      `).run(now, now, source.id);
      this.raw.prepare(`
        INSERT INTO claim_events
          (id, claim_id, actor_id, source, from_status, to_status, reason_code, created_at)
        VALUES (?, ?, ?, 'member', 'verified', 'revoked', 'transferred', ?)
      `).run(randomUUID(), source.id, acceptedByActorId, now);
      const claimKind = target.actor_type === 'organization' ? 'organization' : 'creator';
      const existingTargetClaim = this.raw.prepare(`
        SELECT id, status FROM project_claims_v2
        WHERE idea_id = ? AND claimant_actor_id = ? AND claim_kind = ?
          AND status IN ('pending', 'needs_reverification')
        LIMIT 1
      `).get(source.ideaId, targetActorId, claimKind) as {
        id: string;
        status: ProjectClaimStatus;
      } | undefined;
      const claimId = existingTargetClaim?.id ?? randomUUID();
      if (existingTargetClaim) {
        this.raw.prepare(`
          UPDATE project_claims_v2
          SET status = 'verified', method = 'transfer', decision_code = 'transfer_accepted',
              verified_at = ?, updated_at = ?
          WHERE id = ? AND status IN ('pending', 'needs_reverification')
        `).run(now, now, claimId);
      } else {
        this.raw.prepare(`
          INSERT INTO project_claims_v2
            (id, idea_id, claimant_actor_id, claimant_kind, claim_kind, status,
             method, decision_code, created_at, updated_at, verified_at)
          VALUES (?, ?, ?, ?, ?, 'verified', 'transfer', 'transfer_accepted', ?, ?, ?)
        `).run(claimId, source.ideaId, targetActorId, target.actor_type, claimKind, now, now, now);
      }
      this.raw.prepare(`
        INSERT INTO claim_events
          (id, claim_id, actor_id, source, from_status, to_status, reason_code, created_at)
        VALUES (?, ?, ?, 'member', ?, 'verified', 'transfer_accepted', ?)
      `).run(randomUUID(), claimId, acceptedByActorId, existingTargetClaim?.status ?? null, now);
      this.raw.prepare(`
        UPDATE claim_transfers
        SET status = 'accepted', accepted_at = ?, updated_at = ? WHERE id = ?
      `).run(now, now, transferId);
      return this.getProjectClaim(claimId)!;
    })();
    if (expired) throw new Error('Claim transfer expired');
    return result!;
  }

  declineClaimTransfer(
    transferId: string,
    targetActorId: string,
    declinedByActorId: string,
    now = Date.now(),
  ): boolean {
    return this.raw.transaction(() => {
      const transfer = this.getClaimTransfer(transferId);
      if (!transfer || transfer.status !== 'pending' || transfer.targetActorId !== targetActorId) {
        throw new Error('Pending transfer for target required');
      }
      const target = this.raw.prepare(`SELECT actor_type FROM actors WHERE id = ?`)
        .get(targetActorId) as { actor_type: 'person' | 'organization' } | undefined;
      const authorized = target?.actor_type === 'person'
        ? targetActorId === declinedByActorId
        : target?.actor_type === 'organization' && Boolean(this.raw.prepare(`
          SELECT 1 FROM organization_memberships
          WHERE organization_actor_id = ? AND member_actor_id = ?
            AND role IN ('owner', 'admin') AND status = 'active'
        `).get(targetActorId, declinedByActorId));
      if (!authorized) throw new Error('Transfer target controller required');
      return this.raw.prepare(`
        UPDATE claim_transfers SET status = 'declined', updated_at = ?
        WHERE id = ? AND status = 'pending'
      `).run(now, transferId).changes === 1;
    })();
  }

  cancelClaimTransfer(transferId: string, cancelledByActorId: string, now = Date.now()): boolean {
    return this.raw.transaction(() => {
      const transfer = this.getClaimTransfer(transferId);
      if (!transfer || transfer.status !== 'pending') throw new Error('Pending transfer required');
      const source = this.getProjectClaim(transfer.sourceClaimId);
      if (!source || !source.claimantActorId) throw new Error('Transfer source claim required');
      const authorized = source.claimantKind === 'person'
        ? source.claimantActorId === cancelledByActorId
        : Boolean(this.raw.prepare(`
          SELECT 1 FROM organization_memberships
          WHERE organization_actor_id = ? AND member_actor_id = ?
            AND role IN ('owner', 'admin') AND status = 'active'
        `).get(source.claimantActorId, cancelledByActorId));
      if (!authorized) throw new Error('Claim controller required');
      return this.raw.prepare(`
        UPDATE claim_transfers SET status = 'cancelled', updated_at = ?
        WHERE id = ? AND status = 'pending'
      `).run(now, transferId).changes === 1;
    })();
  }

  createModerationAppeal(
    targetKind: ModerationAppeal['targetKind'],
    targetId: string,
    appellantActorId: string,
    reasonCode: string,
    now = Date.now(),
  ): ModerationAppeal {
    if (!targetId.trim() || !/^[a-z0-9][a-z0-9_:-]{0,63}$/.test(reasonCode)) {
      throw new Error('Appeal target and bounded reason are required');
    }
    return this.raw.transaction(() => {
      const actor = this.raw.prepare(`SELECT 1 FROM actors WHERE id = ?`).get(appellantActorId);
      if (!actor) throw new Error('Appellant not found');
      if (targetKind === 'account' && targetId !== appellantActorId) {
        throw new Error('A member can only appeal its own account restriction');
      }
      if (targetKind === 'claim') {
        const claim = this.getProjectClaim(targetId);
        const personAuthorized = claim?.claimantKind === 'person'
          && claim.claimantActorId === appellantActorId;
        const organizationAuthorized = claim?.claimantKind === 'organization'
          && Boolean(this.raw.prepare(`
            SELECT 1 FROM organization_memberships
            WHERE organization_actor_id = ? AND member_actor_id = ?
              AND role IN ('owner', 'admin') AND status = 'active'
          `).get(claim.claimantActorId, appellantActorId));
        if (!claim || (!personAuthorized && !organizationAuthorized)) {
          throw new Error('Claim controller required for appeal');
        }
      }
      if (targetKind === 'content') {
        const authorized = this.raw.prepare(`
          SELECT 1
          FROM ideas i
          LEFT JOIN submission_actors sa ON sa.submission_id = i.submission_id
          LEFT JOIN project_claims_v2 c ON c.idea_id = i.id
            AND c.status IN ('pending', 'needs_reverification', 'verified', 'rejected', 'revoked')
          LEFT JOIN organization_memberships om ON om.organization_actor_id = c.claimant_actor_id
            AND om.status = 'active'
          WHERE i.id = ?
            AND (sa.actor_id = ? OR c.claimant_actor_id = ? OR om.member_actor_id = ?)
          LIMIT 1
        `).get(targetId, appellantActorId, appellantActorId, appellantActorId);
        if (!authorized) throw new Error('Content submitter or claim controller required for appeal');
      }
      const existing = this.raw.prepare(`
        SELECT id FROM moderation_appeals
        WHERE target_kind = ? AND target_id = ? AND appellant_actor_id = ? AND status = 'pending'
      `).get(targetKind, targetId, appellantActorId) as { id: string } | undefined;
      if (existing) return this.getModerationAppeal(existing.id)!;
      const id = randomUUID();
      this.raw.prepare(`
        INSERT INTO moderation_appeals
          (id, target_kind, target_id, appellant_actor_id, reason_code, status,
           created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
      `).run(id, targetKind, targetId, appellantActorId, reasonCode, now, now);
      return this.getModerationAppeal(id)!;
    })();
  }

  getModerationAppeal(id: string): ModerationAppeal | null {
    const row = this.raw.prepare(`
      SELECT id, target_kind, target_id, appellant_actor_id, reason_code, status,
             decision_code, created_at, updated_at, resolved_at
      FROM moderation_appeals WHERE id = ?
    `).get(id) as {
      id: string;
      target_kind: ModerationAppeal['targetKind'];
      target_id: string;
      appellant_actor_id: string | null;
      reason_code: string;
      status: ModerationAppeal['status'];
      decision_code: string | null;
      created_at: number;
      updated_at: number;
      resolved_at: number | null;
    } | undefined;
    return row ? {
      id: row.id,
      targetKind: row.target_kind,
      targetId: row.target_id,
      appellantActorId: row.appellant_actor_id,
      reasonCode: row.reason_code,
      status: row.status,
      decisionCode: row.decision_code,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
      resolvedAt: iso(row.resolved_at),
    } : null;
  }

  listModerationAppealsForOperator(status?: ModerationAppeal['status']): ModerationAppeal[] {
    const rows = (status
      ? this.raw.prepare(`
          SELECT id FROM moderation_appeals WHERE status = ? ORDER BY updated_at DESC, id
        `).all(status)
      : this.raw.prepare(`
          SELECT id FROM moderation_appeals ORDER BY updated_at DESC, id
        `).all()) as Array<{ id: string }>;
    return rows.map((row) => this.getModerationAppeal(row.id)!);
  }

  listModerationAppealsForActor(actorId: string): ModerationAppeal[] {
    const rows = this.raw.prepare(`
      SELECT id FROM moderation_appeals
      WHERE appellant_actor_id = ?
      ORDER BY updated_at DESC, id
    `).all(actorId) as Array<{ id: string }>;
    return rows.map((row) => this.getModerationAppeal(row.id)!);
  }

  resolveModerationAppeal(
    id: string,
    status: 'resolved' | 'rejected',
    decisionCode: string,
    now = Date.now(),
  ): boolean {
    if (!/^[a-z0-9][a-z0-9_:-]{0,63}$/.test(decisionCode)) {
      throw new Error('Bounded appeal decision code required');
    }
    return this.raw.prepare(`
      UPDATE moderation_appeals
      SET status = ?, decision_code = ?, resolved_at = ?, updated_at = ?
      WHERE id = ? AND status = 'pending'
    `).run(status, decisionCode, now, now, id).changes === 1;
  }

  createPrivacyHold(
    targetKind: 'actor' | 'claim' | 'appeal',
    targetId: string,
    reasonCode: string,
    reviewAt: number,
    expiresAt: number,
    now = Date.now(),
    holdId: string = randomUUID(),
  ): string {
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(holdId)
      || !targetId.trim() || !/^[a-z0-9][a-z0-9_:-]{0,63}$/.test(reasonCode)
      || reviewAt <= now || expiresAt < reviewAt
      || reviewAt > now + 365 * 24 * 60 * 60 * 1000
      || expiresAt > now + 2 * 365 * 24 * 60 * 60 * 1000) {
      throw new Error('Hold target, reason, future review, and expiry are required');
    }
    const targetExists = targetKind === 'actor'
      ? this.raw.prepare('SELECT 1 FROM actors WHERE id = ?').get(targetId)
      : targetKind === 'claim'
        ? this.raw.prepare('SELECT 1 FROM project_claims_v2 WHERE id = ?').get(targetId)
        : this.raw.prepare('SELECT 1 FROM moderation_appeals WHERE id = ?').get(targetId);
    if (!targetExists) throw new Error('Privacy hold target not found');
    this.raw.prepare(`
      INSERT INTO privacy_holds
        (id, target_kind, target_id, reason_code, review_at, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(holdId, targetKind, targetId, reasonCode, reviewAt, expiresAt, now);
    return holdId;
  }

  listPrivacyHolds(activeOnly = true, now = Date.now()): PrivacyHoldRecord[] {
    const rows = (activeOnly
      ? this.raw.prepare(`
          SELECT id, target_kind, target_id, reason_code, review_at, expires_at,
                 released_at, created_at
          FROM privacy_holds
          WHERE released_at IS NULL AND expires_at >= ?
          ORDER BY review_at, id
        `).all(now)
      : this.raw.prepare(`
          SELECT id, target_kind, target_id, reason_code, review_at, expires_at,
                 released_at, created_at
          FROM privacy_holds
          ORDER BY created_at DESC, id
        `).all()) as Array<{
          id: string;
          target_kind: PrivacyHoldRecord['targetKind'];
          target_id: string;
          reason_code: string;
          review_at: number;
          expires_at: number;
          released_at: number | null;
          created_at: number;
        }>;
    return rows.map((row) => ({
      id: row.id,
      targetKind: row.target_kind,
      targetId: row.target_id,
      reasonCode: row.reason_code,
      reviewAt: new Date(row.review_at).toISOString(),
      expiresAt: new Date(row.expires_at).toISOString(),
      releasedAt: iso(row.released_at),
      createdAt: new Date(row.created_at).toISOString(),
    }));
  }

  releasePrivacyHold(id: string, now = Date.now()): boolean {
    return this.raw.prepare(`
      UPDATE privacy_holds SET released_at = ? WHERE id = ? AND released_at IS NULL
    `).run(now, id).changes === 1;
  }

  hasActivePrivacyHold(targetKind: 'actor' | 'claim' | 'appeal', targetId: string, now = Date.now()): boolean {
    return Boolean(this.raw.prepare(`
      SELECT 1 FROM privacy_holds
      WHERE target_kind = ? AND target_id = ? AND released_at IS NULL AND expires_at >= ?
      LIMIT 1
    `).get(targetKind, targetId, now));
  }

  createIdeaClaim(ideaId: string, actorId: string, now = Date.now()): IdeaClaim | null {
    return this.raw.transaction(() => {
      const visible = this.raw.prepare(`
        SELECT id FROM ideas WHERE id = ? AND record_kind = 'live' AND visibility_status = 'published'
      `).get(ideaId);
      if (!visible) return null;
      const id = randomUUID();
      this.raw.prepare(`
        INSERT INTO idea_claims (id, idea_id, actor_id, role, status, created_at, updated_at)
        VALUES (?, ?, ?, 'creator', 'pending', ?, ?)
        ON CONFLICT(idea_id, actor_id, role) DO UPDATE SET
          status = CASE WHEN status = 'revoked' THEN 'pending' ELSE status END,
          updated_at = excluded.updated_at
      `).run(id, ideaId, actorId, now, now);
      const row = this.raw.prepare(`
        SELECT id, idea_id, actor_id, role, status, created_at FROM idea_claims
        WHERE idea_id = ? AND actor_id = ? AND role = 'creator'
      `).get(ideaId, actorId) as {
        id: string; idea_id: string; actor_id: string; role: 'creator';
        status: IdeaClaim['status']; created_at: number;
      };
      const actor = this.raw.prepare(`
        SELECT actor_type FROM actors WHERE id = ?
      `).get(actorId) as { actor_type: 'person' | 'organization' };
      const activeV2 = this.raw.prepare(`
        SELECT id, status FROM project_claims_v2
        WHERE idea_id = ? AND claimant_actor_id = ?
          AND status IN ('pending', 'needs_reverification', 'verified')
        LIMIT 1
      `).get(ideaId, actorId) as { id: string; status: ProjectClaimStatus } | undefined;
      const sameV2 = this.getProjectClaim(row.id);
      if (!activeV2 && !sameV2) {
        const claimKind = actor.actor_type === 'organization' ? 'organization' : 'creator';
        this.raw.prepare(`
          INSERT INTO project_claims_v2
            (id, idea_id, claimant_actor_id, claimant_kind, claim_kind, status,
             method, decision_code, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, 'pending', 'legacy_bridge', 'legacy_route_pending', ?, ?)
        `).run(row.id, ideaId, actorId, actor.actor_type, claimKind, now, now);
        this.raw.prepare(`
          INSERT INTO claim_events
            (id, claim_id, actor_id, source, from_status, to_status, reason_code, created_at)
          VALUES (?, ?, ?, 'system', NULL, 'pending', 'legacy_route_bridge', ?)
        `).run(randomUUID(), row.id, actorId, now);
      } else if (sameV2 && row.status === 'pending'
        && ['revoked', 'withdrawn'].includes(sameV2.status)) {
        this.raw.prepare(`
          UPDATE project_claims_v2
          SET status = 'pending', method = 'legacy_bridge', decision_code = 'legacy_route_reopened',
              verified_at = NULL, revoked_at = NULL, updated_at = ?
          WHERE id = ?
        `).run(now, row.id);
        this.raw.prepare(`
          INSERT INTO claim_events
            (id, claim_id, actor_id, source, from_status, to_status, reason_code, created_at)
          VALUES (?, ?, ?, 'system', ?, 'pending', 'legacy_route_reopened', ?)
        `).run(randomUUID(), row.id, actorId, sameV2.status, now);
      }
      return {
        id: row.id,
        ideaId: row.idea_id,
        actorId: row.actor_id,
        role: row.role,
        status: row.status,
        createdAt: new Date(row.created_at).toISOString(),
      };
    })();
  }

  createConnectionIntent(ideaId: string, actorId: string, now = Date.now()): ConnectionIntent | null {
    const visible = this.raw.prepare(`
      SELECT id FROM ideas WHERE id = ? AND record_kind = 'live' AND visibility_status = 'published'
    `).get(ideaId);
    if (!visible) return null;
    const id = randomUUID();
    this.raw.prepare(`
      INSERT INTO connection_intents
        (id, idea_id, actor_id, intent, consent_status, created_at, updated_at)
      VALUES (?, ?, ?, 'test', 'granted', ?, ?)
      ON CONFLICT(idea_id, actor_id, intent) DO UPDATE SET
        consent_status = 'granted', updated_at = excluded.updated_at
    `).run(id, ideaId, actorId, now, now);
    const row = this.raw.prepare(`
      SELECT id, idea_id, actor_id, intent, consent_status, created_at FROM connection_intents
      WHERE idea_id = ? AND actor_id = ? AND intent = 'test'
    `).get(ideaId, actorId) as {
      id: string; idea_id: string; actor_id: string; intent: 'test';
      consent_status: ConnectionIntent['consentStatus']; created_at: number;
    };
    return {
      id: row.id, ideaId: row.idea_id, actorId: row.actor_id, intent: row.intent,
      consentStatus: row.consent_status, createdAt: new Date(row.created_at).toISOString(),
    };
  }

  countRecentReports(clientKey: string, since: number): number {
    return (this.raw.prepare(`
      SELECT COUNT(*) AS count FROM idea_reports
      WHERE reporter_client_key = ? AND created_at >= ?
    `).get(clientKey, since) as { count: number }).count;
  }

  hasRecentReport(ideaId: string, clientKey: string, since: number): boolean {
    return Boolean(this.raw.prepare(`
      SELECT 1 FROM idea_reports
      WHERE idea_id = ? AND reporter_client_key = ? AND created_at >= ?
      LIMIT 1
    `).get(ideaId, clientKey, since));
  }

  createIdeaReport(
    ideaId: string,
    clientKey: string,
    input: { kind: IdeaReportKind; details?: string; email?: string },
    now = Date.now(),
  ): IdeaReport | null {
    const visibility = this.includeDemoData
      ? "visibility_status = 'published'"
      : "record_kind = 'live' AND visibility_status = 'published'";
    const visible = this.raw.prepare(`SELECT id FROM ideas WHERE id = ? AND ${visibility}`).get(ideaId);
    if (!visible) return null;
    const id = randomUUID();
    this.raw.prepare(`
      INSERT INTO idea_reports
        (id, idea_id, reporter_client_key, kind, details, reporter_email, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `).run(id, ideaId, clientKey, input.kind, input.details ?? null, input.email ?? null, now, now);
    return { id, ideaId, kind: input.kind, status: 'pending', createdAt: new Date(now).toISOString() };
  }

  listPendingIdeaReports(): PendingIdeaReport[] {
    const rows = this.raw.prepare(`
      SELECT r.id, r.idea_id, r.kind, r.status, r.details, r.reporter_email,
             r.created_at, i.title, i.source_url
      FROM idea_reports r JOIN ideas i ON i.id = r.idea_id
      WHERE r.status = 'pending'
      ORDER BY r.created_at
    `).all() as Array<{
      id: string; idea_id: string; kind: IdeaReportKind; status: 'pending';
      details: string | null; reporter_email: string | null; created_at: number;
      title: string; source_url: string;
    }>;
    return rows.map((row) => ({
      id: row.id,
      ideaId: row.idea_id,
      kind: row.kind,
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
      ideaTitle: row.title,
      sourceUrl: row.source_url,
      details: row.details,
      email: row.reporter_email,
    }));
  }

  resolveIdeaReport(id: string, status: 'resolved' | 'dismissed', now = Date.now()): boolean {
    return this.raw.prepare(`
      UPDATE idea_reports SET status = ?, updated_at = ?, resolved_at = ?
      WHERE id = ? AND status = 'pending'
    `).run(status, now, now, id).changes === 1;
  }

  /** Operator-curated, city-level display position; rounded to two decimals (about 1 km) before it is stored. */
  setIdeaLocation(id: string, country: string, latitude: number, longitude: number): boolean {
    if (!/^[A-Z]{2}$/.test(country)) throw new Error('Two-letter upper-case country code required');
    if (!Number.isFinite(latitude) || Math.abs(latitude) > 90
      || !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
      throw new Error('Latitude must be within ±90 and longitude within ±180');
    }
    return this.raw.prepare(`
      UPDATE ideas SET country = ?, city = NULL, latitude = ?, longitude = ?, location_confidence = 1
      WHERE id = ? AND record_kind = 'live'
    `).run(country, Math.round(latitude * 100) / 100, Math.round(longitude * 100) / 100, id).changes === 1;
  }

  /** Operator sets the city by name; the position comes from the gazetteer and the call fails for unknown pairs. */
  setIdeaCity(id: string, country: string, cityName: string): boolean {
    const place = resolveCity(country, cityName);
    if (!place) throw new Error('City not found in the gazetteer for this country');
    return this.raw.prepare(`
      UPDATE ideas SET country = ?, city = ?, latitude = ?, longitude = ?, location_confidence = 1
      WHERE id = ? AND record_kind = 'live'
    `).run(country, place.city, place.latitude, place.longitude, id).changes === 1;
  }

  clearIdeaLocation(id: string): boolean {
    return this.raw.prepare(`
      UPDATE ideas SET city = NULL, latitude = NULL, longitude = NULL
      WHERE id = ? AND record_kind = 'live'
    `).run(id).changes === 1;
  }

  archiveIdea(id: string, now = Date.now()): boolean {
    return this.raw.prepare(`
      UPDATE ideas SET visibility_status = 'archived', archived_at = COALESCE(archived_at, ?), archived_by = 'operator'
      WHERE id = ? AND record_kind = 'live'
        AND (visibility_status = 'published' OR archived_by = 'submitter')
    `).run(now, id).changes === 1;
  }

  actorsByEmail(email: string): PublicActor[] {
    return (this.raw.prepare(`
      SELECT a.id, a.display_name, i.verified_email
      FROM auth_identities i JOIN actors a ON a.id = i.actor_id
      WHERE lower(i.verified_email) = lower(?)
    `).all(email) as Array<{ id: string; display_name: string | null; verified_email: string | null }>).map((row) => ({
      id: row.id, displayName: row.display_name, email: row.verified_email,
    }));
  }

  deleteActorData(actorId: string, now = Date.now()): ActorDeletionResult {
    return this.raw.transaction(() => {
      const actor = this.raw.prepare(`
        SELECT actor_type FROM actors WHERE id = ?
      `).get(actorId) as { actor_type: 'person' | 'organization' } | undefined;
      if (!actor || actor.actor_type !== 'person') {
        return { deleted: false, retainedUnderHold: false, cancelledSubmissions: 0, revokedClaims: 0 };
      }
      const member = this.getMemberAccount(actorId);
      if (member && member.status !== 'deleted') {
        this.addAccountAction(actorId, 'deletion_requested', 'member', 'account_deletion', now);
      }
      const activeClaims = this.raw.prepare(`
        SELECT id, status FROM project_claims_v2
        WHERE claimant_actor_id = ?
          AND status IN ('pending', 'needs_reverification', 'verified')
      `).all(actorId) as Array<{ id: string; status: ProjectClaimStatus }>;
      const orphanedOrganizations = this.raw.prepare(`
        SELECT membership.organization_actor_id AS id
        FROM organization_memberships membership
        WHERE membership.member_actor_id = ?
          AND membership.role = 'owner'
          AND membership.status = 'active'
          AND NOT EXISTS (
            SELECT 1
            FROM organization_memberships other_owner
            WHERE other_owner.organization_actor_id = membership.organization_actor_id
              AND other_owner.member_actor_id <> ?
              AND other_owner.role = 'owner'
              AND other_owner.status = 'active'
          )
      `).all(actorId, actorId) as Array<{ id: string }>;
      const orphanedOrganizationClaims: Array<{ id: string; status: ProjectClaimStatus }> = [];
      for (const organization of orphanedOrganizations) {
        this.raw.prepare(`
          UPDATE organization_verifications
          SET status = CASE WHEN status = 'verified' THEN 'revoked' ELSE 'rejected' END,
              decision_code = 'accountable_owner_deleted',
              revoked_at = CASE WHEN status = 'verified' THEN ? ELSE revoked_at END,
              evidence_delete_after = ?, updated_at = ?
          WHERE organization_actor_id = ? AND status IN ('pending', 'verified')
        `).run(now, now + 30 * 24 * 60 * 60 * 1000, now, organization.id);
        orphanedOrganizationClaims.push(...this.raw.prepare(`
          SELECT id, status FROM project_claims_v2
          WHERE claimant_actor_id = ?
            AND status IN ('pending', 'needs_reverification', 'verified')
        `).all(organization.id) as Array<{ id: string; status: ProjectClaimStatus }>);
        this.raw.prepare(`
          UPDATE claim_transfers SET status = 'cancelled', updated_at = ?
          WHERE status = 'pending'
            AND (target_actor_id = ? OR source_claim_id IN (
              SELECT id FROM project_claims_v2 WHERE claimant_actor_id = ?
            ))
        `).run(now, organization.id, organization.id);
      }
      const claimsToDeactivate = [...activeClaims, ...orphanedOrganizationClaims];
      const insertClaimEvent = this.raw.prepare(`
        INSERT INTO claim_events
          (id, claim_id, actor_id, source, from_status, to_status, reason_code, created_at)
        VALUES (?, ?, ?, 'system', ?, ?, 'account_deleted', ?)
      `);
      for (const claim of claimsToDeactivate) {
        const nextStatus = claim.status === 'verified' ? 'revoked' : 'withdrawn';
        this.raw.prepare(`
          UPDATE project_claims_v2
          SET status = ?, decision_code = 'account_deleted', updated_at = ?, revoked_at = ?
          WHERE id = ?
        `).run(nextStatus, now, now, claim.id);
        this.raw.prepare(`
          UPDATE claim_challenges SET status = 'failed'
          WHERE claim_id = ? AND status = 'pending'
        `).run(claim.id);
        insertClaimEvent.run(randomUUID(), claim.id, actorId, claim.status, nextStatus, now);
      }
      this.raw.prepare(`
        UPDATE claim_transfers SET status = 'cancelled', updated_at = ?
        WHERE status = 'pending'
          AND (target_actor_id = ? OR source_claim_id IN (
            SELECT id FROM project_claims_v2 WHERE claimant_actor_id = ?
          ))
      `).run(now, actorId, actorId);
      this.raw.prepare(`
        UPDATE moderation_appeals SET appellant_actor_id = NULL, updated_at = ?
        WHERE appellant_actor_id = ?
      `).run(now, actorId);
      const cancelledSubmissions = this.raw.prepare(`
        UPDATE submissions
        SET status = 'failed', decision = NULL, reason_code = 'account_deleted',
            error_code = 'ACCOUNT_DELETED', updated_at = ?
        WHERE id IN (
          SELECT submission_id FROM submission_actors WHERE actor_id = ?
        ) AND status IN ('queued', 'processing')
      `).run(now, actorId).changes;
      const retainedUnderHold = this.hasActivePrivacyHold('actor', actorId, now);
      if (retainedUnderHold) {
        this.raw.prepare('DELETE FROM auth_identities WHERE actor_id = ?').run(actorId);
        this.raw.prepare('DELETE FROM account_policy_events WHERE actor_id = ?').run(actorId);
        this.raw.prepare('DELETE FROM member_limits WHERE actor_id = ?').run(actorId);
        this.raw.prepare('DELETE FROM connection_intents WHERE actor_id = ?').run(actorId);
        this.raw.prepare('DELETE FROM connection_requests WHERE requester_actor_id = ? OR recipient_actor_id = ?').run(actorId, actorId);
        this.raw.prepare('DELETE FROM actor_blocks WHERE blocker_actor_id = ? OR blocked_actor_id = ?').run(actorId, actorId);
        this.raw.prepare('DELETE FROM api_tokens WHERE actor_id = ?').run(actorId);
        this.raw.prepare('DELETE FROM device_authorizations WHERE actor_id = ?').run(actorId);
        this.raw.prepare('DELETE FROM matching_preferences WHERE actor_id = ?').run(actorId);
        this.raw.prepare('UPDATE idea_needs SET actor_id = NULL WHERE actor_id = ?').run(actorId);
        this.raw.prepare('UPDATE idea_revisions SET actor_id = NULL WHERE actor_id = ?').run(actorId);
        this.raw.prepare(`
          UPDATE idea_refresh_requests SET actor_id = NULL,
            status = CASE WHEN status IN ('queued', 'processing') THEN 'failed' ELSE status END,
            result_code = CASE WHEN status IN ('queued', 'processing') THEN 'account_deleted' ELSE result_code END
          WHERE actor_id = ?
        `).run(actorId);
        this.raw.prepare('DELETE FROM idea_claims WHERE actor_id = ?').run(actorId);
        this.raw.prepare('DELETE FROM organization_memberships WHERE member_actor_id = ?').run(actorId);
        this.raw.prepare(`
          UPDATE actors SET display_name = NULL, updated_at = ? WHERE id = ?
        `).run(now, actorId);
        this.raw.prepare(`
          UPDATE member_accounts
          SET status = 'deleted', suspension_reason_code = 'privacy_hold',
              suspended_at = NULL, updated_at = ?
          WHERE actor_id = ?
        `).run(now, actorId);
        this.addAccountAction(actorId, 'deleted', 'system', 'pseudonymous_hold_tombstone', now);
        return {
          deleted: true,
          retainedUnderHold: true,
          cancelledSubmissions,
          revokedClaims: claimsToDeactivate.length,
        };
      }
      const deleted = this.raw.prepare('DELETE FROM actors WHERE id = ?').run(actorId).changes === 1;
      return {
        deleted,
        retainedUnderHold: false,
        cancelledSubmissions,
        revokedClaims: claimsToDeactivate.length,
      };
    })();
  }

  deleteActor(actorId: string): boolean {
    return this.deleteActorData(actorId).deleted;
  }
}
