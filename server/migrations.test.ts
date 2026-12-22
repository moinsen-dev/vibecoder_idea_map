import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { IdeaDatabase } from './database.js';
import { runMigrations } from './migrations.js';

function insertPublishedFixture(database: Database.Database, now: number) {
  database.prepare(`
    INSERT INTO submissions
      (id, canonical_url, source_domain, client_key, status, decision, reason_code, created_at, updated_at)
    VALUES ('submission-1', 'https://example.org/project', 'example.org', 'client-key',
      'published', 'publish', 'concrete_idea', ?, ?)
  `).run(now, now);
  database.prepare(`
    INSERT INTO ideas
      (id, submission_id, title, summary, category, type, tags_json, country,
       location_confidence, confidence, source_url, source_domain, published_at)
    VALUES ('idea-1', 'submission-1', 'Existing project', 'Survives every migration.',
      'Tools', 'tool', '[]', 'DE', 0.9, 0.95,
      'https://example.org/project', 'example.org', ?)
  `).run(now);
  database.prepare(`
    INSERT INTO idea_revisions
      (idea_id, revision, title, summary, category, type, tags_json, country,
       location_confidence, confidence, created_at)
    VALUES ('idea-1', 1, 'Existing project', 'Survives every migration.',
      'Tools', 'tool', '[]', 'DE', 0.9, 0.95, ?)
  `).run(now);
}

