import { defineConfig, devices } from '@playwright/test';
import { sansBienvenue } from './bienvenue.ts';

// The « outils maison » journey (Jalon, back-office, analytics) on the local Workers: one muted
// Chromium, one worker, at 1440 × 900. The fronts must be built first
// (`scripts/lourd.sh pnpm --filter @popilot/jalon --filter @popilot/backoffice --filter @popilot/analytics build`);
// the Workers are started here on port 8790 (8787 is the other chantiers' default), or reused.
//
//   scripts/lourd.sh pnpm exec playwright test -c tests/v2/outils-jalon.config.ts
const PORT = Number(process.env.OUTILS_PORT ?? 8790);

export default defineConfig({
  testDir: '.',
  testMatch: 'outils-jalon.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The welcome bubble closed (a visitor who has seen it): `bienvenue.ts`.
    storageState: sansBienvenue(`http://localhost:${PORT}`),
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
    command: `node scripts/v2/dev.ts --port ${PORT}`,
    cwd: '../..',
    url: `http://localhost:${PORT}/healthz`,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
