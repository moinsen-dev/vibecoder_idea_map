import { z } from 'zod';

export const CANONICAL_CONTACT_EMAIL = 'business@moinsen.dev';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_PATH: z.string().optional(),
  CLIENT_HASH_SECRET: z.string().min(16).optional(),
  IDEA_MAP_DB: z.string().optional(),
  IDEA_MAP_SECRET: z.string().min(16).optional(),
  IDEA_MAP_FIXTURES: z.enum(['0', '1']).default('0'),
  IDEA_MAP_SEED: z.enum(['0', '1']).optional(),
  TRUST_PROXY: z.enum(['0', '1']).optional(),
  IDEA_MAP_TRUST_PROXY: z.enum(['0', '1']).optional(),
  OLLAMA_URL: z.string().url().default('http://ollama:11434'),
  OLLAMA_MODEL: z.string().default('gemma4-e2b-ax41'),
  OLLAMA_EMBED_MODEL: z.string().default('embeddinggemma:300m'),
  CONTACT_EMAIL: z.string().email().default(CANONICAL_CONTACT_EMAIL),
  HOURLY_LIMIT: z.coerce.number().int().positive().default(3),
  DAILY_LIMIT: z.coerce.number().int().positive().default(10),
  UNLIMITED_SUBMITTER_DOMAINS: z.string().default(''),
  READ_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(240),
  GLOBAL_DAILY_INFERENCE_LIMIT: z.coerce.number().int().positive().default(100),
  QUEUE_LIMIT: z.coerce.number().int().positive().default(25),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(90_000),
  FETCH_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  FETCH_CONNECT_TIMEOUT_MS: z.coerce.number().int().positive().default(5_000),
  FETCH_MAX_RAW_BYTES: z.coerce.number().int().positive().default(2_000_000),
  FETCH_MAX_DECODED_BYTES: z.coerce.number().int().positive().default(5_000_000),
  FETCH_MAX_REDIRECTS: z.coerce.number().int().min(0).max(10).default(4),
  REJECTED_SUBMISSION_RETENTION_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  EVENT_RETENTION_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  REPORT_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(90),
  AUTH_MODE: z.enum(['disabled', 'cloudflare', 'fixture']).default('disabled'),
  CLOUDFLARE_ACCESS_TEAM_DOMAIN: z.string().url().optional(),
  CLOUDFLARE_ACCESS_AUD: z.string().min(16).optional(),
  PUBLIC_ORIGIN: z.string().url().optional(),
  V2_TERMS_VERSION: z.string().trim().min(1).max(120).optional(),
  V2_PRIVACY_VERSION: z.string().trim().min(1).max(120).optional(),
  V2_ADULT_VERSION: z.string().trim().min(1).max(120).optional(),
  RESEND_API_KEY: z.string().trim().optional(),
  CONTACT_MAIL_FROM: z.string().trim().max(254).optional(),
  CSRF_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(600),
});

