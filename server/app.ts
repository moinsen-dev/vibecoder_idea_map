import compression from 'compression';
import express, { type ErrorRequestHandler, type Request } from 'express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { AbuseGuard } from './abuse.js';
import { FixtureAiProvider, OllamaProvider, type AiProvider } from './ai.js';
import { loadConfig, type AppConfig } from './config.js';
import { IdeaDatabase } from './database.js';
import { AppError, publicError } from './errors.js';
import { EventStream } from './events.js';
import { BoundedPublicFetcher, FixtureAwareAcquirer, type SourceAcquirer } from './fetcher.js';
import { deriveClientKey } from './ip.js';
import { SubmissionProcessor } from './processor.js';
import { normalizePublicUrl } from './url-policy.js';
import { CloudflareAccessAuthenticator, type IdentityAuthenticator } from './auth.js';
import { TurnstileVerifier, type HumanVerifier } from './turnstile.js';
import {
  CLAIM_PROOF_RESPONSE_PATH,
  isClaimProofResponseToken,
  readClaimProofResponseToken,
} from './claim-proof-response.js';

export type AppDependencies = {
  config?: AppConfig;
  database?: IdeaDatabase;
  acquirer?: SourceAcquirer;
  ai?: AiProvider;
  authenticator?: IdentityAuthenticator;
  humanVerifier?: HumanVerifier;
  claimProofResponseToken?: () => string | null;
  startProcessor?: boolean;
};

const submissionBodySchema = z.object({
  url: z.string().trim().min(1).max(2048),
  turnstileToken: z.string().max(2048).optional(),
}).strict();
const creatorClaimSchema = z.object({ role: z.literal('creator').default('creator') }).strict();
const testerIntentSchema = z.object({ intent: z.literal('test').default('test') }).strict();
const ideaReportSchema = z.object({
  kind: z.enum(['personal_data', 'incorrect', 'rights', 'illegal', 'other']),
  details: z.string().trim().max(1000).optional(),
  email: z.union([z.string().trim().email().max(254), z.literal('')]).optional(),
  name: z.string().trim().min(1).max(160).optional(),
  goodFaith: z.boolean().optional(),
  sensitiveOffence: z.boolean().optional(),
  turnstileToken: z.string().max(2048).optional(),
}).strict().superRefine((value, context) => {
  if (value.kind === 'illegal') {
    if (!value.details) {
      context.addIssue({ code: 'custom', path: ['details'], message: 'Explain why the content may be unlawful.' });
    }
    if (value.goodFaith !== true) {
      context.addIssue({ code: 'custom', path: ['goodFaith'], message: 'Confirm the good-faith declaration.' });
    }
    if (!value.sensitiveOffence && !value.name) {
      context.addIssue({ code: 'custom', path: ['name'], message: 'Provide your name.' });
    }
    if (!value.sensitiveOffence && !value.email) {
      context.addIssue({ code: 'custom', path: ['email'], message: 'Provide an email for the notice workflow.' });
    }
    return;
  }
  if (value.name !== undefined || value.goodFaith !== undefined || value.sensitiveOffence !== undefined) {
    context.addIssue({ code: 'custom', message: 'Notice-only fields require an unlawful-content report.' });
  }
});

function clientAddress(request: Request, trustProxy: boolean): string {
  if (trustProxy) {
    const cloudflareAddress = request.get('CF-Connecting-IP')?.trim();
    if (cloudflareAddress) return cloudflareAddress;
    if (request.ip) return request.ip;
  }
  return request.socket.remoteAddress ?? '127.0.0.1';
}

