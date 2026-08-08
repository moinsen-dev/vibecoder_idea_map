import { afterEach, describe, expect, it, vi } from 'vitest';
import { TurnstileVerifier } from './turnstile.js';

afterEach(() => vi.unstubAllGlobals());

describe('Turnstile verification', () => {
  it('does nothing when the production gate is disabled', async () => {
    const verifier = new TurnstileVerifier({ turnstileRequired: false, turnstileSecret: null, turnstileHostnames: [] });
    await expect(verifier.verify(undefined, '127.0.0.1')).resolves.toBeUndefined();
  });

  it('requires a token and validates action and hostname server-side', async () => {
    const verifier = new TurnstileVerifier({
      turnstileRequired: true,
      turnstileSecret: 'test-secret',
      turnstileHostnames: ['ideamap.moinsen.dev'],
    });
    await expect(verifier.verify(undefined, '198.51.100.4')).rejects.toMatchObject({ code: 'HUMAN_CHECK_REQUIRED' });
    const fetchMock = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => new Response(JSON.stringify({
      success: true, action: 'turnstile-spin-v2', hostname: 'ideamap.moinsen.dev',
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(verifier.verify('valid-token', '198.51.100.4')).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledOnce();
    const body = fetchMock.mock.calls[0][1]?.body as URLSearchParams;
    expect(body.get('remoteip')).toBe('198.51.100.4');
    expect(body.get('secret')).toBe('test-secret');
  });

  it('fails closed on a mismatched hostname', async () => {
    const verifier = new TurnstileVerifier({
      turnstileRequired: true,
      turnstileSecret: 'test-secret',
      turnstileHostnames: ['ideamap.moinsen.dev'],
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      success: true, action: 'turnstile-spin-v2', hostname: 'evil.example',
    }), { status: 200 })));
    await expect(verifier.verify('token', '198.51.100.4')).rejects.toMatchObject({ code: 'HUMAN_CHECK_FAILED' });
  });
});
