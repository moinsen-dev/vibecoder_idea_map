import type { IdeaDatabase, OrganizationVerificationRecord } from './database.js';
import type { ModerationAppeal, ProjectClaimStatus } from './trust-types.js';

const CLAIM_STATUSES = new Set<ProjectClaimStatus>([
  'pending', 'needs_reverification', 'verified', 'rejected', 'revoked', 'withdrawn',
]);
const ORGANIZATION_STATUSES = new Set<OrganizationVerificationRecord['status']>([
  'pending', 'verified', 'rejected', 'revoked',
]);
const APPEAL_STATUSES = new Set<ModerationAppeal['status']>([
  'pending', 'resolved', 'rejected', 'withdrawn',
]);

export const TRUST_OPERATOR_USAGE = [
  'list-claims [status]',
  'manual-verify-claim <claim-id> <https-evidence-url> <sha256> <decision-code>',
  'reject-claim <claim-id> <decision-code>',
  'revoke-claim <claim-id> <decision-code>',
  'list-appeals [status]',
  'resolve-appeal <appeal-id> <resolved|rejected> <decision-code>',
  'list-organization-verifications [status]',
  'manual-verify-organization <verification-id> <sha256> <decision-code>',
  'resolve-organization-verification <verification-id> <rejected|revoked> <decision-code>',
].join(' | ');

export function runTrustOperatorCommand(
  database: IdeaDatabase,
  [command, first, second, third, fourth]: string[],
): Record<string, unknown> | null {
  if (command === 'list-claims') {
    if (first && !CLAIM_STATUSES.has(first as ProjectClaimStatus)) {
      throw new Error('Invalid claim status');
    }
    const status = first as ProjectClaimStatus | undefined;
    return { claims: database.listProjectClaimsForOperator(status) };
  }
  if (command === 'manual-verify-claim' && first && second && third && fourth) {
    return { claim: database.manuallyVerifyProjectClaim(first, second, third, fourth) };
  }
  if (command === 'reject-claim' && first && second) {
    return {
      claim: database.setProjectClaimStatus(first, 'rejected', second, 'operator', null),
    };
  }
  if (command === 'revoke-claim' && first && second) {
    return {
      claim: database.setProjectClaimStatus(first, 'revoked', second, 'operator', null),
    };
  }
  if (command === 'list-appeals') {
    if (first && !APPEAL_STATUSES.has(first as ModerationAppeal['status'])) {
      throw new Error('Invalid appeal status');
    }
    return {
      appeals: database.listModerationAppealsForOperator(first as ModerationAppeal['status'] | undefined),
    };
  }
  if (command === 'resolve-appeal' && first && (second === 'resolved' || second === 'rejected') && third) {
    return {
      appealId: first,
      status: second,
      updated: database.resolveModerationAppeal(first, second, third),
    };
  }
  if (command === 'list-organization-verifications') {
    if (first && !ORGANIZATION_STATUSES.has(first as OrganizationVerificationRecord['status'])) {
      throw new Error('Invalid organization verification status');
    }
    return {
      verifications: database.listOrganizationVerificationsForOperator(
        first as OrganizationVerificationRecord['status'] | undefined,
      ),
    };
  }
  if (command === 'manual-verify-organization' && first && second && third) {
    return { verification: database.manuallyVerifyOrganization(first, second, third) };
  }
  if (command === 'resolve-organization-verification'
    && first && (second === 'rejected' || second === 'revoked') && third) {
    return {
      verificationId: first,
      status: second,
      updated: database.setOrganizationVerificationStatus(first, second, third),
    };
  }
  return null;
}
