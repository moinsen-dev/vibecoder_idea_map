import { chmodSync, mkdtempSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CLAIM_PROOF_RESPONSE_MAX_AGE_MS,
  installClaimProofResponseToken,
  readClaimProofResponseToken,
  removeClaimProofResponseToken,
} from './claim-proof-response.js';

const temporaryDirectories: string[] = [];

function proofFile() {
  const directory = mkdtempSync(join(tmpdir(), 'idea-map-claim-proof-'));
  temporaryDirectories.push(directory);
  return join(directory, 'token');
}

afterEach(async () => {
  const { rm } = await import('node:fs/promises');
  await Promise.all(temporaryDirectories.splice(0).map((directory) => (
    rm(directory, { recursive: true, force: true })
  )));
});

describe('temporary claim proof response', () => {
  it('installs an exact project token atomically with private permissions', () => {
    const filePath = proofFile();
    const token = `idea-map-verification=${'A'.repeat(43)}`;
    installClaimProofResponseToken(token, filePath);

    expect(readClaimProofResponseToken(filePath)).toBe(token);
    expect(statSync(filePath).mode & 0o777).toBe(0o600);
    expect(removeClaimProofResponseToken(filePath)).toBe(true);
    expect(readClaimProofResponseToken(filePath)).toBeNull();
    expect(removeClaimProofResponseToken(filePath)).toBe(false);
  });

  it('supports organization proof and rejects malformed, stale, or broadly readable files', () => {
    const filePath = proofFile();
    const token = `idea-map-organization-verification=${'B'.repeat(43)}`;
    installClaimProofResponseToken(token, filePath);
    expect(readClaimProofResponseToken(filePath)).toBe(token);

    chmodSync(filePath, 0o644);
    expect(readClaimProofResponseToken(filePath)).toBeNull();
    chmodSync(filePath, 0o600);

    const now = Date.now();
    const stale = new Date(now - CLAIM_PROOF_RESPONSE_MAX_AGE_MS - 1);
    utimesSync(filePath, stale, stale);
    expect(readClaimProofResponseToken(filePath, () => now)).toBeNull();

    expect(() => installClaimProofResponseToken('not-a-proof-token', filePath)).toThrow(/exact Idea Map/);
    writeFileSync(filePath, `${token}\n`, { mode: 0o600 });
    expect(readClaimProofResponseToken(filePath)).toBeNull();
  });
});