describe('versioned database migrations', () => {
  it('records checksummed migrations, versions the schema, and separates demo data', () => {
    const database = new IdeaDatabase(':memory:', true);
    expect(database.raw.pragma('user_version', { simple: true })).toBe(12);
    expect(database.raw.prepare('SELECT version, name FROM schema_migrations ORDER BY version').all())
      .toEqual([
        { version: 1, name: 'baseline' },
        { version: 2, name: 'durable-identity-and-revisions' },
        { version: 3, name: 'privacy-reports-and-retention' },
        { version: 4, name: 'verified-members-and-submission-attribution' },
        { version: 5, name: 'verifiable-project-and-organization-control' },
        { version: 6, name: 'trust-appeals-holds-and-retention' },
        { version: 7, name: 'durable-submission-accountability' },
        { version: 8, name: 'operator-curated-display-coordinates' },
        { version: 9, name: 'submitter-managed-ideas' },
        { version: 10, name: 'matching-connections-agent-access' },
        { version: 11, name: 'anonymous-suggestions' },
        { version: 12, name: 'maker-declaration-and-contact-notices' },
      ]);
    expect(database.raw.prepare("SELECT COUNT(*) count FROM ideas WHERE record_kind = 'demo'").get())
      .toEqual({ count: 6 });
    expect(database.raw.prepare('SELECT COUNT(*) count FROM idea_revisions').get())
      .toEqual({ count: 6 });
    const visibleFixture = database.listIdeas(1)[0];
    expect(database.createIdeaReport(visibleFixture.id, 'fixture-reporter', { kind: 'incorrect' }))
      .toMatchObject({ ideaId: visibleFixture.id, status: 'pending' });
    database.close();
  });

  it('upgrades schema 2 through 10 without inventing verification or changing stable records', () => {
    const now = Date.UTC(2026, 7, 8, 8);
    const database = new Database(':memory:');
    database.pragma('foreign_keys = ON');
    runMigrations(database, now, 2);
    insertPublishedFixture(database, now);
    database.prepare(`
      INSERT INTO actors (id, display_name, actor_type, created_at, updated_at)
      VALUES ('actor-1', 'Legacy claimant', 'person', ?, ?)
    `).run(now, now);
    database.prepare(`
      INSERT INTO auth_identities
        (id, actor_id, provider, issuer, subject, verified_email, created_at, last_seen_at)
      VALUES ('identity-1', 'actor-1', 'cloudflare-access', 'https://access.example',
        'subject-1', 'legacy@example.org', ?, ?)
    `).run(now, now);
    database.prepare(`
      INSERT INTO idea_claims
        (id, idea_id, actor_id, role, status, evidence_json, created_at, updated_at, verified_at)
      VALUES ('claim-1', 'idea-1', 'actor-1', 'creator', 'verified', '{}', ?, ?, ?)
    `).run(now, now, now);

    runMigrations(database, now + 1);

    expect(database.pragma('user_version', { simple: true })).toBe(12);
    expect(database.prepare('SELECT id, current_revision FROM ideas').get())
      .toEqual({ id: 'idea-1', current_revision: 1 });
    expect(database.prepare('SELECT idea_id, revision FROM idea_revisions').get())
      .toEqual({ idea_id: 'idea-1', revision: 1 });
    expect(database.prepare(`
      SELECT id, status, method, decision_code FROM project_claims_v2 WHERE id = 'claim-1'
    `).get()).toEqual({
      id: 'claim-1',
      status: 'needs_reverification',
      method: 'legacy_import',
      decision_code: 'legacy_verified',
    });
    expect(database.prepare(`SELECT status FROM member_accounts WHERE actor_id = 'actor-1'`).get())
      .toEqual({ status: 'pending' });
    expect(database.pragma('integrity_check')).toEqual([{ integrity_check: 'ok' }]);
    database.close();
  });

  it('upgrades schema 3 reports through 9 without losing report or project history', () => {
    const now = Date.UTC(2026, 7, 8, 9);
    const database = new Database(':memory:');
    database.pragma('foreign_keys = ON');
    runMigrations(database, now, 3);
    insertPublishedFixture(database, now);
    database.prepare(`
      INSERT INTO idea_reports
        (id, idea_id, reporter_client_key, kind, details, reporter_email, status,
         created_at, updated_at)
      VALUES ('report-1', 'idea-1', 'report-key', 'rights', 'Review this.',
        'reporter@example.org', 'pending', ?, ?)
    `).run(now, now);

    runMigrations(database, now + 1);

    expect(database.prepare('SELECT id, idea_id, status FROM idea_reports').get())
      .toEqual({ id: 'report-1', idea_id: 'idea-1', status: 'pending' });
    expect(database.prepare('SELECT COUNT(*) AS count FROM idea_revisions').get())
      .toEqual({ count: 1 });
    expect(database.pragma('integrity_check')).toEqual([{ integrity_check: 'ok' }]);
    database.close();
  });

  it('leaves older submissions undeclared and older contact requests without a mail notice', () => {
    const now = Date.UTC(2026, 11, 22);
    const database = new Database(':memory:');
    database.pragma('foreign_keys = ON');
    runMigrations(database, now, 11);
    insertPublishedFixture(database, now);
    database.prepare(`
      INSERT INTO connection_requests
        (id, recipient_idea_id, intent, status, created_at, expires_at, updated_at)
      VALUES ('request-1', 'idea-1', 'general', 'pending', ?, ?, ?)
    `).run(now, now + 1000, now);

    runMigrations(database, now + 1);

    expect(database.prepare('SELECT source_relation FROM submissions').get()).toEqual({ source_relation: null });
    expect(database.prepare('SELECT notice_state FROM connection_requests').get()).toEqual({ notice_state: 'none' });
    expect(database.prepare('SELECT COUNT(*) AS count FROM idea_revisions').get()).toEqual({ count: 1 });
    expect(() => database.prepare("UPDATE submissions SET source_relation = 'maybe'").run()).toThrow();
    expect(database.pragma('integrity_check')).toEqual([{ integrity_check: 'ok' }]);
    database.close();
  });

  it('backfills a non-identifying trust marker for attributed schema-6 submissions', () => {
    const now = Date.UTC(2026, 7, 8, 10);
    const database = new Database(':memory:');
    database.pragma('foreign_keys = ON');
    runMigrations(database, now, 6);
    insertPublishedFixture(database, now);
    database.prepare(`
      INSERT INTO actors (id, display_name, actor_type, created_at, updated_at)
      VALUES ('actor-1', NULL, 'person', ?, ?)
    `).run(now, now);
    database.prepare(`
      INSERT INTO submission_actors (submission_id, actor_id, relationship, created_at)
      VALUES ('submission-1', 'actor-1', 'submitter', ?)
    `).run(now);

    runMigrations(database, now + 1);

    expect(database.pragma('user_version', { simple: true })).toBe(12);
    expect(database.prepare('SELECT submission_id, trust_gate FROM submission_accountability').get())
      .toEqual({ submission_id: 'submission-1', trust_gate: 'verified_member' });
    expect(database.pragma('integrity_check')).toEqual([{ integrity_check: 'ok' }]);
    database.close();
  });

  it('refuses a migration whose recorded checksum was changed', () => {
    const database = new IdeaDatabase(':memory:', false);
    database.raw.prepare("UPDATE schema_migrations SET checksum = 'tampered' WHERE version = 1").run();
    expect(() => runMigrations(database.raw)).toThrow(/checksum/);
    database.close();
  });
});
