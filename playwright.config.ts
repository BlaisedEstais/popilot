import { defineConfig, devices } from '@playwright/test';

// The e2e tests run the built app (`pnpm build` first) in replay mode: no model call, no cost,
// on their own state directory and port, with one muted browser.
const PORT = 4174;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--mute-audio'] } },
    },
  ],
  webServer: {
    command: 'node scripts/reset.ts --all && node src/server/main.ts',
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      PORT: String(PORT),
      LLM_MODE: 'replay',
      BOUSSOLE_RUNTIME_DIR: 'data/runtime-e2e',
    },
  },
});
