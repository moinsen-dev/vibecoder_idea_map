import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { AiIdea, AiOutput } from './ai-schema.js';
import type { AccessIdentity } from './auth.js';
import { runMigrations } from './migrations.js';

export type SubmissionStatus =
  | 'queued'
  | 'processing'
  | 'published'
  | 'rejected'
  | 'insufficient_content'
  | 'unreadable'
  | 'ai_unavailable'
  | 'failed';

export type PublicIdea = {
  id: string;
  title: string;
  summary: string;
  category: string;
  type: AiIdea['type'];
  tags: string[];
  country: string | null;
  locationConfidence: number;
  confidence: number;
  interpretation: 'ai_generated';
  sourceUrl: string;
  sourceDomain: string;
  publishedAt: string;
};

export type PublicStats = { totalIdeas: number; countries: number; today: number };

type IdeaRow = {
  id: string;
  title: string;
  summary: string;
  category: string;
  type: AiIdea['type'];
  tags_json: string;
  country: string | null;
  location_confidence: number;
  confidence: number;
  source_url: string;
  source_domain: string;
  published_at: number;
};

type SubmissionRow = {
  id: string;
  canonical_url: string;
  source_domain: string;
  client_key: string;
  status: SubmissionStatus;
  decision: AiOutput['decision'] | null;
  reason_code: string | null;
  error_code: string | null;
  created_at: number;
  updated_at: number;
};

export type ClientLimitRow = {
  client_key: string;
  hour_started_at: number;
  hour_count: number;
  day_started_at: number;
  day_count: number;
  abuse_score: number;
  block_level: number;
  blocked_until: number | null;
  expires_at: number;
};

export type PublicationEvent = {
  id: number;
  type: 'ideas.published';
  data: { ideas: PublicIdea[]; stats: PublicStats };
  createdAt: string;
};

export type PublicActor = {
  id: string;
  displayName: string | null;
  email: string | null;
};

export type IdeaClaim = {
  id: string;
  ideaId: string;
  actorId: string;
  role: 'creator';
  status: 'pending' | 'verified' | 'rejected' | 'revoked';
  createdAt: string;
};

export type ConnectionIntent = {
  id: string;
  ideaId: string;
  actorId: string;
  intent: 'test';
  consentStatus: 'granted' | 'revoked';
  createdAt: string;
};

export type IdeaReportKind = 'personal_data' | 'incorrect' | 'rights' | 'illegal' | 'other';

export type IdeaReport = {
  id: string;
  ideaId: string;
  kind: IdeaReportKind;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt: string;
};

export type PendingIdeaReport = IdeaReport & {
  ideaTitle: string;
  sourceUrl: string;
  details: string | null;
  email: string | null;
};

export type RetentionResult = {
  deletedSubmissions: number;
  anonymizedPublishedSubmissions: number;
  deletedEvents: number;
  deletedInferenceDays: number;
  deletedReports: number;
  deletedClientLimits: number;
};

function toIdea(row: IdeaRow): PublicIdea {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    category: row.category,
    type: row.type,
    tags: JSON.parse(row.tags_json) as string[],
    country: row.country,
    locationConfidence: row.location_confidence,
    confidence: row.confidence,
    interpretation: 'ai_generated',
    sourceUrl: row.source_url,
    sourceDomain: row.source_domain,
    publishedAt: new Date(row.published_at).toISOString(),
  };
}

export class IdeaDatabase {
  readonly raw: Database.Database;
  private readonly includeDemoData: boolean;

