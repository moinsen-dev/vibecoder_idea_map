import Database from 'better-sqlite3';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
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
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const temporaryDirectories: string[] = [];
const pullerPath = resolve('deploy/macos/pull-offhost-backup.mjs');

function temporaryDirectory() {
  const directory = mkdtempSync(join(tmpdir(), 'idea-map-offhost-test-'));
  temporaryDirectories.push(directory);
  return directory;
}

function createMocks(directory: string) {
  const ssh = join(directory, 'mock-ssh.mjs');
  const scp = join(directory, 'mock-scp.mjs');
  writeFileSync(ssh, `#!/usr/bin/env node
process.stdout.write(process.env.MOCK_LATEST_BACKUP + '\\n');
`);
  writeFileSync(scp, `#!/usr/bin/env node
const { copyFileSync } = await import('node:fs');
const { basename, join } = await import('node:path');
const source = process.argv.at(-2);
const destination = process.argv.at(-1);
copyFileSync(join(process.env.MOCK_REMOTE_BACKUPS, basename(source)), destination);
`);
  chmodSync(ssh, 0o700);
  chmodSync(scp, 0o700);
  return { ssh, scp };
}

function createRemoteBackup(directory: string, hashOverride?: string) {
  mkdirSync(directory, { recursive: true });
  const databaseFile = 'idea-map-20260809T120000Z.sqlite';
  const databasePath = join(directory, databaseFile);
  const database = new Database(databasePath);
  database.pragma('user_version = 2');
  database.exec(`
    CREATE TABLE submissions (id TEXT PRIMARY KEY);
    CREATE TABLE ideas (id TEXT PRIMARY KEY);
    CREATE TABLE idea_revisions (id TEXT PRIMARY KEY, idea_id TEXT NOT NULL);
    CREATE TABLE events (id TEXT PRIMARY KEY);
    CREATE TABLE actors (id TEXT PRIMARY KEY);
    CREATE TABLE idea_claims (id TEXT PRIMARY KEY);
    CREATE TABLE connection_intents (id TEXT PRIMARY KEY);
    INSERT INTO submissions (id) VALUES ('submission-1');
    INSERT INTO ideas (id) VALUES ('idea-1');
    INSERT INTO idea_revisions (id, idea_id) VALUES ('revision-1', 'idea-1');
    INSERT INTO events (id) VALUES ('event-1');
  `);
  database.close();
  chmodSync(databasePath, 0o600);
  const hash = createHash('sha256').update(readFileSync(databasePath)).digest('hex');
  writeFileSync(`${databasePath}.manifest.json`, `${JSON.stringify({
    format: 'idea-map-sqlite-backup-v1',
    createdAt: '2026-08-09T12:00:00.000Z',
    databaseFile,
    sha256: hashOverride ?? hash,
    schemaVersion: 2,
    counts: {
      submissions: 1,
      ideas: 1,
      events: 1,
      actors: 0,
      claims: 0,
      connections: 0,
    },
    integrity: 'ok',
  }, null, 2)}\n`, { mode: 0o600 });
  return databaseFile;
}

function runPuller(root: string, remoteBackups: string, databaseFile: string, mocks: ReturnType<typeof createMocks>) {
  const destination = join(root, 'offsite', 'backups');
  const output = execFileSync(process.execPath, ['--no-warnings', pullerPath], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      IDEA_MAP_REMOTE_HOST: 'root@backup.example.test',
      IDEA_MAP_REMOTE_DIR: '/opt/idea-map/backups',
      IDEA_MAP_BACKUP_ROOT: root,
      IDEA_MAP_BACKUP_DIR: destination,
      IDEA_MAP_BACKUP_RETENTION_DAYS: '35',
      IDEA_MAP_SSH_BIN: mocks.ssh,
      IDEA_MAP_SCP_BIN: mocks.scp,
      MOCK_REMOTE_BACKUPS: remoteBackups,
      MOCK_LATEST_BACKUP: databaseFile,
    },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { destination, result: JSON.parse(output) as Record<string, unknown> };
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('encrypted Mac off-host backup puller', () => {
  it('verifies and retains the fresh copy while pruning only expired matching backups', () => {
    const root = temporaryDirectory();
    const remoteBackups = join(root, 'remote');
    const databaseFile = createRemoteBackup(remoteBackups);
    const mocks = createMocks(root);
    const destination = join(root, 'offsite', 'backups');
    mkdirSync(destination, { recursive: true });
    const staleLock = join(destination, '.pull.lock');
    const oldBackup = join(destination, 'idea-map-20200101T000000Z.sqlite');
    const oldManifest = `${oldBackup}.manifest.json`;
    const unrelated = join(destination, 'operator-notes.txt');
    writeFileSync(staleLock, '999999 2020-01-01T00:00:00.000Z\n');
    writeFileSync(oldBackup, 'expired');
    writeFileSync(oldManifest, 'expired manifest');
    writeFileSync(unrelated, 'keep me');
    const oldDate = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
    utimesSync(staleLock, oldDate, oldDate);
    utimesSync(oldBackup, oldDate, oldDate);
    utimesSync(oldManifest, oldDate, oldDate);
    utimesSync(unrelated, oldDate, oldDate);

    const pull = runPuller(root, remoteBackups, databaseFile, mocks);
    const copiedDatabase = join(pull.destination, databaseFile);
    const copied = new Database(copiedDatabase, { readonly: true });

    expect(pull.result).toMatchObject({
      status: 'verified',
      databaseFile,
      schemaVersion: 2,
      integrity: 'ok',
      counts: { submissions: 1, ideas: 1, ideaRevisions: 1 },
      prunedBackups: ['idea-map-20200101T000000Z.sqlite'],
    });
    expect(copied.pragma('integrity_check', { simple: true })).toBe('ok');
    expect(copied.prepare('SELECT COUNT(*) AS count FROM ideas').get()).toEqual({ count: 1 });
    expect(copied.prepare('SELECT COUNT(*) AS count FROM idea_revisions').get()).toEqual({ count: 1 });
    copied.close();
    expect(statSync(copiedDatabase).mode & 0o777).toBe(0o600);
    expect(existsSync(`${copiedDatabase}.manifest.json`)).toBe(true);
    expect(existsSync(join(pull.destination, 'latest-verification.json'))).toBe(true);
    expect(existsSync(staleLock)).toBe(false);
    expect(existsSync(oldBackup)).toBe(false);
    expect(existsSync(oldManifest)).toBe(false);
    expect(readFileSync(unrelated, 'utf8')).toBe('keep me');
  });

  it('fails closed before installation when the copied hash is wrong', () => {
    const root = temporaryDirectory();
    const remoteBackups = join(root, 'remote');
    const databaseFile = createRemoteBackup(remoteBackups, '0'.repeat(64));
    const mocks = createMocks(root);

    expect(() => runPuller(root, remoteBackups, databaseFile, mocks)).toThrow();
    expect(existsSync(join(root, 'offsite', 'backups', databaseFile))).toBe(false);
  });
});
