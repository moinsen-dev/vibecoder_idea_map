import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { z } from 'zod';
import { latestSchemaVersion } from './migrations.js';
import type { IdeaDatabase } from './database.js';

const MAX_MANIFEST_BYTES = 64 * 1024;
const MAX_JOURNAL_BYTES = 4 * 1024 * 1024;
const MAX_JOURNAL_ENTRIES = 10_000;
const FUTURE_CLOCK_SKEW_MS = 5 * 60 * 1000;
const boundedId = z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/);
const boundedCode = z.string().trim().regex(/^[a-z0-9][a-z0-9_:-]{0,63}$/);
const timestamp = z.string().trim().max(40).refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return false;
  return Number.isFinite(Date.parse(value));
}, 'ISO-8601 timestamp with timezone required');

const baseEntry = {
  version: z.literal(1),
  requestId: boundedId,
  occurredAt: timestamp,
};

export const rightsReplayEntrySchema = z.discriminatedUnion('action', [
  z.object({ ...baseEntry, action: z.literal('archive_idea'), ideaId: boundedId }).strict(),
  z.object({ ...baseEntry, action: z.literal('delete_actor'), actorId: boundedId }).strict(),
  z.object({
    ...baseEntry,
    action: z.literal('resolve_report'),
    reportId: boundedId,
    status: z.enum(['resolved', 'dismissed']),
  }).strict(),
  z.object({
    ...baseEntry,
    action: z.literal('set_claim_status'),
    claimId: boundedId,
    status: z.enum(['revoked', 'withdrawn']),
    decisionCode: boundedCode,
  }).strict(),
  z.object({
    ...baseEntry,
    action: z.literal('resolve_appeal'),
    appealId: boundedId,
    status: z.enum(['resolved', 'rejected']),
    decisionCode: boundedCode,
  }).strict(),
  z.object({
    ...baseEntry,
    action: z.literal('set_organization_verification_status'),
    verificationId: boundedId,
    status: z.enum(['rejected', 'revoked']),
    decisionCode: boundedCode,
  }).strict(),
  z.object({
    ...baseEntry,
    action: z.literal('suspend_member'),
    actorId: boundedId,
    reasonCode: boundedCode,
    reviewAt: timestamp,
  }).strict(),
  z.object({
    ...baseEntry,
    action: z.literal('reinstate_member'),
    actorId: boundedId,
    reasonCode: boundedCode,
  }).strict(),
  z.object({
    ...baseEntry,
    action: z.literal('create_privacy_hold'),
    holdId: boundedId,
    targetKind: z.enum(['actor', 'claim', 'appeal']),
    targetId: boundedId,
    reasonCode: boundedCode,
    reviewAt: timestamp,
    expiresAt: timestamp,
  }).strict(),
  z.object({
    ...baseEntry,
    action: z.literal('release_privacy_hold'),
    holdId: boundedId,
  }).strict(),
]);

const backupManifestSchema = z.object({
  format: z.literal('idea-map-sqlite-backup-v1'),
  createdAt: timestamp,
  snapshotStartedAt: timestamp,
  databaseFile: z.string().regex(/^idea-map-\d{8}T\d{6}Z\.sqlite$/),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  schemaVersion: z.literal(latestSchemaVersion),
  integrity: z.literal('ok'),
}).passthrough();

export type RightsReplayEntry = z.infer<typeof rightsReplayEntrySchema>;
export type PreparedRightsReplay = {
  snapshotReplayAfter: number;
  snapshotSchemaVersion: number;
  entries: RightsReplayEntry[];
};

export type RightsReplayResult = {
  snapshotReplayAfter: string;
  entries: number;
  applied: number;
  alreadyApplied: number;
  results: Array<{
    requestId: string;
    action: RightsReplayEntry['action'];
    outcome: 'applied' | 'already_applied';
  }>;
  integrity: 'ok';
};

