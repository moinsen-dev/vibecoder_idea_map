import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

const production = {
  NODE_ENV: 'production',
  CLIENT_HASH_SECRET: 'a-production-secret-with-32-characters',
  CONTACT_EMAIL: 'ops@example.org',
};

describe('production configuration', () => {
  it('requires a private client hash secret', () => {
    expect(() => loadConfig({ NODE_ENV: 'production', CONTACT_EMAIL: 'ops@example.org' }))
      .toThrow(/CLIENT_HASH_SECRET/);
  });

  it('requires a real fetcher contact address', () => {
    expect(() => loadConfig({
      NODE_ENV: 'production',
      CLIENT_HASH_SECRET: production.CLIENT_HASH_SECRET,
    })).toThrow(/CONTACT_EMAIL/);
  });

  it('forbids deterministic fixtures and remote AI in production', () => {
    expect(() => loadConfig({ ...production, IDEA_MAP_FIXTURES: '1' }))
      .toThrow(/FIXTURES/);
    expect(() => loadConfig({ ...production, OLLAMA_URL: 'https://ai.example.org' }))
      .toThrow(/local Ollama/);
  });

  it('allows the Docker Desktop bridge to a host-local Ollama', () => {
    expect(loadConfig({ ...production, OLLAMA_URL: 'http://host.docker.internal:11434' }).ollamaUrl)
      .toBe('http://host.docker.internal:11434');
  });

  it('requires complete Cloudflare Access and Turnstile configuration when enabled', () => {
    expect(() => loadConfig({ ...production, AUTH_MODE: 'cloudflare' }))
      .toThrow(/CLOUDFLARE_ACCESS_TEAM_DOMAIN/);
    expect(() => loadConfig({ ...production, TURNSTILE_REQUIRED: '1' }))
      .toThrow(/Turnstile/);
    const config = loadConfig({
      ...production,
      AUTH_MODE: 'cloudflare',
      CLOUDFLARE_ACCESS_TEAM_DOMAIN: 'https://moinsen.cloudflareaccess.com',
      CLOUDFLARE_ACCESS_AUD: 'audience-value-at-least-16',
      TURNSTILE_REQUIRED: '1',
      TURNSTILE_SITE_KEY: 'site-key',
      TURNSTILE_SECRET: 'secret',
      TURNSTILE_EXPECTED_HOSTNAMES: 'ideamap.moinsen.dev,localhost',
    });
    expect(config.authMode).toBe('cloudflare');
    expect(config.turnstileHostnames).toEqual(['ideamap.moinsen.dev', 'localhost']);
  });
});
