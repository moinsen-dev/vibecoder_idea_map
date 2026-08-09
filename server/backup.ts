import Database from 'better-sqlite3';
import { createHash } from 'node:crypto';
import {
  chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { basename, join, resolve } from 'node:path';

const databasePath = resolve(process.env.DATABASE_PATH ?? './data/idea-map.sqlite');
const backupDir = resolve(process.env.BACKUP_DIR ?? './backups');
const backupRetentionDays = Number(process.env.BACKUP_RETENTION_DAYS ?? '0');
if (databasePath === ':memory:') throw new Error('Cannot back up an in-memory database');
if (!Number.isInteger(backupRetentionDays) || backupRetentionDays < 0 || backupRetentionDays > 3650) {
  throw new Error('BACKUP_RETENTION_DAYS must be an integer between 0 and 3650');
}
mkdirSync(backupDir, { recursive: true });

const timestamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
const backupName = `idea-map-${timestamp}.sqlite`;
const backupPath = join(backupDir, backupName);
const snapshotStartedAt = new Date().toISOString();

const source = new Database(databasePath, { readonly: true, fileMustExist: true });
await source.backup(backupPath);
source.close();

// Make the snapshot self-contained even when the source uses WAL. Opening a
// copied WAL-mode database read-only may otherwise create or depend on sidecar
// files during verification.
const restored = new Database(backupPath, { fileMustExist: true });
restored.pragma('journal_mode = DELETE');
const integrity = restored.pragma('integrity_check') as Array<{ integrity_check: string }>;
if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok') {
  restored.close();
  throw new Error('Backup integrity check failed');
}
const countTables = [
  ['submissions', 'submissions'],
  ['ideas', 'ideas'],
  ['events', 'events'],
  ['actors', 'actors'],
  ['auth_identities', 'identities'],
  ['idea_claims', 'claims'],
  ['connection_intents', 'connections'],
  ['idea_reports', 'reports'],
  ['member_accounts', 'memberAccounts'],
  ['account_policy_events', 'policyEvents'],
  ['submission_actors', 'submissionActors'],
  ['submission_accountability', 'submissionAccountability'],
  ['member_limits', 'memberLimits'],
  ['account_actions', 'accountActions'],
  ['organization_memberships', 'organizationMemberships'],
  ['organization_verifications', 'organizationVerifications'],
  ['project_claims_v2', 'projectClaimsV2'],
  ['claim_challenges', 'claimChallenges'],
  ['claim_evidence', 'claimEvidence'],
  ['claim_transfers', 'claimTransfers'],
  ['claim_events', 'claimEvents'],
  ['moderation_appeals', 'moderationAppeals'],
  ['privacy_holds', 'privacyHolds'],
] as const;
const tableExists = restored.prepare(`
  SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?
`);
const counts: Record<string, number | null> = {};
for (const [tableName, manifestKey] of countTables) {
  counts[manifestKey] = tableExists.get(tableName)
    ? (restored.prepare(`SELECT COUNT(*) AS count FROM ${tableName}`).get() as { count: number }).count
    : null;
}
const schemaVersion = restored.pragma('user_version', { simple: true }) as number;
restored.close();
chmodSync(backupPath, 0o600);

const sha256 = createHash('sha256').update(readFileSync(backupPath)).digest('hex');
const manifest = {
  format: 'idea-map-sqlite-backup-v1',
  createdAt: new Date().toISOString(),
  snapshotStartedAt,
  databaseFile: basename(backupPath),
  sha256,
  schemaVersion,
  counts,
  integrity: 'ok',
};
const manifestPath = `${backupPath}.manifest.json`;
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });

const prunedBackups: string[] = [];
if (backupRetentionDays > 0) {
  const cutoff = Date.now() - backupRetentionDays * 24 * 60 * 60 * 1000;
  for (const name of readdirSync(backupDir)) {
    if (!/^idea-map-\d{8}T\d{6}Z\.sqlite$/.test(name) || name === backupName) continue;
    const candidate = join(backupDir, name);
    if (statSync(candidate).mtimeMs >= cutoff) continue;
    unlinkSync(candidate);
    const candidateManifest = `${candidate}.manifest.json`;
    if (existsSync(candidateManifest)) unlinkSync(candidateManifest);
    prunedBackups.push(name);
  }
}

process.stdout.write(`${JSON.stringify({ backupPath, manifestPath, prunedBackups, ...manifest })}\n`);
