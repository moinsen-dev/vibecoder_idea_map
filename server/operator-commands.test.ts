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
    const organizationIdea = publishIdea(database, 'organization-control');
    const organizationClaim = database.createProjectClaim(
      organizationIdea.id, organization.id, actor.id, NOW + 3,
    )!;
    database.setProjectClaimStatus(
      organizationClaim.id, 'verified', 'well_known_match', 'system', actor.id,
      'well_known_https', NOW + 4,
    );
    expect(database.listIdeas().find((idea) => idea.id === organizationIdea.id)?.trust.claim)
      .toBe('verified_organization');
    expect(runTrustOperatorCommand(database, [
      'resolve-organization-verification', verificationId, 'revoked', 'domain_control_lost',
    ])).toEqual({ verificationId, status: 'revoked', updated: true });
    expect(database.getProjectClaim(organizationClaim.id)).toMatchObject({
      status: 'revoked', decisionCode: 'organization_verification_revoked',
    });
    expect(database.listIdeas().find((idea) => idea.id === organizationIdea.id)?.trust.claim)
      .toBe('revoked');
    database.close();
  });

  it('suspends and reinstates members with bounded operator reasons', () => {
    const database = new IdeaDatabase(':memory:', false);
    const actor = createMember(database);

    expect(runTrustOperatorCommand(database, [
      'suspend-member', actor.id, 'risk_review', new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    ])).toMatchObject({ actorId: actor.id, status: 'suspended', updated: true });
    expect(database.getMemberAccount(actor.id)?.status).toBe('suspended');
    expect(runTrustOperatorCommand(database, [
      'reinstate-member', actor.id, 'review_complete',
    ])).toMatchObject({ actorId: actor.id, status: 'reinstated', updated: true });
    expect(database.getMemberAccount(actor.id)?.status).toBe('active');
    expect(() => runTrustOperatorCommand(database, [
      'suspend-member', actor.id, 'FREE FORM', new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    ])).toThrow(/Bounded/);

    const holdId = 'operator-hold-001';
    const reviewAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    expect(runTrustOperatorCommand(database, [
      'create-hold', 'actor', actor.id, 'active_dispute', reviewAt, expiresAt, holdId,
    ])).toMatchObject({ hold: { id: holdId, targetKind: 'actor', reasonCode: 'active_dispute' } });
    expect(runTrustOperatorCommand(database, ['list-holds', 'active']))
      .toMatchObject({ holds: [{ id: holdId }] });
    expect(runTrustOperatorCommand(database, ['release-hold', holdId]))
      .toEqual({ holdId, released: true });
    expect(runTrustOperatorCommand(database, ['list-holds', 'active']))
      .toEqual({ holds: [] });
    database.close();
  });

  it('sets, rounds and clears an operator-curated display location', () => {
    const database = new IdeaDatabase(':memory:', false);
    const idea = publishIdea(database, 'place');
    expect(idea).toMatchObject({ country: 'DE', latitude: null, longitude: null });

    expect(runTrustOperatorCommand(database, ['set-idea-location', idea.id, 'DE', '53.55108', '9.99368']))
      .toEqual({ ideaId: idea.id, updated: true });
    expect(database.listIdeas(5).find((item) => item.id === idea.id))
      .toMatchObject({ country: 'DE', latitude: 53.55, longitude: 9.99, locationConfidence: 1 });

    expect(() => runTrustOperatorCommand(database, ['set-idea-location', idea.id, 'de', '53.5', '9.9']))
      .toThrow(/country code/);
    expect(() => runTrustOperatorCommand(database, ['set-idea-location', idea.id, 'DE', '91', '9.9']))
      .toThrow(/Latitude/);
    expect(runTrustOperatorCommand(database, ['set-idea-location', 'missing-idea', 'DE', '53.5', '9.9']))
      .toEqual({ ideaId: 'missing-idea', updated: false });

    expect(runTrustOperatorCommand(database, ['clear-idea-location', idea.id]))
      .toEqual({ ideaId: idea.id, updated: true });
    expect(database.listIdeas(5).find((item) => item.id === idea.id))
      .toMatchObject({ latitude: null, longitude: null });
    database.close();
  });

  it('resolves a model-named city through the gazetteer at publication and rejects unknown cities', () => {
    const database = new IdeaDatabase(':memory:', false);
    const submission = database.createSubmission('https://example.org/city', 'example.org', 'operator-city', NOW);
    database.publish(submission.id, {
      decision: 'publish', reason_code: 'concrete_idea', is_spam: false,
      ideas: [{
        title: 'City project', summary: 'A source-backed project located in Hamburg.', category: 'Tools',
        type: 'tool', tags: [], country: 'DE', city: 'Hamburg', location_confidence: 0.9, confidence: 0.9,
      }, {
        title: 'Unknown city project', summary: 'A source-backed project with an invented place.', category: 'Tools',
        type: 'tool', tags: [], country: 'DE', city: 'Atlantis', location_confidence: 0.9, confidence: 0.9,
      }],
    }, NOW);
    const [hamburg, atlantis] = database.ideasForSubmission(submission.id);
    expect(hamburg).toMatchObject({ city: 'Hamburg', latitude: 53.55, longitude: 9.99 });
    expect(atlantis).toMatchObject({ city: null, latitude: null, longitude: null, country: 'DE' });

    expect(runTrustOperatorCommand(database, ['set-idea-city', atlantis!.id, 'DE', 'Cologne']))
      .toEqual({ ideaId: atlantis!.id, updated: true });
    expect(database.ideasForSubmission(submission.id)[1]).toMatchObject({ city: 'Köln', latitude: 50.93, longitude: 6.95 });
    expect(() => runTrustOperatorCommand(database, ['set-idea-city', atlantis!.id, 'DE', 'Atlantis']))
      .toThrow(/gazetteer/);
    database.close();
  });
});
