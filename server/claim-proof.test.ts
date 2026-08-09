import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import type { ClientRequest, IncomingMessage } from 'node:http';
import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import {
  BoundedClaimProofFetcher,
  CLAIM_PROOF_PATH,
  ClaimProofService,
} from './claim-proof.js';
import { loadConfig } from './config.js';
import { IdeaDatabase } from './database.js';
import type { RequestFactory } from './fetcher.js';

const NOW = Date.UTC(2026, 7, 9, 10);
const DAY = 24 * 60 * 60 * 1000;
const config = loadConfig({
  NODE_ENV: 'test',
  IDEA_MAP_SEED: '0',
  DATABASE_PATH: ':memory:',
  CLIENT_HASH_SECRET: 'claim-proof-test-secret-at-least-32',
  FETCH_TIMEOUT_MS: '100',
  FETCH_CONNECT_TIMEOUT_MS: '50',
  FETCH_MAX_RAW_BYTES: '10000',
  FETCH_MAX_DECODED_BYTES: '10000',
  FETCH_MAX_REDIRECTS: '4',
});
const publicResolver = async () => [{ address: '93.184.216.34', family: 4 as const }];

function incoming(statusCode: number, headers: Record<string, string>, body = ''): IncomingMessage {
  return Object.assign(Readable.from([Buffer.from(body)]), { statusCode, headers }) as unknown as IncomingMessage;
}

function requestFactory(responses: IncomingMessage[]): RequestFactory {
  return (_url, _options, onResponse) => {
    const request = new EventEmitter() as EventEmitter & {
      destroy: ReturnType<typeof vi.fn>;
      end: () => void;
    };
    request.destroy = vi.fn();
    request.end = () => queueMicrotask(() => {
      const response = responses.shift();
      if (response) onResponse(response);
    });
    return request as unknown as ClientRequest;
  };
}

function createMember(database: IdeaDatabase, subject: string) {
  const actor = database.upsertActor({
    provider: 'cloudflare-access',
    issuer: 'https://access.example',
    subject,
    email: `${subject}@example.org`,
  }, NOW);
  database.activateMember(actor.id, {
    terms: 'terms-v2.1', privacy: 'privacy-v2.1', adult: 'adult-v2.1',
  }, NOW);
  return actor;
}

function publishIdea(database: IdeaDatabase) {
  const submission = database.createSubmission(
    'https://example.org/project', 'example.org', 'claim-network', NOW,
  );
  database.publish(submission.id, {
    decision: 'publish',
    reason_code: 'concrete_idea',
    is_spam: false,
    ideas: [{
      title: 'Claimable project',
      summary: 'A source-backed project with a canonical domain.',
      category: 'Tools',
      type: 'tool',
      tags: ['claims'],
      country: 'DE',
      location_confidence: 0.9,
      confidence: 0.95,
    }],
  }, NOW);
  return database.ideasForSubmission(submission.id)[0];
}

function token(character: string) {
  return `idea-map-verification=${character.repeat(43)}`;
}

