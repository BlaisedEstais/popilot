import { defineConfig, devices } from '@playwright/test';

// The front of POpilot, end to end, on the demo dataset (`VITE_POPILOT_API=demo`): built once
// outside `dist` (which the Worker serves), previewed on its own port, one muted browser.
//   scripts/lourd.sh pnpm exec playwright test -c tests/v2/popilot-front.config.ts
//   POPILOT_CAPTURES=1 … also writes the screenshots of docs/v2/captures-popilot/.
const PORT = 5294;

export default defineConfig({
  testDir: '.',
  testMatch: 'popilot-front.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 120_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
        launchOptions: { args: ['--mute-audio'] },
      },
    },
  ],
  webServer: {
    command:
      'pnpm --filter @popilot/popilot build:demo && pnpm --filter @popilot/popilot preview:demo',
    url: `http://localhost:${PORT}/popilot/`,
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
