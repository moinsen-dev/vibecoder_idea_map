import { describe, expect, it } from 'vitest';
import { IdeaDatabase } from './database.js';

const DAY = 24 * 60 * 60 * 1000;

function createMember(database: IdeaDatabase, subject: string, now: number) {
  const actor = database.upsertActor({
    provider: 'cloudflare-access',
    issuer: 'https://access.example',
    subject,
    email: `${subject}@example.org`,
  }, now);
  database.activateMember(actor.id, {
    terms: 'terms-2026-08',
    privacy: 'privacy-2026-08',
    adult: 'adult-v1',
  }, now);
  return actor;
}

function publishIdea(database: IdeaDatabase, suffix: string, now: number) {
  const submission = database.createSubmission(
    `https://example.org/${suffix}`,
    'example.org',
    `client-${suffix}`,
    now,
  );
  database.publish(submission.id, {
    decision: 'publish',
    reason_code: 'concrete_idea',
    is_spam: false,
    ideas: [{
      title: `Project ${suffix}`,
      summary: 'A stable source-backed project for trust tests.',
      category: 'Tools',
      type: 'tool',
      tags: ['trust'],
      country: 'DE',
      location_confidence: 0.9,
      confidence: 0.95,
    }],
  }, now);
  return database.ideasForSubmission(submission.id)[0];
}

