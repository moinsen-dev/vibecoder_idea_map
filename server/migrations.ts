import { createHash } from 'node:crypto';
import type Database from 'better-sqlite3';

type Migration = { version: number; name: string; sql: string };

const migrations: Migration[] = [
  {
    version: 1,
    name: 'baseline',
    sql: `
      CREATE TABLE IF NOT EXISTS submissions (
        id TEXT PRIMARY KEY,
        canonical_url TEXT NOT NULL UNIQUE,
        source_domain TEXT NOT NULL,
        client_key TEXT NOT NULL,
        status TEXT NOT NULL,
        decision TEXT,
        reason_code TEXT,
        error_code TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS submissions_status_created
        ON submissions(status, created_at);
      CREATE INDEX IF NOT EXISTS submissions_client_created
        ON submissions(client_key, created_at);

      CREATE TABLE IF NOT EXISTS ideas (
        id TEXT PRIMARY KEY,
        submission_id TEXT NOT NULL REFERENCES submissions(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        summary TEXT NOT NULL,
        category TEXT NOT NULL,
        type TEXT NOT NULL,
        tags_json TEXT NOT NULL,
        country TEXT,
        location_confidence REAL NOT NULL,
        confidence REAL NOT NULL,
        source_url TEXT NOT NULL,
        source_domain TEXT NOT NULL,
        published_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS ideas_published ON ideas(published_at DESC);
      CREATE INDEX IF NOT EXISTS ideas_country ON ideas(country);

      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS client_limits (
        client_key TEXT PRIMARY KEY,
        hour_started_at INTEGER NOT NULL,
        hour_count INTEGER NOT NULL DEFAULT 0,
        day_started_at INTEGER NOT NULL,
        day_count INTEGER NOT NULL DEFAULT 0,
        abuse_score INTEGER NOT NULL DEFAULT 0,
        block_level INTEGER NOT NULL DEFAULT 0,
        blocked_until INTEGER,
        expires_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inference_days (
        day TEXT PRIMARY KEY,
        count INTEGER NOT NULL DEFAULT 0
      );
    `,
  },
  {
    version: 2,
    name: 'durable-identity-and-revisions',
    sql: `
      ALTER TABLE ideas ADD COLUMN record_kind TEXT NOT NULL DEFAULT 'live'
        CHECK (record_kind IN ('live', 'demo'));
      ALTER TABLE ideas ADD COLUMN visibility_status TEXT NOT NULL DEFAULT 'published'
        CHECK (visibility_status IN ('published', 'archived'));
      ALTER TABLE ideas ADD COLUMN archived_at INTEGER;
      ALTER TABLE ideas ADD COLUMN current_revision INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE ideas ADD COLUMN model_name TEXT;
      ALTER TABLE ideas ADD COLUMN prompt_version TEXT;
      ALTER TABLE ideas ADD COLUMN extractor_version TEXT;
      ALTER TABLE ideas ADD COLUMN source_fingerprint TEXT;

      UPDATE ideas SET record_kind = 'demo'
      WHERE id LIKE 'seed-idea-%' OR submission_id LIKE 'seed-submission-%';

      CREATE INDEX ideas_public_feed
        ON ideas(record_kind, visibility_status, published_at DESC);

      CREATE TABLE idea_revisions (
        idea_id TEXT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
        revision INTEGER NOT NULL,
        title TEXT NOT NULL,
        summary TEXT NOT NULL,
        category TEXT NOT NULL,
        type TEXT NOT NULL,
        tags_json TEXT NOT NULL,
        country TEXT,
        location_confidence REAL NOT NULL,
        confidence REAL NOT NULL,
        model_name TEXT,
        prompt_version TEXT,
        extractor_version TEXT,
        source_fingerprint TEXT,
        created_at INTEGER NOT NULL,
        PRIMARY KEY (idea_id, revision)
      );

      INSERT INTO idea_revisions (
        idea_id, revision, title, summary, category, type, tags_json, country,
        location_confidence, confidence, model_name, prompt_version,
        extractor_version, source_fingerprint, created_at
      )
      SELECT id, 1, title, summary, category, type, tags_json, country,
        location_confidence, confidence, model_name, prompt_version,
        extractor_version, source_fingerprint, published_at
      FROM ideas;

      CREATE TABLE actors (
        id TEXT PRIMARY KEY,
        display_name TEXT,
        actor_type TEXT NOT NULL DEFAULT 'person'
          CHECK (actor_type IN ('person', 'organization')),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE auth_identities (
        id TEXT PRIMARY KEY,
        actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        provider TEXT NOT NULL,
        issuer TEXT NOT NULL,
        subject TEXT NOT NULL,
        verified_email TEXT,
        created_at INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL,
        UNIQUE(provider, issuer, subject)
      );
      CREATE INDEX auth_identities_actor ON auth_identities(actor_id);

      CREATE TABLE idea_claims (
        id TEXT PRIMARY KEY,
        idea_id TEXT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
        actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('creator')),
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'verified', 'rejected', 'revoked')),
        evidence_json TEXT NOT NULL DEFAULT '{}',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        verified_at INTEGER,
        UNIQUE(idea_id, actor_id, role)
      );
      CREATE INDEX idea_claims_idea_status ON idea_claims(idea_id, status);

      CREATE TABLE connection_intents (
        id TEXT PRIMARY KEY,
        idea_id TEXT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
        actor_id TEXT NOT NULL REFERENCES actors(id) ON DELETE CASCADE,
        intent TEXT NOT NULL CHECK (intent IN ('test')),
        consent_status TEXT NOT NULL DEFAULT 'granted'
          CHECK (consent_status IN ('granted', 'revoked')),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        UNIQUE(idea_id, actor_id, intent)
      );
      CREATE INDEX connection_intents_idea
        ON connection_intents(idea_id, intent, consent_status);
    `,
  },
  {
    version: 3,
    name: 'privacy-reports-and-retention',
    sql: `
      CREATE TABLE idea_reports (
        id TEXT PRIMARY KEY,
        idea_id TEXT NOT NULL REFERENCES ideas(id) ON DELETE CASCADE,
        reporter_client_key TEXT NOT NULL,
        kind TEXT NOT NULL
          CHECK (kind IN ('personal_data', 'incorrect', 'rights', 'illegal', 'other')),
        details TEXT,
        reporter_email TEXT,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'resolved', 'dismissed')),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        resolved_at INTEGER
      );
      CREATE INDEX idea_reports_status_created
        ON idea_reports(status, created_at);
      CREATE INDEX idea_reports_client_created
        ON idea_reports(reporter_client_key, created_at);
      CREATE INDEX idea_reports_idea_created
        ON idea_reports(idea_id, created_at);
    `,
  },
];

