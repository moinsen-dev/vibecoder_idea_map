import { createHmac } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { loadConfig } from './config.js';
import { IdeaDatabase } from './database.js';
import { AppError } from './errors.js';
import { normalizePublicUrl } from './url-policy.js';

// Operator-only path for the owner's own sources: it skips Turnstile and the per-network
// limits, but keeps URL policy, deduplication and the queue bound. Fetching, AI and
// publication stay in the running app's processor, which drains the queue on start.
export const OPERATOR_BATCH_LIMIT = 25;

export type EnqueueResult = { url: string; status: 'queued' | 'duplicate' | 'invalid'; submissionId?: string; error?: string };

export function operatorClientKey(secret: string): string {
  return createHmac('sha256', secret).update('idea-map-operator-cli').digest('hex');
}

export function enqueueOperatorSources(
  database: IdeaDatabase,
  inputs: string[],
  options: { secret: string; queueLimit: number },
): EnqueueResult[] {
  const urls = inputs.map((value) => value.trim()).filter((value) => value && !value.startsWith('#'));
  if (urls.length > OPERATOR_BATCH_LIMIT) {
    throw new AppError('INVALID_INPUT', `At most ${OPERATOR_BATCH_LIMIT} sources per operator batch.`, 400);
  }
  const key = operatorClientKey(options.secret);
  return urls.map((input): EnqueueResult => {
    let url: URL;
    try {
      url = normalizePublicUrl(input);
    } catch (error) {
      return { url: input, status: 'invalid', error: error instanceof AppError ? error.code : 'INVALID_URL' };
    }
    const existing = database.findSubmissionByUrl(url.toString());
    if (existing) return { url: url.toString(), status: 'duplicate', submissionId: existing.id };
    if (database.countActiveQueue() >= options.queueLimit) {
      return { url: url.toString(), status: 'invalid', error: 'QUEUE_FULL' };
    }
    const submission = database.createSubmission(url.toString(), url.hostname, key);
    return { url: url.toString(), status: 'queued', submissionId: submission.id };
  });
}

export function operatorStatus(database: IdeaDatabase, secret: string) {
  return database.raw.prepare(`
    SELECT s.id AS submissionId, s.canonical_url AS url, s.status, s.reason_code AS reason,
           i.id AS ideaId, i.title, i.country
    FROM submissions s LEFT JOIN ideas i ON i.submission_id = s.id
    WHERE s.client_key = ? ORDER BY s.created_at
  `).all(operatorClientKey(secret));
}

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) return '';
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  return text;
}

async function main(): Promise<void> {
  const config = loadConfig();
  const database = new IdeaDatabase(config.dbPath, false);
  const [command, ...rest] = process.argv.slice(2);
  try {
    if (command === 'enqueue') {
      const inputs = rest.length > 0 ? rest : (await readStdin()).split('\n');
      const results = enqueueOperatorSources(database, inputs, config);
      process.stdout.write(`${JSON.stringify({ results, next: 'Restart the app container to drain the queue.' }, null, 2)}\n`);
    } else if (command === 'status') {
      process.stdout.write(`${JSON.stringify({ submissions: operatorStatus(database, config.secret) }, null, 2)}\n`);
    } else {
      process.stderr.write('Usage: enqueue <url...> (or URLs on stdin) | status\n');
      process.exitCode = 2;
    }
  } finally {
    database.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  });
}