describe('V2.1 trust data foundation', () => {
  it('activates a verified member and binds a queued submission atomically', () => {
    const now = Date.UTC(2026, 7, 8, 10);
    const database = new IdeaDatabase(':memory:', false);
    const actor = database.upsertActor({
      provider: 'cloudflare-access',
      issuer: 'https://access.example',
      subject: 'member-a',
      email: 'member-a@example.org',
    }, now);

    expect(database.getMemberAccount(actor.id)?.status).toBe('pending');
    expect(() => database.createSubmissionForActor(
      'https://example.org/pending', 'example.org', 'network-key', actor.id, now,
    )).toThrow(/Active member/);

    const member = database.activateMember(actor.id, {
      terms: 'terms-2026-08', privacy: 'privacy-2026-08', adult: 'adult-v1',
    }, now + 1);
    expect(member.status).toBe('active');
    expect(database.raw.prepare(`
      SELECT event_type, policy_version FROM account_policy_events
      WHERE actor_id = ? ORDER BY event_type
    `).all(actor.id)).toEqual([
      { event_type: 'adult_declared', policy_version: 'adult-v1' },
      { event_type: 'privacy_acknowledged', policy_version: 'privacy-2026-08' },
      { event_type: 'terms_accepted', policy_version: 'terms-2026-08' },
    ]);

    expect(database.suspendMember(actor.id, 'risk_review', now + DAY, now + 2)).toBe(true);
    expect(database.getMemberAccount(actor.id)).toMatchObject({
      status: 'suspended', suspensionReasonCode: 'risk_review',
    });
    expect(() => database.createSubmissionForActor(
      'https://example.org/suspended', 'example.org', 'network-key', actor.id, now + 3,
    )).toThrow(/Active member/);
    expect(database.reinstateMember(actor.id, 'review_complete', now + 4)).toBe(true);
    expect(database.setMemberLimitTier(actor.id, 'restricted', 'new_account', now + 5)).toBe(true);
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
    expect(database.getMemberLimit(actor.id)).toMatchObject({ hour_count: 1, day_count: 1 });

    const submission = database.createSubmissionForActor(
      'https://example.org/member-project', 'example.org', 'network-key', actor.id, now + 6,
    );
    expect(database.submissionActorId(submission.id)).toBe(actor.id);
    expect(database.getSubmissionForActor(submission.id, actor.id)?.status).toBe('queued');

    const deletion = database.deleteActorData(actor.id, now + 7);
    expect(deletion).toMatchObject({
      deleted: true, retainedUnderHold: false, cancelledSubmissions: 1,
    });
    expect(database.getSubmissionRow(submission.id)).toMatchObject({
      status: 'failed', error_code: 'ACCOUNT_DELETED', reason_code: 'account_deleted',
    });
    expect(database.submissionActorId(submission.id)).toBeNull();
    expect(database.raw.prepare('SELECT COUNT(*) AS count FROM actors').get()).toEqual({ count: 0 });
    expect(() => database.publish(submission.id, {
      decision: 'publish', reason_code: 'concrete_idea', is_spam: false, ideas: [],
    }, now + 8)).toThrow(/no longer publishable/);
    database.close();
  });

  it('serializes claim conflicts and transfers verified control with immutable history', () => {
    const now = Date.UTC(2026, 7, 8, 11);
    const database = new IdeaDatabase(':memory:', false);
    const first = createMember(database, 'first', now);
    const conflicting = createMember(database, 'conflicting', now);
    const recipient = createMember(database, 'recipient', now);
    const idea = publishIdea(database, 'claim-project', now);

    const firstClaim = database.createProjectClaim(idea.id, first.id, first.id, now + 1)!;
    expect(database.setProjectClaimStatus(
      firstClaim.id, 'verified', 'well_known_match', 'system', first.id,
      'well_known_https', now + 2,
    )?.status).toBe('verified');

    const secondClaim = database.createProjectClaim(
      idea.id, conflicting.id, conflicting.id, now + 3,
    )!;
    expect(() => database.setProjectClaimStatus(
      secondClaim.id, 'verified', 'self_asserted', 'member', conflicting.id,
      'well_known_https', now + 4,
    )).toThrow(/only withdraw or revoke/);
    expect(() => database.setProjectClaimStatus(
      secondClaim.id, 'verified', 'well_known_match', 'system', conflicting.id,
      'well_known_https', now + 5,
    )).toThrow();
    expect(database.getProjectClaim(secondClaim.id)?.status).toBe('pending');

    const recipientPendingClaim = database.createProjectClaim(
      idea.id, recipient.id, recipient.id, now + 4,
    )!;

    const transfer = database.createClaimTransfer(
      firstClaim.id, recipient.id, first.id, now + 7 * DAY, now + 5,
    );
    const transferred = database.acceptClaimTransfer(
      transfer.id, recipient.id, recipient.id, now + 6,
    );
    expect(transferred).toMatchObject({
      id: recipientPendingClaim.id,
      ideaId: idea.id,
      claimantActorId: recipient.id,
      status: 'verified',
      method: 'transfer',
      decisionCode: 'transfer_accepted',
    });
    expect(database.getProjectClaim(firstClaim.id)).toMatchObject({
      status: 'revoked', decisionCode: 'transferred',
    });
    expect(database.raw.prepare(`
      SELECT COUNT(*) AS count FROM project_claims_v2
      WHERE idea_id = ? AND status = 'verified'
    `).get(idea.id)).toEqual({ count: 1 });
    expect(database.raw.prepare(`
      SELECT COUNT(*) AS count FROM idea_revisions WHERE idea_id = ?
    `).get(idea.id)).toEqual({ count: 1 });

    const expiringTransfer = database.createClaimTransfer(
      transferred.id, conflicting.id, recipient.id, now + 8, now + 7,
    );
    expect(() => database.acceptClaimTransfer(
      expiringTransfer.id, conflicting.id, conflicting.id, now + 9,
    )).toThrow(/expired/);
    expect(database.raw.prepare(`
      SELECT status FROM claim_transfers WHERE id = ?
    `).get(expiringTransfer.id)).toEqual({ status: 'expired' });

    const deletion = database.deleteActorData(recipient.id, now + 10);
    expect(deletion.revokedClaims).toBe(1);
    expect(database.getProjectClaim(transferred.id)).toMatchObject({
      claimantActorId: null, status: 'revoked', decisionCode: 'account_deleted',
    });
    expect(database.raw.prepare(`
      SELECT COUNT(*) AS count FROM idea_revisions WHERE idea_id = ?
    `).get(idea.id)).toEqual({ count: 1 });
    database.close();
  });

  it('requires verified organization control before creating an organization claim', () => {
    const now = Date.UTC(2026, 7, 8, 12);
    const database = new IdeaDatabase(':memory:', false);
    const owner = createMember(database, 'owner', now);
    const organization = database.createOrganization(owner.id, 'Example Cooperative', now + 1);
    const admin = createMember(database, 'organization-admin', now);
    expect(database.addOrganizationMember(
      organization.id, admin.id, 'admin', owner.id, now + 2,
    )).toBe(true);
    expect(() => database.addOrganizationMember(
      organization.id, admin.id, 'owner', admin.id, now + 3,
    )).toThrow(/owner required/);
    expect(() => database.addOrganizationMember(
      organization.id, owner.id, 'admin', owner.id, now + 4,
    )).toThrow(/retain an active owner/);
    const idea = publishIdea(database, 'organization-project', now);

    expect(() => database.createProjectClaim(
      idea.id, organization.id, owner.id, now + 5,
    )).toThrow(/Verified organization/);
    const verificationId = database.createOrganizationVerification(
      organization.id,
      owner.id,
      'example.org',
      'well_known_https',
      'a'.repeat(64),
      now + 6,
    );
    expect(database.setOrganizationVerificationStatus(
      verificationId, 'verified', 'well_known_match', now + 7,
    )).toBe(true);
    const claim = database.createProjectClaim(
      idea.id, organization.id, owner.id, now + 8,
    );
    expect(claim).toMatchObject({
      claimantActorId: organization.id,
      claimantKind: 'organization',
      claimKind: 'organization',
      status: 'pending',
    });
    database.close();
  });

  it('revokes an orphaned organization trust chain but preserves an accountable co-owner', () => {
    const now = Date.UTC(2026, 7, 8, 12, 30);
    const database = new IdeaDatabase(':memory:', false);
    const soleOwner = createMember(database, 'sole-owner', now);
    const organization = database.createOrganization(soleOwner.id, 'Sole Owner Org', now + 1);
    const idea = publishIdea(database, 'orphaned-organization-project', now);
    const verificationId = database.createOrganizationVerification(
      organization.id, soleOwner.id, 'example.org', 'well_known_https', 'a'.repeat(64), now + 2,
    );
    expect(database.setOrganizationVerificationStatus(
      verificationId, 'verified', 'well_known_match', now + 3,
    )).toBe(true);
    const claim = database.createProjectClaim(
      idea.id, organization.id, soleOwner.id, now + 4,
    )!;
    expect(database.setProjectClaimStatus(
      claim.id, 'verified', 'well_known_match', 'system', soleOwner.id,
      'well_known_https', now + 5,
    )?.status).toBe('verified');
    const appeal = database.createModerationAppeal(
      'claim', claim.id, soleOwner.id, 'control_dispute', now + 6,
    );
    expect(database.listIdeas()[0].trust.claim).toBe('verified_organization');

    const deletion = database.deleteActorData(soleOwner.id, now + 7);

    expect(deletion.revokedClaims).toBe(1);
    expect(database.getOrganizationVerification(verificationId)).toMatchObject({
      status: 'revoked', decisionCode: 'accountable_owner_deleted',
    });
    expect(database.getProjectClaim(claim.id)).toMatchObject({
      claimantActorId: organization.id,
      status: 'revoked',
      decisionCode: 'account_deleted',
    });
    expect(database.getModerationAppeal(appeal.id)).toMatchObject({
      status: 'pending', appellantActorId: null,
    });
    expect(database.listIdeas()[0].trust.claim).toBe('revoked');

    const firstOwner = createMember(database, 'first-co-owner', now + 10);
    const secondOwner = createMember(database, 'second-co-owner', now + 10);
    const sharedOrganization = database.createOrganization(
      firstOwner.id, 'Shared Owner Org', now + 11,
    );
    database.addOrganizationMember(
      sharedOrganization.id, secondOwner.id, 'owner', firstOwner.id, now + 12,
    );
    const sharedVerificationId = database.createOrganizationVerification(
      sharedOrganization.id, firstOwner.id, 'shared.example.org',
      'well_known_https', 'b'.repeat(64), now + 13,
    );
    database.setOrganizationVerificationStatus(
      sharedVerificationId, 'verified', 'well_known_match', now + 14,
    );

    database.deleteActorData(firstOwner.id, now + 15);

    expect(database.getOrganizationVerification(sharedVerificationId)?.status).toBe('verified');
    expect(database.listOrganizationsForMember(secondOwner.id)).toHaveLength(1);

    const orphanOwner = createMember(database, 'empty-organization-owner', now + 16);
    const emptyOrganization = database.createOrganization(
      orphanOwner.id, 'Empty Organization', now + 17,
    );
    database.deleteActorData(orphanOwner.id, now + 18);
    expect(database.raw.prepare('SELECT 1 FROM actors WHERE id = ?').get(emptyOrganization.id))
      .toBeDefined();
    const retention = database.applyRetention({
      rejectedSubmissionDays: 30, eventDays: 30, reportDays: 90,
    }, now + 19);
    expect(retention.deletedOrphanedOrganizations).toBe(1);
    expect(database.raw.prepare('SELECT 1 FROM actors WHERE id = ?').get(emptyOrganization.id))
      .toBeUndefined();
    database.close();
  });

  it('keeps only a scrubbed pseudonymous tombstone when an active hold blocks full deletion', () => {
    const now = Date.UTC(2026, 7, 8, 13);
    const database = new IdeaDatabase(':memory:', false);
    const actor = createMember(database, 'held-member', now);
    const submission = database.createSubmissionForActor(
      'https://example.org/held-project', 'example.org', 'held-network', actor.id, now + 1,
    );
    const holdId = database.createPrivacyHold(
      'actor', actor.id, 'active_dispute', now + DAY, now + 30 * DAY, now + 2,
    );

    const deletion = database.deleteActorData(actor.id, now + 3);
    expect(deletion).toEqual({
      deleted: true,
      retainedUnderHold: true,
      cancelledSubmissions: 1,
      revokedClaims: 0,
    });
    expect(database.raw.prepare(`
      SELECT display_name, actor_type FROM actors WHERE id = ?
    `).get(actor.id)).toEqual({ display_name: null, actor_type: 'person' });
    expect(database.getMemberAccount(actor.id)).toMatchObject({
      status: 'deleted', suspensionReasonCode: 'privacy_hold',
    });
    expect(database.raw.prepare(`
      SELECT COUNT(*) AS count FROM auth_identities WHERE actor_id = ?
    `).get(actor.id)).toEqual({ count: 0 });
    expect(database.raw.prepare(`
      SELECT COUNT(*) AS count FROM account_policy_events WHERE actor_id = ?
    `).get(actor.id)).toEqual({ count: 0 });
    expect(database.submissionActorId(submission.id)).toBe(actor.id);
    expect(database.getSubmissionRow(submission.id)?.status).toBe('failed');

    expect(database.releasePrivacyHold(holdId, now + 4)).toBe(true);
    const retention = database.applyRetention({
      rejectedSubmissionDays: 30, eventDays: 30, reportDays: 90,
    }, now + 5);
    expect(retention.purgedHeldActorTombstones).toBe(1);
    expect(database.raw.prepare('SELECT 1 FROM actors WHERE id = ?').get(actor.id)).toBeUndefined();
    expect(database.submissionActorId(submission.id)).toBeNull();
    database.close();
  });

  it('stores challenge digests and bounded appeal state without raw challenge tokens', () => {
    const now = Date.UTC(2026, 7, 8, 14);
    const database = new IdeaDatabase(':memory:', false);
    const actor = createMember(database, 'challenge-member', now);
    const idea = publishIdea(database, 'challenge-project', now);
    const claim = database.createProjectClaim(idea.id, actor.id, actor.id, now + 1)!;
    const challenge = database.createClaimChallenge(claim.id, actor.id, {
      method: 'well_known_https',
      tokenDigest: 'b'.repeat(64),
      proofUrl: 'https://example.org/.well-known/idea-map-verification.txt',
      expiresAt: now + DAY,
    }, now + 2);

    expect(database.raw.prepare(`
      SELECT token_digest, proof_url FROM claim_challenges WHERE id = ?
    `).get(challenge.id)).toEqual({
      token_digest: 'b'.repeat(64),
      proof_url: 'https://example.org/.well-known/idea-map-verification.txt',
    });
    expect(JSON.stringify(database.raw.prepare(`
      SELECT * FROM claim_challenges WHERE id = ?
    `).get(challenge.id))).not.toContain('raw-token');
    expect(database.finishClaimChallenge(challenge.id, true, now + 3)).toBe(true);
    const expiredChallenge = database.createClaimChallenge(claim.id, actor.id, {
      method: 'well_known_https',
      tokenDigest: 'd'.repeat(64),
      proofUrl: 'https://example.org/.well-known/idea-map-verification-2.txt',
      expiresAt: now + 10,
    }, now + 4);
    expect(database.finishClaimChallenge(expiredChallenge.id, true, now + 11)).toBe(false);
    expect(database.raw.prepare(`
      SELECT status FROM claim_challenges WHERE id = ?
    `).get(expiredChallenge.id)).toEqual({ status: 'expired' });
    const evidenceId = database.recordClaimEvidence(claim.id, {
      method: 'well_known_https',
      evidenceUrl: 'https://example.org/.well-known/idea-map-verification.txt',
      evidenceDigest: 'c'.repeat(64),
      decisionCode: 'well_known_match',
    }, now + 12);
    expect(evidenceId).toBeTruthy();

    const appeal = database.createModerationAppeal(
      'claim', claim.id, actor.id, 'claim_decision_review', now + 13,
    );
    expect(database.createModerationAppeal(
      'claim', claim.id, actor.id, 'duplicate', now + 14,
    ).id).toBe(appeal.id);
    expect(database.resolveModerationAppeal(
      appeal.id, 'resolved', 'claim_reopened', now + 15,
    )).toBe(true);
    expect(database.getModerationAppeal(appeal.id)).toMatchObject({
      status: 'resolved', decisionCode: 'claim_reopened',
    });
    database.close();
  });
});
