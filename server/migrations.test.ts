import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { IdeaDatabase } from './database.js';
import { runMigrations } from './migrations.js';

describe('versioned database migrations', () => {
  it('records checksummed migrations, versions the schema, and separates demo data', () => {
    const database = new IdeaDatabase(':memory:', true);
    expect(database.raw.pragma('user_version', { simple: true })).toBe(3);
    expect(database.raw.prepare('SELECT version, name FROM schema_migrations ORDER BY version').all())
      .toEqual([
        { version: 1, name: 'baseline' },
        { version: 2, name: 'durable-identity-and-revisions' },
        { version: 3, name: 'privacy-reports-and-retention' },
      ]);
    expect(database.raw.prepare("SELECT COUNT(*) count FROM ideas WHERE record_kind = 'demo'").get())
      .toEqual({ count: 6 });
    expect(database.raw.prepare('SELECT COUNT(*) count FROM idea_revisions').get())
      .toEqual({ count: 6 });
    database.close();
  });

  it('refuses a migration whose recorded checksum was changed', () => {
    const database = new IdeaDatabase(':memory:', false);
    database.raw.prepare("UPDATE schema_migrations SET checksum = 'tampered' WHERE version = 1").run();
    expect(() => runMigrations(database.raw)).toThrow(/checksum/);
    database.close();
  });

  it('migrates a published schema-2 record to schema 3 without changing its revision history', () => {
    const now = Date.UTC(2026, 7, 8, 12);
    const database = new Database(':memory:');
    runMigrations(database, now, 2);
    database.prepare(`
      INSERT INTO submissions (
        id, canonical_url, source_domain, client_key, status, decision,
        reason_code, created_at, updated_at
      ) VALUES ('submission-live', 'https://example.org/live', 'example.org',
        'client-key', 'published', 'publish', 'concrete_idea', ?, ?)
    `).run(now, now);
    database.prepare(`
      INSERT INTO ideas (
        id, submission_id, title, summary, category, type, tags_json,
        country, location_confidence, confidence, source_url, source_domain,
        published_at, record_kind, visibility_status, current_revision
      ) VALUES ('idea-live', 'submission-live', 'Durable idea',
        'A published schema-2 idea.', 'Tools', 'tool', '["migration"]',
        'DE', 0.9, 0.95, 'https://example.org/live', 'example.org', ?,
        'live', 'published', 1)
    `).run(now);
    database.prepare(`
      INSERT INTO idea_revisions (
        idea_id, revision, title, summary, category, type, tags_json,
        country, location_confidence, confidence, created_at
      ) VALUES ('idea-live', 1, 'Durable idea', 'A published schema-2 idea.',
        'Tools', 'tool', '["migration"]', 'DE', 0.9, 0.95, ?)
    `).run(now);

    runMigrations(database, now + 1);

    expect(database.pragma('user_version', { simple: true })).toBe(3);
    expect(database.prepare('SELECT id, visibility_status FROM ideas').get())
      .toEqual({ id: 'idea-live', visibility_status: 'published' });
    expect(database.prepare('SELECT idea_id, revision FROM idea_revisions').all())
      .toEqual([{ idea_id: 'idea-live', revision: 1 }]);
    expect(database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'idea_reports'").get())
      .toEqual({ name: 'idea_reports' });
    database.close();
  });
});
