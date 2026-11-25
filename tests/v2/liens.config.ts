import { defineConfig, devices } from '@playwright/test';
import { sansBienvenue } from './bienvenue.ts';

// The links between the tabs (chantier « liens entre onglets ») in the real fake browser,
// against a running gateway: `scripts/lourd.sh pnpm v2:dev` first (port 8787), or
// V2_BASE_URL=<address>; LIENS_CAPTURES=1 redraws docs/v2/captures-liens/. One muted
// Chromium, one worker, nothing in parallel (the Mac is shared).
//
//   scripts/lourd.sh pnpm exec playwright test --config tests/v2/liens.config.ts
export default defineConfig({
  testDir: '.',
  testMatch: 'liens.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  outputDir: '../../test-results/v2-liens',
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
