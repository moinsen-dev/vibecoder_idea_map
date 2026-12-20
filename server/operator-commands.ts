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
const BOUNDED_CODE = /^[a-z0-9][a-z0-9_:-]{0,63}$/;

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
  'suspend-member <actor-id> <reason-code> <review-at-iso>',
  'reinstate-member <actor-id> <reason-code>',
  'list-holds [active|all]',
  'create-hold <actor|claim|appeal> <target-id> <reason-code> <review-at-iso> <expires-at-iso> [hold-id]',
  'release-hold <hold-id>',
  'set-idea-city <idea-id> <country-code> <city>',
  'set-idea-location <idea-id> <country-code> <latitude> <longitude>',
  'clear-idea-location <idea-id>',
].join(' | ');

export function runTrustOperatorCommand(
  database: IdeaDatabase,
  [command, first, second, third, fourth, fifth, sixth]: string[],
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
  if (command === 'set-idea-city' && first && second && third) {
    return { ideaId: first, updated: database.setIdeaCity(first, second, third) };
  }
  if (command === 'set-idea-location' && first && second && third && fourth) {
    return {
      ideaId: first,
      updated: database.setIdeaLocation(first, second, Number(third), Number(fourth)),
    };
  }
  if (command === 'clear-idea-location' && first) {
    return { ideaId: first, updated: database.clearIdeaLocation(first) };
  }
  if (command === 'suspend-member' && first && second && third) {
    const reviewAt = Date.parse(third);
    if (!BOUNDED_CODE.test(second) || !Number.isFinite(reviewAt)) {
      throw new Error('Bounded suspension reason and ISO review date required');
    }
    return {
      actorId: first,
      status: 'suspended',
      updated: database.suspendMember(first, second, reviewAt),
    };
  }
  if (command === 'reinstate-member' && first && second) {
    if (!BOUNDED_CODE.test(second)) throw new Error('Bounded reinstatement reason required');
    return {
      actorId: first,
      status: 'reinstated',
      updated: database.reinstateMember(first, second),
    };
  }
  if (command === 'list-holds') {
    if (first && first !== 'active' && first !== 'all') throw new Error('Invalid privacy hold filter');
    return { holds: database.listPrivacyHolds(first !== 'all') };
  }
  if (command === 'create-hold'
    && (first === 'actor' || first === 'claim' || first === 'appeal')
    && second && third && fourth && fifth) {
    const reviewAt = Date.parse(fourth);
    const expiresAt = Date.parse(fifth);
    if (!BOUNDED_CODE.test(third) || !Number.isFinite(reviewAt) || !Number.isFinite(expiresAt)) {
      throw new Error('Bounded hold reason, review date, and expiry required');
    }
    const holdId = database.createPrivacyHold(
      first, second, third, reviewAt, expiresAt, Date.now(), sixth,
    );
    return { hold: database.listPrivacyHolds(false).find((hold) => hold.id === holdId) };
  }
  if (command === 'release-hold' && first) {
    return { holdId: first, released: database.releasePrivacyHold(first) };
  }
  return null;
}
