import { randomUUID } from 'node:crypto';
import type { AppConfig } from './config.js';
import { AppError } from './errors.js';

type SiteverifyResult = {
  success?: boolean;
  hostname?: string;
  action?: string;
};

export interface HumanVerifier {
  readonly required: boolean;
  verify(token: string | undefined, clientIp: string): Promise<void>;
}

export class TurnstileVerifier implements HumanVerifier {
  readonly required: boolean;
  private readonly secret: string | null;
  private readonly hostnames: Set<string>;

  constructor(config: Pick<AppConfig, 'turnstileRequired' | 'turnstileSecret' | 'turnstileHostnames'>) {
    this.required = config.turnstileRequired;
    this.secret = config.turnstileSecret;
    this.hostnames = new Set(config.turnstileHostnames);
  }

  async verify(token: string | undefined, clientIp: string): Promise<void> {
    if (!this.required) return;
    if (!this.secret || !token || token.length > 2048) {
      throw new AppError('HUMAN_CHECK_REQUIRED', 'Complete the human verification and try again.', 403);
    }
    try {
      const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: AbortSignal.timeout(10_000),
        body: new URLSearchParams({
          secret: this.secret,
          response: token,
          remoteip: clientIp,
          idempotency_key: randomUUID(),
        }),
      });
      if (!response.ok) throw new Error(`siteverify ${response.status}`);
      const result = await response.json() as SiteverifyResult;
      if (!result.success || result.action !== 'turnstile-spin-v2'
        || !result.hostname || !this.hostnames.has(result.hostname)) {
        throw new AppError('HUMAN_CHECK_FAILED', 'Human verification failed. Try again.', 403);
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('HUMAN_CHECK_UNAVAILABLE', 'Human verification is temporarily unavailable.', 503);
    }
  }
}
