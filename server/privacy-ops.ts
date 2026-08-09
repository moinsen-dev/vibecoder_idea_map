import { IdeaDatabase } from './database.js';
import { loadConfig } from './config.js';
import { runTrustOperatorCommand, TRUST_OPERATOR_USAGE } from './operator-commands.js';

const config = loadConfig();
const database = new IdeaDatabase(config.dbPath, false);
const [command, first, second] = process.argv.slice(2);

function finish(value: unknown, exitCode = 0): never {
  database.close();
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
  process.exit(exitCode);
}

try {
  if (command === 'list-reports') {
    finish({ reports: database.listPendingIdeaReports() });
  }
  if (command === 'resolve-report' && first && (second === 'resolved' || second === 'dismissed')) {
    finish({ updated: database.resolveIdeaReport(first, second), reportId: first, status: second });
  }
  if (command === 'archive-idea' && first) {
    finish({ archived: database.archiveIdea(first), ideaId: first });
  }
  if (command === 'find-actor' && first) {
    finish({ actors: database.actorsByEmail(first) });
  }
  if (command === 'delete-actor' && first) {
    finish({ actorId: first, ...database.deleteActorData(first) });
  }
  const trustResult = runTrustOperatorCommand(database, process.argv.slice(2));
  if (trustResult) finish(trustResult);
  finish({
    error: `Usage: list-reports | resolve-report <id> <resolved|dismissed> | archive-idea <id> | find-actor <email> | delete-actor <id> | ${TRUST_OPERATOR_USAGE}`,
  }, 2);
} catch (error) {
  database.close();
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
