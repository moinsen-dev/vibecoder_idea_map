import type { Request } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { AppConfig } from './config.js';
import { AppError } from './errors.js';

export type AccessIdentity = {
  provider: 'cloudflare-access';
  issuer: string;
  subject: string;
  email: string | null;
};

export interface IdentityAuthenticator {
  readonly enabled: boolean;
  authenticate(request: Request): Promise<AccessIdentity>;
}

export class CloudflareAccessAuthenticator implements IdentityAuthenticator {
  readonly enabled: boolean;
  private readonly teamDomain: string | null;
  private readonly audience: string | null;
  private readonly jwks: ReturnType<typeof createRemoteJWKSet> | null;

  constructor(config: Pick<AppConfig, 'authMode' | 'accessTeamDomain' | 'accessAudience'>) {
    this.enabled = config.authMode === 'cloudflare';
    this.teamDomain = config.accessTeamDomain;
    this.audience = config.accessAudience;
    this.jwks = this.enabled && this.teamDomain
      ? createRemoteJWKSet(new URL(`${this.teamDomain}/cdn-cgi/access/certs`))
      : null;
  }

  async authenticate(request: Request): Promise<AccessIdentity> {
    if (!this.enabled || !this.teamDomain || !this.audience || !this.jwks) {
      throw new AppError('AUTH_UNAVAILABLE', 'Account access is not configured yet.', 503);
    }
    const token = request.get('Cf-Access-Jwt-Assertion');
    if (!token) throw new AppError('AUTH_REQUIRED', 'Sign in to continue.', 401);
    try {
      const { payload } = await jwtVerify(token, this.jwks, {
        issuer: this.teamDomain,
        audience: this.audience,
        algorithms: ['RS256'],
      });
      if (typeof payload.sub !== 'string' || payload.sub.length < 1) throw new Error('missing subject');
      const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : null;
      return {
        provider: 'cloudflare-access',
        issuer: this.teamDomain,
        subject: payload.sub,
        email,
      };
    } catch {
      throw new AppError('AUTH_INVALID', 'The sign-in token is invalid or expired.', 401);
    }
  }
}
