import { createHash, randomBytes } from 'node:crypto';
import type { AppConfig } from './config.js';
import type { ClaimChallengeCompletion, IdeaDatabase } from './database.js';
import { AppError } from './errors.js';
import {
  BoundedPublicFetcher,
  type AddressResolver,
  type RequestFactory,
} from './fetcher.js';

const PROOF_PATH = '/.well-known/idea-map-verification.txt';
const MAX_PROOF_BYTES = 4 * 1024;

export type AcquiredClaimProof = {
  digest: string;
  finalUrl: string;
};

export interface ClaimProofAcquirer {
  acquire(proofUrl: URL): Promise<AcquiredClaimProof>;
}

export class BoundedClaimProofFetcher implements ClaimProofAcquirer {
  private readonly fetcher: BoundedPublicFetcher;

  constructor(
    config: AppConfig,
    resolver?: AddressResolver,
    requestFactory?: RequestFactory,
  ) {
    this.fetcher = new BoundedPublicFetcher(config, resolver, requestFactory, {
      assertInitialUrl: (url) => {
        if (url.protocol !== 'https:' || url.pathname !== PROOF_PATH || url.search || url.hash) {
          throw new AppError(
            'CLAIM_PROOF_URL_INVALID',
            'Claim proof must use the predetermined HTTPS well-known URL.',
            422,
          );
        }
      },
      assertRedirect: (from, to) => {
        if (to.protocol !== 'https:' || to.host !== from.host) {
          throw new AppError(
            'CLAIM_PROOF_REDIRECT_BLOCKED',
            'Claim proof may not redirect to another host or downgrade HTTPS.',
            422,
          );
        }
      },
      allowedContentTypes: new Set(['text/plain']),
      acceptHeader: 'text/plain',
      maxRawBytes: MAX_PROOF_BYTES,
      maxDecodedBytes: MAX_PROOF_BYTES,
      maxRedirects: 2,
    });
  }

  async acquire(proofUrl: URL): Promise<AcquiredClaimProof> {
    const source = await this.fetcher.acquire(proofUrl);
    const finalUrl = new URL(source.finalUrl);
    if (finalUrl.protocol !== 'https:' || finalUrl.host !== proofUrl.host) {
      throw new AppError(
        'CLAIM_PROOF_REDIRECT_BLOCKED',
        'Claim proof may not redirect to another host or downgrade HTTPS.',
        422,
      );
    }
    const exactBody = source.body.endsWith('\r\n')
      ? source.body.slice(0, -2)
      : source.body.endsWith('\n')
        ? source.body.slice(0, -1)
        : source.body;
    return {
      digest: createHash('sha256').update(exactBody, 'utf8').digest('hex'),
      finalUrl: finalUrl.toString(),
    };
  }
}

export class ClaimProofService {
  constructor(
    private readonly database: IdeaDatabase,
    private readonly acquirer: ClaimProofAcquirer,
    private readonly clock: () => number = Date.now,
    private readonly createToken: () => string = () => (
      `idea-map-verification=${randomBytes(32).toString('base64url')}`
    ),
  ) {}

  issue(claimId: string, actorId: string) {
    const context = this.database.getClaimProofContext(claimId, actorId);
    if (!context) throw new AppError('NOT_FOUND', 'Pending claim not found.', 404);
    const source = new URL(context.sourceUrl);
    const proofUrl = new URL(`https://${source.hostname}${PROOF_PATH}`);
    const token = this.createToken();
    if (!/^idea-map-verification=[A-Za-z0-9_-]{43}$/.test(token)) {
      throw new Error('Claim token factory returned an invalid token');
    }
    const now = this.clock();
    const challenge = this.database.createClaimChallenge(claimId, actorId, {
      method: 'well_known_https',
      tokenDigest: createHash('sha256').update(token, 'utf8').digest('hex'),
      proofUrl: proofUrl.toString(),
      expiresAt: now + 24 * 60 * 60 * 1000,
    }, now);
    return {
      challenge,
      token,
      instructions: {
        proofUrl: challenge.proofUrl,
        contentType: 'text/plain',
        exactBody: token,
      },
    };
  }

  async verify(claimId: string, actorId: string): Promise<ClaimChallengeCompletion> {
    const now = this.clock();
    const challenge = this.database.getPendingClaimChallenge(claimId, actorId, now);
    if (!challenge) {
      throw new AppError(
        'CLAIM_CHALLENGE_REQUIRED',
        'Issue a current claim challenge before verification.',
        409,
      );
    }
    let proof: AcquiredClaimProof;
    try {
      proof = await this.acquirer.acquire(new URL(challenge.proofUrl));
    } catch (error) {
      const failed = this.database.failClaimChallengeAttempt(challenge.id, this.clock());
      const suffix = failed?.status === 'failed'
        ? ' Issue a new challenge before retrying.'
        : ` ${Math.max(0, 3 - (failed?.attempts ?? 3))} attempts remain.`;
      if (error instanceof AppError && [
        'URL_POLICY_BLOCKED',
        'CLAIM_PROOF_URL_INVALID',
        'CLAIM_PROOF_REDIRECT_BLOCKED',
      ].includes(error.code)) throw error;
      throw new AppError(
        'CLAIM_PROOF_UNREADABLE',
        `The verification file could not be read safely.${suffix}`,
        422,
      );
    }
    if (proof.digest !== challenge.tokenDigest) {
      const failed = this.database.failClaimChallengeAttempt(challenge.id, this.clock());
      const suffix = failed?.status === 'failed'
        ? ' Issue a new challenge before retrying.'
        : ` ${Math.max(0, 3 - (failed?.attempts ?? 3))} attempts remain.`;
      throw new AppError(
        'CLAIM_PROOF_MISMATCH',
        `The verification file did not contain the exact challenge token.${suffix}`,
        422,
      );
    }
    return this.database.completeClaimChallenge(
      claimId,
      challenge.id,
      actorId,
      proof.digest,
      this.clock(),
    );
  }
}

export { PROOF_PATH as CLAIM_PROOF_PATH };
