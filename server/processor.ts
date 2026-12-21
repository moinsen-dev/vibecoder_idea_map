import { PROMPT_VERSION, type AiProvider } from './ai.js';
import type { AppConfig } from './config.js';
import type { IdeaDatabase } from './database.js';
import { AppError } from './errors.js';
import type { EventStream } from './events.js';
import { extractReadableDocument } from './extract.js';
import type { SourceAcquirer } from './fetcher.js';
import type { AbuseGuard } from './abuse.js';
import { createHash } from 'node:crypto';

export class SubmissionProcessor {
  private draining = false;
  private stopped = false;
  private idleResolvers: Array<() => void> = [];

  constructor(
    private readonly database: IdeaDatabase,
    private readonly acquirer: SourceAcquirer,
    private readonly ai: AiProvider,
    private readonly events: EventStream,
    private readonly abuse: AbuseGuard,
    private readonly config: Pick<AppConfig, 'globalDailyInferenceLimit' | 'ollamaModel'>,
  ) {
    this.database.recoverInterruptedSubmissions();
  }

  start(): void {
    this.stopped = false;
    this.wake();
  }

  wake(): void {
    if (this.draining || this.stopped) return;
    this.draining = true;
    queueMicrotask(() => void this.drain());
  }

  stop(): void {
    this.stopped = true;
  }

  async idle(): Promise<void> {
    if (!this.draining && this.database.countActiveQueue() === 0) return;
    await new Promise<void>((resolve) => this.idleResolvers.push(resolve));
  }

  /** Re-reads a published source on its manager's request; failures never touch the published ideas. */
  private async refresh(id: string, canonicalUrl: string): Promise<void> {
    this.database.setRefreshStatus(id, 'processing');
    try {
      const source = await this.acquirer.acquire(new URL(canonicalUrl));
      const document = extractReadableDocument(source);
      if (!this.database.consumeInference(Date.now(), this.config.globalDailyInferenceLimit)) {
        throw new AppError('DAILY_INFERENCE_LIMIT', 'The local daily AI capacity has been reached.', 503);
      }
      const output = await this.ai.analyze(document);
      if (output.decision !== 'publish') {
        this.database.setRefreshStatus(id, 'unchanged', output.reason_code);
        return;
      }
      this.database.applyRefresh(id, output, Date.now(), {
        modelName: this.config.ollamaModel,
        promptVersion: PROMPT_VERSION,
        extractorVersion: 'readability-v1',
        sourceFingerprint: createHash('sha256').update(document.text).digest('hex'),
      });
    } catch (error) {
      const code = error instanceof AppError ? error.code.toLowerCase() : 'internal_error';
      this.database.setRefreshStatus(id, 'failed', code);
    }
  }

  private async drain(): Promise<void> {
    try {
      while (!this.stopped) {
        const submission = this.database.nextQueuedSubmission();
        if (!submission) {
          const refresh = this.database.nextRefreshRequest();
          if (!refresh) break;
          await this.refresh(refresh.id, refresh.canonical_url);
          continue;
        }
        this.database.setSubmissionStatus(submission.id, 'processing');
        try {
          const source = await this.acquirer.acquire(new URL(submission.canonical_url));
          const document = extractReadableDocument(source);
          if (!this.database.consumeInference(Date.now(), this.config.globalDailyInferenceLimit)) {
            throw new AppError('DAILY_INFERENCE_LIMIT', 'The local daily AI capacity has been reached.', 503);
          }
          const output = await this.ai.analyze(document);
          if (output.decision === 'publish') {
            const event = this.database.publish(submission.id, output, Date.now(), {
              modelName: this.config.ollamaModel,
              promptVersion: PROMPT_VERSION,
              extractorVersion: 'readability-v1',
              sourceFingerprint: createHash('sha256').update(document.text).digest('hex'),
            });
            this.abuse.rewardPublication(submission.client_key);
            this.events.publish(event);
          } else {
            const status = output.decision === 'insufficient_content' ? 'insufficient_content' : 'rejected';
            this.database.setSubmissionStatus(submission.id, status, {
              decision: output.decision,
              reasonCode: output.reason_code,
            });
            if (output.is_spam) this.abuse.addAbuse(submission.client_key, 1);
          }
        } catch (error) {
          const appError = error instanceof AppError
            ? error
            : new AppError('INTERNAL_ERROR', 'The submission could not be processed.', 500);
          if (appError.code === 'URL_POLICY_BLOCKED') this.abuse.addAbuse(submission.client_key, 1);
          const aiFailure = new Set(['AI_UNAVAILABLE', 'AI_TIMEOUT', 'INVALID_AI_OUTPUT', 'DAILY_INFERENCE_LIMIT']);
          this.database.setSubmissionStatus(
            submission.id,
            aiFailure.has(appError.code) ? 'ai_unavailable' : appError.code === 'INTERNAL_ERROR' ? 'failed' : 'unreadable',
            { errorCode: appError.code, reasonCode: appError.code.toLowerCase() },
          );
        }
      }
    } finally {
      this.draining = false;
      const resolvers = this.idleResolvers.splice(0);
      resolvers.forEach((resolve) => resolve());
      if (!this.stopped && (this.database.nextQueuedSubmission() || this.database.nextRefreshRequest())) this.wake();
    }
  }
}
