import { createHash, randomBytes } from 'node:crypto';
import type {
  IdeaDatabase,
  OrganizationVerificationRecord,
} from './database.js';
import { AppError } from './errors.js';
import {
  CLAIM_PROOF_PATH,
  type ClaimProofAcquirer,
} from './claim-proof.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export class OrganizationProofService {
  constructor(
    private readonly database: IdeaDatabase,
    private readonly acquirer: ClaimProofAcquirer,
    private readonly clock: () => number = Date.now,
    private readonly createToken: () => string = () => (
      `idea-map-organization-verification=${randomBytes(32).toString('base64url')}`
    ),
  ) {}

  issue(organizationActorId: string, actorId: string, domain: string) {
    const token = this.createToken();
    if (!/^idea-map-organization-verification=[A-Za-z0-9_-]{43}$/.test(token)) {
      throw new Error('Organization token factory returned an invalid token');
    }
    const digest = createHash('sha256').update(token, 'utf8').digest('hex');
    const now = this.clock();
    let verificationId: string;
    try {
      verificationId = this.database.createOrganizationVerification(
        organizationActorId,
        actorId,
        domain,
        'well_known_https',
        digest,
        now,
      );
    } catch {
      throw new AppError(
        'ORGANIZATION_ACTION_NOT_ALLOWED',
        'A domain challenge cannot be created for this organization and domain.',
        409,
      );
    }
    const verification = this.database.getOrganizationVerification(verificationId)!;
    const proofUrl = `https://${verification.domain}${CLAIM_PROOF_PATH}`;
    return {
      verification,
      token,
      instructions: {
        proofUrl,
        contentType: 'text/plain',
        exactBody: token,
        expiresAt: new Date(now + DAY_MS).toISOString(),
      },
    };
  }

  async verify(verificationId: string, actorId: string): Promise<OrganizationVerificationRecord> {
    const context = this.database.getOrganizationProofContext(verificationId, actorId);
    if (!context) throw new AppError('NOT_FOUND', 'Pending organization verification not found.', 404);
    const now = this.clock();
    if (context.createdAt + DAY_MS < now) {
      this.database.expireOrganizationVerification(verificationId, now);
      throw new AppError(
        'CLAIM_CHALLENGE_REQUIRED',
        'The organization challenge expired. Issue a new challenge.',
        409,
      );
    }
    const proofUrl = new URL(`https://${context.verification.domain}${CLAIM_PROOF_PATH}`);
    let proof;
    try {
      proof = await this.acquirer.acquire(proofUrl);
    } catch (error) {
      if (error instanceof AppError && [
        'URL_POLICY_BLOCKED',
        'CLAIM_PROOF_URL_INVALID',
        'CLAIM_PROOF_REDIRECT_BLOCKED',
      ].includes(error.code)) throw error;
      throw new AppError(
        'CLAIM_PROOF_UNREADABLE',
        'The organization verification file could not be read safely.',
        422,
      );
    }
    if (proof.digest !== context.proofDigest) {
      throw new AppError(
        'CLAIM_PROOF_MISMATCH',
        'The organization verification file did not contain the exact challenge token.',
        422,
      );
    }
    try {
      return this.database.completeOrganizationVerification(
        verificationId,
        actorId,
        proof.digest,
        this.clock(),
      );
    } catch {
      throw new AppError(
        'ORGANIZATION_ACTION_NOT_ALLOWED',
        'The organization domain cannot be verified in its current state.',
        409,
      );
    }
  }
}