function readBoundedFile(path: string, maximumBytes: number, label: string): string {
  const stats = statSync(path);
  if (!stats.isFile()) throw new Error(`${label} is not a regular file`);
  if (stats.size > maximumBytes) throw new Error(`${label} exceeds ${maximumBytes} bytes`);
  return readFileSync(path, 'utf8');
}

function assertIntegrity(database: IdeaDatabase): void {
  const integrity = database.raw.pragma('integrity_check') as Array<{ integrity_check: string }>;
  if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok') {
    throw new Error('Database integrity check failed');
  }
}

export function prepareRightsReplay(
  manifestPath: string,
  journalPath: string,
  restoredDatabasePath: string,
  now = Date.now(),
): PreparedRightsReplay {
  const manifestText = readBoundedFile(manifestPath, MAX_MANIFEST_BYTES, 'Backup manifest');
  let manifestInput: unknown;
  try {
    manifestInput = JSON.parse(manifestText);
  } catch {
    throw new Error('Backup manifest is not valid JSON');
  }
  const manifestResult = backupManifestSchema.safeParse(manifestInput);
  if (!manifestResult.success) throw new Error(`Backup manifest is not a valid schema-${latestSchemaVersion} manifest`);
  const manifest = manifestResult.data;
  const restoredDigest = createHash('sha256')
    .update(readFileSync(restoredDatabasePath))
    .digest('hex');
  if (restoredDigest !== manifest.sha256) {
    throw new Error('Restored database does not match the backup manifest SHA-256');
  }

  const journalText = readBoundedFile(journalPath, MAX_JOURNAL_BYTES, 'Rights replay journal');
  const lines = journalText.split(/\r?\n/)
    .map((line, index) => ({ line: line.trim(), number: index + 1 }))
    .filter(({ line }) => line.length > 0);
  if (lines.length > MAX_JOURNAL_ENTRIES) {
    throw new Error(`Rights replay journal exceeds ${MAX_JOURNAL_ENTRIES} entries`);
  }
  const entries = lines.map(({ line, number }) => {
    let input: unknown;
    try {
      input = JSON.parse(line);
    } catch {
      throw new Error(`Rights replay journal line ${number} is not valid JSON`);
    }
    const result = rightsReplayEntrySchema.safeParse(input);
    if (!result.success) throw new Error(`Rights replay journal line ${number} is invalid`);
    return result.data;
  });
  const requestIds = new Set<string>();
  const snapshotReplayAfter = Date.parse(manifest.snapshotStartedAt);
  if (snapshotReplayAfter > Date.parse(manifest.createdAt)) {
    throw new Error('Backup snapshot start is after manifest creation');
  }
  for (const entry of entries) {
    if (requestIds.has(entry.requestId)) throw new Error(`Duplicate rights request ID: ${entry.requestId}`);
    requestIds.add(entry.requestId);
    const occurredAt = Date.parse(entry.occurredAt);
    if (occurredAt < snapshotReplayAfter) {
      throw new Error(`Rights request ${entry.requestId} predates the snapshot`);
    }
    if (occurredAt > now + FUTURE_CLOCK_SKEW_MS) {
      throw new Error(`Rights request ${entry.requestId} is too far in the future`);
    }
    if (entry.action === 'suspend_member' && Date.parse(entry.reviewAt) <= occurredAt) {
      throw new Error(`Rights request ${entry.requestId} needs a future review date`);
    }
    if (entry.action === 'create_privacy_hold') {
      const reviewAt = Date.parse(entry.reviewAt);
      const expiresAt = Date.parse(entry.expiresAt);
      if (reviewAt <= occurredAt || expiresAt < reviewAt
        || reviewAt > occurredAt + 365 * 24 * 60 * 60 * 1000
        || expiresAt > occurredAt + 2 * 365 * 24 * 60 * 60 * 1000) {
        throw new Error(`Rights request ${entry.requestId} has an invalid hold schedule`);
      }
    }
  }
  entries.sort((left, right) => (
    Date.parse(left.occurredAt) - Date.parse(right.occurredAt)
      || left.requestId.localeCompare(right.requestId)
  ));
  return {
    snapshotReplayAfter,
    snapshotSchemaVersion: manifest.schemaVersion,
    entries,
  };
}