export const latestSchemaVersion = migrations.at(-1)?.version ?? 0;

function checksum(sql: string): string {
  return createHash('sha256').update(sql).digest('hex');
}

export function runMigrations(
  database: Database.Database,
  now = Date.now(),
  targetVersion = latestSchemaVersion,
): void {
  if (!Number.isInteger(targetVersion) || targetVersion < 1 || targetVersion > latestSchemaVersion) {
    throw new Error(`Invalid migration target ${targetVersion}`);
  }
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      checksum TEXT NOT NULL,
      applied_at INTEGER NOT NULL
    );
  `);

  const currentUserVersion = database.pragma('user_version', { simple: true }) as number;
  if (currentUserVersion > targetVersion) {
    throw new Error(`Database schema ${currentUserVersion} is newer than requested schema ${targetVersion}`);
  }

  const applied = new Map((database.prepare(
    'SELECT version, name, checksum FROM schema_migrations ORDER BY version',
  ).all() as Array<{ version: number; name: string; checksum: string }>).map((row) => [row.version, row]));

  for (const row of applied.values()) {
    const known = migrations.find((migration) => migration.version === row.version);
    if (!known) throw new Error(`Database contains unknown migration ${row.version}`);
    if (row.name !== known.name || row.checksum !== checksum(known.sql)) {
      throw new Error(`Migration ${row.version} does not match the application checksum`);
    }
  }

  for (const migration of migrations) {
    if (migration.version > targetVersion) break;
    if (applied.has(migration.version)) continue;
    database.transaction(() => {
      database.exec(migration.sql);
      database.prepare(
        'INSERT INTO schema_migrations (version, name, checksum, applied_at) VALUES (?, ?, ?, ?)',
      ).run(migration.version, migration.name, checksum(migration.sql), now);
      database.pragma(`user_version = ${migration.version}`);
    })();
  }
}
