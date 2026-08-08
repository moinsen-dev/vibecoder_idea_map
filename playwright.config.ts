import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  use: {
    baseURL: 'http://127.0.0.1:45173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  webServer: {
    command: 'PORT=43000 VITE_API_PORT=43000 VITE_DEV_PORT=45173 IDEA_MAP_FIXTURES=1 IDEA_MAP_SEED=1 AUTH_MODE=fixture PUBLIC_ORIGIN=http://127.0.0.1:45173 V2_TERMS_VERSION=terms-v2.1-e2e V2_PRIVACY_VERSION=privacy-v2.1-e2e V2_ADULT_VERSION=adult-v2.1-e2e DATABASE_PATH=:memory: HOURLY_LIMIT=100 DAILY_LIMIT=100 npm run dev',
    url: 'http://127.0.0.1:45173/api/health',
    timeout: 120_000,
    reuseExistingServer: false
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1586, height: 992 } }
    },
    {
      name: 'mobile',
      use: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }
    }
  ]
});
