import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { IdeaDatabase } from './database.js';
import { runMigrations } from './migrations.js';
import { applyRightsReplay, prepareRightsReplay } from './rights-replay.js';

const temporaryDirectory = mkdtempSync(join(tmpdir(), 'idea-map-v21-rehearsal-'));
const databasePath = join(temporaryDirectory, 'production-shaped.sqlite');
const backupDirectory = join(temporaryDirectory, 'backups');
const restoredPath = join(temporaryDirectory, 'restored.sqlite');
const journalPath = join(temporaryDirectory, 'rights-after-snapshot.jsonl');
const fixtureTime = Date.UTC(2026, 7, 9, 10, 0, 0);

type BackupResult = {
  backupPath: string;
  manifestPath: string;
  sha256: string;
  schemaVersion: number;
  integrity: 'ok';
  createdAt: string;
  counts: Record<string, number | null>;
};

function createSchemaThreeFixture(): void {
  const database = new Database(databasePath);
  database.pragma('foreign_keys = ON');
  runMigrations(database, fixtureTime, 3);
  database.prepare(`
    INSERT INTO submissions
      (id, canonical_url, source_domain, client_key, status, decision, reason_code,
       created_at, updated_at)
    VALUES ('submission-live', 'https://example.org/project', 'example.org',
      'schema3-client-key', 'published', 'publish', 'concrete_idea', ?, ?)
  `).run(fixtureTime, fixtureTime);
  database.prepare(`
    INSERT INTO ideas
      (id, submission_id, title, summary, category, type, tags_json, country,
       location_confidence, confidence, source_url, source_domain, published_at,
       record_kind, visibility_status, current_revision, model_name, prompt_version,
       extractor_version, source_fingerprint)
    VALUES ('idea-live', 'submission-live', 'Existing project',
      'A production-shaped published project.', 'Tools', 'tool', '["existing"]',
      'DE', 0.9, 0.95, 'https://example.org/project', 'example.org', ?,
      'live', 'published', 1, 'qwen2.5:3b', 'idea-map-v1', 'readability-v1', ?)
  `).run(fixtureTime, 'a'.repeat(64));
  database.prepare(`
    INSERT INTO idea_revisions
      (idea_id, revision, title, summary, category, type, tags_json, country,
       location_confidence, confidence, model_name, prompt_version,
       extractor_version, source_fingerprint, created_at)
    VALUES ('idea-live', 1, 'Existing project',
      'A production-shaped published project.', 'Tools', 'tool', '["existing"]',
      'DE', 0.9, 0.95, 'qwen2.5:3b', 'idea-map-v1', 'readability-v1', ?, ?)
  `).run('a'.repeat(64), fixtureTime);
  database.prepare(`
    INSERT INTO actors (id, display_name, actor_type, created_at, updated_at)
    VALUES ('actor-legacy', 'Legacy operator', 'person', ?, ?)
  `).run(fixtureTime, fixtureTime);
  database.prepare(`
    INSERT INTO auth_identities
      (id, actor_id, provider, issuer, subject, verified_email, created_at, last_seen_at)
    VALUES ('identity-legacy', 'actor-legacy', 'cloudflare-access',
      'https://access.example', 'legacy-subject', 'legacy@example.org', ?, ?)
  `).run(fixtureTime, fixtureTime);
  database.prepare(`
    INSERT INTO idea_claims
      (id, idea_id, actor_id, role, status, evidence_json, created_at, updated_at,
       verified_at)
    VALUES ('claim-legacy', 'idea-live', 'actor-legacy', 'creator', 'verified',
      '{}', ?, ?, ?)
  `).run(fixtureTime, fixtureTime, fixtureTime);
  database.prepare(`
    INSERT INTO connection_intents
      (id, idea_id, actor_id, intent, consent_status, created_at, updated_at)
    VALUES ('intent-legacy', 'idea-live', 'actor-legacy', 'test', 'granted', ?, ?)
  `).run(fixtureTime, fixtureTime);
  database.prepare(`
    INSERT INTO idea_reports
      (id, idea_id, reporter_client_key, kind, details, reporter_email, status,
       created_at, updated_at)
    VALUES ('report-pending', 'idea-live', 'report-client-key', 'rights',
      'Synthetic recovery fixture.', 'reporter@example.org', 'pending', ?, ?)
  `).run(fixtureTime, fixtureTime);
  assert.equal(database.pragma('user_version', { simple: true }), 3);
  assert.deepEqual(database.pragma('integrity_check'), [{ integrity_check: 'ok' }]);
  database.close();
}

