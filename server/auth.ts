import type { Request } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { AppConfig } from './config.js';
import { AppError } from './errors.js';

export type AccessIdentity = {
  provider: 'cloudflare-access';
  issuer: string;
  subject: string;
  email: string;
};

export interface IdentityAuthenticator {
  readonly enabled: boolean;
  authenticate(request: Request): Promise<AccessIdentity>;
}

export function verifiedEmail(value: unknown): string {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError('VERIFIED_EMAIL_REQUIRED', 'A verified email address is required.', 403);
  }
  return email;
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
      const email = verifiedEmail(payload.email);
      return {
        provider: 'cloudflare-access',
        issuer: this.teamDomain,
        subject: payload.sub,
        email,
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('AUTH_INVALID', 'The sign-in token is invalid or expired.', 401);
    }
  }
}

export class FixtureIdentityAuthenticator implements IdentityAuthenticator {
  readonly enabled = true;

  async authenticate(request: Request): Promise<AccessIdentity> {
    const requested = request.get('X-Idea-Map-Fixture-Actor')?.trim().toLowerCase() || 'browser-member';
    if (requested === 'anonymous') throw new AppError('AUTH_REQUIRED', 'Sign in to continue.', 401);
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(requested)) {
      throw new AppError('AUTH_INVALID', 'Invalid fixture identity.', 401);
    }
    return {
      provider: 'cloudflare-access',
      issuer: 'https://fixture.ideamap.local',
      subject: requested,
      email: `${requested}@example.test`,
    };
  }
}

export function createIdentityAuthenticator(
  config: Pick<AppConfig, 'authMode' | 'accessTeamDomain' | 'accessAudience'>,
): IdentityAuthenticator {
  return config.authMode === 'fixture'
    ? new FixtureIdentityAuthenticator()
    : new CloudflareAccessAuthenticator(config);
}
