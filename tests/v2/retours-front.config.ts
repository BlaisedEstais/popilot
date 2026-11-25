import { defineConfig, devices } from '@playwright/test';

// Blaise's feedback on the screens (25/11/2026), in the real fake browser, against a running
// gateway: `pnpm v2:dev` first (port 8787), or V2_BASE_URL=<address>; RETOURS_CAPTURES=1 writes
// docs/v2/captures-retours-front/apres-*.png. One muted Chromium, one worker, nothing in parallel
// (the Mac is shared). The live test « Petit » plays in replay (0 $).
//
//   scripts/lourd.sh pnpm exec playwright test --config tests/v2/retours-front.config.ts
export default defineConfig({
  testDir: '.',
  testMatch: 'retours-front.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 600_000,
  outputDir: '../../test-results/v2-retours-front',
  use: {
    baseURL: process.env.V2_BASE_URL ?? 'http://localhost:8787',
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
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
});
