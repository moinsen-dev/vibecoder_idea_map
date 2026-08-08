import Database from 'better-sqlite3';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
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
  const directory = mkdtempSync(join(tmpdir(), 'idea-map-backup-test-'));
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

describe('version-aware backups', () => {
  it('backs up a pre-V2 schema without assuming newer tables exist', () => {
    const directory = temporaryDirectory();
    const databasePath = join(directory, 'schema-2.sqlite');
    const backupDirectory = join(directory, 'backups');
    const database = new Database(databasePath);
    runMigrations(database, Date.now(), 2);
    database.close();

    const result = runBackup(databasePath, backupDirectory);

    expect(result.schemaVersion).toBe(2);
    expect(result.integrity).toBe('ok');
    expect(result.counts).toMatchObject({
      submissions: 0,
      actors: 0,
      reports: null,
      memberAccounts: null,
      projectClaimsV2: null,
    });
    expect(statSync(result.backupPath).mode & 0o777).toBe(0o600);
    expect(statSync(result.manifestPath).mode & 0o777).toBe(0o600);
  });

  it('records V2 trust tables and prunes only old matching snapshots', () => {
    const directory = temporaryDirectory();
    const databasePath = join(directory, 'schema-7.sqlite');
    const backupDirectory = join(directory, 'backups');
    const database = new IdeaDatabase(databasePath, false);
    const actor = database.upsertActor({
      provider: 'cloudflare-access', issuer: 'https://access.example',
      subject: 'backup-member', email: 'backup@example.org',
    });
    database.activateMember(actor.id, {
      terms: 'terms-v1', privacy: 'privacy-v1', adult: 'adult-v1',
    });
    database.close();

    const first = runBackup(databasePath, backupDirectory);
    const oldSnapshot = join(backupDirectory, 'idea-map-20200101T000000Z.sqlite');
    const oldManifest = `${oldSnapshot}.manifest.json`;
    const unrelated = join(backupDirectory, 'operator-notes.txt');
    writeFileSync(oldSnapshot, 'old snapshot');
    writeFileSync(oldManifest, 'old manifest');
    writeFileSync(unrelated, 'must survive');
    const oldDate = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
    utimesSync(oldSnapshot, oldDate, oldDate);
    utimesSync(oldManifest, oldDate, oldDate);
    utimesSync(unrelated, oldDate, oldDate);

    const result = runBackup(databasePath, backupDirectory);
    const manifest = JSON.parse(readFileSync(result.manifestPath, 'utf8')) as { sha256: string };

    expect(result.schemaVersion).toBe(7);
    expect(result.counts).toMatchObject({
      actors: 1,
      identities: 1,
      memberAccounts: 1,
      policyEvents: 3,
      submissionAccountability: 0,
      accountActions: 1,
      projectClaimsV2: 0,
      moderationAppeals: 0,
    });
    expect(result.prunedBackups).toContain('idea-map-20200101T000000Z.sqlite');
    expect(existsSync(oldSnapshot)).toBe(false);
    expect(existsSync(oldManifest)).toBe(false);
    expect(existsSync(unrelated)).toBe(true);
    expect(existsSync(first.backupPath)).toBe(true);
    expect(manifest.sha256).toBe(
      createHash('sha256').update(readFileSync(result.backupPath)).digest('hex'),
    );
  });
});
