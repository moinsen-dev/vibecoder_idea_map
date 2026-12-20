import Database from 'better-sqlite3';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { IdeaDatabase } from './database.js';
import { runMigrations } from './migrations.js';
import { applyRightsReplay, prepareRightsReplay } from './rights-replay.js';

const DAY = 24 * 60 * 60 * 1000;

const temporaryDirectories: string[] = [];

function temporaryDirectory() {
  const directory = mkdtempSync(join(tmpdir(), 'idea-map-backup-test-'));
  temporaryDirectories.push(directory);
  return directory;
}

function runBackup(databasePath: string, backupDirectory: string, retentionDays = 35) {
  const output = execFileSync(process.execPath, ['--import', 'tsx', 'server/backup.ts'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_PATH: databasePath,
      BACKUP_DIR: backupDirectory,
      BACKUP_RETENTION_DAYS: String(retentionDays),
    },
    encoding: 'utf8',
  });
  return JSON.parse(output) as {
    backupPath: string;
    manifestPath: string;
    prunedBackups: string[];
    sha256: string;
    createdAt: string;
    snapshotStartedAt: string;
    schemaVersion: number;
    integrity: 'ok';
    counts: Record<string, number | null>;
  };
}

function createMember(database: IdeaDatabase, subject: string, now: number) {
  const actor = database.upsertActor({
    provider: 'cloudflare-access', issuer: 'https://access.example',
    subject, email: `${subject}@example.org`,
  }, now);
  database.activateMember(actor.id, {
    terms: 'terms-v1', privacy: 'privacy-v1', adult: 'adult-v1',
  }, now);
  return actor;
}

