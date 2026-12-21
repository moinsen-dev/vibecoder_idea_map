import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IdeaDatabase } from './database.js';

const DAY = 24 * 60 * 60 * 1000;

describe('privacy retention', () => {
  it('removes expired operational data without deleting published ideas or revisions', () => {
    const now = Date.UTC(2026, 7, 7, 12);
    const old = now - 100 * DAY;
    const database = new IdeaDatabase(':memory:', false);

    const rejected = database.createSubmission('https://example.org/rejected', 'example.org', 'old-rejected-key', old);
    database.setSubmissionStatus(rejected.id, 'rejected', { decision: 'reject', reasonCode: 'no_concrete_idea' }, old);

    const accepted = database.createSubmission('https://example.org/accepted', 'example.org', 'old-published-key', old);
    database.publish(accepted.id, {
      decision: 'publish',
      reason_code: 'concrete_idea',
      is_spam: false,
      ideas: [{
        title: 'Durable public idea', summary: 'The public record must survive operational cleanup.',
        category: 'Infrastructure', type: 'tool', tags: ['retention'], country: 'DE',
        location_confidence: 0.9, confidence: 0.95,
      }],
    }, old);
    const ideaId = database.listIdeas()[0].id;
    const report = database.createIdeaReport(ideaId, 'old-report-key', { kind: 'incorrect', email: 'person@example.org' }, old);
    expect(report).not.toBeNull();
    database.raw.prepare("UPDATE idea_reports SET status = 'resolved', resolved_at = ?, updated_at = ? WHERE id = ?")
      .run(old, old, report!.id);
    database.raw.prepare(`
      INSERT INTO client_limits
        (client_key, hour_started_at, day_started_at, expires_at)
      VALUES ('expired-limit-key', ?, ?, ?)
    `).run(old, old, old);
    database.raw.prepare("INSERT INTO inference_days (day, count) VALUES ('2026-01-01', 4)").run();
    database.createAnonymousSuggestion('https://example.org/stale', 'example.org', 'old-suggestion-key', old);
    const declined = database.createAnonymousSuggestion('https://example.org/declined', 'example.org', 'old-suggestion-key', old);
    database.reviewAnonymousSuggestion(declined.id, 'reject', old);
    const approved = database.createAnonymousSuggestion('https://example.org/approved', 'example.org', 'old-suggestion-key', old);
    database.reviewAnonymousSuggestion(approved.id, 'approve', old);
    const fresh = database.createAnonymousSuggestion('https://example.org/fresh', 'example.org', 'fresh-suggestion-key', now);

    const policy = { rejectedSubmissionDays: 30, eventDays: 30, reportDays: 90 };
    const preview = database.previewRetention(policy, now);
    expect(preview.deletedSubmissions).toBe(1);
    expect(database.getSubmissionRow(rejected.id)).toBeDefined();
    expect(database.raw.prepare('SELECT COUNT(*) AS count FROM idea_reports WHERE id = ?')
      .get(report!.id)).toEqual({ count: 1 });

    const result = database.applyRetention(policy, now);

    expect(result).toEqual({
      deletedSubmissions: 1,
      anonymizedPublishedSubmissions: 1,
      deletedEvents: 1,
      deletedInferenceDays: 1,
      deletedReports: 1,
      deletedClientLimits: 1,
      deletedMemberLimits: 0,
      deletedClaimChallenges: 0,
      redactedClaimEvidence: 0,
      redactedOrganizationEvidence: 0,
      expiredClaimTransfers: 0,
      deletedTerminalClaimTransfers: 0,
      deletedTerminalClaims: 0,
      deletedTerminalOrganizationVerifications: 0,
      deletedRevokedOrganizationMemberships: 0,
      deletedAppeals: 0,
      deletedAccountActions: 0,
      purgedHeldActorTombstones: 0,
      deletedOrphanedOrganizations: 0,
      deletedPrivacyHolds: 0,
      deletedSuggestions: 2,
      anonymizedSuggestions: 1,
    });
    expect(database.getAnonymousSuggestion(fresh.id)?.status).toBe('pending');
    expect(database.getAnonymousSuggestion(approved.id)?.submissionId).not.toBeNull();
    expect(database.raw.prepare('SELECT client_key FROM anonymous_suggestions WHERE id = ?').get(approved.id))
      .toEqual({ client_key: `expired:${approved.id}` });
    expect(database.listIdeas()).toHaveLength(1);
    expect(database.raw.prepare('SELECT COUNT(*) count FROM idea_revisions').get()).toEqual({ count: 1 });
    expect(database.getSubmissionRow(accepted.id)?.client_key).toBe(`expired:${accepted.id}`);
    expect(database.getSubmissionRow(rejected.id)).toBeUndefined();
    database.close();
  });

  it('expires trust evidence and moderation state without deleting active claims or public history', () => {
    const now = Date.UTC(2026, 7, 8, 12);
    const old = now - 220 * DAY;
    const database = new IdeaDatabase(':memory:', false);
    const member = database.upsertActor({
      provider: 'cloudflare-access', issuer: 'https://access.example',
      subject: 'retention-member', email: 'retention@example.org',
    }, old);
    database.activateMember(member.id, {
      terms: 'terms-v1', privacy: 'privacy-v1', adult: 'adult-v1',
    }, old);
    database.putMemberLimit({
      actor_id: member.id,
      hour_started_at: old,
      hour_count: 1,
      day_started_at: old,
      day_count: 1,
      abuse_score: 0,
      block_level: 0,
      blocked_until: null,
      expires_at: old,
    });
    const submission = database.createSubmission(
      'https://example.org/retained-claim', 'example.org', 'retained-client', old,
    );
    database.publish(submission.id, {
      decision: 'publish', reason_code: 'concrete_idea', is_spam: false,
      ideas: [{
        title: 'Retained claim project', summary: 'Public history survives trust retention.',
        category: 'Tools', type: 'tool', tags: ['retention'], country: 'DE',
        location_confidence: 0.9, confidence: 0.95,
      }],
    }, old);
    const ideaId = database.ideasForSubmission(submission.id)[0].id;
    const activeClaim = database.createProjectClaim(ideaId, member.id, member.id, old)!;
    const challenge = database.createClaimChallenge(activeClaim.id, member.id, {
      method: 'well_known_https',
      tokenDigest: 'd'.repeat(64),
      proofUrl: 'https://example.org/.well-known/idea-map-verification.txt',
      expiresAt: old + DAY,
    }, old);
    database.finishClaimChallenge(challenge.id, true, old + 60 * 60 * 1000);
    const evidenceId = database.recordClaimEvidence(activeClaim.id, {
      method: 'well_known_https',
      evidenceUrl: 'https://example.org/.well-known/idea-map-verification.txt',
      evidenceDigest: 'e'.repeat(64),
      decisionCode: 'well_known_match',
    }, old);
    database.setProjectClaimStatus(
      activeClaim.id, 'verified', 'well_known_match', 'system', member.id,
      'well_known_https', old + 2,
    );

    const owner = database.upsertActor({
      provider: 'cloudflare-access', issuer: 'https://access.example',
      subject: 'retention-owner', email: 'owner@example.org',
    }, old);
    database.activateMember(owner.id, {
      terms: 'terms-v1', privacy: 'privacy-v1', adult: 'adult-v1',
    }, old);
    const organization = database.createOrganization(owner.id, 'Retention Org', old);
    const organizationVerification = database.createOrganizationVerification(
      organization.id, owner.id, 'retention.example', 'well_known_https', 'f'.repeat(64), old,
    );
    database.setOrganizationVerificationStatus(
      organizationVerification, 'rejected', 'proof_mismatch', old + 1,
    );

    const rejectedMember = database.upsertActor({
      provider: 'cloudflare-access', issuer: 'https://access.example',
      subject: 'rejected-member', email: 'rejected@example.org',
    }, old);
    database.activateMember(rejectedMember.id, {
      terms: 'terms-v1', privacy: 'privacy-v1', adult: 'adult-v1',
    }, old);
    database.addOrganizationMember(
      organization.id, rejectedMember.id, 'admin', owner.id, old + 1,
    );
    database.raw.prepare(`
      UPDATE organization_memberships
      SET status = 'revoked', revoked_at = ?, updated_at = ?
      WHERE organization_actor_id = ? AND member_actor_id = ?
    `).run(old + 2, old + 2, organization.id, rejectedMember.id);
    database.createClaimTransfer(
      activeClaim.id, rejectedMember.id, member.id, old + 7 * DAY, old + 3,
    );
    const rejectedClaim = database.createProjectClaim(
      ideaId, rejectedMember.id, rejectedMember.id, old,
    )!;
    database.setProjectClaimStatus(
      rejectedClaim.id, 'rejected', 'proof_mismatch', 'operator', null, null, old + 1,
    );
    const appeal = database.createModerationAppeal(
      'claim', rejectedClaim.id, rejectedMember.id, 'review_requested', old + 2,
    );
    database.resolveModerationAppeal(appeal.id, 'rejected', 'decision_upheld', old + 3);
    database.createPrivacyHold(
      'appeal', appeal.id, 'short_review', old + DAY, old + 2 * DAY, old,
    );

    const result = database.applyRetention({
      rejectedSubmissionDays: 30, eventDays: 30, reportDays: 90,
    }, now);

    expect(result).toMatchObject({
      deletedMemberLimits: 1,
      deletedClaimChallenges: 1,
      redactedClaimEvidence: 1,
      redactedOrganizationEvidence: 1,
      expiredClaimTransfers: 1,
      deletedTerminalClaimTransfers: 1,
      deletedTerminalClaims: 1,
      deletedTerminalOrganizationVerifications: 1,
      deletedRevokedOrganizationMemberships: 1,
      deletedAppeals: 1,
      purgedHeldActorTombstones: 0,
      deletedOrphanedOrganizations: 0,
      deletedPrivacyHolds: 1,
    });
    expect(result.deletedAccountActions).toBeGreaterThanOrEqual(3);
    expect(database.getProjectClaim(activeClaim.id)?.status).toBe('verified');
    expect(database.raw.prepare(`
      SELECT evidence_url, deleted_at FROM claim_evidence WHERE id = ?
    `).get(evidenceId)).toEqual({ evidence_url: null, deleted_at: now });
    expect(database.getOrganizationVerification(organizationVerification)).toBeNull();
    expect(database.raw.prepare(`
      SELECT COUNT(*) AS count FROM organization_memberships
      WHERE organization_actor_id = ? AND member_actor_id = ?
    `).get(organization.id, rejectedMember.id)).toEqual({ count: 0 });
    expect(database.getProjectClaim(rejectedClaim.id)).toBeNull();
    expect(database.raw.prepare('SELECT COUNT(*) AS count FROM ideas').get()).toEqual({ count: 1 });
    expect(database.raw.prepare('SELECT COUNT(*) AS count FROM idea_revisions').get()).toEqual({ count: 1 });
    expect(database.raw.pragma('integrity_check')).toEqual([{ integrity_check: 'ok' }]);
    database.close();
  });

  it('does not reseed demo data after retention anonymized the seed client key', () => {
    const dir = mkdtempSync(join(tmpdir(), 'idea-map-seed-'));
    const path = join(dir, 'seed.sqlite');
    try {
      const first = new IdeaDatabase(path, true);
      first.applyRetention({ rejectedSubmissionDays: 30, eventDays: 30, reportDays: 90 }, Date.now() + 365 * DAY);
      expect(first.raw.prepare("SELECT COUNT(*) AS n FROM submissions WHERE client_key = '__seed__'").get()).toEqual({ n: 0 });
      first.raw.close();

      const reopened = new IdeaDatabase(path, true);
      expect(reopened.raw.prepare("SELECT COUNT(*) AS n FROM ideas WHERE record_kind = 'demo'").get()).toEqual({ n: 6 });
      reopened.raw.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
