/**
 * Screenshots of the V2 copilot (chantier « copilote V2 », 25/11/2026), on the real Worker in replay:
 * in a new world, the screen before the first question (the V2's counts, the suggested questions),
 * a suggested question answered (each tool said in words, references that open their element),
 * a tool opened (what it read); then the live test S1 played, the screen again (the question about
 * the test first) and its answer. 1440 × 900, one muted Chromium, closed at the end; into
 * docs/v2/captures-copilote/.
 *
 *   node scripts/v2/captures-copilote.ts [base URL, default http://localhost:8787]
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type FrameLocator, type Page } from '@playwright/test';

const BASE = (process.argv[2] ?? 'http://localhost:8787').replace(/\/$/, '');
const OUT = path.resolve(import.meta.dirname, '..', '..', 'docs', 'v2', 'captures-copilote');

function popilot(page: Page): FrameLocator {
  return page.frameLocator('iframe[src^="/popilot/"]:not(.invisible)');
}

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log(`✓ ${name}`);
}

async function open(page: Page): Promise<FrameLocator> {
  await page.goto('about:blank');
  await page.goto(`${BASE}/#popilot.app/copilote`);
  const f = popilot(page);
  await f.getByTestId('copilot-suggestions').waitFor();
  await f.getByTestId('copilot-data').waitFor();
  await page.waitForTimeout(1500);
  return f;
}

async function askAndShow(page: Page, f: FrameLocator, question: RegExp, name: string) {
  await f.getByText(question).first().click();
  const answer = f.getByTestId('copilot-answer').last();
  await answer.getByTestId('copilot-checks').waitFor({ timeout: 60_000 });
  await shot(page, `${name}-reponse`);
  await answer.locator('details[data-tool]').first().locator('summary').click();
  await shot(page, `${name}-outil-ouvert`);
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

    let f = await open(page);
    await shot(page, '01-avant-accueil');
    await askAndShow(page, f, /comptes risquent de partir/, '02-avant-comptes');

    const started = await page.request.post(`${BASE}/popilot/api/live-test`, {
      headers: { origin: BASE },
      data: { scenarioId: 'S1' },
    });
    console.log(`S1 : ${started.status()}`);
    const until = Date.now() + 8 * 60_000;
    while (Date.now() < until) {
      const t = (await (await page.request.get(`${BASE}/popilot/api/live-test`)).json()) as {
        test: { state: string } | null;
      };
      if (t.test?.state === 'done') break;
      await page.waitForTimeout(3000);
    }
    // A new conversation: the suggestions of the world after the test.
    f = await open(page);
    const fresh = f.getByTestId('copilot-new');
    if (await fresh.isVisible()) {
      await fresh.click();
      await f.getByTestId('copilot-suggestions').waitFor();
      await page.waitForTimeout(1500);
    }
    await shot(page, '03-apres-s1-accueil');
    await askAndShow(page, f, /dernier test en direct/, '04-apres-s1-test');
    // A reference of the answer opens its element in its tool's tab.
    const link = f.getByTestId('copilot-answer').last().getByRole('link', { name: '#48280' });
    if (await link.count()) {
      await link.first().click();
      await page.waitForTimeout(2500);
      await shot(page, '05-reference-vers-support');
    }
  } finally {
    await browser.close();
  }
}

await main();
