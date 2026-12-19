#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SNAPSHOT_PATTERN = /^idea-map-\d{8}T\d{6}Z\.sqlite$/;
const DEFAULT_REMOTE_HOST = 'udi@ubuntu-resolute-latest-amd64-base';
const DEFAULT_REMOTE_DIRECTORY = '/home/udi/idea-map/backups';
const DEFAULT_DESTINATION = join(
  homedir(),
  'Library',
  'Application Support',
  'Idea Map Backup',
  'backups',
);

const COUNT_TABLES = new Map([
  ['submissions', 'submissions'],
  ['ideas', 'ideas'],
  ['events', 'events'],
  ['actors', 'actors'],
  ['identities', 'auth_identities'],
  ['claims', 'idea_claims'],
  ['connections', 'connection_intents'],
  ['reports', 'idea_reports'],
  ['memberAccounts', 'member_accounts'],
  ['policyEvents', 'account_policy_events'],
  ['submissionActors', 'submission_actors'],
  ['submissionAccountability', 'submission_accountability'],
  ['memberLimits', 'member_limits'],
  ['accountActions', 'account_actions'],
  ['organizationMemberships', 'organization_memberships'],
  ['organizationVerifications', 'organization_verifications'],
  ['projectClaimsV2', 'project_claims_v2'],
  ['claimChallenges', 'claim_challenges'],
  ['claimEvidence', 'claim_evidence'],
  ['claimTransfers', 'claim_transfers'],
  ['claimEvents', 'claim_events'],
  ['moderationAppeals', 'moderation_appeals'],
  ['privacyHolds', 'privacy_holds'],
]);

function invariant(condition, message) {
  if (!condition) throw new Error(message);
}

function validatedConfiguration() {
  const remoteHost = process.env.IDEA_MAP_REMOTE_HOST ?? DEFAULT_REMOTE_HOST;
  const remoteDirectory = process.env.IDEA_MAP_REMOTE_DIR ?? DEFAULT_REMOTE_DIRECTORY;
  const destination = resolve(process.env.IDEA_MAP_BACKUP_DIR ?? DEFAULT_DESTINATION);
  const allowedRoot = resolve(process.env.IDEA_MAP_BACKUP_ROOT ?? homedir());
  const retentionDays = Number(process.env.IDEA_MAP_BACKUP_RETENTION_DAYS ?? '35');
  const sshBinary = process.env.IDEA_MAP_SSH_BIN ?? '/usr/bin/ssh';
  const scpBinary = process.env.IDEA_MAP_SCP_BIN ?? '/usr/bin/scp';

  invariant(
    /^[A-Za-z0-9][A-Za-z0-9._-]*@[A-Za-z0-9][A-Za-z0-9._-]*$/.test(remoteHost),
    'Remote host must be an explicit user@hostname without shell syntax',
  );
  invariant(
    /^\/[A-Za-z0-9._/-]+$/.test(remoteDirectory)
      && !remoteDirectory.split('/').includes('..'),
    'Remote directory must be a normalized absolute path without shell syntax',
  );
  invariant(isAbsolute(destination), 'Backup destination must be absolute');
  const relativeDestination = relative(allowedRoot, destination);
  invariant(
    relativeDestination !== ''
      && relativeDestination !== '..'
      && !relativeDestination.startsWith(`..${sep}`)
      && !isAbsolute(relativeDestination),
    'Backup destination must be a child of the configured backup root',
  );
  invariant(
    relativeDestination.split(sep).filter(Boolean).length >= 2,
    'Backup destination is too broad',
  );
  invariant(
    Number.isInteger(retentionDays) && retentionDays >= 1 && retentionDays <= 3650,
    'Backup retention must be an integer between 1 and 3650 days',
  );
  invariant(existsSync(sshBinary), `SSH binary is missing: ${sshBinary}`);
  invariant(existsSync(scpBinary), `SCP binary is missing: ${scpBinary}`);

  return {
    remoteHost,
    remoteDirectory,
    destination,
    retentionDays,
    sshBinary,
    scpBinary,
  };
}

function run(binary, args, timeout = 120_000) {
  return execFileSync(binary, args, {
    encoding: 'utf8',
    maxBuffer: 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout,
  });
}

