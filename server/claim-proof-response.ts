import {
  chmodSync,
  lstatSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const CLAIM_PROOF_RESPONSE_PATH = '/.well-known/idea-map-verification.txt';
export const CLAIM_PROOF_RESPONSE_FILE = '/tmp/idea-map-claim-proof-token';
export const CLAIM_PROOF_RESPONSE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const TOKEN_PATTERN = /^idea-map-(?:organization-)?verification=[A-Za-z0-9_-]{43}$/;

export function isClaimProofResponseToken(value: string): boolean {
  return TOKEN_PATTERN.test(value);
}

export function readClaimProofResponseToken(
  filePath = CLAIM_PROOF_RESPONSE_FILE,
  clock: () => number = Date.now,
): string | null {
  try {
    const metadata = lstatSync(filePath);
    if (!metadata.isFile() || (metadata.mode & 0o077) !== 0 || metadata.size > 128) return null;
    const age = clock() - metadata.mtimeMs;
    if (age < -5 * 60 * 1000 || age > CLAIM_PROOF_RESPONSE_MAX_AGE_MS) return null;
    const token = readFileSync(filePath, 'utf8');
    return isClaimProofResponseToken(token) ? token : null;
  } catch {
    return null;
  }
}

export function installClaimProofResponseToken(
  token: string,
  filePath = CLAIM_PROOF_RESPONSE_FILE,
): void {
  if (!isClaimProofResponseToken(token)) {
    throw new Error('Expected one exact Idea Map project or organization verification token');
  }
  const temporaryPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporaryPath, token, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    renameSync(temporaryPath, filePath);
    chmodSync(filePath, 0o600);
  } catch (error) {
    try {
      unlinkSync(temporaryPath);
    } catch {
      // The atomic rename may already have consumed the temporary path.
    }
    throw error;
  }
}

export function removeClaimProofResponseToken(filePath = CLAIM_PROOF_RESPONSE_FILE): boolean {
  try {
    unlinkSync(filePath);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

async function readBoundedStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    length += value.length;
    if (length > 256) throw new Error('Verification token input is too large');
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}

async function runCli() {
  const command = process.argv[2];
  if (command === 'install') {
    const token = await readBoundedStdin();
    installClaimProofResponseToken(token);
    process.stdout.write('Claim proof response ready for at most 24 hours.\n');
    return;
  }
  if (command === 'remove') {
    const removed = removeClaimProofResponseToken();
    process.stdout.write(removed ? 'Claim proof response removed.\n' : 'Claim proof response already absent.\n');
    return;
  }
  if (command === 'status') {
    process.stdout.write(readClaimProofResponseToken() ? 'ready\n' : 'absent\n');
    return;
  }
  throw new Error('Usage: claim-proof-response <install|status|remove>');
}

const isEntrypoint = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isEntrypoint) {
  runCli().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : 'Claim proof response failed'}\n`);
    process.exitCode = 1;
  });
}