export type AppConfig = {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  host: string;
  dbPath: string;
  secret: string;
  fixtureMode: boolean;
  seedData: boolean;
  trustProxy: boolean;
  ollamaUrl: string;
  ollamaModel: string;
  ollamaEmbedModel: string;
  contactEmail: string;
  hourlyLimit: number;
  dailyLimit: number;
  /** Verified member email domains exempt from member and network submission limits (operator's own accounts). */
  unlimitedSubmitterDomains: string[];
  /** Pseudonymous per-network limit on the open read paths for people and agents. */
  readLimitPerMinute: number;
  globalDailyInferenceLimit: number;
  queueLimit: number;
  aiTimeoutMs: number;
  fetchTimeoutMs: number;
  fetchConnectTimeoutMs: number;
  fetchMaxRawBytes: number;
  fetchMaxDecodedBytes: number;
  fetchMaxRedirects: number;
  rejectedSubmissionRetentionDays: number;
  eventRetentionDays: number;
  reportRetentionDays: number;
  authMode: 'disabled' | 'cloudflare' | 'fixture';
  accessTeamDomain: string | null;
  accessAudience: string | null;
  publicOrigin: string;
  policyVersions: { terms: string; privacy: string; adult: string };
  csrfTtlSeconds: number;
  /** Mail notice about new contact requests; null keeps the feature off. */
  contactMail: { apiKey: string; from: string } | null;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);
  const configuredSecret = parsed.CLIENT_HASH_SECRET ?? parsed.IDEA_MAP_SECRET;
  if (parsed.NODE_ENV === 'production' && !configuredSecret) {
    throw new Error('CLIENT_HASH_SECRET (at least 16 characters) is required in production');
  }
  if (parsed.NODE_ENV === 'production'
    && (!env.CONTACT_EMAIL || parsed.CONTACT_EMAIL !== CANONICAL_CONTACT_EMAIL)) {
    throw new Error(`CONTACT_EMAIL must be explicitly set to ${CANONICAL_CONTACT_EMAIL} in production`);
  }
  if (parsed.NODE_ENV === 'production' && parsed.IDEA_MAP_FIXTURES === '1') {
    throw new Error('IDEA_MAP_FIXTURES cannot be enabled in production');
  }
  if (parsed.AUTH_MODE === 'cloudflare'
    && (!parsed.CLOUDFLARE_ACCESS_TEAM_DOMAIN || !parsed.CLOUDFLARE_ACCESS_AUD)) {
    throw new Error('Cloudflare auth requires CLOUDFLARE_ACCESS_TEAM_DOMAIN and CLOUDFLARE_ACCESS_AUD');
  }
  if (parsed.NODE_ENV === 'production' && parsed.AUTH_MODE !== 'cloudflare') {
    throw new Error('Production verified publishing requires AUTH_MODE=cloudflare');
  }
  if (parsed.AUTH_MODE === 'fixture' && parsed.IDEA_MAP_FIXTURES !== '1') {
    throw new Error('Fixture authentication requires IDEA_MAP_FIXTURES=1');
  }
  if (parsed.NODE_ENV === 'production'
    && (!parsed.PUBLIC_ORIGIN || !parsed.V2_TERMS_VERSION
      || !parsed.V2_PRIVACY_VERSION || !parsed.V2_ADULT_VERSION)) {
    throw new Error('Production verified publishing requires PUBLIC_ORIGIN and all V2 policy versions');
  }
  // Compose passes unset variables as empty strings, so both empty means "off"; one alone is a mistake.
  // A shell may carry a general RESEND_API_KEY for other projects; locally that alone just leaves mail off.
  if (parsed.NODE_ENV === 'production' && Boolean(parsed.RESEND_API_KEY) !== Boolean(parsed.CONTACT_MAIL_FROM)) {
    throw new Error('Contact mail needs both RESEND_API_KEY and CONTACT_MAIL_FROM, or neither');
  }
  if (parsed.CONTACT_MAIL_FROM && !/^(?:[^<>\r\n]{1,80}<[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>|[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)$/.test(parsed.CONTACT_MAIL_FROM)) {
    throw new Error('CONTACT_MAIL_FROM must be an address or "Name <address>"');
  }
  const ollama = new URL(parsed.OLLAMA_URL);
  const localAiHosts = new Set(['ollama', 'localhost', '127.0.0.1', '::1', 'host.docker.internal']);
  if (ollama.protocol !== 'http:' || !localAiHosts.has(ollama.hostname)) {
    throw new Error('OLLAMA_URL must point to the local Ollama service over HTTP');
  }
  const secret = configuredSecret ?? 'local-development-secret-change-me';
  const publicOriginUrl = new URL(parsed.PUBLIC_ORIGIN ?? 'http://127.0.0.1:45173');
  if (!['http:', 'https:'].includes(publicOriginUrl.protocol)
    || publicOriginUrl.username || publicOriginUrl.password
    || publicOriginUrl.pathname !== '/' || publicOriginUrl.search || publicOriginUrl.hash) {
    throw new Error('PUBLIC_ORIGIN must be an HTTP(S) origin without path, query, or credentials');
  }
  if (parsed.NODE_ENV === 'production' && publicOriginUrl.protocol !== 'https:') {
    throw new Error('Production PUBLIC_ORIGIN must use HTTPS');
  }
  return {
    nodeEnv: parsed.NODE_ENV,
    port: parsed.PORT,
    host: parsed.HOST,
    dbPath: parsed.DATABASE_PATH ?? parsed.IDEA_MAP_DB ?? './data/idea-map.sqlite',
    secret,
    fixtureMode: parsed.IDEA_MAP_FIXTURES === '1',
    seedData: parsed.IDEA_MAP_SEED
      ? parsed.IDEA_MAP_SEED === '1'
      : parsed.NODE_ENV !== 'test',
    trustProxy: (parsed.TRUST_PROXY ?? parsed.IDEA_MAP_TRUST_PROXY ?? '0') === '1',
    ollamaUrl: parsed.OLLAMA_URL.replace(/\/$/, ''),
    ollamaModel: parsed.OLLAMA_MODEL,
    ollamaEmbedModel: parsed.OLLAMA_EMBED_MODEL,
    contactEmail: parsed.CONTACT_EMAIL,
    hourlyLimit: parsed.HOURLY_LIMIT,
    dailyLimit: parsed.DAILY_LIMIT,
    unlimitedSubmitterDomains: parsed.UNLIMITED_SUBMITTER_DOMAINS.split(',')
      .map((domain) => domain.trim().toLowerCase().replace(/^@/, ''))
      .filter(Boolean),
    readLimitPerMinute: parsed.READ_LIMIT_PER_MINUTE,
    globalDailyInferenceLimit: parsed.GLOBAL_DAILY_INFERENCE_LIMIT,
    queueLimit: parsed.QUEUE_LIMIT,
    aiTimeoutMs: parsed.AI_TIMEOUT_MS,
    fetchTimeoutMs: parsed.FETCH_TIMEOUT_MS,
    fetchConnectTimeoutMs: parsed.FETCH_CONNECT_TIMEOUT_MS,
    fetchMaxRawBytes: parsed.FETCH_MAX_RAW_BYTES,
    fetchMaxDecodedBytes: parsed.FETCH_MAX_DECODED_BYTES,
    fetchMaxRedirects: parsed.FETCH_MAX_REDIRECTS,
    rejectedSubmissionRetentionDays: parsed.REJECTED_SUBMISSION_RETENTION_DAYS,
    eventRetentionDays: parsed.EVENT_RETENTION_DAYS,
    reportRetentionDays: parsed.REPORT_RETENTION_DAYS,
    authMode: parsed.AUTH_MODE,
    accessTeamDomain: parsed.CLOUDFLARE_ACCESS_TEAM_DOMAIN
      ? new URL(parsed.CLOUDFLARE_ACCESS_TEAM_DOMAIN).origin
      : null,
    accessAudience: parsed.CLOUDFLARE_ACCESS_AUD ?? null,
    publicOrigin: publicOriginUrl.origin,
    policyVersions: {
      terms: parsed.V2_TERMS_VERSION ?? 'terms-v2.1-local',
      privacy: parsed.V2_PRIVACY_VERSION ?? 'privacy-v2.1-local',
      adult: parsed.V2_ADULT_VERSION ?? 'adult-v2.1-local',
    },
    csrfTtlSeconds: parsed.CSRF_TTL_SECONDS,
    contactMail: parsed.RESEND_API_KEY && parsed.CONTACT_MAIL_FROM
      ? { apiKey: parsed.RESEND_API_KEY, from: parsed.CONTACT_MAIL_FROM }
      : null,
  };
}
