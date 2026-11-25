/**
 * Screenshots of the « corrections de l'orchestration » (jury review of 24/11/2026), on the real
 * Worker (not the front's demo dataset): S2 played in replay in a new world, then the dashboard
 * (original cost, errors, the churn alert), « À valider » ordered by stake with a group open, the
 * Priorisation on the V2 tickets (« ce qui a bougé ») and the Tickets. 1440 × 900, one muted
 * Chromium, closed at the end; into docs/v2/captures-fix-orchestration/.
 *
 *   scripts/lourd.sh node scripts/v2/captures-fix-orchestration.ts <base URL, default http://localhost:8797>
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type FrameLocator, type Page } from '@playwright/test';

const BASE = (process.argv[2] ?? 'http://localhost:8797').replace(/\/$/, '');
const OUT = path.resolve(
  import.meta.dirname,
  '..',
  '..',
  'docs',
  'v2',
  'captures-fix-orchestration',
);

function popilot(page: Page): FrameLocator {
  return page.frameLocator('iframe[src^="/popilot/"]:not(.invisible)');
}

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log(`✓ ${name}`);
}

async function go(page: Page, screen: string): Promise<FrameLocator> {
  await page.goto('about:blank');
  await page.goto(`${BASE}/#popilot.app/${screen}`);
  const f = popilot(page);
  await f.locator('body').waitFor();
  await page.waitForTimeout(2500);
  return f;
}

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
    await page.goto(`${BASE}/`);
    await page.request.post(`${BASE}/_world/reset`, { headers: { origin: BASE } });
    const started = await page.request.post(`${BASE}/popilot/api/live-test`, {
      headers: { origin: BASE },
      data: { scenarioId: 'S2' },
    });
    console.log(`S2 : ${started.status()}`);
    for (let i = 0; i < 150; i++) {
      const s = (await (await page.request.get(`${BASE}/popilot/api/live-test`)).json()) as {
        test: { state: string } | null;
      };
      if (s.test?.state === 'done') break;
      await page.waitForTimeout(2000);
    }

    let f = await go(page, 'tableau-de-bord');
    await shot(page, '01-tableau-de-bord');
    const llmops = f.getByText(/LLMOps/).first();
    if (await llmops.count()) {
      await llmops.scrollIntoViewIfNeeded();
      await shot(page, '02-tableau-de-bord-llmops');
    }
    const run = f.getByText(/Consolidation de/).first();
    if (await run.count()) {
      await run.click();
      await shot(page, '03-etape-cout-d-origine');
    }

    f = await go(page, 'a-valider');
    await shot(page, '04-a-valider-par-enjeu');
    const first = f.locator('[data-testid^="review-group-"]').first();
    if (await first.count()) {
      await first.getByRole('button').first().click();
      await shot(page, '05-a-valider-groupe-ouvert');
    }

    await go(page, 'priorisation');
    await shot(page, '06-priorisation-v2');
    f = popilot(page);
    const moved = f.getByText(/Ce qui a bougé/).first();
    if (await moved.count()) {
      await moved.scrollIntoViewIfNeeded();
      await shot(page, '07-priorisation-ce-qui-a-bouge');
    }

    await go(page, 'tickets');
    await shot(page, '08-tickets-rangs');
    await go(page, 'nouveaux-retours');
    await shot(page, '09-nouveaux-retours-resiliation');
    await context.close();
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error('✗ captures stopped:', error instanceof Error ? error.message : error);
  process.exit(1);
});
