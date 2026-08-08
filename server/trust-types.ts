export type MemberAccountStatus = 'pending' | 'active' | 'suspended' | 'deleted';
export type MemberLimitTier = 'new' | 'standard' | 'restricted';

export type MemberAccount = {
  actorId: string;
  status: MemberAccountStatus;
  limitTier: MemberLimitTier;
  suspensionReasonCode: string | null;
  suspendedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AccountPolicyEventType =
  | 'terms_accepted'
  | 'privacy_acknowledged'
  | 'adult_declared'
  | 'marketing_consented'
  | 'marketing_withdrawn';

export type MemberLimitRow = {
  actor_id: string;
  hour_started_at: number;
  hour_count: number;
  day_started_at: number;
  day_count: number;
  abuse_score: number;
  block_level: number;
  blocked_until: number | null;
  expires_at: number;
};

export type ProjectClaimStatus =
  | 'pending'
  | 'needs_reverification'
  | 'verified'
  | 'rejected'
  | 'revoked'
  | 'withdrawn';

export type ProjectClaim = {
  id: string;
  ideaId: string;
  claimantActorId: string | null;
  claimantKind: 'person' | 'organization';
  claimKind: 'creator' | 'organization';
  status: ProjectClaimStatus;
  method: string | null;
  decisionCode: string | null;
  createdAt: string;
  updatedAt: string;
  verifiedAt: string | null;
  revokedAt: string | null;
};

export type ClaimChallenge = {
  id: string;
  claimId: string;
  method: 'well_known_https' | 'organization_well_known_https';
  proofUrl: string;
  status: 'pending' | 'consumed' | 'expired' | 'failed';
  expiresAt: string;
  attempts: number;
  consumedAt: string | null;
  createdAt: string;
};

export type ClaimTransfer = {
  id: string;
  sourceClaimId: string;
  targetActorId: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'expired' | 'cancelled';
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ModerationAppeal = {
  id: string;
  targetKind: 'account' | 'claim' | 'content';
  targetId: string;
  appellantActorId: string | null;
  reasonCode: string;
  status: 'pending' | 'resolved' | 'rejected' | 'withdrawn';
  decisionCode: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
};

export type ActorDeletionResult = {
  deleted: boolean;
  retainedUnderHold: boolean;
  cancelledSubmissions: number;
  revokedClaims: number;
};