function sha256(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function writeJsonAtomically(filePath, value) {
  const temporaryPath = `${filePath}.${process.pid}.${randomUUID()}.partial`;
  writeFileSync(temporaryPath, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  renameSync(temporaryPath, filePath);
  chmodSync(filePath, 0o600);
}

function inspectDatabase(databasePath, manifest) {
  const database = new DatabaseSync(databasePath);
  try {
    const integrityRows = database.prepare('PRAGMA integrity_check').all();
    invariant(
      integrityRows.length === 1 && integrityRows[0].integrity_check === 'ok',
      'Copied backup failed SQLite integrity_check',
    );

    const schemaVersion = Number(database.prepare('PRAGMA user_version').get().user_version);
    invariant(schemaVersion === manifest.schemaVersion, 'Manifest schema version does not match backup');

    const actualCounts = {};
    for (const [manifestKey, expectedCount] of Object.entries(manifest.counts)) {
      if (expectedCount === null) continue;
      invariant(
        Number.isInteger(expectedCount) && expectedCount >= 0,
        `Manifest count is invalid: ${manifestKey}`,
      );
      const table = COUNT_TABLES.get(manifestKey);
      invariant(table, `Manifest contains an unsupported non-null count: ${manifestKey}`);
      const tableExists = Number(database.prepare(`
        SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name = ?
      `).get(table).count) === 1;
      invariant(tableExists, `Manifest expects missing table: ${table}`);
      const actualCount = Number(database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count);
      invariant(actualCount === expectedCount, `Manifest count does not match table: ${table}`);
      actualCounts[manifestKey] = actualCount;
    }

    invariant(
      Number.isInteger(manifest.counts.ideas) && Number.isInteger(manifest.counts.submissions),
      'Manifest must include submission and idea counts',
    );
    const revisionTableExists = Number(database.prepare(`
      SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name = 'idea_revisions'
    `).get().count) === 1;
    const revisionCount = revisionTableExists
      ? Number(database.prepare('SELECT COUNT(*) AS count FROM idea_revisions').get().count)
      : 0;
    invariant(
      manifest.counts.ideas === 0 || (revisionTableExists && revisionCount >= manifest.counts.ideas),
      'Published ideas are not backed by immutable revisions',
    );
    actualCounts.ideaRevisions = revisionCount;

    return { schemaVersion, actualCounts };
  } finally {
    database.close();
  }
}

function validateManifest(manifest, expectedDatabaseFile) {
  invariant(manifest && typeof manifest === 'object' && !Array.isArray(manifest), 'Manifest is not an object');
  invariant(manifest.format === 'idea-map-sqlite-backup-v1', 'Unexpected backup manifest format');
  invariant(manifest.databaseFile === expectedDatabaseFile, 'Manifest points to a different database file');
  invariant(/^[a-f0-9]{64}$/.test(manifest.sha256), 'Manifest SHA-256 is invalid');
  invariant(Number.isInteger(manifest.schemaVersion) && manifest.schemaVersion >= 1, 'Manifest schema is invalid');
  invariant(manifest.integrity === 'ok', 'Remote backup was not marked integrity=ok');
  invariant(manifest.counts && typeof manifest.counts === 'object', 'Manifest counts are missing');
}

function installVerifiedCopy(sourcePath, destinationPath, expectedHash) {
  if (existsSync(destinationPath)) {
    invariant(lstatSync(destinationPath).isFile(), 'Existing backup destination is not a regular file');
    invariant(sha256(destinationPath) === expectedHash, 'Existing off-host backup has a conflicting hash');
    chmodSync(destinationPath, 0o600);
    return;
  }
  const partialPath = `${destinationPath}.${process.pid}.${randomUUID()}.partial`;
  copyFileSync(sourcePath, partialPath);
  chmodSync(partialPath, 0o600);
  renameSync(partialPath, destinationPath);
}

function pruneExpiredBackups(destination, currentFile, retentionDays) {
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  const pruned = [];
  for (const entry of readdirSync(destination, { withFileTypes: true })) {
    if (!entry.isFile() || !SNAPSHOT_PATTERN.test(entry.name) || entry.name === currentFile) continue;
    const snapshotPath = join(destination, entry.name);
    if (statSync(snapshotPath).mtimeMs >= cutoff) continue;
    unlinkSync(snapshotPath);
    const manifestPath = `${snapshotPath}.manifest.json`;
    if (existsSync(manifestPath) && lstatSync(manifestPath).isFile()) unlinkSync(manifestPath);
    pruned.push(entry.name);
  }
  return pruned;
}

function acquireLock(lockPath) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let descriptor;
    try {
      descriptor = openSync(lockPath, 'wx', 0o600);
      writeFileSync(descriptor, `${process.pid} ${new Date().toISOString()}\n`);
      closeSync(descriptor);
      return;
    } catch (error) {
      if (descriptor !== undefined) closeSync(descriptor);
      if (!error || error.code !== 'EEXIST') throw error;
      invariant(lstatSync(lockPath).isFile(), 'Backup lock is not a regular file');
      const lockAge = Date.now() - statSync(lockPath).mtimeMs;
      const recordedPid = Number(readFileSync(lockPath, 'utf8').split(/\s+/, 1)[0]);
      let ownerIsRunning = false;
      if (Number.isInteger(recordedPid) && recordedPid > 0) {
        try {
          process.kill(recordedPid, 0);
          ownerIsRunning = true;
        } catch (ownerError) {
          if (!ownerError || ownerError.code !== 'ESRCH') ownerIsRunning = true;
        }
      }
      if (ownerIsRunning || lockAge < 5 * 60 * 1000) {
        throw new Error('Another off-host backup run holds the lock');
      }
      unlinkSync(lockPath);
    }
  }
  throw new Error('Could not acquire the off-host backup lock');
}

