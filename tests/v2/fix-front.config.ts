import { defineConfig, devices } from '@playwright/test';
import { sansBienvenue } from './bienvenue.ts';

// The corrections of the front after the jury review of 24/11 (vague 3), in the real fake
// browser, against a running gateway: `pnpm v2:dev` first (port 8787), or V2_BASE_URL=<address>;
// FIX_FRONT_CAPTURES=1 writes docs/v2/captures-fix-front/apres-*.png. One muted Chromium, one
// worker, nothing in parallel (the Mac is shared). The live test « Petit » plays in replay (0 $).
//
//   scripts/lourd.sh pnpm exec playwright test --config tests/v2/fix-front.config.ts
export default defineConfig({
  testDir: '.',
  testMatch: 'fix-front.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 300_000,
  outputDir: '../../test-results/v2-fix-front',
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
