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
  interpretation: 'ai_generated';
  latitude?: number | null;
  longitude?: number | null;
  publishedAt: string;
}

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
