import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export type Credentials = { baseUrl: string; accessToken: string; expiresAt: string; label: string };
type PendingLogin = { deviceCode: string; userCode: string; url: string; interval: number; expiresAt: number };

export class IdeaMapError extends Error {
  constructor(message: string, readonly status: number, readonly retryAfter?: number) {
    super(message);
  }
}

/**
 * Talks to one Idea Map server. Public reads need nothing; member actions use a personal access token that the
 * member approved in the browser and that is kept in a file only the current user can read.
 */
export class IdeaMapClient {
  private pending: PendingLogin | null = null;

  constructor(
    readonly baseUrl: string,
    private readonly credentialFile = process.env.IDEA_MAP_CREDENTIALS
      ?? join(homedir(), '.config', 'idea-map', 'credentials.json'),
  ) {}

  private async request<T>(path: string, init: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'idea-map-mcp/0.1',
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
    });
    const text = await response.text();
    let body: unknown = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = null; }
    if (!response.ok) {
      const error = (body as { error?: { message?: string } } | null)?.error;
      const message = error?.message
        ?? (response.status >= 300 && response.status < 400 ? 'The server asked for a browser sign-in; this path is not open to programs.' : `HTTP ${response.status}`);
      throw new IdeaMapError(message, response.status, Number(response.headers.get('retry-after')) || undefined);
    }
    return body as T;
  }

  read<T>(path: string): Promise<T> {
    return this.request<T>(path);
  }

  /** Account-free POST to a public endpoint (link suggestions for operator review). */
  post<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>(path, { method: 'POST', body });
  }

  async credentials(): Promise<Credentials | null> {
    try {
      const stored = JSON.parse(await readFile(this.credentialFile, 'utf8')) as Credentials;
      if (stored.baseUrl !== this.baseUrl || Date.parse(stored.expiresAt) < Date.now()) return null;
      return stored;
    } catch {
      return null;
    }
  }

  private async saveCredentials(credentials: Credentials): Promise<void> {
    await mkdir(dirname(this.credentialFile), { recursive: true, mode: 0o700 });
    await writeFile(this.credentialFile, `${JSON.stringify(credentials, null, 2)}\n`, { mode: 0o600 });
    await chmod(this.credentialFile, 0o600);
  }

  /** Starts a device login, or, while one is open, waits up to `waitSeconds` for the member's decision. */
  async signIn(label: string, waitSeconds: number): Promise<
    | { state: 'signed_in'; email: string }
    | { state: 'open_browser'; url: string; userCode: string; expiresInMinutes: number }
    | { state: 'denied' | 'expired' }
  > {
    const existing = await this.credentials();
    if (existing) {
      try {
        const me = await this.member<{ email: string }>('/api/agent/me');
        return { state: 'signed_in', email: me.email };
      } catch {
        // The token was revoked in the browser; start over.
      }
    }
    if (!this.pending || this.pending.expiresAt < Date.now()) {
      const started = await this.request<{
        deviceCode: string; userCode: string; verificationUriComplete: string; expiresIn: number; interval: number;
      }>('/api/device/start', { method: 'POST', body: { clientLabel: label } });
      this.pending = {
        deviceCode: started.deviceCode,
        userCode: started.userCode,
        url: started.verificationUriComplete,
        interval: started.interval,
        expiresAt: Date.now() + started.expiresIn * 1000,
      };
      return { state: 'open_browser', url: this.pending.url, userCode: this.pending.userCode, expiresInMinutes: Math.round(started.expiresIn / 60) };
    }
    const deadline = Date.now() + waitSeconds * 1000;
    for (;;) {
      const pending = this.pending;
      type Poll = { status: string; accessToken?: string; expiresAt?: string };
      const result: Poll = await this.request<Poll>(
        '/api/device/token', { method: 'POST', body: { deviceCode: pending.deviceCode } },
      ).catch((error: unknown) => {
        if (error instanceof IdeaMapError && error.status === 429) return { status: 'pending' } as Poll;
        throw error;
      });
      if (result.status === 'approved' && result.accessToken && result.expiresAt) {
        this.pending = null;
        await this.saveCredentials({ baseUrl: this.baseUrl, accessToken: result.accessToken, expiresAt: result.expiresAt, label });
        const me = await this.member<{ email: string }>('/api/agent/me');
        return { state: 'signed_in', email: me.email };
      }
      if (result.status === 'denied' || result.status === 'expired') {
        this.pending = null;
        return { state: result.status };
      }
      if (Date.now() + pending.interval * 1000 > deadline) {
        return { state: 'open_browser', url: pending.url, userCode: pending.userCode, expiresInMinutes: Math.max(0, Math.round((pending.expiresAt - Date.now()) / 60_000)) };
      }
      await new Promise((resolve) => setTimeout(resolve, pending.interval * 1000));
    }
  }

  async signOut(): Promise<boolean> {
    const credentials = await this.credentials();
    if (credentials) {
      await this.request('/api/agent/token', { method: 'DELETE', token: credentials.accessToken }).catch(() => undefined);
    }
    await rm(this.credentialFile, { force: true });
    this.pending = null;
    return Boolean(credentials);
  }

  async member<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    const credentials = await this.credentials();
    if (!credentials) throw new IdeaMapError('Not signed in. Call the sign_in tool first.', 401);
    try {
      return await this.request<T>(path, { ...init, token: credentials.accessToken });
    } catch (error) {
      if (error instanceof IdeaMapError && error.status === 401) {
        await rm(this.credentialFile, { force: true });
        throw new IdeaMapError('The sign-in is no longer valid (revoked or expired). Call sign_in again.', 401);
      }
      throw error;
    }
  }
}
