import { defineConfig, devices } from '@playwright/test';

// The deck of the restitution, in the doc tab of POpilot (`/popilot/docs/#/presentation`): the
// production build of the front (the doc tab calls no API), previewed on its own port, one muted
// Chromium.
//   scripts/lourd.sh pnpm exec playwright test -c tests/v2/deck.config.ts
//   DECK_CAPTURES=1 … also writes the screenshots of docs/v2/captures-deck/ (every slide at
//   1920 × 1080, the reader, the speaker's view and the doc's home at 1440 × 900).
const PORT = 5297;

export default defineConfig({
  testDir: '.',
  testMatch: 'deck.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 240_000,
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
    command: `pnpm --filter @popilot/popilot build && pnpm --filter @popilot/popilot exec vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/popilot/docs/`,
    reuseExistingServer: false,
    timeout: 300_000,
  },
});
