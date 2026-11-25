/**
 * Before / after screenshots of the « corrections des outils et des données » (jury review of
 * 24/11/2026: 🔥 4, m6, m8, m9, m10, m17), at 1440 × 900, into docs/v2/captures-fix-outils/
 * with a suffix (`avant`, `apres`). One muted Chromium, closed at the end; one world for all.
 *
 *   scripts/lourd.sh node scripts/v2/captures-fix-outils.ts <base URL> <suffix>
 *   (before: the deployed demo of main; after: `node scripts/v2/dev.ts --port 8790` or the deployment)
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';

const BASE = (process.argv[2] ?? 'http://localhost:8790').replace(/\/$/, '');
const SUFFIX = process.argv[3] ?? 'apres';
const OUT = path.resolve(import.meta.dirname, '..', '..', 'docs', 'v2', 'captures-fix-outils');

interface Shot {
  readonly name: string;
  readonly path: string;
  readonly prepare?: (page: Page) => Promise<void>;
}

const text = (t: string) => async (page: Page) => {
  await page.getByText(t).first().waitFor({ timeout: 15_000 });
};

const SHOTS: Shot[] = [
  // 🔥 4: « 53 comptes suivis sur 1 060 ».
  {
    name: '01-backoffice-stats',
    path: '/backoffice/#/stats',
    prepare: text('Portefeuilles des AM'),
  },
  { name: '02-backoffice-comptes', path: '/backoffice/#/comptes', prepare: text('Groupe Ardanel') },
  { name: '03-analytics-base', path: '/analytics/#/jalon/usage', prepare: text('Planning Gantt') },
  // m8: Sarah Benali's role.
  { name: '04-backoffice-equipe', path: '/backoffice/#/equipe', prepare: text('Sarah Benali') },
  // m10: the logs' repeat count.
  {
    name: '05-backoffice-journaux',
    path: '/backoffice/#/journaux',
    prepare: text('Journaux récents'),
  },
  // m9: the incident's date; m17: the session's user, and the widget that writes as that user.
  {
    name: '06-jalon-bandeau-session',
    path: '/jalon/#/projets',
    prepare: text('Incident en cours'),
  },
  {
    name: '07-jalon-votre-avis',
    path: '/jalon/#/projets',
    prepare: async (page) => {
      await text('Incident en cours')(page);
      await page.getByTestId('feedback-button').click();
      await page.getByTestId('feedback-panel').getByText('Yann Le Goff').click();
      await page
        .getByTestId('feedback-panel')
        .getByRole('textbox')
        .fill('Il nous faudrait les jours fériés dans le planning.');
    },
  },
  // m6: the help desk's clock, in a new world (« il y a 13 min » for a ticket of 08:47).
  { name: '08-support-horloge', path: '/support/#/', prepare: text('48276') },
];

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--mute-audio'] });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
    });
    const page = await context.newPage();
    for (const shot of SHOTS) {
      await page.goto('about:blank');
      await page.goto(`${BASE}${shot.path}`);
      await page.locator('#root').waitFor();
      try {
        await shot.prepare?.(page);
      } catch (error) {
        console.log(
          `! ${shot.name}: ${error instanceof Error ? error.message.split('\n')[0] : error}`,
        );
      }
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(OUT, `${shot.name}-${SUFFIX}.png`) });
      console.log(`✓ ${shot.name}-${SUFFIX}`);
    }
    await context.close();
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error('✗ captures stopped:', error instanceof Error ? error.message : error);
  process.exit(1);
});