export function previewRightsReplay(prepared: PreparedRightsReplay) {
  const actionCounts = Object.fromEntries(
    [...new Set(prepared.entries.map((entry) => entry.action))]
      .sort()
      .map((action) => [action, prepared.entries.filter((entry) => entry.action === action).length]),
  );
  return {
    mode: 'preview' as const,
    snapshotReplayAfter: new Date(prepared.snapshotReplayAfter).toISOString(),
    snapshotSchemaVersion: prepared.snapshotSchemaVersion,
    entries: prepared.entries.length,
    actionCounts,
  };
}

export function applyRightsReplay(
  database: IdeaDatabase,
  prepared: PreparedRightsReplay,
): RightsReplayResult {
  assertIntegrity(database);
  const currentSchemaVersion = database.raw.pragma('user_version', { simple: true }) as number;
  if (currentSchemaVersion !== prepared.snapshotSchemaVersion) {
    throw new Error('Restored database schema does not match the backup manifest');
  }
  const results = database.raw.transaction(() => prepared.entries.map((entry) => {
    const occurredAt = Date.parse(entry.occurredAt);
    let applied = false;
    if (entry.action === 'archive_idea') {
      const idea = database.raw.prepare(`
        SELECT visibility_status FROM ideas WHERE id = ? AND record_kind = 'live'
      `).get(entry.ideaId) as { visibility_status: string } | undefined;
      if (!idea) throw new Error(`Replay target not found for request ${entry.requestId}`);
      if (idea.visibility_status === 'published') applied = database.archiveIdea(entry.ideaId, occurredAt);
      else if (idea.visibility_status !== 'archived') throw new Error(`Replay target state conflict for request ${entry.requestId}`);
    } else if (entry.action === 'delete_actor') {
      const actor = database.raw.prepare(`
        SELECT a.actor_type, m.status AS member_status
        FROM actors a
        LEFT JOIN member_accounts m ON m.actor_id = a.id
        WHERE a.id = ?
      `).get(entry.actorId) as {
        actor_type: 'person' | 'organization';
        member_status: string | null;
      } | undefined;
      if (actor && actor.member_status !== 'deleted') {
        const result = database.deleteActorData(entry.actorId, occurredAt);
        if (!result.deleted) throw new Error(`Replay target state conflict for request ${entry.requestId}`);
        applied = true;
      } else if (actor?.actor_type !== 'person' && actor !== undefined) {
        throw new Error(`Replay target state conflict for request ${entry.requestId}`);
      }
    } else if (entry.action === 'resolve_report') {
      const report = database.raw.prepare('SELECT status FROM idea_reports WHERE id = ?')
        .get(entry.reportId) as { status: string } | undefined;
      if (!report) throw new Error(`Replay target not found for request ${entry.requestId}`);
      if (report.status === 'pending') {
        applied = database.resolveIdeaReport(entry.reportId, entry.status, occurredAt);
      } else if (report.status !== entry.status) {
        throw new Error(`Replay target state conflict for request ${entry.requestId}`);
      }
    } else if (entry.action === 'set_claim_status') {
      const claim = database.getProjectClaim(entry.claimId);
      if (!claim) throw new Error(`Replay target not found for request ${entry.requestId}`);
      if (claim.status !== entry.status) {
        database.setProjectClaimStatus(
          entry.claimId, entry.status, entry.decisionCode, 'system', null, null, occurredAt,
        );
        applied = true;
      } else if (claim.decisionCode !== entry.decisionCode) {
        throw new Error(`Replay target state conflict for request ${entry.requestId}`);
      }
    } else if (entry.action === 'resolve_appeal') {
      const appeal = database.getModerationAppeal(entry.appealId);
      if (!appeal) throw new Error(`Replay target not found for request ${entry.requestId}`);
      if (appeal.status === 'pending') {
        applied = database.resolveModerationAppeal(
          entry.appealId, entry.status, entry.decisionCode, occurredAt,
        );
      } else if (appeal.status !== entry.status) {
        throw new Error(`Replay target state conflict for request ${entry.requestId}`);
      } else if (appeal.decisionCode !== entry.decisionCode) {
        throw new Error(`Replay target state conflict for request ${entry.requestId}`);
      }
    } else if (entry.action === 'set_organization_verification_status') {
      const verification = database.getOrganizationVerification(entry.verificationId);
      if (!verification) throw new Error(`Replay target not found for request ${entry.requestId}`);
      if (verification.status !== entry.status) {
        applied = database.setOrganizationVerificationStatus(
          entry.verificationId, entry.status, entry.decisionCode, occurredAt,
        );
        if (!applied) throw new Error(`Replay target state conflict for request ${entry.requestId}`);
      } else if (verification.decisionCode !== entry.decisionCode) {
        throw new Error(`Replay target state conflict for request ${entry.requestId}`);
      }
    } else if (entry.action === 'create_privacy_hold') {
      const existing = database.raw.prepare(`
        SELECT target_kind, target_id, reason_code, review_at, expires_at
        FROM privacy_holds WHERE id = ?
      `).get(entry.holdId) as {
        target_kind: string;
        target_id: string;
        reason_code: string;
        review_at: number;
        expires_at: number;
      } | undefined;
      if (!existing) {
        database.createPrivacyHold(
          entry.targetKind,
          entry.targetId,
          entry.reasonCode,
          Date.parse(entry.reviewAt),
          Date.parse(entry.expiresAt),
          occurredAt,
          entry.holdId,
        );
        applied = true;
      } else if (existing.target_kind !== entry.targetKind
        || existing.target_id !== entry.targetId
        || existing.reason_code !== entry.reasonCode
        || existing.review_at !== Date.parse(entry.reviewAt)
        || existing.expires_at !== Date.parse(entry.expiresAt)) {
        throw new Error(`Replay target state conflict for request ${entry.requestId}`);
      }
    } else if (entry.action === 'release_privacy_hold') {
      const hold = database.raw.prepare('SELECT released_at FROM privacy_holds WHERE id = ?')
        .get(entry.holdId) as { released_at: number | null } | undefined;
      if (!hold) throw new Error(`Replay target not found for request ${entry.requestId}`);
      if (hold.released_at === null) applied = database.releasePrivacyHold(entry.holdId, occurredAt);
    } else if (entry.action === 'suspend_member') {
      const member = database.getMemberAccount(entry.actorId);
      if (member && member.status !== 'deleted' && member.status !== 'suspended') {
        applied = database.suspendMember(
          entry.actorId, entry.reasonCode, Date.parse(entry.reviewAt), occurredAt,
        );
        if (!applied) throw new Error(`Replay target state conflict for request ${entry.requestId}`);
      } else if (member?.status === 'suspended'
        && member.suspensionReasonCode !== entry.reasonCode) {
        throw new Error(`Replay target state conflict for request ${entry.requestId}`);
      }
    } else if (entry.action === 'reinstate_member') {
      const member = database.getMemberAccount(entry.actorId);
      if (member?.status === 'suspended') {
        applied = database.reinstateMember(entry.actorId, entry.reasonCode, occurredAt);
        if (!applied) throw new Error(`Replay target state conflict for request ${entry.requestId}`);
      }
    } else {
      const exhaustive: never = entry;
      throw new Error(`Unsupported replay action: ${String(exhaustive)}`);
    }
    return {
      requestId: entry.requestId,
      action: entry.action,
      outcome: applied ? 'applied' as const : 'already_applied' as const,
    };
  }))();
  assertIntegrity(database);
  return {
    snapshotReplayAfter: new Date(prepared.snapshotReplayAfter).toISOString(),
    entries: results.length,
    applied: results.filter((result) => result.outcome === 'applied').length,
    alreadyApplied: results.filter((result) => result.outcome === 'already_applied').length,
    results,
    integrity: 'ok',
  };
}
