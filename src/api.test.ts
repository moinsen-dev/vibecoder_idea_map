import { describe, expect, it } from 'vitest';
import { extractAccountSession, normalizeIdea } from './api';

describe('public API normalization', () => {
  it('preserves bounded trust labels without accepting arbitrary public identity data', () => {
    const idea = normalizeIdea({
      id: 'idea-1',
      title: 'A bounded project',
      sourceUrl: 'https://example.org/project',
      trust: {
        submission: 'verified_member_submitter',
        interpretation: 'untrusted-value',
        claim: 'verified_creator',
        email: 'must-not-survive@example.org',
      },
    });
    expect(idea?.trust).toEqual({
      submission: 'verified_member_submitter',
      interpretation: 'ai_generated',
      claim: 'verified_creator',
    });
    expect(JSON.stringify(idea)).not.toContain('must-not-survive@example.org');
  });

  it('labels older or malformed idea payloads as legacy and unclaimed', () => {
    expect(normalizeIdea({ title: 'Legacy project' })?.trust).toEqual({
      submission: 'legacy_unverified_submitter',
      interpretation: 'ai_generated',
      claim: 'unclaimed',
    });
  });
});

describe('private account session normalization', () => {
  const payload = {
    session: {
      actor: { id: 'actor-1', email: 'member@example.org' },
      account: { actorId: 'actor-1', status: 'active', limitTier: 'new' },
      policies: { terms: true, privacy: true, adult: true },
      policyVersions: { terms: 'terms-v2', privacy: 'privacy-v2', adult: 'adult-v2' },
      canPublish: true,
      csrfToken: 'bounded-token',
    },
  };

  it('accepts the complete private session contract', () => {
    expect(extractAccountSession(payload)).toMatchObject({
      actor: { id: 'actor-1', email: 'member@example.org' },
      account: { status: 'active', limitTier: 'new' },
      policies: { terms: true, privacy: true, adult: true },
      canPublish: true,
      csrfToken: 'bounded-token',
    });
  });

  it('rejects a session without request-integrity material', () => {
    expect(extractAccountSession({
      session: { ...payload.session, csrfToken: '' },
    })).toBeNull();
  });
});
