import { defineConfig, devices } from '@playwright/test';
import { sansBienvenue } from './bienvenue.ts';

// The micro-corrections of 25/11 (`docs/journal/2026-11-25-v2-micro.md`), in the real fake browser,
// against a running gateway: `pnpm v2:dev` first (port 8787), or V2_BASE_URL=<address>;
// MICRO_CAPTURES=avant|apres writes docs/v2/captures-micro/<avant|apres>-*.png. One muted Chromium,
// one worker, nothing in parallel (the Mac is shared). « Petit » plays in replay (0 $).
//
//   scripts/lourd.sh pnpm exec playwright test --config tests/v2/micro.config.ts
export default defineConfig({
  testDir: '.',
  testMatch: 'micro.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 600_000,
  outputDir: '../../test-results/v2-micro',
  use: {
    baseURL: process.env.V2_BASE_URL ?? 'http://localhost:8787',
    // The welcome bubble closed (a visitor who has seen it): `bienvenue.ts`.
    storageState: sansBienvenue(process.env.V2_BASE_URL ?? 'http://localhost:8787'),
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
