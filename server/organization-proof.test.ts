import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { IdeaDatabase } from './database.js';
import { CLAIM_PROOF_PATH } from './claim-proof.js';
import { OrganizationProofService } from './organization-proof.js';

const NOW = Date.UTC(2026, 7, 9, 10);
const DAY = 24 * 60 * 60 * 1000;

const token = (character: string) => `idea-map-organization-verification=${character.repeat(43)}`;
const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

function createMember(database: IdeaDatabase, subject: string) {
  const actor = database.upsertActor({
    provider: 'cloudflare-access',
    issuer: 'https://access.example',
    subject,
    email: `${subject}@example.org`,
  }, NOW);
  database.activateMember(actor.id, {
    terms: 'terms-2026-08',
    privacy: 'privacy-2026-08',
    adult: 'adult-v1',
  }, NOW);
  return actor;
}

function publishIdea(database: IdeaDatabase) {
  const submission = database.createSubmission(
    'https://example.org/project',
    'example.org',
    'organization-proof-client',
    NOW,
  );
  database.publish(submission.id, {
    decision: 'publish',
    reason_code: 'concrete_idea',
    is_spam: false,
    ideas: [{
      title: 'Organization project',
      summary: 'A project controlled by a verified organization.',
      category: 'Tools',
      type: 'tool',
      tags: ['organization'],
      country: 'DE',
      location_confidence: 0.9,
      confidence: 0.95,
    }],
  }, NOW);
  return database.ideasForSubmission(submission.id)[0]!;
}

describe('organization domain proof lifecycle', () => {
  it('returns the raw token once, persists only its digest, and unlocks organization claims', async () => {
    const database = new IdeaDatabase(':memory:', false);
    const owner = createMember(database, 'organization-owner');
    const organization = database.createOrganization(owner.id, 'Example Cooperative', NOW + 1);
    const expectedToken = token('O');
    const service = new OrganizationProofService(
      database,
      { acquire: async (proofUrl) => ({ digest: digest(expectedToken), finalUrl: proofUrl.toString() }) },
      () => NOW + 2,
      () => expectedToken,
    );

    const issued = service.issue(organization.id, owner.id, 'example.org');
    expect(issued).toMatchObject({
      verification: { organizationActorId: organization.id, domain: 'example.org', status: 'pending' },
      token: expectedToken,
      instructions: {
        proofUrl: `https://example.org${CLAIM_PROOF_PATH}`,
        exactBody: expectedToken,
        contentType: 'text/plain',
      },
    });
    const stored = database.raw.prepare(`
      SELECT proof_digest, status FROM organization_verifications WHERE id = ?
    `).get(issued.verification.id);
    expect(stored).toEqual({ proof_digest: digest(expectedToken), status: 'pending' });
    expect(JSON.stringify(stored)).not.toContain(expectedToken);

    await expect(service.verify(issued.verification.id, owner.id)).resolves.toMatchObject({
      id: issued.verification.id,
      status: 'verified',
      decisionCode: 'well_known_match',
    });
    const idea = publishIdea(database);
    expect(database.createProjectClaim(idea.id, organization.id, owner.id, NOW + 3)).toMatchObject({
      claimantActorId: organization.id,
      claimantKind: 'organization',
      status: 'pending',
    });
    expect(database.listOrganizationsForMember(owner.id)[0]).toMatchObject({
      id: organization.id,
      role: 'owner',
      verification: { status: 'verified', domain: 'example.org' },
    });
    await expect(service.verify(issued.verification.id, owner.id))
      .rejects.toMatchObject({ code: 'NOT_FOUND' });
    database.close();
  });

  it('fails mismatched, unauthorized, expired, and duplicate-domain verification closed', async () => {
    const database = new IdeaDatabase(':memory:', false);
    const owner = createMember(database, 'first-owner');
    const outsider = createMember(database, 'outside-member');
    const firstOrganization = database.createOrganization(owner.id, 'First Organization', NOW + 1);
    const secondOrganization = database.createOrganization(owner.id, 'Second Organization', NOW + 2);
    const expectedToken = token('P');
    let now = NOW + 3;
    let acquiredDigest = digest(token('Q'));
    const service = new OrganizationProofService(
      database,
      { acquire: async (proofUrl) => ({ digest: acquiredDigest, finalUrl: proofUrl.toString() }) },
      () => now,
      () => expectedToken,
    );
    const first = service.issue(firstOrganization.id, owner.id, 'example.org');

    await expect(service.verify(first.verification.id, outsider.id))
      .rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(service.verify(first.verification.id, owner.id))
      .rejects.toMatchObject({ code: 'CLAIM_PROOF_MISMATCH' });
    acquiredDigest = digest(expectedToken);
    await expect(service.verify(first.verification.id, owner.id)).resolves.toMatchObject({ status: 'verified' });

    const duplicate = service.issue(secondOrganization.id, owner.id, 'example.org');
    await expect(service.verify(duplicate.verification.id, owner.id))
      .rejects.toMatchObject({ code: 'ORGANIZATION_ACTION_NOT_ALLOWED' });
    expect(database.getOrganizationVerification(duplicate.verification.id)?.status).toBe('pending');

    const expiring = service.issue(secondOrganization.id, owner.id, 'second.example.org');
    now += DAY + 1;
    await expect(service.verify(expiring.verification.id, owner.id))
      .rejects.toMatchObject({ code: 'CLAIM_CHALLENGE_REQUIRED' });
    expect(database.getOrganizationVerification(expiring.verification.id)).toMatchObject({
      status: 'rejected', decisionCode: 'challenge_expired',
    });
    database.close();
  });
});
