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
import { createIdentityAuthenticator, type AccessIdentity, type IdentityAuthenticator } from './auth.js';
import { CsrfService } from './csrf.js';
import {
  BoundedClaimProofFetcher,
  CLAIM_PROOF_PATH,
  ClaimProofService,
  type ClaimProofAcquirer,
} from './claim-proof.js';
import {
  isClaimProofResponseToken,
  readClaimProofResponseToken,
} from './claim-proof-response.js';
import { OrganizationProofService } from './organization-proof.js';
import { MemberService } from './member-service.js';
import { publicReadRouter } from './public-read.js';
import { NEED_KINDS, SUGGESTIONS_PER_NETWORK_PER_DAY } from './database.js';
import { FixtureRelationJudge, IdeaFinder, OllamaRelationJudge, type RelationJudge } from './finder.js';
import { EmbeddingIndexer, FixtureEmbeddingProvider, OllamaEmbeddingProvider, type EmbeddingProvider } from './embeddings.js';
import { CONNECTION_INTENTS, ConnectionService } from './connections.js';
import { AgentAccess } from './agent-access.js';
import { ContactNotifier, createMailSender, type MailSender } from './contact-mail.js';

export type AppDependencies = {
  config?: AppConfig;
  database?: IdeaDatabase;
  acquirer?: SourceAcquirer;
  ai?: AiProvider;
  authenticator?: IdentityAuthenticator;
  claimProofAcquirer?: ClaimProofAcquirer;
  claimProofResponseToken?: () => string | null;
  embeddings?: EmbeddingProvider;
  mail?: MailSender | null;
  relationJudge?: RelationJudge;
  startProcessor?: boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const submissionBodySchema = z.object({
  url: z.string().trim().min(1).max(2048),
}).strict();
const sourceRelationSchema = z.enum(['own', 'found']);
const memberSubmissionSchema = submissionBodySchema.extend({ relation: sourceRelationSchema.optional() });
const relationBodySchema = z.object({ relation: sourceRelationSchema }).strict();
const activationBodySchema = z.object({
  termsAccepted: z.literal(true),
  privacyAcknowledged: z.literal(true),
  adultDeclared: z.literal(true),
  versions: z.object({
    terms: z.string().trim().min(1).max(120),
    privacy: z.string().trim().min(1).max(120),
    adult: z.string().trim().min(1).max(120),
  }).strict(),
}).strict();
const creatorClaimSchema = z.object({
  role: z.literal('creator').optional(),
  claimantActorId: z.string().uuid().optional(),
}).strict();
const emptyMutationSchema = z.object({}).strict();
const ideaEditSchema = z.object({
  title: z.string().trim().min(3).max(90),
  summary: z.string().trim().min(12).max(280),
  tags: z.array(z.string().trim().min(1).max(28)).max(6),
  country: z.string().trim().regex(/^[A-Z]{2}$/).nullable(),
  city: z.string().trim().min(2).max(80).nullable(),
}).strict();
const needsSchema = z.object({ needs: z.array(z.enum(NEED_KINDS)).max(NEED_KINDS.length) }).strict();
const matchingSchema = z.object({ enabled: z.boolean() }).strict();
const connectionRequestSchema = z.object({
  recipientIdeaId: z.string().trim().min(1).max(80),
  requesterIdeaId: z.string().trim().min(1).max(80).nullable().default(null),
  intent: z.enum(CONNECTION_INTENTS),
  message: z.string().trim().max(500).nullable().default(null),
}).strict();
const connectionActionSchema = z.enum(['accept', 'decline', 'block', 'report', 'withdraw', 'revoke']);
const deviceStartSchema = z.object({ clientLabel: z.string().trim().min(1).max(60) }).strict();
const devicePollSchema = z.object({ deviceCode: z.string().trim().min(20).max(80) }).strict();
const claimTransferSchema = z.object({ targetActorId: z.string().uuid() }).strict();
const claimAppealSchema = z.object({
  reason: z.enum(['decision_incorrect', 'new_evidence', 'control_restored', 'other']),
}).strict();
const accountAppealSchema = z.object({
  reason: z.enum(['decision_incorrect', 'new_evidence', 'account_secured', 'other']),
}).strict();
const organizationSchema = z.object({ displayName: z.string().trim().min(1).max(120) }).strict();
const organizationMemberSchema = z.object({
  memberActorId: z.string().uuid(),
  role: z.enum(['owner', 'admin']),
}).strict();
const organizationVerificationSchema = z.object({ domain: z.string().trim().min(3).max(253) }).strict();
const ideaReportSchema = z.object({
  kind: z.enum(['personal_data', 'incorrect', 'rights', 'illegal', 'other']),
  details: z.string().trim().max(1000).optional(),
  email: z.union([z.string().trim().email().max(254), z.literal('')]).optional(),
  name: z.string().trim().min(1).max(160).optional(),
  goodFaith: z.boolean().optional(),
  sensitiveOffence: z.boolean().optional(),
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

function relativeReturnTo(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/';
  try {
    const parsed = new URL(value, 'https://return.ideamap.invalid');
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '/';
  }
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
  const authenticator = dependencies.authenticator ?? createIdentityAuthenticator(config);
  const csrf = new CsrfService(config);
  const events = new EventStream(database);
  const processor = new SubmissionProcessor(database, acquirer, ai, events, abuse, config);
  const members = new MemberService(database, abuse, config);
  const proofAcquirer = dependencies.claimProofAcquirer ?? new BoundedClaimProofFetcher(config);
  const claimProofResponseToken = dependencies.claimProofResponseToken ?? readClaimProofResponseToken;
  const claimProofs = new ClaimProofService(database, proofAcquirer);
  const organizationProofs = new OrganizationProofService(database, proofAcquirer);
  const embeddingProvider = dependencies.embeddings
    ?? (config.fixtureMode ? new FixtureEmbeddingProvider() : new OllamaEmbeddingProvider(config));
  const indexer = new EmbeddingIndexer(database, embeddingProvider, config.fixtureMode ? 2000 : 30_000);
  const mailSender = dependencies.mail !== undefined ? dependencies.mail : createMailSender(config);
  const connections = new ConnectionService(database, mailSender !== null);
  const notifier = new ContactNotifier(connections, mailSender, config.publicOrigin);
  const finder = new IdeaFinder(
    database,
    embeddingProvider,
    dependencies.relationJudge ?? (config.fixtureMode ? new FixtureRelationJudge() : new OllamaRelationJudge(config)),
  );
  const agentAccess = new AgentAccess(database, config.secret);
  const app = express();

  if (config.trustProxy) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        workerSrc: ["'self'", 'blob:'],
        connectSrc: ["'self'"],
        frameSrc: ["'none'"],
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

  app.get(CLAIM_PROOF_PATH, (request, response) => {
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

  app.use(publicReadRouter(
    database,
    config,
    (request) => clientAddress(request, config.trustProxy),
    (ideaId) => connections.contactBlocker(ideaId, null) === null,
    finder,
  ));

  app.post('/api/submissions', async (request, response, next) => {
    try {
      throw new AppError(
        'AUTH_REQUIRED',
        'Sign in with a verified account to publish, or suggest the link at /api/suggestions without an account.',
        401,
      );
    } catch (error) {
      next(error);
    }
  });

  // Account-free link suggestions: approved at once and read by the same local AI gate as member submissions,
  // which rejects spam, vague text and unsupported claims. The operator can still list and reject them.
  app.post('/api/suggestions', async (request, response, next) => {
    try {
      const body = submissionBodySchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', 'Provide exactly one URL.', 400);
      const url = normalizePublicUrl(body.data.url);
      const clientKey = deriveClientKey(clientAddress(request, config.trustProxy), config.secret);
      const now = Date.now();
      if (database.findSubmissionByUrl(url.toString()) || database.findPendingSuggestionByUrl(url.toString())) {
        abuse.addAbuse(clientKey, 1, now);
        throw new AppError('DUPLICATE_SUBMISSION', 'This source has already been submitted or suggested.', 409);
      }
      if (database.countRecentSuggestions(clientKey, now - DAY_MS) >= SUGGESTIONS_PER_NETWORK_PER_DAY) {
        throw new AppError('RATE_LIMITED', 'The daily suggestion limit for this network has been reached.', 429, 3600);
      }
      if (database.countActiveQueue() >= config.queueLimit) {
        throw new AppError('QUEUE_FULL', 'The local processing queue is full. Try again later.', 503, 60);
      }
      abuse.checkAndConsume(clientKey, now);
      const suggestion = database.createAnonymousSuggestion(url.toString(), url.hostname, clientKey, now);
      const review = database.reviewAnonymousSuggestion(suggestion.id, 'approve', now);
      processor.wake();
      const settled = 'suggestion' in review ? review.suggestion : suggestion;
      response.status(202).json({ suggestion: { id: settled.id, status: settled.status } });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/suggestions/:id', (request, response, next) => {
    try {
      const suggestion = database.getAnonymousSuggestion(String(request.params.id));
      if (!suggestion) throw new AppError('NOT_FOUND', 'Suggestion not found.', 404);
      const submission = suggestion.submissionId ? database.getSubmissionRow(suggestion.submissionId) : undefined;
      const ideas = submission?.status === 'published' ? database.ideasForSubmission(submission.id) : [];
      response.json({
        suggestion: {
          id: suggestion.id,
          status: suggestion.status,
          processing: submission?.status ?? null,
          ideas: ideas.map((idea) => ({ id: idea.id, title: idea.title })),
        },
      });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/ideas/:id/reports', async (request, response, next) => {
    try {
      const body = ideaReportSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Invalid report.', 400);
      const address = clientAddress(request, config.trustProxy);
      const clientKey = deriveClientKey(address, config.secret);
      const now = Date.now();
      if (database.countRecentReports(clientKey, now - 60 * 60 * 1000) >= 3) {
        throw new AppError('RATE_LIMITED', 'The hourly report limit has been reached.', 429, 3600);
      }
      if (database.hasRecentReport(String(request.params.id), clientKey, now - 24 * 60 * 60 * 1000)) {
        throw new AppError('DUPLICATE_REPORT', 'A report for this idea was already received from this network.', 409);
      }
      const report = database.createIdeaReport(String(request.params.id), clientKey, {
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

  const accountContext = async (request: Request) => {
    const identity = await authenticator.authenticate(request);
    const actor = database.upsertActor(identity);
    return { identity, actor };
  };

  /**
   * The same member actions serve the browser (Cloudflare Access session, CSRF header on changes) and programs the
   * member approved (personal access token on /api/agent/*, no cookies, so no CSRF).
   */
  const memberContext = async (request: Request, mutation: boolean) => {
    if (request.path.startsWith('/api/agent/')) {
      const identity = agentAccess.authenticate(request);
      return { identity, actor: database.upsertActor(identity) };
    }
    const context = await accountContext(request);
    if (mutation) csrf.assertMutation(request, context.identity);
    return context;
  };

  const accountPayload = (identity: AccessIdentity, actor: ReturnType<IdeaDatabase['upsertActor']>) => ({
    session: {
      ...members.session(actor, identity),
      csrfToken: csrf.issue(identity),
      openContactRequests: connections.openRequests(actor.id),
    },
  });

  const privateClaim = (claimId: string, actorId: string) => {
    const claim = database.listProjectClaimsForActor(actorId).find((candidate) => candidate.id === claimId);
    if (!claim) throw new AppError('NOT_FOUND', 'Claim not found.', 404);
    return claim;
  };

  const trustActionFailed = (
    error: unknown,
    code: 'CLAIM_ACTION_NOT_ALLOWED' | 'CLAIM_TRANSFER_NOT_ALLOWED' | 'APPEAL_NOT_ALLOWED'
      | 'ORGANIZATION_ACTION_NOT_ALLOWED',
    message: string,
  ): never => {
    if (error instanceof AppError) throw error;
    throw new AppError(code, message, 409);
  };

  const getAccountSession: express.RequestHandler = async (request, response, next) => {
    try {
      const { identity, actor } = await accountContext(request);
      if (request.query.returnTo !== undefined && request.accepts('html')) {
        response.redirect(303, relativeReturnTo(request.query.returnTo));
        return;
      }
      response.json(accountPayload(identity, actor));
    } catch (error) {
      next(error);
    }
  };
  app.get('/api/account/session', getAccountSession);
  app.get('/api/account/me', getAccountSession);

  app.get('/api/account/appeals', async (request, response, next) => {
    try {
      const { identity, actor } = await accountContext(request);
      members.session(actor, identity);
      response.json({ appeals: database.listModerationAppealsForActor(actor.id) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/appeals', async (request, response, next) => {
    try {
      const body = accountAppealSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Select a bounded appeal reason.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      const session = members.session(actor, identity);
      if (session.account.status !== 'suspended') {
        throw new AppError('APPEAL_NOT_ALLOWED', 'This account has no appealable restriction.', 409);
      }
      let appeal;
      try {
        appeal = database.createModerationAppeal(
          'account', actor.id, actor.id, body.data.reason,
        );
      } catch (error) {
        trustActionFailed(error, 'APPEAL_NOT_ALLOWED', 'This account restriction cannot be appealed.');
      }
      response.status(202).json({ appeal });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/activation', async (request, response, next) => {
    try {
      const body = activationBodySchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', 'Accept all current account policies.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      members.activate(actor, identity, body.data.versions);
      response.json(accountPayload(identity, actor));
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/account/me', async (request, response, next) => {
    try {
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      database.deleteActorData(actor.id);
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/account/organizations', async (request, response, next) => {
    try {
      const { identity, actor } = await accountContext(request);
      members.session(actor, identity);
      response.json({ organizations: database.listOrganizationsForMember(actor.id) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/organizations', async (request, response, next) => {
    try {
      const body = organizationSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Provide an organization name.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      members.requirePublishable(actor, identity);
      let organization;
      try {
        organization = database.createOrganization(actor.id, body.data.displayName);
      } catch (error) {
        trustActionFailed(error, 'ORGANIZATION_ACTION_NOT_ALLOWED', 'The organization cannot be created.');
      }
      response.status(201).json({ organization });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/organizations/:id/members', async (request, response, next) => {
    try {
      const body = organizationMemberSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Provide an active member and organization role.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      members.requirePublishable(actor, identity);
      try {
        database.addOrganizationMember(
          String(request.params.id),
          body.data.memberActorId,
          body.data.role,
          actor.id,
        );
      } catch (error) {
        trustActionFailed(error, 'ORGANIZATION_ACTION_NOT_ALLOWED', 'The organization membership cannot be changed.');
      }
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/organizations/:id/verifications', async (request, response, next) => {
    try {
      const body = organizationVerificationSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Provide a valid organization domain.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      members.requirePublishable(actor, identity);
      response.status(201).json(organizationProofs.issue(String(request.params.id), actor.id, body.data.domain));
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/organization-verifications/:id/verify', async (request, response, next) => {
    try {
      const body = emptyMutationSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Organization verification does not accept fields.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      members.requirePublishable(actor, identity);
      const verification = await organizationProofs.verify(String(request.params.id), actor.id);
      response.json({ verification });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/ideas/:id/claims', async (request, response, next) => {
    try {
      const body = creatorClaimSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Invalid creator claim.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      members.requirePublishable(actor, identity);
      let claim;
      try {
        claim = database.createProjectClaim(
          String(request.params.id),
          body.data.claimantActorId ?? actor.id,
          actor.id,
        );
      } catch (error) {
        trustActionFailed(error, 'CLAIM_ACTION_NOT_ALLOWED', 'This claim cannot be created for the selected controller.');
      }
      if (!claim) throw new AppError('NOT_FOUND', 'Idea not found.', 404);
      response.status(202).json({ claim });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/account/claims', async (request, response, next) => {
    try {
      const { identity, actor } = await accountContext(request);
      members.requirePublishable(actor, identity);
      response.json({ claims: database.listProjectClaimsForActor(actor.id) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/claims/:id/challenge', async (request, response, next) => {
    try {
      const body = emptyMutationSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Claim challenge does not accept fields.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      members.requirePublishable(actor, identity);
      response.status(201).json(claimProofs.issue(String(request.params.id), actor.id));
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/claims/:id/verify', async (request, response, next) => {
    try {
      const body = emptyMutationSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Claim verification does not accept fields.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      members.requirePublishable(actor, identity);
      const result = await claimProofs.verify(String(request.params.id), actor.id);
      response.status(result.outcome === 'verified' ? 200 : 202).json(result);
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/account/claims/:id', async (request, response, next) => {
    try {
      const body = emptyMutationSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Claim withdrawal does not accept fields.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      members.session(actor, identity);
      const current = privateClaim(String(request.params.id), actor.id);
      const status = current.status === 'verified'
        ? 'revoked' as const
        : ['pending', 'needs_reverification'].includes(current.status)
          ? 'withdrawn' as const
          : null;
      if (!status) throw new AppError('CLAIM_ACTION_NOT_ALLOWED', 'Only an active or pending claim can be withdrawn.', 409);
      let claim;
      try {
        claim = database.setProjectClaimStatus(
          current.id,
          status,
          status === 'revoked' ? 'controller_revoked' : 'controller_withdrew',
          'member',
          actor.id,
        );
      } catch (error) {
        trustActionFailed(error, 'CLAIM_ACTION_NOT_ALLOWED', 'The claim can no longer be withdrawn.');
      }
      response.json({ action: status, claim });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/claims/:id/appeals', async (request, response, next) => {
    try {
      const body = claimAppealSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Select a bounded appeal reason.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      members.session(actor, identity);
      const claim = privateClaim(String(request.params.id), actor.id);
      if (!['rejected', 'revoked', 'needs_reverification'].includes(claim.status)) {
        throw new AppError('APPEAL_NOT_ALLOWED', 'This claim has no appealable decision.', 409);
      }
      let appeal;
      try {
        appeal = database.createModerationAppeal('claim', claim.id, actor.id, body.data.reason);
      } catch (error) {
        trustActionFailed(error, 'APPEAL_NOT_ALLOWED', 'The claim decision cannot be appealed by this account.');
      }
      response.status(202).json({ appeal });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/account/claim-transfers', async (request, response, next) => {
    try {
      const { identity, actor } = await accountContext(request);
      members.session(actor, identity);
      response.json({ transfers: database.listClaimTransfersForActor(actor.id) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/claims/:id/transfers', async (request, response, next) => {
    try {
      const body = claimTransferSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'A valid transfer target is required.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      members.requirePublishable(actor, identity);
      const claim = privateClaim(String(request.params.id), actor.id);
      let transfer;
      try {
        const now = Date.now();
        transfer = database.createClaimTransfer(
          claim.id,
          body.data.targetActorId,
          actor.id,
          now + 7 * 24 * 60 * 60 * 1000,
          now,
        );
      } catch (error) {
        trustActionFailed(error, 'CLAIM_TRANSFER_NOT_ALLOWED', 'This verified claim cannot be transferred to that account.');
      }
      response.status(202).json({ transfer });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/claim-transfers/:id/accept', async (request, response, next) => {
    try {
      const body = claimTransferSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'A valid transfer target is required.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      members.requirePublishable(actor, identity);
      let claim;
      try {
        claim = database.acceptClaimTransfer(String(request.params.id), body.data.targetActorId, actor.id);
      } catch (error) {
        trustActionFailed(error, 'CLAIM_TRANSFER_NOT_ALLOWED', 'This transfer cannot be accepted by the current account.');
      }
      response.json({ claim });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/claim-transfers/:id/decline', async (request, response, next) => {
    try {
      const body = claimTransferSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'A valid transfer target is required.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      members.session(actor, identity);
      try {
        database.declineClaimTransfer(String(request.params.id), body.data.targetActorId, actor.id);
      } catch (error) {
        trustActionFailed(error, 'CLAIM_TRANSFER_NOT_ALLOWED', 'This transfer cannot be declined by the current account.');
      }
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/account/claim-transfers/:id', async (request, response, next) => {
    try {
      const body = emptyMutationSchema.safeParse(request.body ?? {});
      if (!body.success) throw new AppError('INVALID_INPUT', 'Transfer cancellation does not accept fields.', 400);
      const { identity, actor } = await accountContext(request);
      csrf.assertMutation(request, identity);
      members.session(actor, identity);
      try {
        database.cancelClaimTransfer(String(request.params.id), actor.id);
      } catch (error) {
        trustActionFailed(error, 'CLAIM_TRANSFER_NOT_ALLOWED', 'This transfer cannot be cancelled by the current account.');
      }
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.post(['/api/account/submissions', '/api/agent/submissions'], async (request, response, next) => {
    try {
      const body = memberSubmissionSchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', 'Provide exactly one URL, and optionally relation "own" or "found".', 400);
      const { identity, actor } = await memberContext(request, true);
      members.requirePublishable(actor, identity);
      const url = normalizePublicUrl(body.data.url);
      const address = clientAddress(request, config.trustProxy);
      const key = deriveClientKey(address, config.secret);
      const submission = members.queueSubmission({
        actor,
        identity,
        canonicalUrl: url.toString(),
        sourceDomain: url.hostname,
        clientKey: key,
        relation: body.data.relation ?? null,
      });
      processor.wake();
      response.status(202).json({ submission: { id: submission.id, status: submission.status } });
    } catch (error) {
      next(error);
    }
  });

  app.put(['/api/account/submissions/:id/relation', '/api/agent/submissions/:id/relation'], async (request, response, next) => {
    try {
      const body = relationBodySchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', 'Send { "relation": "own" } or { "relation": "found" }.', 400);
      const { identity, actor } = await memberContext(request, true);
      members.requirePublishable(actor, identity);
      response.json({ relation: connections.setSourceRelation(String(request.params.id), actor.id, body.data.relation) });
    } catch (error) {
      next(error);
    }
  });

  app.get(['/api/account/submissions/:id', '/api/agent/submissions/:id'], async (request, response, next) => {
    try {
      const { identity, actor } = await memberContext(request, false);
      members.requirePublishable(actor, identity);
      const row = database.getSubmissionForActor(String(request.params.id), actor.id);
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

  app.get(['/api/account/submissions', '/api/agent/submissions'], async (request, response, next) => {
    try {
      const { identity, actor } = await memberContext(request, false);
      members.session(actor, identity);
      response.setHeader('Cache-Control', 'no-store');
      response.json({
        submissions: database.listSubmissionsForActor(actor.id),
        managedIdeas: database.listManagedIdeasForActor(actor.id),
      });
    } catch (error) {
      next(error);
    }
  });

  const ideaActionFailed = (error: unknown): never => {
    if (error instanceof AppError) throw error;
    const code = error instanceof Error ? error.message : '';
    if (code === 'refresh_pending') throw new AppError('REFRESH_PENDING', 'This source is already being read again.', 409);
    if (code === 'city_unknown') throw new AppError('INVALID_INPUT', 'That city is not known in this country. Check the spelling or leave the city empty.', 400);
    if (code === 'city_without_country') throw new AppError('INVALID_INPUT', 'Choose a country for the city.', 400);
    if (code === 'not_published') throw new AppError('IDEA_ACTION_NOT_ALLOWED', 'Only published ideas can be changed. Restore it first.', 409);
    throw new AppError('IDEA_ACTION_NOT_ALLOWED', 'Only the person who submitted this idea, or its verified creator, can change it.', 403);
  };

  /** Managing an idea needs an active account; a suspended member keeps read access to their list only. */
  const ideaManager = async (request: Request) => {
    const { identity, actor } = await memberContext(request, true);
    members.requirePublishable(actor, identity);
    return actor;
  };

  app.patch(['/api/account/ideas/:id', '/api/agent/ideas/:id'], async (request, response, next) => {
    try {
      const body = ideaEditSchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', 'Title 3-90, summary 12-280 characters, at most 6 tags.', 400);
      const actor = await ideaManager(request);
      let idea;
      try {
        idea = database.editIdea(String(request.params.id), actor.id, {
          ...body.data,
          tags: [...new Set(body.data.tags.map((tag) => tag.toLowerCase()))],
        });
      } catch (error) {
        ideaActionFailed(error);
      }
      response.json({ idea });
    } catch (error) {
      next(error);
    }
  });

  app.post(['/api/account/ideas/:id/refresh', '/api/agent/ideas/:id/refresh'], async (request, response, next) => {
    try {
      if (!emptyMutationSchema.safeParse(request.body ?? {}).success) throw new AppError('INVALID_INPUT', 'No body expected.', 400);
      const actor = await ideaManager(request);
      if (database.countRecentRefreshes(actor.id, Date.now() - 24 * 60 * 60 * 1000) >= 10) {
        throw new AppError('MEMBER_RATE_LIMITED', 'You can request 10 new readings per day.', 429, 3600);
      }
      if (database.countActiveQueue() >= config.queueLimit) {
        throw new AppError('QUEUE_FULL', 'The local processing queue is full. Try again later.', 503, 60);
      }
      let refresh;
      try {
        refresh = database.requestRefresh(String(request.params.id), actor.id);
      } catch (error) {
        ideaActionFailed(error);
      }
      processor.wake();
      response.status(202).json({ refresh });
    } catch (error) {
      next(error);
    }
  });

  app.post(['/api/account/ideas/:id/withdraw', '/api/agent/ideas/:id/withdraw'], async (request, response, next) => {
    try {
      if (!emptyMutationSchema.safeParse(request.body ?? {}).success) throw new AppError('INVALID_INPUT', 'No body expected.', 400);
      const actor = await ideaManager(request);
      try {
        if (!database.withdrawIdea(String(request.params.id), actor.id)) {
          throw new AppError('IDEA_ACTION_NOT_ALLOWED', 'This idea is not published.', 409);
        }
      } catch (error) {
        ideaActionFailed(error);
      }
      response.json({ idea: database.getMemberIdea(String(request.params.id), actor.id) });
    } catch (error) {
      next(error);
    }
  });

  app.post(['/api/account/ideas/:id/restore', '/api/agent/ideas/:id/restore'], async (request, response, next) => {
    try {
      if (!emptyMutationSchema.safeParse(request.body ?? {}).success) throw new AppError('INVALID_INPUT', 'No body expected.', 400);
      const actor = await ideaManager(request);
      try {
        if (!database.restoreIdea(String(request.params.id), actor.id)) {
          throw new AppError('IDEA_ACTION_NOT_ALLOWED', 'Only an idea you withdrew yourself can be restored.', 409);
        }
      } catch (error) {
        ideaActionFailed(error);
      }
      response.json({ idea: database.getMemberIdea(String(request.params.id), actor.id) });
    } catch (error) {
      next(error);
    }
  });

  app.put(['/api/account/ideas/:id/needs', '/api/agent/ideas/:id/needs'], async (request, response, next) => {
    try {
      const body = needsSchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', `Needs must be a list of: ${NEED_KINDS.join(', ')}.`, 400);
      const actor = await ideaManager(request);
      response.json({ needs: connections.setIdeaNeeds(String(request.params.id), actor.id, body.data.needs) });
    } catch (error) {
      next(error);
    }
  });

  app.put(['/api/account/ideas/:id/matching', '/api/agent/ideas/:id/matching'], async (request, response, next) => {
    try {
      const body = matchingSchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', 'Send { "enabled": true|false }.', 400);
      const actor = await ideaManager(request);
      connections.setIdeaMatching(String(request.params.id), actor.id, body.data.enabled);
      response.json({ matching: connections.ideaMatchingEnabled(String(request.params.id)) });
    } catch (error) {
      next(error);
    }
  });

  app.get(['/api/account/matching', '/api/agent/matching'], async (request, response, next) => {
    try {
      const { identity, actor } = await memberContext(request, false);
      members.requirePublishable(actor, identity);
      response.setHeader('Cache-Control', 'no-store');
      const own = connections.ownIdeaIds(actor.id);
      response.json({
        enabled: connections.actorMatchingEnabled(actor.id),
        ideas: own.map((id) => ({ id, matching: connections.ideaMatchingEnabled(id), needs: database.activeNeeds(id) })),
        matches: connections.matchesFor(actor.id),
        contactEmail: connections.contactEmail(actor.id),
      });
    } catch (error) {
      next(error);
    }
  });

  app.put('/api/account/matching', async (request, response, next) => {
    try {
      const body = matchingSchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', 'Send { "enabled": true|false }.', 400);
      const { identity, actor } = await memberContext(request, true);
      members.requirePublishable(actor, identity);
      connections.setActorMatching(actor.id, body.data.enabled);
      response.json({ enabled: connections.actorMatchingEnabled(actor.id) });
    } catch (error) {
      next(error);
    }
  });

  app.put('/api/account/contact-email', async (request, response, next) => {
    try {
      const body = matchingSchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', 'Send { "enabled": true|false }.', 400);
      const { identity, actor } = await memberContext(request, true);
      members.session(actor, identity);
      connections.setContactEmail(actor.id, body.data.enabled);
      response.json({ contactEmail: connections.contactEmail(actor.id) });
    } catch (error) {
      next(error);
    }
  });

  // Contact requests are sent and answered by people in the browser only; agents may read them but not send.
  app.get(['/api/account/connections', '/api/agent/connections'], async (request, response, next) => {
    try {
      const { identity, actor } = await memberContext(request, false);
      members.session(actor, identity);
      response.setHeader('Cache-Control', 'no-store');
      response.json({ connections: connections.list(actor.id) });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/account/ideas/:id/contact', async (request, response, next) => {
    try {
      const { actor } = await accountContext(request);
      const reason = connections.contactBlocker(String(request.params.id), actor.id);
      response.setHeader('Cache-Control', 'no-store');
      response.json({
        available: reason === null,
        reason,
        makerVerified: connections.makerVerified(String(request.params.id)),
        ownIdeas: connections.ownIdeaIds(actor.id).map((id) => ({ id, title: database.getPublicIdea(id)?.title ?? id })),
      });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/connections', async (request, response, next) => {
    try {
      const body = connectionRequestSchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', 'Choose what you are asking for; the note may have up to 500 characters.', 400);
      const { identity, actor } = await memberContext(request, true);
      members.requirePublishable(actor, identity);
      const connection = connections.request({
        requesterId: actor.id,
        recipientIdeaId: body.data.recipientIdeaId,
        requesterIdeaId: body.data.requesterIdeaId,
        intent: body.data.intent,
        message: body.data.message || null,
      });
      notifier.wake();
      response.status(201).json({ connection });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/connections/:id/:action', async (request, response, next) => {
    try {
      const action = connectionActionSchema.safeParse(request.params.action);
      if (!action.success) throw new AppError('NOT_FOUND', 'Route not found.', 404);
      if (!emptyMutationSchema.safeParse(request.body ?? {}).success) throw new AppError('INVALID_INPUT', 'No body expected.', 400);
      const { identity, actor } = await memberContext(request, true);
      members.session(actor, identity);
      response.json({ connection: connections.respond(actor.id, String(request.params.id), action.data) });
    } catch (error) {
      next(error);
    }
  });

  // Device login for programs (RFC 8628 in spirit): start and poll are public, the decision needs the browser session.
  app.post('/api/device/start', (request, response, next) => {
    try {
      const body = deviceStartSchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', 'Name the program in clientLabel (1-60 characters).', 400);
      const started = agentAccess.startDevice(
        body.data.clientLabel,
        deriveClientKey(clientAddress(request, config.trustProxy), config.secret),
      );
      const origin = config.publicOrigin.replace(/\/+$/, '');
      response.setHeader('Cache-Control', 'no-store');
      response.status(201).json({
        ...started,
        verificationUri: `${origin}/connect`,
        verificationUriComplete: `${origin}/connect?code=${encodeURIComponent(started.userCode)}`,
      });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/device/token', (request, response, next) => {
    try {
      const body = devicePollSchema.safeParse(request.body);
      if (!body.success) throw new AppError('INVALID_INPUT', 'Send the deviceCode from /api/device/start.', 400);
      response.setHeader('Cache-Control', 'no-store');
      response.json(agentAccess.pollDevice(body.data.deviceCode));
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/account/device/:code', async (request, response, next) => {
    try {
      await accountContext(request);
      response.setHeader('Cache-Control', 'no-store');
      response.json({ device: agentAccess.describeDevice(request.params.code) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/account/device/:code/:decision', async (request, response, next) => {
    try {
      const decision = request.params.decision;
      if (decision !== 'approve' && decision !== 'deny') throw new AppError('NOT_FOUND', 'Route not found.', 404);
      const { identity, actor } = await memberContext(request, true);
      if (decision === 'approve') members.requirePublishable(actor, identity);
      response.json({ device: agentAccess.decideDevice(request.params.code, actor.id, identity, decision === 'approve') });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/account/tokens', async (request, response, next) => {
    try {
      const { actor } = await accountContext(request);
      response.setHeader('Cache-Control', 'no-store');
      response.json({ tokens: agentAccess.listTokens(actor.id) });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/account/tokens/:id', async (request, response, next) => {
    try {
      const { actor } = await memberContext(request, true);
      if (!agentAccess.revokeToken(actor.id, String(request.params.id))) throw new AppError('NOT_FOUND', 'Token not found.', 404);
      response.json({ revoked: true });
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/agent/token', (request, response, next) => {
    try {
      agentAccess.authenticate(request);
      response.json({ revoked: agentAccess.revokePresented(request) });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/agent/me', async (request, response, next) => {
    try {
      const { identity, actor } = await memberContext(request, false);
      const session = members.session(actor, identity);
      response.json({ email: identity.email, account: session.account.status, canPublish: session.canPublish });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/submissions/:id', (request, response, next) => {
    try {
      const row = database.getSubmissionRow(String(request.params.id));
      if (!row) throw new AppError('NOT_FOUND', 'Submission not found.', 404);
      if (database.submissionActorId(row.id)) throw new AppError('NOT_FOUND', 'Submission not found.', 404);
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
  const runRetention = () => {
    database.applyRetention(retentionPolicy);
    connections.applyRetention();
    agentAccess.applyRetention();
  };
  runRetention();
  const retentionTimer = setInterval(runRetention, 6 * 60 * 60 * 1000);
  retentionTimer.unref();
  // Operator commands (approved suggestions, operator ingest) queue work from another process; pick it up.
  const queueTimer = setInterval(() => {
    processor.wake();
    notifier.wake();
  }, 60 * 1000);
  queueTimer.unref();
  if (dependencies.startProcessor !== false) {
    processor.start();
    indexer.start();
    notifier.wake();
  }

  return {
    app,
    config,
    database,
    processor,
    events,
    indexer,
    connections,
    notifier,
    agentAccess,
    members,
    async close() {
      clearInterval(retentionTimer);
      clearInterval(queueTimer);
      processor.stop();
      indexer.stop();
      await processor.idle();
      await indexer.idle();
      await notifier.idle();
      events.close();
      database.close();
    },
  };
}
