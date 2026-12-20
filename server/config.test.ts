import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

const production = {
  NODE_ENV: 'production',
  CLIENT_HASH_SECRET: 'a-production-secret-with-32-characters',
  CONTACT_EMAIL: 'business@moinsen.dev',
  AUTH_MODE: 'cloudflare',
  CLOUDFLARE_ACCESS_TEAM_DOMAIN: 'https://moinsen.cloudflareaccess.com',
  CLOUDFLARE_ACCESS_AUD: 'audience-value-at-least-16',
  PUBLIC_ORIGIN: 'https://ideamap.moinsen.dev',
  V2_TERMS_VERSION: 'terms-v2.1-2026-08',
  V2_PRIVACY_VERSION: 'privacy-v2.1-2026-08',
  V2_ADULT_VERSION: 'adult-v2.1-2026-08',
};

describe('production configuration', () => {
  it('defaults to the Docker Qwen 3.5 model', () => {
    expect(loadConfig({ NODE_ENV: 'test' }).ollamaModel).toBe('gemma4-e2b-ax41');
  });

  it('requires a private client hash secret', () => {
    expect(() => loadConfig({ ...production, CLIENT_HASH_SECRET: undefined }))
      .toThrow(/CLIENT_HASH_SECRET/);
  });

  it('requires a real fetcher contact address', () => {
    expect(() => loadConfig({ ...production, CONTACT_EMAIL: undefined })).toThrow(/CONTACT_EMAIL/);
    expect(() => loadConfig({ ...production, CONTACT_EMAIL: 'developer@moinsen.dev' }))
      .toThrow(/business@moinsen\.dev/);
    expect(() => loadConfig({ ...production, CONTACT_EMAIL: 'Business@moinsen.dev' }))
      .toThrow(/business@moinsen\.dev/);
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
    expect(() => loadConfig({ ...production, CLOUDFLARE_ACCESS_TEAM_DOMAIN: undefined }))
      .toThrow(/CLOUDFLARE_ACCESS_TEAM_DOMAIN/);
    expect(() => loadConfig({ ...production, TURNSTILE_REQUIRED: '1' }))
      .toThrow(/Turnstile/);
    const config = loadConfig({
      ...production,
      TURNSTILE_REQUIRED: '1',
      TURNSTILE_SITE_KEY: 'site-key',
      TURNSTILE_SECRET: 'secret',
      TURNSTILE_EXPECTED_HOSTNAMES: 'ideamap.moinsen.dev,localhost',
    });
    expect(config.authMode).toBe('cloudflare');
    expect(config.turnstileHostnames).toEqual(['ideamap.moinsen.dev', 'localhost']);
  });

  it('fails closed for production auth/policy gaps and contains fixture auth', () => {
    expect(() => loadConfig({ ...production, AUTH_MODE: 'disabled' })).toThrow(/AUTH_MODE=cloudflare/);
    expect(() => loadConfig({ ...production, PUBLIC_ORIGIN: undefined })).toThrow(/PUBLIC_ORIGIN/);
    expect(() => loadConfig({ ...production, PUBLIC_ORIGIN: 'http://ideamap.moinsen.dev' })).toThrow(/HTTPS/);
    expect(() => loadConfig({
      NODE_ENV: 'test', AUTH_MODE: 'fixture', IDEA_MAP_FIXTURES: '0',
    })).toThrow(/Fixture authentication/);
    expect(loadConfig({
      NODE_ENV: 'test', AUTH_MODE: 'fixture', IDEA_MAP_FIXTURES: '1',
      PUBLIC_ORIGIN: 'http://127.0.0.1:45173',
    }).authMode).toBe('fixture');
  });
});