function runBackup(): BackupResult {
  const sourceEntrypoint = join(process.cwd(), 'server/backup.ts');
  const arguments_ = existsSync(sourceEntrypoint)
    ? ['--import', 'tsx', sourceEntrypoint]
    : [join(process.cwd(), 'dist-server/backup.js')];
  const output = execFileSync(
    process.execPath,
    arguments_,
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DATABASE_PATH: databasePath,
        BACKUP_DIR: backupDirectory,
        BACKUP_RETENTION_DAYS: '35',
      },
      encoding: 'utf8',
    },
  );
  return JSON.parse(output) as BackupResult;
}

try {
  createSchemaThreeFixture();
  const migrated = new IdeaDatabase(databasePath, false);
  const schemaVersion = migrated.raw.pragma('user_version', { simple: true }) as number;
  const migrations = migrated.raw.prepare(`
    SELECT version, name, checksum FROM schema_migrations ORDER BY version
  `).all() as Array<{ version: number; name: string; checksum: string }>;
  assert.equal(schemaVersion, 8);
  assert.deepEqual(migrations.map(({ version }) => version), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.ok(migrations.every(({ checksum }) => /^[a-f0-9]{64}$/.test(checksum)));
  assert.deepEqual(migrated.raw.pragma('foreign_key_check'), []);
  assert.deepEqual(migrated.raw.pragma('integrity_check'), [{ integrity_check: 'ok' }]);
  assert.deepEqual(
    migrated.raw.prepare('SELECT id, current_revision, visibility_status FROM ideas').get(),
    { id: 'idea-live', current_revision: 1, visibility_status: 'published' },
  );
  assert.deepEqual(
    migrated.raw.prepare('SELECT idea_id, revision FROM idea_revisions').get(),
    { idea_id: 'idea-live', revision: 1 },
  );
  assert.deepEqual(
    migrated.raw.prepare('SELECT id, status FROM idea_reports').get(),
    { id: 'report-pending', status: 'pending' },
  );
  assert.deepEqual(
    migrated.raw.prepare(`
      SELECT id, status, method, decision_code FROM project_claims_v2
    `).get(),
    {
      id: 'claim-legacy',
      status: 'needs_reverification',
      method: 'legacy_import',
      decision_code: 'legacy_verified',
    },
  );
  assert.deepEqual(
    migrated.raw.prepare(`SELECT status FROM member_accounts WHERE actor_id = 'actor-legacy'`).get(),
    { status: 'pending' },
  );
  assert.deepEqual(
    migrated.raw.prepare('SELECT COUNT(*) AS count FROM submission_actors').get(),
    { count: 0 },
  );
  assert.deepEqual(
    migrated.raw.prepare("SELECT COUNT(*) AS count FROM ideas WHERE record_kind = 'demo'").get(),
    { count: 0 },
  );
  migrated.close();

  const backup = runBackup();
  assert.equal(backup.schemaVersion, 8);
  assert.equal(backup.integrity, 'ok');
  assert.equal(backup.counts.ideas, 1);
  assert.equal(backup.counts.reports, 1);
  assert.equal(backup.counts.projectClaimsV2, 1);
  assert.equal(statSync(backup.backupPath).mode & 0o777, 0o600);
  assert.equal(statSync(backup.manifestPath).mode & 0o777, 0o600);
  assert.equal(
    createHash('sha256').update(readFileSync(backup.backupPath)).digest('hex'),
    backup.sha256,
  );

  copyFileSync(backup.backupPath, restoredPath);
  const replayAt = Date.parse(backup.createdAt) + 1_000;
  const entries = [
    {
      version: 1,
      requestId: 'rehearsal-resolve-report',
      occurredAt: new Date(replayAt).toISOString(),
      action: 'resolve_report',
      reportId: 'report-pending',
      status: 'resolved',
    },
    {
      version: 1,
      requestId: 'rehearsal-archive-idea',
      occurredAt: new Date(replayAt + 1).toISOString(),
      action: 'archive_idea',
      ideaId: 'idea-live',
    },
    {
      version: 1,
      requestId: 'rehearsal-delete-actor',
      occurredAt: new Date(replayAt + 2).toISOString(),
      action: 'delete_actor',
      actorId: 'actor-legacy',
    },
  ];
  writeFileSync(journalPath, `${entries.map((entry) => JSON.stringify(entry)).join('\n')}\n`);
  const prepared = prepareRightsReplay(
    backup.manifestPath,
    journalPath,
    restoredPath,
    replayAt + 10_000,
  );
  const restored = new IdeaDatabase(restoredPath, false);
  const firstReplay = applyRightsReplay(restored, prepared);
  const secondReplay = applyRightsReplay(restored, prepared);
  assert.deepEqual(
    { entries: firstReplay.entries, applied: firstReplay.applied, alreadyApplied: firstReplay.alreadyApplied },
    { entries: 3, applied: 3, alreadyApplied: 0 },
  );
  assert.deepEqual(
    { entries: secondReplay.entries, applied: secondReplay.applied, alreadyApplied: secondReplay.alreadyApplied },
    { entries: 3, applied: 0, alreadyApplied: 3 },
  );
  assert.equal(firstReplay.integrity, 'ok');
  assert.equal(secondReplay.integrity, 'ok');
  assert.deepEqual(
    restored.raw.prepare(`SELECT visibility_status FROM ideas WHERE id = 'idea-live'`).get(),
    { visibility_status: 'archived' },
  );
  assert.deepEqual(
    restored.raw.prepare(`SELECT status FROM idea_reports WHERE id = 'report-pending'`).get(),
    { status: 'resolved' },
  );
  assert.deepEqual(
    restored.raw.prepare(`SELECT COUNT(*) AS count FROM actors WHERE id = 'actor-legacy'`).get(),
    { count: 0 },
  );
  assert.deepEqual(
    restored.raw.prepare(`SELECT COUNT(*) AS count FROM member_accounts WHERE actor_id = 'actor-legacy'`).get(),
    { count: 0 },
  );
  assert.deepEqual(
    restored.raw.prepare(`SELECT COUNT(*) AS count FROM auth_identities WHERE actor_id = 'actor-legacy'`).get(),
    { count: 0 },
  );
  assert.deepEqual(
    restored.raw.prepare(`SELECT COUNT(*) AS count FROM idea_revisions WHERE idea_id = 'idea-live'`).get(),
    { count: 1 },
  );
  assert.deepEqual(restored.raw.pragma('foreign_key_check'), []);
  assert.deepEqual(restored.raw.pragma('integrity_check'), [{ integrity_check: 'ok' }]);
  restored.close();

  process.stdout.write(`${JSON.stringify({
    source: {
      schemaVersion: 3,
      ideas: 1,
      revisions: 1,
      reports: 1,
      legacyClaims: 1,
    },
    migration: {
      schemaVersion,
      checksummedMigrations: migrations.length,
      foreignKeys: 'ok',
      integrity: 'ok',
      publishedContentPreserved: true,
      legacyVerificationInvented: false,
      demoIdeas: 0,
    },
    backup: {
      schemaVersion: backup.schemaVersion,
      integrity: backup.integrity,
      manifestSha256Matched: true,
      mode: '0600',
    },
    restore: {
      rightsEntries: firstReplay.entries,
      firstApply: firstReplay.applied,
      secondApply: secondReplay.applied,
      archivedIdeaPreserved: true,
      immutableRevisionPreserved: true,
      privateIdentityDeleted: true,
      foreignKeys: 'ok',
      integrity: 'ok',
    },
  }, null, 2)}\n`);
} finally {
  rmSync(temporaryDirectory, { recursive: true, force: true });
}
