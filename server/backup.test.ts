import Database from 'better-sqlite3';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { IdeaDatabase } from './database.js';
import { runMigrations } from './migrations.js';

const temporaryDirectories: string[] = [];

function temporaryDirectory() {
  const directory = mkdtempSync(join(tmpdir(), 'idea-map-schema3-backup-'));
  temporaryDirectories.push(directory);
  return directory;
}

function runBackup(databasePath: string, backupDirectory: string, retentionDays = 35) {
  const output = execFileSync(process.execPath, ['--import', 'tsx', 'server/backup.ts'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      DATABASE_PATH: databasePath,
      BACKUP_DIR: backupDirectory,
      BACKUP_RETENTION_DAYS: String(retentionDays),
    },
    encoding: 'utf8',
  });
  return JSON.parse(output) as {
    backupPath: string;
    manifestPath: string;
    prunedBackups: string[];
    sha256: string;
    schemaVersion: number;
    integrity: 'ok';
    counts: Record<string, number | null>;
  };
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('schema-3 release backups', () => {
  it('backs up the live schema-2 shape without assuming the report table exists', () => {
    const directory = temporaryDirectory();
    const databasePath = join(directory, 'schema-2.sqlite');
    const backupDirectory = join(directory, 'backups');
    const database = new Database(databasePath);
    runMigrations(database, Date.now(), 2);
    database.close();

    const result = runBackup(databasePath, backupDirectory);

    expect(result.schemaVersion).toBe(2);
    expect(result.integrity).toBe('ok');
    expect(result.counts).toMatchObject({ submissions: 0, actors: 0, reports: null });
    expect(statSync(result.backupPath).mode & 0o777).toBe(0o600);
    expect(statSync(result.manifestPath).mode & 0o777).toBe(0o600);
  });

  it('preserves published content and prunes only old matching backup artifacts', () => {
    const directory = temporaryDirectory();
    const databasePath = join(directory, 'schema-3.sqlite');
    const backupDirectory = join(directory, 'backups');
    mkdirSync(backupDirectory, { recursive: true });
    const database = new IdeaDatabase(databasePath, false);
    const submission = database.createSubmission(
      'https://example.org/release', 'example.org', 'release-client', Date.now(),
    );
    database.publish(submission.id, {
      decision: 'publish', reason_code: 'concrete_idea', is_spam: false,
      ideas: [{
        title: 'Release proof', summary: 'Published content survives backup and restore.',
        category: 'Tools', type: 'tool', tags: ['backup'], country: 'DE',
        location_confidence: 0.9, confidence: 0.95,
      }],
    });
    database.close();

    const oldSnapshot = join(backupDirectory, 'idea-map-20200101T000000Z.sqlite');
    const oldManifest = `${oldSnapshot}.manifest.json`;
    const unrelated = join(backupDirectory, 'operator-notes.txt');
    writeFileSync(oldSnapshot, 'old snapshot', { flag: 'wx' });
    writeFileSync(oldManifest, 'old manifest', { flag: 'wx' });
    writeFileSync(unrelated, 'must survive', { flag: 'wx' });
    const oldDate = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
    utimesSync(oldSnapshot, oldDate, oldDate);
    utimesSync(oldManifest, oldDate, oldDate);
    utimesSync(unrelated, oldDate, oldDate);

    const result = runBackup(databasePath, backupDirectory);
    const manifest = JSON.parse(readFileSync(result.manifestPath, 'utf8')) as { sha256: string };
    const restored = new Database(result.backupPath, { readonly: true });

    expect(restored.pragma('integrity_check')).toEqual([{ integrity_check: 'ok' }]);
    expect(restored.prepare('SELECT COUNT(*) count FROM ideas').get()).toEqual({ count: 1 });
    expect(restored.prepare('SELECT COUNT(*) count FROM idea_revisions').get()).toEqual({ count: 1 });
    restored.close();
    expect(result.schemaVersion).toBe(3);
    expect(result.counts).toMatchObject({ ideas: 1, reports: 0 });
    expect(result.prunedBackups).toEqual(['idea-map-20200101T000000Z.sqlite']);
    expect(existsSync(oldSnapshot)).toBe(false);
    expect(existsSync(oldManifest)).toBe(false);
    expect(existsSync(unrelated)).toBe(true);
    expect(existsSync(result.backupPath)).toBe(true);
    expect(manifest.sha256).toBe(
      createHash('sha256').update(readFileSync(result.backupPath)).digest('hex'),
    );
  });
});