function publishIdea(database: IdeaDatabase, actorId: string, suffix: string, now: number) {
  const submission = database.createSubmissionForActor(
    `https://example.org/${suffix}`, 'example.org', `backup-${suffix}`, actorId, now,
  );
  database.publish(submission.id, {
    decision: 'publish',
    reason_code: 'concrete_idea',
    is_spam: false,
    ideas: [{
      title: `Backup project ${suffix}`,
      summary: 'A source-backed project used for recovery verification.',
      category: 'Tools',
      type: 'tool',
      tags: ['recovery'],
      country: 'DE',
      location_confidence: 0.9,
      confidence: 0.95,
    }],
  }, now);
  return database.ideasForSubmission(submission.id)[0]!;
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('version-aware backups', () => {
  it('backs up a pre-V2 schema without assuming newer tables exist', () => {
    const directory = temporaryDirectory();
    const databasePath = join(directory, 'schema-2.sqlite');
    const backupDirectory = join(directory, 'backups');
    const database = new Database(databasePath);
    runMigrations(database, Date.now(), 2);
    database.close();

    const result = runBackup(databasePath, backupDirectory);

    expect(result.schemaVersion).toBe(2);
    expect(result.integrity).toBe('ok');
    expect(result.counts).toMatchObject({
      submissions: 0,
      actors: 0,
      reports: null,
      memberAccounts: null,
      projectClaimsV2: null,
    });
    expect(statSync(result.backupPath).mode & 0o777).toBe(0o600);
    expect(statSync(result.manifestPath).mode & 0o777).toBe(0o600);
  });

  it('records V2 trust tables and prunes only old matching snapshots', () => {
    const directory = temporaryDirectory();
    const databasePath = join(directory, 'schema-8.sqlite');
    const backupDirectory = join(directory, 'backups');
    const database = new IdeaDatabase(databasePath, false);
    const now = Date.now();
    const actor = createMember(database, 'backup-member', now);
    const transferTarget = createMember(database, 'backup-transfer-target', now);
    const idea = publishIdea(database, actor.id, 'manifest', now + 1);
    database.createIdeaReport(idea.id, 'backup-report-key', { kind: 'incorrect' }, now + 2);
    const organization = database.createOrganization(actor.id, 'Backup Cooperative', now + 3);
    const organizationVerification = database.createOrganizationVerification(
      organization.id, actor.id, 'example.org', 'well_known_https', 'a'.repeat(64), now + 4,
    );
    database.completeOrganizationVerification(
      organizationVerification, actor.id, 'a'.repeat(64), now + 5,
    );
    const claim = database.createProjectClaim(idea.id, actor.id, actor.id, now + 6)!;
    const challenge = database.createClaimChallenge(claim.id, actor.id, {
      method: 'well_known_https',
      tokenDigest: 'b'.repeat(64),
      proofUrl: 'https://example.org/.well-known/idea-map-verification.txt',
      expiresAt: now + DAY,
    }, now + 7);
    database.completeClaimChallenge(
      claim.id, challenge.id, actor.id, 'b'.repeat(64), now + 8,
    );
    database.createClaimTransfer(
      claim.id, transferTarget.id, actor.id, now + 7 * DAY, now + 9,
    );
    const appeal = database.createModerationAppeal(
      'claim', claim.id, actor.id, 'control_dispute', now + 10,
    );
    database.createPrivacyHold(
      'appeal', appeal.id, 'active_dispute', now + DAY, now + 30 * DAY, now + 11,
    );
    database.putMemberLimit({
      actor_id: actor.id,
      hour_started_at: now,
      hour_count: 1,
      day_started_at: now,
      day_count: 1,
      abuse_score: 0,
      block_level: 0,
      blocked_until: null,
      expires_at: now + 32 * DAY,
    });
    database.close();

    const first = runBackup(databasePath, backupDirectory);
    const oldSnapshot = join(backupDirectory, 'idea-map-20200101T000000Z.sqlite');
    const oldManifest = `${oldSnapshot}.manifest.json`;
    const unrelated = join(backupDirectory, 'operator-notes.txt');
    writeFileSync(oldSnapshot, 'old snapshot');
    writeFileSync(oldManifest, 'old manifest');
    writeFileSync(unrelated, 'must survive');
    const oldDate = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
    utimesSync(oldSnapshot, oldDate, oldDate);
    utimesSync(oldManifest, oldDate, oldDate);
    utimesSync(unrelated, oldDate, oldDate);

    const result = runBackup(databasePath, backupDirectory);
    const manifest = JSON.parse(readFileSync(result.manifestPath, 'utf8')) as {
      sha256: string; snapshotStartedAt: string; createdAt: string;
    };

    expect(result.schemaVersion).toBe(10);
    expect(result.counts).toMatchObject({
      actors: 3,
      identities: 2,
      memberAccounts: 2,
      policyEvents: 6,
      submissionActors: 1,
      submissionAccountability: 1,
      memberLimits: 1,
      accountActions: 2,
      organizationMemberships: 1,
      organizationVerifications: 1,
      projectClaimsV2: 1,
      claimChallenges: 1,
      claimEvidence: 1,
      claimTransfers: 1,
      claimEvents: 2,
      moderationAppeals: 1,
      privacyHolds: 1,
    });
    expect(result.prunedBackups).toContain('idea-map-20200101T000000Z.sqlite');
    expect(existsSync(oldSnapshot)).toBe(false);
    expect(existsSync(oldManifest)).toBe(false);
    expect(existsSync(unrelated)).toBe(true);
    expect(existsSync(first.backupPath)).toBe(true);
    expect(manifest.sha256).toBe(
      createHash('sha256').update(readFileSync(result.backupPath)).digest('hex'),
    );
    expect(Date.parse(manifest.snapshotStartedAt)).toBeLessThanOrEqual(Date.parse(manifest.createdAt));
  });

  it('restores a schema-9 snapshot and atomically replays newer rights actions', () => {
    const directory = temporaryDirectory();
    const databasePath = join(directory, 'source.sqlite');
    const backupDirectory = join(directory, 'backups');
    const journalPath = join(directory, 'rights-replay.jsonl');
    const restoredPath = join(directory, 'restored.sqlite');
    const beforeBackup = Date.now() - 60_000;
    const database = new IdeaDatabase(databasePath, false);
    const actor = createMember(database, 'replay-delete-member', beforeBackup);
    const suspendedActor = createMember(database, 'replay-suspend-member', beforeBackup);
    const heldDeletedActor = createMember(database, 'replay-held-delete-member', beforeBackup);
    const idea = publishIdea(database, actor.id, 'rights-replay', beforeBackup + 1);
    const report = database.createIdeaReport(
      idea.id, 'rights-replay-report', { kind: 'rights' }, beforeBackup + 2,
    )!;
    const claim = database.createProjectClaim(idea.id, actor.id, actor.id, beforeBackup + 3)!;
    database.setProjectClaimStatus(
      claim.id, 'verified', 'well_known_match', 'system', actor.id,
      'well_known_https', beforeBackup + 4,
    );
    const appeal = database.createModerationAppeal(
      'claim', claim.id, actor.id, 'control_dispute', beforeBackup + 5,
    );
    const organization = database.createOrganization(actor.id, 'Replay Cooperative', beforeBackup + 6);
    const organizationVerification = database.createOrganizationVerification(
      organization.id, actor.id, 'replay.example.org', 'well_known_https',
      'c'.repeat(64), beforeBackup + 7,
    );
    database.setOrganizationVerificationStatus(
      organizationVerification, 'verified', 'well_known_match', beforeBackup + 8,
    );
    database.close();

    const backup = runBackup(databasePath, backupDirectory);
    const replayAt = Date.parse(backup.createdAt) + 1_000;
    const reviewAt = replayAt + DAY;
    const holdExpiresAt = replayAt + 30 * DAY;
    const entries = [
      { version: 1, requestId: 'replay-001', occurredAt: new Date(replayAt).toISOString(), action: 'archive_idea', ideaId: idea.id },
      { version: 1, requestId: 'replay-002', occurredAt: new Date(replayAt + 1).toISOString(), action: 'resolve_report', reportId: report.id, status: 'resolved' },
      { version: 1, requestId: 'replay-003', occurredAt: new Date(replayAt + 2).toISOString(), action: 'set_claim_status', claimId: claim.id, status: 'revoked', decisionCode: 'control_lost' },
      { version: 1, requestId: 'replay-004', occurredAt: new Date(replayAt + 3).toISOString(), action: 'resolve_appeal', appealId: appeal.id, status: 'resolved', decisionCode: 'removal_completed' },
      { version: 1, requestId: 'replay-005', occurredAt: new Date(replayAt + 4).toISOString(), action: 'set_organization_verification_status', verificationId: organizationVerification, status: 'revoked', decisionCode: 'owner_request' },
      { version: 1, requestId: 'replay-006', occurredAt: new Date(replayAt + 5).toISOString(), action: 'create_privacy_hold', holdId: 'replay-hold-001', targetKind: 'actor', targetId: suspendedActor.id, reasonCode: 'active_dispute', reviewAt: new Date(reviewAt).toISOString(), expiresAt: new Date(holdExpiresAt).toISOString() },
      { version: 1, requestId: 'replay-007', occurredAt: new Date(replayAt + 6).toISOString(), action: 'suspend_member', actorId: suspendedActor.id, reasonCode: 'risk_review', reviewAt: new Date(reviewAt).toISOString() },
      { version: 1, requestId: 'replay-008', occurredAt: new Date(replayAt + 7).toISOString(), action: 'release_privacy_hold', holdId: 'replay-hold-001' },
      { version: 1, requestId: 'replay-009', occurredAt: new Date(replayAt + 8).toISOString(), action: 'delete_actor', actorId: actor.id },
      { version: 1, requestId: 'replay-010', occurredAt: new Date(replayAt + 9).toISOString(), action: 'create_privacy_hold', holdId: 'replay-hold-002', targetKind: 'actor', targetId: heldDeletedActor.id, reasonCode: 'active_dispute', reviewAt: new Date(reviewAt).toISOString(), expiresAt: new Date(holdExpiresAt).toISOString() },
      { version: 1, requestId: 'replay-011', occurredAt: new Date(replayAt + 10).toISOString(), action: 'delete_actor', actorId: heldDeletedActor.id },
    ];
    writeFileSync(journalPath, `${entries.map((entry) => JSON.stringify(entry)).join('\n')}\n`);

    const live = new IdeaDatabase(databasePath, false);
    live.archiveIdea(idea.id, replayAt);
    live.resolveIdeaReport(report.id, 'resolved', replayAt + 1);
    live.setProjectClaimStatus(
      claim.id, 'revoked', 'control_lost', 'operator', null, null, replayAt + 2,
    );
    live.resolveModerationAppeal(appeal.id, 'resolved', 'removal_completed', replayAt + 3);
    live.setOrganizationVerificationStatus(
      organizationVerification, 'revoked', 'owner_request', replayAt + 4,
    );
    live.createPrivacyHold(
      'actor', suspendedActor.id, 'active_dispute', reviewAt, holdExpiresAt,
      replayAt + 5, 'replay-hold-001',
    );
    live.suspendMember(suspendedActor.id, 'risk_review', reviewAt, replayAt + 6);
    live.releasePrivacyHold('replay-hold-001', replayAt + 7);
    live.deleteActorData(actor.id, replayAt + 8);
    live.createPrivacyHold(
      'actor', heldDeletedActor.id, 'active_dispute', reviewAt, holdExpiresAt,
      replayAt + 9, 'replay-hold-002',
    );
    live.deleteActorData(heldDeletedActor.id, replayAt + 10);
    live.close();

    copyFileSync(backup.backupPath, restoredPath);
    const prepared = prepareRightsReplay(
      backup.manifestPath, journalPath, restoredPath, replayAt + 10_000,
    );
    const restored = new IdeaDatabase(restoredPath, false);
    expect(restored.raw.prepare('SELECT verified_email FROM auth_identities WHERE actor_id = ?')
      .get(actor.id)).toEqual({ verified_email: 'replay-delete-member@example.org' });
    expect(restored.listIdeas()[0].trust.claim).toBe('verified_creator');
    expect(restored.getModerationAppeal(appeal.id)?.status).toBe('pending');
    expect(restored.getOrganizationVerification(organizationVerification)?.status).toBe('verified');

    const firstReplay = applyRightsReplay(restored, prepared);
    expect(firstReplay).toMatchObject({
      entries: 11, applied: 11, alreadyApplied: 0, integrity: 'ok',
    });
    expect(restored.raw.prepare('SELECT 1 FROM actors WHERE id = ?').get(actor.id)).toBeUndefined();
    expect(restored.raw.prepare('SELECT visibility_status FROM ideas WHERE id = ?').get(idea.id))
      .toEqual({ visibility_status: 'archived' });
    expect(restored.raw.prepare('SELECT COUNT(*) AS count FROM idea_revisions WHERE idea_id = ?')
      .get(idea.id)).toEqual({ count: 1 });
    expect(restored.getProjectClaim(claim.id)).toMatchObject({
      status: 'revoked', claimantActorId: null,
    });
    expect(restored.getModerationAppeal(appeal.id)).toMatchObject({
      status: 'resolved', appellantActorId: null,
    });
    expect(restored.getOrganizationVerification(organizationVerification)?.status).toBe('revoked');
    expect(restored.getMemberAccount(suspendedActor.id)?.status).toBe('suspended');
    const replayedHolds = restored.listPrivacyHolds(false);
    expect(replayedHolds.find((hold) => hold.id === 'replay-hold-001')).toMatchObject({
      id: 'replay-hold-001', targetId: suspendedActor.id,
    });
    expect(replayedHolds.find((hold) => hold.id === 'replay-hold-001')?.releasedAt).not.toBeNull();
    expect(replayedHolds.find((hold) => hold.id === 'replay-hold-002')).toMatchObject({
      id: 'replay-hold-002', targetId: heldDeletedActor.id, releasedAt: null,
    });
    expect(restored.getMemberAccount(heldDeletedActor.id)).toMatchObject({
      status: 'deleted', suspensionReasonCode: 'privacy_hold',
    });
    expect(restored.raw.prepare('SELECT COUNT(*) AS count FROM auth_identities WHERE actor_id = ?')
      .get(heldDeletedActor.id)).toEqual({ count: 0 });
    expect(restored.raw.pragma('integrity_check')).toEqual([{ integrity_check: 'ok' }]);

    const secondReplay = applyRightsReplay(restored, prepared);
    expect(secondReplay).toMatchObject({ entries: 11, applied: 0, alreadyApplied: 11 });
    restored.close();
  });

  it('fails closed on a mismatched snapshot and rolls back a partially invalid journal', () => {
    const directory = temporaryDirectory();
    const databasePath = join(directory, 'atomic-source.sqlite');
    const backupDirectory = join(directory, 'backups');
    const restoredPath = join(directory, 'atomic-restored.sqlite');
    const wrongPath = join(directory, 'wrong-restored.sqlite');
    const journalPath = join(directory, 'atomic-rights.jsonl');
    const database = new IdeaDatabase(databasePath, false);
    const actor = createMember(database, 'atomic-replay-member', Date.now() - 60_000);
    const idea = publishIdea(database, actor.id, 'atomic-replay', Date.now() - 50_000);
    database.close();
    const backup = runBackup(databasePath, backupDirectory);
    const replayAt = Date.parse(backup.createdAt) + 1_000;
    writeFileSync(journalPath, `${[
      { version: 1, requestId: 'atomic-001', occurredAt: new Date(replayAt).toISOString(), action: 'archive_idea', ideaId: idea.id },
      { version: 1, requestId: 'atomic-002', occurredAt: new Date(replayAt + 1).toISOString(), action: 'resolve_report', reportId: 'missing-report', status: 'resolved' },
    ].map((entry) => JSON.stringify(entry)).join('\n')}\n`);
    copyFileSync(backup.backupPath, restoredPath);
    writeFileSync(wrongPath, 'not the manifest database');

    expect(() => prepareRightsReplay(
      backup.manifestPath, journalPath, wrongPath, replayAt + 10_000,
    )).toThrow(/SHA-256/);

    const prepared = prepareRightsReplay(
      backup.manifestPath, journalPath, restoredPath, replayAt + 10_000,
    );
    const restored = new IdeaDatabase(restoredPath, false);
    expect(() => applyRightsReplay(restored, prepared)).toThrow(/atomic-002/);
    expect(restored.raw.prepare('SELECT visibility_status FROM ideas WHERE id = ?').get(idea.id))
      .toEqual({ visibility_status: 'published' });
    expect(restored.raw.pragma('integrity_check')).toEqual([{ integrity_check: 'ok' }]);
    restored.close();
  });
});
