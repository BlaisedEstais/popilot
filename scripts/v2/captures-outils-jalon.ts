/**
 * The screenshots of the « outils maison » (Jalon, back-office, analytics), at 1440 × 900 and at
 * 390 wide, into docs/v2/captures-outils-jalon/. One muted Chromium, closed at the end; the Workers
 * must run (`node scripts/v2/dev.ts --port 8790`, fronts built). All in one world (nothing is written).
 *
 *   scripts/lourd.sh node scripts/v2/captures-outils-jalon.ts [base URL, default http://localhost:8790]
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';

const BASE = (process.argv[2] ?? 'http://localhost:8790').replace(/\/$/, '');
const OUT = path.resolve(import.meta.dirname, '..', '..', 'docs', 'v2', 'captures-outils-jalon');

interface Shot {
  readonly name: string;
  readonly path: string;
  readonly width?: number;
  readonly height?: number;
  /** What to do before the screenshot (wait for a screen, open a detail…). */
  readonly prepare?: (page: Page) => Promise<void>;
}

const ready = (testId: string) => async (page: Page) => {
  await page.getByTestId(testId).first().waitFor({ timeout: 15_000 });
};

const SHOTS: Shot[] = [
  { name: '01-jalon-accueil', path: '/jalon/#/projets', prepare: ready('project-9101') },
  {
    name: '02-jalon-gantt',
    path: '/jalon/#/projets/9101/gantt',
    prepare: async (page) => {
      await ready('gantt-ready')(page);
      await page.waitForTimeout(400);
    },
  },
  {
    name: '03-jalon-gantt-detail',
    path: '/jalon/#/projets/9101/gantt',
    prepare: async (page) => {
      await ready('gantt-ready')(page);
      await page.locator('[data-task="9101-009"]').getByRole('button', { name: 'Déplier' }).click();
      await page
        .locator('[data-task="9101-009"]')
        .getByRole('button', { name: 'Menuiseries extérieures du bâtiment A' })
        .first()
        .click();
      await page
        .getByTestId('task-drawer')
        .getByRole('button', { name: 'Proposer des sous-tâches' })
        .click();
      await page
        .getByTestId('task-drawer')
        .getByText('Passer la commande au fournisseur')
        .waitFor();
    },
  },
  { name: '04-jalon-kanban', path: '/jalon/#/projets/9103/kanban', prepare: ready('kanban') },
  {
    name: '05-jalon-charge',
    path: '/jalon/#/charge',
    prepare: async (page) => void (await page.getByText('Capacité').first().waitFor()),
  },
  {
    name: '06-jalon-rapports',
    path: '/jalon/#/rapports',
    prepare: async (page) => void (await page.waitForTimeout(1200)),
  },
  {
    name: '07-jalon-ia',
    path: '/jalon/#/ia',
    prepare: async (page) => void (await page.getByText('Alertes de glissement').waitFor()),
  },
  {
    name: '08-jalon-admin-droits',
    path: '/jalon/#/admin/droits',
    prepare: async (page) => void (await page.getByText('Rôles personnalisés').waitFor()),
  },
  {
    name: '09-jalon-votre-avis',
    path: '/jalon/#/projets/9102/gantt',
    prepare: async (page) => {
      await ready('gantt-ready')(page);
      await page.getByTestId('feedback-button').click();
      await page
        .getByTestId('feedback-panel')
        .getByRole('textbox')
        .fill('Le planning met 30 secondes à s’ouvrir sur nos gros chantiers.');
    },
  },
  {
    name: '10-backoffice-comptes',
    path: '/backoffice/#/comptes',
    prepare: async (page) => void (await page.getByText('Groupe Ardanel').first().waitFor()),
  },
  {
    name: '11-backoffice-compte',
    path: '/backoffice/#/comptes/ACC-001',
    prepare: ready('account'),
  },
  {
    name: '12-backoffice-stats',
    path: '/backoffice/#/stats',
    prepare: async (page) => void (await page.getByText('Portefeuilles des AM').waitFor()),
  },
  {
    name: '13-analytics-usage',
    path: '/analytics/#/jalon/usage',
    prepare: async (page) => void (await page.getByText('Planning Gantt').first().waitFor()),
  },
  {
    name: '14-analytics-gantt',
    path: '/analytics/#/jalon/usage/gantt',
    prepare: async (page) => void (await page.waitForTimeout(1500)),
  },
  {
    name: '15-analytics-entonnoirs',
    path: '/analytics/#/jalon/entonnoirs',
    prepare: async (page) =>
      void (await page.getByText('conversion de bout en bout').first().waitFor()),
  },
  {
    name: '16-analytics-retention',
    path: '/analytics/#/jalon/retention',
    prepare: async (page) => void (await page.getByText('Fonction').first().waitFor()),
  },
  {
    name: '17-jalon-390',
    path: '/jalon/#/projets',
    width: 390,
    height: 844,
    prepare: ready('project-9101'),
  },
  {
    name: '18-backoffice-390',
    path: '/backoffice/#/comptes/ACC-004',
    width: 390,
    height: 844,
    prepare: ready('account'),
  },
  {
    name: '19-analytics-390',
    path: '/analytics/#/jalon/usage',
    width: 390,
    height: 844,
    prepare: async (page) => void (await page.getByText('Planning Gantt').first().waitFor()),
  },
];

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--mute-audio'] });
  try {
    // One world for every capture: the gateway lets an address make 20 worlds a minute.
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
    });
    const page = await context.newPage();
    for (const shot of SHOTS) {
      await page.setViewportSize({ width: shot.width ?? 1440, height: shot.height ?? 900 });
      await page.goto('about:blank');
      await page.goto(`${BASE}${shot.path}`);
      await page.locator('#root').waitFor();
      await shot.prepare?.(page);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT, `${shot.name}.png`) });
      console.log(`✓ ${shot.name}`);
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