async function main() {
  const configuration = validatedConfiguration();
  mkdirSync(configuration.destination, { recursive: true, mode: 0o700 });
  chmodSync(configuration.destination, 0o700);

  const lockPath = join(configuration.destination, '.pull.lock');
  acquireLock(lockPath);
  const workingDirectory = mkdtempSync(join(tmpdir(), 'idea-map-offhost-'));

  try {
    const remoteCommand = [
      `find ${configuration.remoteDirectory} -maxdepth 1 -type f`,
      "-name 'idea-map-*.sqlite' -printf '%f\\n'",
      '| LC_ALL=C sort | tail -n 1',
    ].join(' ');
    const databaseFile = run(configuration.sshBinary, [
      '-o', 'BatchMode=yes',
      '-o', 'ConnectTimeout=15',
      configuration.remoteHost,
      remoteCommand,
    ], 30_000).trim();
    invariant(SNAPSHOT_PATTERN.test(databaseFile), 'Remote did not return one strictly named backup');

    const manifestTemporaryPath = join(workingDirectory, `${databaseFile}.manifest.json`);
    run(configuration.scpBinary, [
      '-q', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=30',
      `${configuration.remoteHost}:${configuration.remoteDirectory}/${databaseFile}.manifest.json`,
      manifestTemporaryPath,
    ]);
    const manifest = JSON.parse(readFileSync(manifestTemporaryPath, 'utf8'));
    validateManifest(manifest, databaseFile);

    const databaseTemporaryPath = join(workingDirectory, databaseFile);
    run(configuration.scpBinary, [
      '-q', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=60',
      `${configuration.remoteHost}:${configuration.remoteDirectory}/${databaseFile}`,
      databaseTemporaryPath,
    ]);
    const copiedHash = sha256(databaseTemporaryPath);
    invariant(copiedHash === manifest.sha256, 'Copied backup SHA-256 does not match manifest');
    const inspection = inspectDatabase(databaseTemporaryPath, manifest);

    const destinationDatabase = join(configuration.destination, databaseFile);
    installVerifiedCopy(databaseTemporaryPath, destinationDatabase, copiedHash);
    writeJsonAtomically(`${destinationDatabase}.manifest.json`, manifest);
    const prunedBackups = pruneExpiredBackups(
      configuration.destination,
      databaseFile,
      configuration.retentionDays,
    );
    const receipt = {
      format: 'idea-map-offhost-verification-v1',
      verifiedAt: new Date().toISOString(),
      databaseFile,
      sha256: copiedHash,
      schemaVersion: inspection.schemaVersion,
      integrity: 'ok',
      counts: inspection.actualCounts,
      retentionDays: configuration.retentionDays,
      prunedBackups,
    };
    writeJsonAtomically(join(configuration.destination, 'latest-verification.json'), receipt);
    process.stdout.write(`${JSON.stringify({ status: 'verified', ...receipt })}\n`);
  } finally {
    rmSync(workingDirectory, { recursive: true, force: true });
    if (existsSync(lockPath)) unlinkSync(lockPath);
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Idea Map off-host backup failed: ${message}\n`);
  process.exitCode = 1;
});
