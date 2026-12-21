import { IdeaDatabase } from './database.js';
import { loadConfig } from './config.js';
import { runTrustOperatorCommand, TRUST_OPERATOR_USAGE } from './operator-commands.js';
import { applyRightsReplay, prepareRightsReplay, previewRightsReplay } from './rights-replay.js';
import { latestSchemaVersion } from './migrations.js';
import { ConnectionService } from './connections.js';

const config = loadConfig();
const [command, first, second, third] = process.argv.slice(2);
let database: IdeaDatabase | null = null;

function finish(value: unknown, exitCode = 0): never {
  database?.close();
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
  process.exit(exitCode);
}

try {
  if (command === 'replay-rights' && first && second) {
    if (third && third !== '--apply') throw new Error('Use --apply to execute a validated rights replay');
    const prepared = prepareRightsReplay(first, second, config.dbPath);
    if (prepared.snapshotSchemaVersion !== latestSchemaVersion) {
      throw new Error('Rights replay requires an application matching the restored schema');
    }
    if (third !== '--apply') finish(previewRightsReplay(prepared));
    database = new IdeaDatabase(config.dbPath, false);
    finish({ mode: 'applied', ...applyRightsReplay(database, prepared) });
  }
  database = new IdeaDatabase(config.dbPath, false);
  if (command === 'list-reports') {
    finish({ reports: database.listPendingIdeaReports() });
  }
  if (command === 'list-connection-reports') {
    finish({ reports: new ConnectionService(database).reported() });
  }
  if (command === 'resolve-connection-report' && first) {
    const changed = database.raw.prepare('UPDATE connection_requests SET reported = 0, updated_at = ? WHERE id = ? AND reported = 1')
      .run(Date.now(), first).changes;
    finish({ updated: changed === 1, requestId: first });
  }
  if (command === 'resolve-report' && first && (second === 'resolved' || second === 'dismissed')) {
    finish({ updated: database.resolveIdeaReport(first, second), reportId: first, status: second });
  }
  if (command === 'archive-idea' && first) {
    finish({ archived: database.archiveIdea(first), ideaId: first });
  }
  if (command === 'list-suggestions') {
    finish({ suggestions: database.listPendingSuggestions() });
  }
  if ((command === 'approve-suggestion' || command === 'reject-suggestion') && first) {
    const review = database.reviewAnonymousSuggestion(first, command === 'approve-suggestion' ? 'approve' : 'reject');
    finish({ suggestionId: first, ...review, ...(review.outcome === 'approved'
      ? { next: 'The running app picks the submission up within a minute.' } : {}) });
  }
  if (command === 'find-actor' && first) {
    finish({ actors: database.actorsByEmail(first) });
  }
  if (command === 'delete-actor' && first) {
    finish({ actorId: first, ...database.deleteActorData(first) });
  }
  const retentionPolicy = {
    rejectedSubmissionDays: config.rejectedSubmissionRetentionDays,
    eventDays: config.eventRetentionDays,
    reportDays: config.reportRetentionDays,
  };
  if (command === 'preview-retention') {
    finish({ mode: 'preview', result: database.previewRetention(retentionPolicy) });
  }
  if (command === 'run-retention') {
    finish({ mode: 'applied', result: database.applyRetention(retentionPolicy) });
  }
  const trustResult = runTrustOperatorCommand(database, process.argv.slice(2));
  if (trustResult) finish(trustResult);
  finish({
    error: `Usage: list-reports | list-suggestions | approve-suggestion <id> | reject-suggestion <id> | list-connection-reports | resolve-connection-report <id> | resolve-report <id> <resolved|dismissed> | archive-idea <id> | find-actor <email> | delete-actor <id> | preview-retention | run-retention | replay-rights <manifest.json> <journal.jsonl> [--apply] | ${TRUST_OPERATOR_USAGE}`,
  }, 2);
} catch (error) {
  database?.close();
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