function digest(value: string) {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

describe('bounded claim proof acquisition', () => {
  it('accepts only the exact HTTPS text token with one optional final newline', async () => {
    const expected = token('A');
    const fetcher = new BoundedClaimProofFetcher(
      config,
      publicResolver,
      requestFactory([incoming(200, { 'content-type': 'text/plain; charset=utf-8' }, `${expected}\n`)]),
    );
    await expect(fetcher.acquire(new URL(`https://example.org${CLAIM_PROOF_PATH}`)))
      .resolves.toEqual({
        digest: digest(expected),
        finalUrl: `https://example.org${CLAIM_PROOF_PATH}`,
      });
  });

  it('rejects non-HTTPS proof URLs, off-host redirects, MIME changes, and oversized files', async () => {
    const initialRequest = vi.fn(requestFactory([]));
    const httpsOnly = new BoundedClaimProofFetcher(config, publicResolver, initialRequest);
    await expect(httpsOnly.acquire(new URL(`http://example.org${CLAIM_PROOF_PATH}`)))
      .rejects.toMatchObject({ code: 'CLAIM_PROOF_URL_INVALID' });
    expect(initialRequest).not.toHaveBeenCalled();

    const redirect = new BoundedClaimProofFetcher(
      config,
      publicResolver,
      requestFactory([incoming(302, { location: `https://other.example${CLAIM_PROOF_PATH}` })]),
    );
    await expect(redirect.acquire(new URL(`https://example.org${CLAIM_PROOF_PATH}`)))
      .rejects.toMatchObject({ code: 'CLAIM_PROOF_REDIRECT_BLOCKED' });

    const wrongMime = new BoundedClaimProofFetcher(
      config,
      publicResolver,
      requestFactory([incoming(200, { 'content-type': 'text/html' }, token('B'))]),
    );
    await expect(wrongMime.acquire(new URL(`https://example.org${CLAIM_PROOF_PATH}`)))
      .rejects.toMatchObject({ code: 'UNSUPPORTED_CONTENT_TYPE' });

    const oversized = new BoundedClaimProofFetcher(
      config,
      publicResolver,
      requestFactory([incoming(200, { 'content-type': 'text/plain', 'content-length': '4097' })]),
    );
    await expect(oversized.acquire(new URL(`https://example.org${CLAIM_PROOF_PATH}`)))
      .rejects.toMatchObject({ code: 'SOURCE_TOO_LARGE' });
  });
});

describe('creator claim proof lifecycle', () => {
  it('returns a token once, stores only its digest, and verifies one controlling claim', async () => {
    const database = new IdeaDatabase(':memory:', false);
    const actor = createMember(database, 'creator');
    const idea = publishIdea(database);
    const claim = database.createProjectClaim(idea.id, actor.id, actor.id, NOW + 1)!;
    const expectedToken = token('C');
    const service = new ClaimProofService(
      database,
      { acquire: async (proofUrl) => ({ digest: digest(expectedToken), finalUrl: proofUrl.toString() }) },
      () => NOW + 2,
      () => expectedToken,
    );

    const issued = service.issue(claim.id, actor.id);
    expect(issued).toMatchObject({
      challenge: {
        claimId: claim.id,
        proofUrl: `https://example.org${CLAIM_PROOF_PATH}`,
        status: 'pending',
      },
      token: expectedToken,
      instructions: { exactBody: expectedToken, contentType: 'text/plain' },
    });
    const storedChallenge = database.raw.prepare(`
      SELECT * FROM claim_challenges WHERE id = ?
    `).get(issued.challenge.id) as { token_digest: string };
    expect(JSON.stringify(storedChallenge)).not.toContain(expectedToken);
    expect(storedChallenge).toMatchObject({ token_digest: digest(expectedToken) });

    await expect(service.verify(claim.id, actor.id)).resolves.toMatchObject({
      outcome: 'verified',
      claim: { id: claim.id, status: 'verified', method: 'well_known_https' },
    });
    expect(database.listIdeas()[0].trust.claim).toBe('verified_creator');
    expect(database.raw.prepare(`
      SELECT status, attempts FROM claim_challenges WHERE id = ?
    `).get(issued.challenge.id)).toEqual({ status: 'consumed', attempts: 1 });
    expect(database.raw.prepare(`
      SELECT evidence_digest, decision_code FROM claim_evidence WHERE claim_id = ?
    `).get(claim.id)).toEqual({
      evidence_digest: digest(expectedToken), decision_code: 'well_known_match',
    });
    await expect(service.verify(claim.id, actor.id))
      .rejects.toMatchObject({ code: 'CLAIM_CHALLENGE_REQUIRED' });
    database.close();
  });

  it('keeps a valid conflicting controller private and pending for operator review', async () => {
    const database = new IdeaDatabase(':memory:', false);
    const first = createMember(database, 'first-controller');
    const second = createMember(database, 'second-controller');
    const idea = publishIdea(database);
    const firstClaim = database.createProjectClaim(idea.id, first.id, first.id, NOW + 1)!;
    database.setProjectClaimStatus(
      firstClaim.id, 'verified', 'manual_test_fixture', 'system', first.id,
      'manual_official_url', NOW + 2,
    );
    const secondClaim = database.createProjectClaim(idea.id, second.id, second.id, NOW + 3)!;
    const expectedToken = token('D');
    const service = new ClaimProofService(
      database,
      { acquire: async (proofUrl) => ({ digest: digest(expectedToken), finalUrl: proofUrl.toString() }) },
      () => NOW + 4,
      () => expectedToken,
    );
    service.issue(secondClaim.id, second.id);

    await expect(service.verify(secondClaim.id, second.id)).resolves.toMatchObject({
      outcome: 'conflict',
      claim: {
        id: secondClaim.id,
        status: 'pending',
        decisionCode: 'well_known_control_conflict',
      },
    });
    expect(database.listIdeas()[0].trust.claim).toBe('verified_creator');
    expect(database.raw.prepare(`
      SELECT COUNT(*) AS count FROM project_claims_v2 WHERE idea_id = ? AND status = 'verified'
    `).get(idea.id)).toEqual({ count: 1 });
    database.close();
  });

  it('bounds mismatched proof attempts and expires the challenge without raw evidence', async () => {
    const database = new IdeaDatabase(':memory:', false);
    const actor = createMember(database, 'mismatch-controller');
    const idea = publishIdea(database);
    const claim = database.createProjectClaim(idea.id, actor.id, actor.id, NOW + 1)!;
    const expectedToken = token('E');
    const service = new ClaimProofService(
      database,
      { acquire: async (proofUrl) => ({ digest: digest(token('F')), finalUrl: proofUrl.toString() }) },
      () => NOW + 2,
      () => expectedToken,
    );
    const issued = service.issue(claim.id, actor.id);

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await expect(service.verify(claim.id, actor.id))
        .rejects.toMatchObject({ code: 'CLAIM_PROOF_MISMATCH' });
    }
    expect(database.raw.prepare(`
      SELECT status, attempts FROM claim_challenges WHERE id = ?
    `).get(issued.challenge.id)).toEqual({ status: 'failed', attempts: 3 });
    expect(database.raw.prepare(`
      SELECT COUNT(*) AS count FROM claim_evidence WHERE claim_id = ?
    `).get(claim.id)).toEqual({ count: 0 });
    await expect(service.verify(claim.id, actor.id))
      .rejects.toMatchObject({ code: 'CLAIM_CHALLENGE_REQUIRED' });

    let expiringNow = NOW + 4;
    const expiring = new ClaimProofService(
      database,
      { acquire: async () => { throw new Error('must not fetch'); } },
      () => expiringNow,
      () => token('G'),
    );
    expiring.issue(claim.id, actor.id);
    expiringNow += DAY + 1;
    await expect(expiring.verify(claim.id, actor.id))
      .rejects.toMatchObject({ code: 'CLAIM_CHALLENGE_REQUIRED' });
    database.close();
  });
});
