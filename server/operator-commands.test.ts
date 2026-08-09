import { describe, expect, it } from 'vitest';
import { IdeaDatabase } from './database.js';
import { runTrustOperatorCommand } from './operator-commands.js';

const NOW = Date.UTC(2026, 7, 9, 11);

function createMember(database: IdeaDatabase) {
  const actor = database.upsertActor({
    provider: 'cloudflare-access',
    issuer: 'https://access.example',
    subject: 'operator-fixture-member',
    email: 'operator-fixture@example.org',
  }, NOW);
  database.activateMember(actor.id, {
    terms: 'terms-2026-08', privacy: 'privacy-2026-08', adult: 'adult-v1',
  }, NOW);
  return actor;
}

function publishIdea(database: IdeaDatabase, suffix: string) {
  const submission = database.createSubmission(
    `https://example.org/${suffix}`,
    'example.org',
    `operator-${suffix}`,
    NOW,
  );
  database.publish(submission.id, {
    decision: 'publish',
    reason_code: 'concrete_idea',
    is_spam: false,
    ideas: [{
      title: `Operator project ${suffix}`,
      summary: 'A source-backed project used for operator command tests.',
      category: 'Tools',
      type: 'tool',
      tags: ['operator'],
      country: 'DE',
      location_confidence: 0.9,
      confidence: 0.95,
    }],
  }, NOW);
  return database.ideasForSubmission(submission.id)[0]!;
}

describe('bounded trust operator commands', () => {
  it('manually verifies, rejects, revokes, and resolves appeals without raw identity output', () => {
    const database = new IdeaDatabase(':memory:', false);
    const actor = createMember(database);
    const manualIdea = publishIdea(database, 'manual');
    const rejectedIdea = publishIdea(database, 'rejected');
    const manualClaim = database.createProjectClaim(manualIdea.id, actor.id, actor.id, NOW + 1)!;
    const rejectedClaim = database.createProjectClaim(rejectedIdea.id, actor.id, actor.id, NOW + 2)!;

    const verified = runTrustOperatorCommand(database, [
      'manual-verify-claim',
      manualClaim.id,
      'https://example.org/official-project-page',
      'a'.repeat(64),
      'official_url_match',
    ]);
    expect(verified).toMatchObject({
      claim: { id: manualClaim.id, status: 'verified', method: 'manual_official_url' },
    });
    expect(database.raw.prepare(`
      SELECT evidence_url, evidence_digest, decision_code
      FROM claim_evidence WHERE claim_id = ?
    `).get(manualClaim.id)).toEqual({
      evidence_url: 'https://example.org/official-project-page',
      evidence_digest: 'a'.repeat(64),
      decision_code: 'official_url_match',
    });
    expect(runTrustOperatorCommand(database, [
      'reject-claim', rejectedClaim.id, 'insufficient_control',
    ])).toMatchObject({ claim: { status: 'rejected', decisionCode: 'insufficient_control' } });
    const appeal = database.createModerationAppeal(
      'claim', rejectedClaim.id, actor.id, 'new_evidence', NOW + 3,
    );
    expect(runTrustOperatorCommand(database, ['list-appeals', 'pending']))
      .toMatchObject({ appeals: [{ id: appeal.id, status: 'pending' }] });
    expect(runTrustOperatorCommand(database, [
      'resolve-appeal', appeal.id, 'resolved', 'decision_upheld',
    ])).toEqual({ appealId: appeal.id, status: 'resolved', updated: true });
    expect(runTrustOperatorCommand(database, [
      'revoke-claim', manualClaim.id, 'control_lost',
    ])).toMatchObject({ claim: { status: 'revoked', decisionCode: 'control_lost' } });

    const listed = runTrustOperatorCommand(database, ['list-claims']);
    expect(JSON.stringify(listed)).not.toContain('operator-fixture@example.org');
    expect(() => runTrustOperatorCommand(database, [
      'reject-claim', rejectedClaim.id, 'INVALID FREE FORM REASON',
    ])).toThrow(/Bounded/);
    expect(runTrustOperatorCommand(database, ['unknown-command'])).toBeNull();
    database.close();
  });

  it('manually resolves organization evidence with a digest and bounded decision', () => {
    const database = new IdeaDatabase(':memory:', false);
    const actor = createMember(database);
    const organization = database.createOrganization(actor.id, 'Operator Cooperative', NOW + 1);
    const verificationId = database.createOrganizationVerification(
      organization.id,
      actor.id,
      'operator.example.org',
      'well_known_https',
      'b'.repeat(64),
      NOW + 2,
    );

    expect(runTrustOperatorCommand(database, [
      'manual-verify-organization', verificationId, 'c'.repeat(64), 'official_domain_match',
    ])).toMatchObject({
      verification: {
        id: verificationId,
        status: 'verified',
        method: 'manual_official_url',
        decisionCode: 'official_domain_match',
      },
    });
    expect(runTrustOperatorCommand(database, [
      'list-organization-verifications', 'verified',
    ])).toMatchObject({ verifications: [{ id: verificationId, status: 'verified' }] });
    expect(runTrustOperatorCommand(database, [
      'resolve-organization-verification', verificationId, 'revoked', 'domain_control_lost',
    ])).toEqual({ verificationId, status: 'revoked', updated: true });
    database.close();
  });
});