export function createIdeaMap(dependencies: AppDependencies = {}) {
  const config = dependencies.config ?? loadConfig();
  const database = dependencies.database ?? new IdeaDatabase(config.dbPath, config.seedData);
  const fallbackAcquirer = new BoundedPublicFetcher(config);
  const acquirer = dependencies.acquirer ?? (config.fixtureMode
    ? new FixtureAwareAcquirer(fallbackAcquirer)
    : fallbackAcquirer);
  const ai = dependencies.ai ?? (config.fixtureMode ? new FixtureAiProvider() : new OllamaProvider(config));
  const abuse = new AbuseGuard(database, config);
  const authenticator = dependencies.authenticator ?? new CloudflareAccessAuthenticator(config);
  const humanVerifier = dependencies.humanVerifier ?? new TurnstileVerifier(config);
  const claimProofResponseToken = dependencies.claimProofResponseToken ?? readClaimProofResponseToken;
  const events = new EventStream(database);
  const processor = new SubmissionProcessor(database, acquirer, ai, events, abuse, config);
  const app = express();

  if (config.trustProxy) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://challenges.cloudflare.com'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        workerSrc: ["'self'", 'blob:'],
        connectSrc: ["'self'", 'https://challenges.cloudflare.com'],
        frameSrc: ['https://challenges.cloudflare.com'],
      },
    },
    crossOriginEmbedderPolicy: false,
  }));
  app.use(compression({
    filter: (request, response) => request.path === '/api/events'
      ? false
      : compression.filter(request, response),
  }));
  app.use(express.json({ limit: '8kb', strict: true }));

  app.get(CLAIM_PROOF_RESPONSE_PATH, (request, response) => {
    response.setHeader('Cache-Control', 'no-store, max-age=0');
    response.setHeader('Content-Type', 'text/plain; charset=utf-8');
    const expectedHost = new URL(config.publicOrigin).host.toLowerCase();
    const requestHost = request.get('host')?.toLowerCase();
    const token = requestHost === expectedHost ? claimProofResponseToken() : null;
    if (!token || !isClaimProofResponseToken(token)) {
      response.status(404).send('Not found');
      return;
    }
    response.status(200).send(token);
  });

  app.get('/api/health', async (_request, response) => {
    const databaseReady = database.ping();
    const model = await ai.health();
    const ready = databaseReady && model.ready;
    response.status(ready ? 200 : 503).json({
      status: ready ? 'ok' : 'degraded',
      database: { ready: databaseReady },
      model,
    });
  });

  app.get('/api/ideas', (request, response, next) => {
    try {
      const limit = request.query.limit === undefined ? 50 : Number(request.query.limit);
      const before = request.query.before === undefined ? undefined : Date.parse(String(request.query.before));
      if (!Number.isInteger(limit) || limit < 1 || limit > 100 || (before !== undefined && !Number.isFinite(before))) {
        throw new AppError('INVALID_INPUT', 'Invalid ideas query.', 400);
      }
      response.json({ ideas: database.listIdeas(limit, before) });
    } catch (error) {
      next(error);
    }
  });

  const metricsHandler: express.RequestHandler = (_request, response) => {
    response.json(database.stats());
  };
  app.get('/api/stats', metricsHandler);
  app.get('/api/metrics', metricsHandler);

  app.post('/api/submissions', async (request, response, next) => {
    try {
      const body = submissionBodySchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', 'Provide exactly one URL.', 400);
      const url = normalizePublicUrl(body.data.url);
      const address = clientAddress(request, config.trustProxy);
      await humanVerifier.verify(body.data.turnstileToken, address);
      const key = deriveClientKey(address, config.secret);
      abuse.checkAndConsume(key);
      const existing = database.findSubmissionByUrl(url.toString());
      if (existing) {
        abuse.addAbuse(key, 1);
        throw new AppError('DUPLICATE_SUBMISSION', 'This source has already been submitted.', 409);
      }
      if (database.countActiveQueue() >= config.queueLimit) {
        throw new AppError('QUEUE_FULL', 'The local processing queue is full. Try again later.', 503, 60);
      }
      const submission = database.createSubmission(url.toString(), url.hostname, key);
      processor.wake();
      response.status(202).json({ submission: { id: submission.id, status: submission.status } });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/ideas/:id/reports', async (request, response, next) => {
    try {
      const body = ideaReportSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Invalid report.', 400);
      const address = clientAddress(request, config.trustProxy);
      await humanVerifier.verify(body.data.turnstileToken, address);
      const clientKey = deriveClientKey(address, config.secret);
      const now = Date.now();
      if (database.countRecentReports(clientKey, now - 60 * 60 * 1000) >= 3) {
        throw new AppError('RATE_LIMITED', 'The hourly report limit has been reached.', 429, 3600);
      }
      if (database.hasRecentReport(request.params.id, clientKey, now - 24 * 60 * 60 * 1000)) {
        throw new AppError('DUPLICATE_REPORT', 'A report for this idea was already received from this network.', 409);
      }
      const report = database.createIdeaReport(request.params.id, clientKey, {
        kind: body.data.kind,
        ...(body.data.kind === 'illegal'
          ? {
              details: JSON.stringify({
                format: 'dsa-notice-v1',
                reporterName: body.data.sensitiveOffence ? null : body.data.name,
                goodFaith: true,
                sensitiveOffence: body.data.sensitiveOffence === true,
                notice: body.data.details,
              }),
            }
          : body.data.details ? { details: body.data.details } : {}),
        ...(!body.data.sensitiveOffence && body.data.email ? { email: body.data.email } : {}),
      }, now);
      if (!report) throw new AppError('NOT_FOUND', 'Idea not found.', 404);
      response.status(202).json({ report });
    } catch (error) {
      next(error);
    }
  });

  const authenticatedActor = async (request: Request) => {
    const identity = await authenticator.authenticate(request);
    return database.upsertActor(identity);
  };

  app.get('/api/account/me', async (request, response, next) => {
    try {
      const actor = await authenticatedActor(request);
      response.json({ actor });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/account/me', async (request, response, next) => {
    try {
      const actor = await authenticatedActor(request);
      database.deleteActor(actor.id);
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/ideas/:id/claims', async (request, response, next) => {
    try {
      const body = creatorClaimSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Invalid creator claim.', 400);
      const actor = await authenticatedActor(request);
      const claim = database.createIdeaClaim(request.params.id, actor.id);
      if (!claim) throw new AppError('NOT_FOUND', 'Idea not found.', 404);
      response.status(202).json({ claim });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/ideas/:id/connections', async (request, response, next) => {
    try {
      const body = testerIntentSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Invalid connection intent.', 400);
      const actor = await authenticatedActor(request);
      const connection = database.createConnectionIntent(request.params.id, actor.id);
      if (!connection) throw new AppError('NOT_FOUND', 'Idea not found.', 404);
      response.status(202).json({ connection });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/submissions/:id', (request, response, next) => {
    try {
      const row = database.getSubmissionRow(request.params.id);
      if (!row) throw new AppError('NOT_FOUND', 'Submission not found.', 404);
      const reason = row.reason_code ?? row.error_code ?? undefined;
      const ideas = row.status === 'published' ? database.ideasForSubmission(row.id) : undefined;
      response.json({
        submission: {
          id: row.id,
          status: row.status,
          ...(row.decision ? { decision: row.decision } : {}),
          ...(reason ? { reason } : {}),
          ...(ideas ? { ideas } : {}),
        },
      });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/events', (request, response, next) => {
    const header = request.get('Last-Event-ID');
    const value = header === undefined ? 0 : Number(header);
    if (!Number.isInteger(value) || value < 0) {
      next(new AppError('INVALID_INPUT', 'Last-Event-ID must be a non-negative integer.', 400));
      return;
    }
    const disconnect = events.connect(response, value);
    request.once('close', disconnect);
  });

  const distPath = resolve(process.cwd(), 'dist');
  if (existsSync(distPath)) {
    app.use(express.static(distPath, {
      index: false,
      setHeaders: (response, filePath) => {
        if (!filePath.endsWith('.html')) response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }));
    app.use((request, response, next) => {
      if ((request.method === 'GET' || request.method === 'HEAD') && request.accepts('html')) {
        response.setHeader('Cache-Control', 'no-cache');
        response.sendFile(resolve(distPath, 'index.html'));
      } else next();
    });
  }

  app.use((_request, _response, next) => next(new AppError('NOT_FOUND', 'Route not found.', 404)));

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    const appError = error instanceof AppError
      ? error
      : error instanceof SyntaxError
        ? new AppError('INVALID_INPUT', 'Malformed JSON body.', 400)
        : new AppError('INTERNAL_ERROR', 'The request could not be completed.', 500);
    if (appError.retryAfterSeconds !== undefined) response.setHeader('Retry-After', appError.retryAfterSeconds);
    response.status(appError.status).json({ error: publicError(appError) });
  };
  app.use(errorHandler);

  const retentionPolicy = {
    rejectedSubmissionDays: config.rejectedSubmissionRetentionDays,
    eventDays: config.eventRetentionDays,
    reportDays: config.reportRetentionDays,
  };
  database.applyRetention(retentionPolicy);
  const retentionTimer = setInterval(() => database.applyRetention(retentionPolicy), 6 * 60 * 60 * 1000);
  retentionTimer.unref();
  if (dependencies.startProcessor !== false) processor.start();

  return {
    app,
    config,
    database,
    processor,
    events,
    async close() {
      clearInterval(retentionTimer);
      processor.stop();
      await processor.idle();
      events.close();
      database.close();
    },
  };
}
