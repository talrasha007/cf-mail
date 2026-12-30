import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:8796';
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  use: {
    baseURL,
    locale: 'zh-CN',
    channel: process.env.PLAYWRIGHT_CHANNEL,
    viewport: { width: 1366, height: 768 },
  },
  webServer: {
    command:
      'npm run build && npx wrangler dev -c wrangler.local.jsonc --ip 127.0.0.1 --port 8796 --local --persist-to test-results/r2 --show-interactive-dev-session=false',
    url: baseURL,
    timeout: 90_000,
    env: { WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false' },
  },
});
