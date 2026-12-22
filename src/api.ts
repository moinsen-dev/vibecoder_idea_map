import { needsFrom } from './needs';
import type { AccountSession, CountBucket, Idea, Metrics, StatsDetail } from './types';

const asObject = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : null;

const text = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback);
const number = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

export function normalizeIdea(value: unknown): Idea | null {
  const item = asObject(value);
  if (!item || !text(item.title)) return null;
  const source = asObject(item.source);
  const location = asObject(item.location);
  const sourceUrl = text(item.sourceUrl ?? item.source_url ?? source?.url, '#');
  const domainFromUrl = (() => {
    try {
      return new URL(sourceUrl).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  })();
  const trust = asObject(item.trust);
  const submissionValue = text(trust?.submission);
  const submissionTrust: Idea['trust']['submission'] = submissionValue === 'verified_member_submitter'
    || submissionValue === 'reviewed_anonymous_suggestion'
    || submissionValue === 'found_publicly'
    ? submissionValue
    : 'legacy_unverified_submitter';
  const claimValue = text(trust?.claim);
  const claimTrust: Idea['trust']['claim'] = [
    'pending', 'verified_creator', 'verified_organization', 'revoked',
  ].includes(claimValue) ? claimValue as Idea['trust']['claim'] : 'unclaimed';

  return {
    id: text(item.id, `${text(item.title)}-${text(item.publishedAt ?? item.published_at, Date.now().toString())}`),
    title: text(item.title),
    summary: text(item.summary),
    category: text(item.category, 'Other'),
    tags: Array.isArray(item.tags) ? item.tags.filter((tag): tag is string => typeof tag === 'string') : [],
    type: ['app', 'tool', 'automation', 'experiment', 'other'].includes(text(item.type))
      ? (text(item.type) as Idea['type'])
      : 'other',
    sourceUrl,
    sourceDomain: text(item.sourceDomain ?? item.source_domain ?? source?.domain, domainFromUrl),
    countryCode: text(item.countryCode ?? item.country_code ?? item.country ?? location?.countryCode ?? location?.country_code ?? location?.country) || null,
    city: text(item.city ?? location?.city) || null,
    locationConfidence: number(item.locationConfidence ?? item.location_confidence ?? location?.confidence),
    confidence: number(item.confidence),
    latitude: number(item.latitude ?? item.lat ?? location?.latitude ?? location?.lat),
    longitude: number(item.longitude ?? item.lng ?? item.lon ?? location?.longitude ?? location?.lng),
    publishedAt: text(item.publishedAt ?? item.published_at ?? item.createdAt ?? item.created_at, new Date().toISOString()),
    trust: {
      submission: submissionTrust,
      interpretation: text(trust?.interpretation) === 'submitter_edited' ? 'submitter_edited' : 'ai_generated',
      claim: claimTrust,
    },
    needs: needsFrom(item.needs),
  };
}

export function extractAccountSession(value: unknown): AccountSession | null {
  const outer = asObject(value);
  const session = asObject(outer?.session);
  const actor = asObject(session?.actor);
  const account = asObject(session?.account);
  const policies = asObject(session?.policies);
  const policyVersions = asObject(session?.policyVersions);
  const status = text(account?.status);
  const limitTier = text(account?.limitTier);
  if (!session || !actor || !account || !policies || !policyVersions
    || !text(actor.id) || !text(actor.email) || !text(account.actorId)
    || !['pending', 'active', 'suspended'].includes(status)
    || !['new', 'standard', 'restricted'].includes(limitTier)
    || typeof session.canPublish !== 'boolean' || !text(session.csrfToken)) return null;
  return {
    actor: { id: text(actor.id), email: text(actor.email) },
    account: {
      actorId: text(account.actorId),
      status: status as AccountSession['account']['status'],
      limitTier: limitTier as AccountSession['account']['limitTier'],
      suspensionReasonCode: text(account.suspensionReasonCode) || null,
    },
    policies: {
      terms: policies.terms === true,
      privacy: policies.privacy === true,
      adult: policies.adult === true,
    },
    policyVersions: {
      terms: text(policyVersions.terms),
      privacy: text(policyVersions.privacy),
      adult: text(policyVersions.adult),
    },
    canPublish: session.canPublish,
    csrfToken: text(session.csrfToken),
    openContactRequests: number(session.openContactRequests) ?? 0,
  };
}

export function extractIdeas(value: unknown): Idea[] {
  if (Array.isArray(value)) return value.map(normalizeIdea).filter((idea): idea is Idea => Boolean(idea));
  const body = asObject(value);
  if (!body) return [];
  for (const candidate of [body.ideas, asObject(body.submission)?.ideas, asObject(body.data)?.ideas, asObject(body.event)?.ideas, asObject(body.payload)?.ideas]) {
    if (Array.isArray(candidate)) return candidate.map(normalizeIdea).filter((idea): idea is Idea => Boolean(idea));
  }
  const one = normalizeIdea(body.idea ?? asObject(body.data)?.idea);
  return one ? [one] : [];
}

export function extractMetrics(value: unknown): Metrics | null {
  const outer = asObject(value);
  const body = asObject(outer?.metrics ?? outer?.data) ?? outer;
  if (!body) return null;
  const totalIdeas = number(body.totalIdeas ?? body.total_ideas ?? body.total);
  const representedCountries = number(body.representedCountries ?? body.represented_countries ?? body.countries);
  const ideasToday = number(body.ideasToday ?? body.ideas_today ?? body.today);
  if (totalIdeas === null && representedCountries === null && ideasToday === null) return null;
  return {
    totalIdeas: totalIdeas ?? 0,
    representedCountries: representedCountries ?? 0,
    ideasToday: ideasToday ?? 0,
  };
}

function buckets(value: unknown): CountBucket[] {
  return Array.isArray(value)
    ? value.flatMap((entry) => {
      const item = asObject(entry);
      const key = text(item?.key);
      const count = number(item?.count);
      return key && count !== null ? [{ ...item, key, count } as CountBucket] : [];
    })
    : [];
}

/** Reads GET /api/stats; older servers without breakdowns yield null and the UI keeps the plain totals. */
export function extractStats(value: unknown): StatsDetail | null {
  const body = asObject(value);
  if (!body || !Array.isArray(body.byType) || !Array.isArray(body.weekly)) return null;
  return {
    totalIdeas: number(body.totalIdeas) ?? 0,
    countries: number(body.countries) ?? 0,
    today: number(body.today) ?? 0,
    cities: number(body.cities) ?? 0,
    thisWeek: number(body.thisWeek) ?? 0,
    unlocated: number(body.unlocated) ?? 0,
    byType: buckets(body.byType),
    byCategory: buckets(body.byCategory),
    byCountry: buckets(body.byCountry),
    byCity: buckets(body.byCity).filter((bucket): bucket is CountBucket & { country: string } =>
      typeof (bucket as { country?: unknown }).country === 'string'),
    topTags: buckets(body.topTags),
    weekly: body.weekly.flatMap((entry) => {
      const item = asObject(entry);
      const weekStart = text(item?.weekStart);
      const count = number(item?.count);
      return weekStart && count !== null ? [{ weekStart, count }] : [];
    }),
    newestCountries: Array.isArray(body.newestCountries)
      ? body.newestCountries.flatMap((entry) => {
        const item = asObject(entry);
        return text(item?.country) ? [{ country: text(item?.country), firstSeenAt: text(item?.firstSeenAt) }] : [];
      })
      : [],
  };
}

export function statusFrom(value: unknown): string {
  const body = asObject(value);
  const submission = asObject(body?.submission ?? body?.data);
  return text(body?.status ?? body?.decision ?? submission?.status ?? submission?.decision).toLowerCase();
}

export function messageFrom(value: unknown, fallback: string): string {
  const body = asObject(value);
  const nested = asObject(body?.submission ?? body?.error ?? body?.data);
  return text(body?.message ?? body?.reason ?? nested?.message ?? nested?.reason, fallback);
}

export function idFrom(value: unknown): string | null {
  const body = asObject(value);
  const nested = asObject(body?.submission ?? body?.data);
  return text(body?.id ?? body?.submissionId ?? body?.submission_id ?? nested?.id) || null;
}

export function reportIdFrom(value: unknown): string | null {
  const body = asObject(value);
  const report = asObject(body?.report ?? body?.data);
  return text(report?.id) || null;
}

export async function readJson(response: Response): Promise<unknown> {
  const value = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(messageFrom(value, `Request failed (${response.status})`));
    Object.assign(error, { status: response.status, body: value });
    throw error;
  }
  return value;
}
