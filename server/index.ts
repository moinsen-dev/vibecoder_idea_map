import { fileURLToPath } from 'node:url';
import { createIdeaMap } from './app.js';

export { createIdeaMap } from './app.js';

const isEntrypoint = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];

if (isEntrypoint) {
  const runtime = createIdeaMap();
  const server = runtime.app.listen(runtime.config.port, runtime.config.host, () => {
    process.stdout.write(`Idea Map listening on ${runtime.config.host}:${runtime.config.port}\n`);
  });
  const shutdown = () => {
    server.close(() => void runtime.close().finally(() => process.exit(0)));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
