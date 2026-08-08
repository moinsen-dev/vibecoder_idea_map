export type IdeaType = 'app' | 'tool' | 'automation' | 'experiment' | 'other';
export type AppView = 'live' | 'explore' | 'stats';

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
  locationConfidence: number | null;
  confidence: number | null;
  latitude?: number | null;
  longitude?: number | null;
  publishedAt: string;
  trust: {
    submission: 'legacy_unverified_submitter' | 'verified_member_submitter';
    interpretation: 'ai_generated';
    claim: 'unclaimed' | 'pending' | 'verified_creator' | 'verified_organization' | 'revoked';
  };
}

export interface AccountSession {
  actor: { id: string; email: string };
  account: {
    actorId: string;
    status: 'pending' | 'active' | 'suspended';
    limitTier: 'new' | 'standard' | 'restricted';
  };
  policies: { terms: boolean; privacy: boolean; adult: boolean };
  policyVersions: { terms: string; privacy: string; adult: string };
  canPublish: boolean;
  csrfToken: string;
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