  constructor(path: string, seedData = false) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.raw = new Database(path);
    this.includeDemoData = seedData;
    this.raw.pragma('journal_mode = WAL');
    this.raw.pragma('foreign_keys = ON');
    runMigrations(this.raw);
    if (seedData) this.seed();
  }

  private seed(): void {
    const exists = this.raw.prepare("SELECT 1 FROM submissions WHERE client_key = '__seed__' LIMIT 1").get();
    if (exists) return;
    const seeds: Array<AiIdea & { url: string }> = [
      {
        title: 'Neighborhood tool library',
        summary: 'A lightweight lending board that helps neighbors share rarely used tools.',
        category: 'Community', type: 'app', tags: ['sharing', 'local'], country: 'DE',
        location_confidence: 0.92, confidence: 0.94, url: 'https://example.org/ideas/tool-library',
      },
      {
        title: 'Quiet route finder',
        summary: 'A route planner that favors calm streets and lower sensory load.',
        category: 'Mobility', type: 'tool', tags: ['maps', 'accessibility'], country: 'NL',
        location_confidence: 0.88, confidence: 0.91, url: 'https://example.org/ideas/quiet-routes',
      },
      {
        title: 'Community fridge tracker',
        summary: 'A tiny inventory app for keeping public food-sharing fridges useful.',
        category: 'Climate', type: 'app', tags: ['food', 'sharing'], country: 'BR',
        location_confidence: 0.9, confidence: 0.93, url: 'https://example.org/ideas/fridge-tracker',
      },
      {
        title: 'Plain-language letter helper',
        summary: 'A private assistant that rewrites official letters into clear everyday language.',
        category: 'Accessibility', type: 'tool', tags: ['language', 'civic'], country: 'GB',
        location_confidence: 0.85, confidence: 0.9, url: 'https://example.org/ideas/letter-helper',
      },
      {
        title: 'Rainwater garden journal',
        summary: 'A simple garden log that estimates collected rainwater and plant needs.',
        category: 'Climate', type: 'experiment', tags: ['garden', 'water'], country: 'US',
        location_confidence: 0.84, confidence: 0.89, url: 'https://example.org/ideas/rain-journal',
      },
      {
        title: 'Shared school-run planner',
        summary: 'A privacy-minded coordination board for rotating school-run duties.',
        category: 'Family', type: 'app', tags: ['family', 'coordination'], country: 'SE',
        location_confidence: 0.91, confidence: 0.92, url: 'https://example.org/ideas/school-run',
      },
    ];
    const insertSubmission = this.raw.prepare(`
      INSERT INTO submissions
        (id, canonical_url, source_domain, client_key, status, decision, reason_code, created_at, updated_at)
      VALUES (?, ?, ?, '__seed__', 'published', 'publish', 'concrete_idea', ?, ?)
    `);
    const insertIdea = this.raw.prepare(`
      INSERT INTO ideas
        (id, submission_id, title, summary, category, type, tags_json, country,
         location_confidence, confidence, source_url, source_domain, published_at, record_kind)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo')
    `);
    const insertRevision = this.raw.prepare(`
      INSERT INTO idea_revisions
        (idea_id, revision, title, summary, category, type, tags_json, country,
         location_confidence, confidence, model_name, prompt_version,
         extractor_version, source_fingerprint, created_at)
      VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 'seed', 'seed-v1', 'seed-v1', NULL, ?)
    `);
    const seedTransaction = this.raw.transaction(() => {
      seeds.forEach((seed, index) => {
        const submissionId = `seed-submission-${index + 1}`;
        const publishedAt = Date.now() - index * 18 * 60 * 1000;
        insertSubmission.run(submissionId, seed.url, new URL(seed.url).hostname, publishedAt, publishedAt);
        insertIdea.run(
          `seed-idea-${index + 1}`, submissionId, seed.title, seed.summary, seed.category,
          seed.type, JSON.stringify(seed.tags), seed.country, seed.location_confidence,
          seed.confidence, seed.url, new URL(seed.url).hostname, publishedAt,
        );
        insertRevision.run(
          `seed-idea-${index + 1}`, seed.title, seed.summary, seed.category, seed.type,
          JSON.stringify(seed.tags), seed.country, seed.location_confidence, seed.confidence, publishedAt,
        );
      });
    });
    seedTransaction();
  }

  ping(): boolean {
    return (this.raw.prepare('SELECT 1 AS ok').get() as { ok: number }).ok === 1;
  }

  close(): void {
    this.raw.close();
  }

  countActiveQueue(): number {
    const row = this.raw.prepare("SELECT COUNT(*) AS count FROM submissions WHERE status IN ('queued','processing')").get() as { count: number };
    return row.count;
  }

  findSubmissionByUrl(canonicalUrl: string): SubmissionRow | undefined {
    return this.raw.prepare('SELECT * FROM submissions WHERE canonical_url = ?').get(canonicalUrl) as SubmissionRow | undefined;
  }

  createSubmission(canonicalUrl: string, sourceDomain: string, clientKey: string, now = Date.now()): SubmissionRow {
    const id = randomUUID();
    this.raw.prepare(`
      INSERT INTO submissions
        (id, canonical_url, source_domain, client_key, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'queued', ?, ?)
    `).run(id, canonicalUrl, sourceDomain, clientKey, now, now);
    return this.getSubmissionRow(id)!;
  }

  getSubmissionRow(id: string): SubmissionRow | undefined {
    return this.raw.prepare(`
      SELECT id, canonical_url, source_domain, client_key, status, decision, reason_code, error_code,
             created_at, updated_at
      FROM submissions WHERE id = ?
    `).get(id) as SubmissionRow | undefined;
  }

  nextQueuedSubmission(): SubmissionRow | undefined {
    return this.raw.prepare("SELECT * FROM submissions WHERE status = 'queued' ORDER BY created_at LIMIT 1").get() as SubmissionRow | undefined;
  }

  recoverInterruptedSubmissions(now = Date.now()): number {
    return this.raw.prepare("UPDATE submissions SET status = 'queued', updated_at = ? WHERE status = 'processing'").run(now).changes;
  }

  setSubmissionStatus(
    id: string,
    status: SubmissionStatus,
    options: { decision?: AiOutput['decision']; reasonCode?: string; errorCode?: string } = {},
    now = Date.now(),
  ): void {
    this.raw.prepare(`
      UPDATE submissions SET status = ?, decision = COALESCE(?, decision),
        reason_code = COALESCE(?, reason_code), error_code = COALESCE(?, error_code), updated_at = ?
      WHERE id = ?
    `).run(status, options.decision ?? null, options.reasonCode ?? null, options.errorCode ?? null, now, id);
  }

  listIdeas(limit = 50, before?: number): PublicIdea[] {
    const safeLimit = Math.max(1, Math.min(limit, 100));
    const visibility = this.includeDemoData
      ? "visibility_status = 'published'"
      : "record_kind = 'live' AND visibility_status = 'published'";
    const rows = (before
      ? this.raw.prepare(`SELECT * FROM ideas WHERE ${visibility} AND published_at < ? ORDER BY published_at DESC LIMIT ?`).all(before, safeLimit)
      : this.raw.prepare(`SELECT * FROM ideas WHERE ${visibility} ORDER BY published_at DESC LIMIT ?`).all(safeLimit)) as IdeaRow[];
    return rows.map(toIdea);
  }

  ideasForSubmission(submissionId: string): PublicIdea[] {
    return (this.raw.prepare('SELECT * FROM ideas WHERE submission_id = ? ORDER BY rowid').all(submissionId) as IdeaRow[]).map(toIdea);
  }

  stats(now = Date.now()): PublicStats {
    const start = new Date(now);
    start.setUTCHours(0, 0, 0, 0);
    const demoFilter = this.includeDemoData ? '' : "WHERE record_kind = 'live' AND visibility_status = 'published'";
    const row = this.raw.prepare(`
      SELECT COUNT(*) AS totalIdeas,
        COUNT(DISTINCT CASE WHEN country IS NOT NULL THEN country END) AS countries,
        SUM(CASE WHEN published_at >= ? THEN 1 ELSE 0 END) AS today
      FROM ideas
      ${demoFilter}
    `).get(start.getTime()) as { totalIdeas: number; countries: number; today: number | null };
    return { totalIdeas: row.totalIdeas, countries: row.countries, today: row.today ?? 0 };
  }

  publish(
    submissionId: string,
    output: AiOutput,
    now = Date.now(),
    provenance: { modelName?: string; promptVersion?: string; extractorVersion?: string; sourceFingerprint?: string } = {},
  ): PublicationEvent {
    const submission = this.getSubmissionRow(submissionId);
    if (!submission) throw new Error('Submission not found');
    const insertIdea = this.raw.prepare(`
      INSERT INTO ideas
        (id, submission_id, title, summary, category, type, tags_json, country,
         location_confidence, confidence, source_url, source_domain, published_at,
         model_name, prompt_version, extractor_version, source_fingerprint)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertRevision = this.raw.prepare(`
      INSERT INTO idea_revisions
        (idea_id, revision, title, summary, category, type, tags_json, country,
         location_confidence, confidence, model_name, prompt_version,
         extractor_version, source_fingerprint, created_at)
      VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    let event!: PublicationEvent;
    const transaction = this.raw.transaction(() => {
      const ids: string[] = [];
      for (const idea of output.ideas) {
        const id = randomUUID();
        ids.push(id);
        insertIdea.run(
          id, submissionId, idea.title, idea.summary, idea.category, idea.type,
          JSON.stringify(idea.tags), idea.country, idea.location_confidence, idea.confidence,
          submission.canonical_url, submission.source_domain, now,
          provenance.modelName ?? null, provenance.promptVersion ?? null,
          provenance.extractorVersion ?? null, provenance.sourceFingerprint ?? null,
        );
        insertRevision.run(
          id, idea.title, idea.summary, idea.category, idea.type, JSON.stringify(idea.tags),
          idea.country, idea.location_confidence, idea.confidence,
          provenance.modelName ?? null, provenance.promptVersion ?? null,
          provenance.extractorVersion ?? null, provenance.sourceFingerprint ?? null, now,
        );
      }
      this.setSubmissionStatus(submissionId, 'published', {
        decision: 'publish', reasonCode: output.reason_code,
      }, now);
      const ideas = this.ideasForSubmission(submissionId);
      const data = { ideas, stats: this.stats(now) };
      const result = this.raw.prepare(
        "INSERT INTO events (type, payload_json, created_at) VALUES ('ideas.published', ?, ?)",
      ).run(JSON.stringify(data), now);
      event = { id: Number(result.lastInsertRowid), type: 'ideas.published', data, createdAt: new Date(now).toISOString() };
    });
    transaction();
    return event;
  }

  eventsAfter(id: number, limit = 100): PublicationEvent[] {
    const rows = this.raw.prepare(
      'SELECT id, type, payload_json, created_at FROM events WHERE id > ? ORDER BY id LIMIT ?',
    ).all(Math.max(0, id), Math.min(500, Math.max(1, limit))) as Array<{
      id: number; type: 'ideas.published'; payload_json: string; created_at: number;
    }>;
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      data: JSON.parse(row.payload_json) as PublicationEvent['data'],
      createdAt: new Date(row.created_at).toISOString(),
    }));
  }

  getClientLimit(clientKey: string): ClientLimitRow | undefined {
    return this.raw.prepare('SELECT * FROM client_limits WHERE client_key = ?').get(clientKey) as ClientLimitRow | undefined;
  }

  putClientLimit(row: ClientLimitRow): void {
    this.raw.prepare(`
      INSERT INTO client_limits
        (client_key, hour_started_at, hour_count, day_started_at, day_count,
         abuse_score, block_level, blocked_until, expires_at)
      VALUES (@client_key, @hour_started_at, @hour_count, @day_started_at, @day_count,
              @abuse_score, @block_level, @blocked_until, @expires_at)
      ON CONFLICT(client_key) DO UPDATE SET
        hour_started_at=excluded.hour_started_at, hour_count=excluded.hour_count,
        day_started_at=excluded.day_started_at, day_count=excluded.day_count,
        abuse_score=excluded.abuse_score, block_level=excluded.block_level,
        blocked_until=excluded.blocked_until, expires_at=excluded.expires_at
    `).run(row);
  }

  consumeInference(now = Date.now(), limit = 100): boolean {
    const day = new Date(now).toISOString().slice(0, 10);
    const transaction = this.raw.transaction(() => {
      const current = this.raw.prepare('SELECT count FROM inference_days WHERE day = ?').get(day) as { count: number } | undefined;
      if ((current?.count ?? 0) >= limit) return false;
      this.raw.prepare(`
        INSERT INTO inference_days (day, count) VALUES (?, 1)
        ON CONFLICT(day) DO UPDATE SET count = count + 1
      `).run(day);
      return true;
    });
    return transaction();
  }

  pruneClientLimits(now = Date.now()): number {
    return this.raw.prepare('DELETE FROM client_limits WHERE expires_at < ? AND (blocked_until IS NULL OR blocked_until < ?)').run(now, now).changes;
  }

  applyRetention(
    policy: {
      rejectedSubmissionDays: number;
      eventDays: number;
      reportDays: number;
    },
    now = Date.now(),
  ): RetentionResult {
    const day = 24 * 60 * 60 * 1000;
    const rejectedCutoff = now - policy.rejectedSubmissionDays * day;
    const eventCutoff = now - policy.eventDays * day;
    const reportCutoff = now - policy.reportDays * day;
    const clientCutoff = now - 32 * day;
    const inferenceCutoff = new Date(clientCutoff).toISOString().slice(0, 10);

    return this.raw.transaction(() => {
      const deletedSubmissions = this.raw.prepare(`
        DELETE FROM submissions
        WHERE updated_at < ?
          AND status IN ('rejected', 'insufficient_content', 'unreadable', 'ai_unavailable', 'failed')
      `).run(rejectedCutoff).changes;
      const anonymizedPublishedSubmissions = this.raw.prepare(`
        UPDATE submissions
        SET client_key = 'expired:' || id
        WHERE status = 'published' AND updated_at < ? AND client_key NOT LIKE 'expired:%'
      `).run(clientCutoff).changes;
      const deletedEvents = this.raw.prepare('DELETE FROM events WHERE created_at < ?').run(eventCutoff).changes;
      const deletedInferenceDays = this.raw.prepare('DELETE FROM inference_days WHERE day < ?').run(inferenceCutoff).changes;
      const deletedReports = this.raw.prepare(`
        DELETE FROM idea_reports
        WHERE status IN ('resolved', 'dismissed') AND COALESCE(resolved_at, updated_at) < ?
      `).run(reportCutoff).changes;
      const deletedClientLimits = this.pruneClientLimits(now);
      return {
        deletedSubmissions,
        anonymizedPublishedSubmissions,
        deletedEvents,
        deletedInferenceDays,
        deletedReports,
        deletedClientLimits,
      };
    })();
  }

  upsertActor(identity: AccessIdentity, now = Date.now()): PublicActor {
    return this.raw.transaction(() => {
      const existing = this.raw.prepare(`
        SELECT a.id, a.display_name, i.verified_email
        FROM auth_identities i JOIN actors a ON a.id = i.actor_id
        WHERE i.provider = ? AND i.issuer = ? AND i.subject = ?
      `).get(identity.provider, identity.issuer, identity.subject) as {
        id: string; display_name: string | null; verified_email: string | null;
      } | undefined;
      if (existing) {
        this.raw.prepare(`
          UPDATE auth_identities SET verified_email = ?, last_seen_at = ?
          WHERE provider = ? AND issuer = ? AND subject = ?
        `).run(identity.email, now, identity.provider, identity.issuer, identity.subject);
        this.raw.prepare('UPDATE actors SET updated_at = ? WHERE id = ?').run(now, existing.id);
        return { id: existing.id, displayName: existing.display_name, email: identity.email };
      }
      const actorId = randomUUID();
      this.raw.prepare(`
        INSERT INTO actors (id, display_name, actor_type, created_at, updated_at)
        VALUES (?, NULL, 'person', ?, ?)
      `).run(actorId, now, now);
      this.raw.prepare(`
        INSERT INTO auth_identities
          (id, actor_id, provider, issuer, subject, verified_email, created_at, last_seen_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(randomUUID(), actorId, identity.provider, identity.issuer, identity.subject, identity.email, now, now);
      return { id: actorId, displayName: null, email: identity.email };
    })();
  }

  createIdeaClaim(ideaId: string, actorId: string, now = Date.now()): IdeaClaim | null {
    const visible = this.raw.prepare(`
      SELECT id FROM ideas WHERE id = ? AND record_kind = 'live' AND visibility_status = 'published'
    `).get(ideaId);
    if (!visible) return null;
    const id = randomUUID();
    this.raw.prepare(`
      INSERT INTO idea_claims (id, idea_id, actor_id, role, status, created_at, updated_at)
      VALUES (?, ?, ?, 'creator', 'pending', ?, ?)
      ON CONFLICT(idea_id, actor_id, role) DO UPDATE SET
        status = CASE WHEN status = 'revoked' THEN 'pending' ELSE status END,
        updated_at = excluded.updated_at
    `).run(id, ideaId, actorId, now, now);
    const row = this.raw.prepare(`
      SELECT id, idea_id, actor_id, role, status, created_at FROM idea_claims
      WHERE idea_id = ? AND actor_id = ? AND role = 'creator'
    `).get(ideaId, actorId) as {
      id: string; idea_id: string; actor_id: string; role: 'creator';
      status: IdeaClaim['status']; created_at: number;
    };
    return { id: row.id, ideaId: row.idea_id, actorId: row.actor_id, role: row.role, status: row.status, createdAt: new Date(row.created_at).toISOString() };
  }

  createConnectionIntent(ideaId: string, actorId: string, now = Date.now()): ConnectionIntent | null {
    const visible = this.raw.prepare(`
      SELECT id FROM ideas WHERE id = ? AND record_kind = 'live' AND visibility_status = 'published'
    `).get(ideaId);
    if (!visible) return null;
    const id = randomUUID();
    this.raw.prepare(`
      INSERT INTO connection_intents
        (id, idea_id, actor_id, intent, consent_status, created_at, updated_at)
      VALUES (?, ?, ?, 'test', 'granted', ?, ?)
      ON CONFLICT(idea_id, actor_id, intent) DO UPDATE SET
        consent_status = 'granted', updated_at = excluded.updated_at
    `).run(id, ideaId, actorId, now, now);
    const row = this.raw.prepare(`
      SELECT id, idea_id, actor_id, intent, consent_status, created_at FROM connection_intents
      WHERE idea_id = ? AND actor_id = ? AND intent = 'test'
    `).get(ideaId, actorId) as {
      id: string; idea_id: string; actor_id: string; intent: 'test';
      consent_status: ConnectionIntent['consentStatus']; created_at: number;
    };
    return {
      id: row.id, ideaId: row.idea_id, actorId: row.actor_id, intent: row.intent,
      consentStatus: row.consent_status, createdAt: new Date(row.created_at).toISOString(),
    };
  }

  countRecentReports(clientKey: string, since: number): number {
    return (this.raw.prepare(`
      SELECT COUNT(*) AS count FROM idea_reports
      WHERE reporter_client_key = ? AND created_at >= ?
    `).get(clientKey, since) as { count: number }).count;
  }

  hasRecentReport(ideaId: string, clientKey: string, since: number): boolean {
    return Boolean(this.raw.prepare(`
      SELECT 1 FROM idea_reports
      WHERE idea_id = ? AND reporter_client_key = ? AND created_at >= ?
      LIMIT 1
    `).get(ideaId, clientKey, since));
  }

  createIdeaReport(
    ideaId: string,
    clientKey: string,
    input: { kind: IdeaReportKind; details?: string; email?: string },
    now = Date.now(),
  ): IdeaReport | null {
    const visible = this.raw.prepare(`
      SELECT id FROM ideas WHERE id = ? AND record_kind = 'live' AND visibility_status = 'published'
    `).get(ideaId);
    if (!visible) return null;
    const id = randomUUID();
    this.raw.prepare(`
      INSERT INTO idea_reports
        (id, idea_id, reporter_client_key, kind, details, reporter_email, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `).run(id, ideaId, clientKey, input.kind, input.details ?? null, input.email ?? null, now, now);
    return { id, ideaId, kind: input.kind, status: 'pending', createdAt: new Date(now).toISOString() };
  }

  listPendingIdeaReports(): PendingIdeaReport[] {
    const rows = this.raw.prepare(`
      SELECT r.id, r.idea_id, r.kind, r.status, r.details, r.reporter_email,
             r.created_at, i.title, i.source_url
      FROM idea_reports r JOIN ideas i ON i.id = r.idea_id
      WHERE r.status = 'pending'
      ORDER BY r.created_at
    `).all() as Array<{
      id: string; idea_id: string; kind: IdeaReportKind; status: 'pending';
      details: string | null; reporter_email: string | null; created_at: number;
      title: string; source_url: string;
    }>;
    return rows.map((row) => ({
      id: row.id,
      ideaId: row.idea_id,
      kind: row.kind,
      status: row.status,
      createdAt: new Date(row.created_at).toISOString(),
      ideaTitle: row.title,
      sourceUrl: row.source_url,
      details: row.details,
      email: row.reporter_email,
    }));
  }

  resolveIdeaReport(id: string, status: 'resolved' | 'dismissed', now = Date.now()): boolean {
    return this.raw.prepare(`
      UPDATE idea_reports SET status = ?, updated_at = ?, resolved_at = ?
      WHERE id = ? AND status = 'pending'
    `).run(status, now, now, id).changes === 1;
  }

  archiveIdea(id: string, now = Date.now()): boolean {
    return this.raw.prepare(`
      UPDATE ideas SET visibility_status = 'archived', archived_at = ?
      WHERE id = ? AND record_kind = 'live' AND visibility_status = 'published'
    `).run(now, id).changes === 1;
  }

  actorsByEmail(email: string): PublicActor[] {
    return (this.raw.prepare(`
      SELECT a.id, a.display_name, i.verified_email
      FROM auth_identities i JOIN actors a ON a.id = i.actor_id
      WHERE lower(i.verified_email) = lower(?)
    `).all(email) as Array<{ id: string; display_name: string | null; verified_email: string | null }>).map((row) => ({
      id: row.id, displayName: row.display_name, email: row.verified_email,
    }));
  }

  deleteActor(actorId: string): boolean {
    return this.raw.prepare('DELETE FROM actors WHERE id = ?').run(actorId).changes === 1;
  }
}
