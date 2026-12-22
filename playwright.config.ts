import { defineConfig, devices } from '@playwright/test';

// Parallel worktrees can pick their own ports: E2E_WEB_PORT=45273 E2E_API_PORT=43100 npm run test:e2e
const webPort = Number(process.env.E2E_WEB_PORT ?? 45173);
const apiPort = Number(process.env.E2E_API_PORT ?? 43000);
process.env.E2E_WEB_PORT = String(webPort);
process.env.E2E_API_PORT = String(apiPort);
const origin = `http://127.0.0.1:${webPort}`;

// Headless Chromium draws WebGL on the CPU by default. On a busy Mac the globe then gets too few frames for its motion
// tests, so use the graphics card there.
const launchOptions = process.platform === 'darwin' ? { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] } : {};

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  use: {
    baseURL: origin,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  webServer: {
    command: `PORT=${apiPort} VITE_API_PORT=${apiPort} VITE_DEV_PORT=${webPort} IDEA_MAP_FIXTURES=1 IDEA_MAP_SEED=1 AUTH_MODE=fixture PUBLIC_ORIGIN=${origin} V2_TERMS_VERSION=terms-v2.1-e2e V2_PRIVACY_VERSION=privacy-v2.1-e2e V2_ADULT_VERSION=adult-v2.1-e2e DATABASE_PATH=:memory: HOURLY_LIMIT=100 DAILY_LIMIT=100 READ_LIMIT_PER_MINUTE=100000 npm run dev`,
    url: `${origin}/api/health`,
    timeout: 120_000,
    reuseExistingServer: false
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1586, height: 992 }, launchOptions }
    },
    {
      name: 'mobile',
      use: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }
    }
  ]
});
