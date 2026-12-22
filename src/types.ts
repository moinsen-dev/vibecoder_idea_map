import type { NeedKind } from './needs';

export type IdeaType = 'app' | 'tool' | 'automation' | 'experiment' | 'other';
export type AppView = 'find' | 'live' | 'explore' | 'stats' | 'mine' | 'connect' | 'portfolio' | 'trust';

export interface Idea {
  id: string;
  title: string;
  summary: string;
  category: string;
  tags: string[];
  type: IdeaType;
  sourceUrl: string;
  sourceDomain: string;
  countryCode: string | null;
  city?: string | null;
  locationConfidence: number | null;
  confidence: number | null;
  latitude?: number | null;
  longitude?: number | null;
  publishedAt: string;
  trust: {
    submission: 'legacy_unverified_submitter' | 'verified_member_submitter' | 'reviewed_anonymous_suggestion' | 'found_publicly';
    interpretation: 'ai_generated' | 'submitter_edited';
    claim: 'unclaimed' | 'pending' | 'verified_creator' | 'verified_organization' | 'revoked';
  };
  /** What the maker declared they look for or offer. */
  needs: NeedKind[];
}

export type Relation = 'same' | 'related' | 'different';
export type FindVerdict = 'exists' | 'crowded' | 'related' | 'open';
/** A project next to a visitor's question; the relation arrives once the local AI has compared it. */
export type Neighbour = Idea & { closeness: number; relation?: Relation };
export interface LandscapeData {
  points: Array<{ id: string; title: string; type: IdeaType; x: number; y: number }>;
  regions: Array<{ label: string; x: number; y: number; count: number }>;
}

export interface AccountSession {
  actor: { id: string; email: string };
  account: {
    actorId: string;
    status: 'pending' | 'active' | 'suspended';
    limitTier: 'new' | 'standard' | 'restricted';
    suspensionReasonCode: string | null;
  };
  policies: { terms: boolean; privacy: boolean; adult: boolean };
  policyVersions: { terms: string; privacy: string; adult: string };
  canPublish: boolean;
  csrfToken: string;
  /** Contact requests waiting for this member's answer. */
  openContactRequests: number;
}

export interface PrivateModerationAppeal {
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
}

export interface PrivateProjectClaim {
  id: string;
  ideaId: string;
  claimantActorId: string | null;
  claimantKind: 'person' | 'organization';
  claimKind: 'creator' | 'organization';
  status: 'pending' | 'needs_reverification' | 'verified' | 'rejected' | 'revoked' | 'withdrawn';
  method: string | null;
  decisionCode: string | null;
  createdAt: string;
  updatedAt: string;
  verifiedAt: string | null;
  revokedAt: string | null;
}

export interface OrganizationVerification {
  id: string;
  organizationActorId: string;
  domain: string;
  method: 'well_known_https' | 'manual_official_url';
  status: 'pending' | 'verified' | 'rejected' | 'revoked';
  decisionCode: string | null;
  createdAt: string;
  updatedAt: string;
  verifiedAt: string | null;
  revokedAt: string | null;
}

export interface MemberOrganization {
  id: string;
  displayName: string;
  role: 'owner' | 'admin';
  verification: OrganizationVerification | null;
}

export interface ClaimTransfer {
  id: string;
  sourceClaimId: string;
  targetActorId: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'expired' | 'cancelled';
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OneTimeProof {
  token: string;
  instructions: {
    proofUrl: string;
    contentType: 'text/plain';
    exactBody: string;
    expiresAt?: string;
  };
}

export type AccountState =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'unavailable'; message: string }
  | { kind: 'member'; session: AccountSession };

export interface Metrics {
  totalIdeas: number;
  representedCountries: number;
  ideasToday: number;
}

export type SubmissionState =
  | { kind: 'idle'; message: string }
  | { kind: 'processing'; message: string }
  | { kind: 'published'; message: string }
  | { kind: 'rejected' | 'unreadable' | 'limited' | 'unavailable' | 'error'; message: string };

export interface CountBucket { key: string; count: number }

/** Server-side statistics over every published idea (GET /api/stats). */
export interface StatsDetail {
  totalIdeas: number;
  countries: number;
  today: number;
  cities: number;
  thisWeek: number;
  unlocated: number;
  byType: CountBucket[];
  byCategory: CountBucket[];
  byCountry: CountBucket[];
  byCity: Array<CountBucket & { country: string }>;
  topTags: CountBucket[];
  weekly: Array<{ weekStart: string; count: number }>;
  newestCountries: Array<{ country: string; firstSeenAt: string }>;
}

/** Explore filters; every field maps 1:1 to a GET /api/ideas query parameter. */
export interface ExploreFilter {
  q?: string;
  type?: IdeaType;
  category?: string;
  country?: string;
  city?: string;
  tag?: string;
}

export interface MemberIdea extends Idea {
  visibility: 'published' | 'archived';
  archivedBy: 'operator' | 'submitter' | null;
  revision: number;
  canManage: boolean;
  /** Declared as their own project, or verified by a claim; only then can others ask for contact. */
  isMaker: boolean;
}

/** The submitter's own statement about a linked project. */
export type SourceRelation = 'own' | 'found';

export interface MemberSubmission {
  id: string;
  url: string;
  sourceDomain: string;
  status: string;
  reason: string | null;
  relation: SourceRelation | null;
  createdAt: string;
  updatedAt: string;
  ideas: MemberIdea[];
  refresh: { status: 'queued' | 'processing' | 'updated' | 'unchanged' | 'failed'; resultCode: string | null; updatedAt: string } | null;
}

/** Public wording for how an idea reached the map; never names the person. */
export function submissionTrustLabel(value: Idea['trust']['submission'], form: 'short' | 'long' = 'short'): string {
  if (value === 'verified_member_submitter') return form === 'long' ? 'Verified member submission' : 'Verified member';
  if (value === 'found_publicly') return form === 'long' ? 'Found on the public web, not added by its maker' : 'Found publicly';
  if (value === 'reviewed_anonymous_suggestion') return form === 'long' ? 'Suggested without account, checked by local AI' : 'AI-checked suggestion';
  return 'Legacy submission';
}
