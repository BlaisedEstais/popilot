/**
 * The screenshots of Blaise's feedback on the screens (25/11/2026), before and after: in a new
 * world, the live test « Petit » (S1) replayed, then each screen by its address, at 1440 × 900 and
 * 1280 × 720. The old addresses (`/groupes`) are kept on purpose: after the change they redirect,
 * which the screenshots show. One muted Chromium, closed at the end; into
 * docs/v2/captures-retours-front/<prefix>-*.png.
 *
 *   node scripts/v2/captures-retours-front.ts <avant|apres> [base URL, default http://localhost:8787]
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { type Browser, type BrowserContext, chromium, type Page } from '@playwright/test';

const PREFIX = process.argv[2] ?? 'apres';
const BASE = (process.argv[3] ?? 'http://localhost:8787').replace(/\/$/, '');
const OUT = path.resolve(import.meta.dirname, '..', '..', 'docs', 'v2', 'captures-retours-front');

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, `${PREFIX}-${name}.png`) });
  console.log(`✓ ${PREFIX}-${name}`);
}

/** Opens a page of the demo by its deep link and waits for the tool's title. */
async function open(page: Page, hash: string): Promise<void> {
  await page.goto('about:blank');
  await page.goto(`${BASE}/#${hash}`);
  const frame = page.frameLocator('iframe:not(.invisible)').first();
  await frame.locator('h1:visible, h2:visible').first().waitFor({ timeout: 30_000 });
}

interface LiveTest {
  test: { state: string; processed: number; size: number } | null;
}
interface Group {
  id: string;
  title: string;
  items: Array<{ id: string; ticketId?: string }>;
}

async function context(
  browser: Browser,
  width: number,
  height: number,
  storageState?: Awaited<ReturnType<BrowserContext['storageState']>>,
) {
  return browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    storageState,
  });
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--mute-audio'] });
  try {
    const big = await context(browser, 1440, 900);
    const page = await big.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${BASE}/`);
    const reset = await page.request.post(`${BASE}/_world/reset`, { headers: { origin: BASE } });
    console.log(`remise à zéro : ${reset.status()}`);
    await open(page, 'popilot.app/tableau-de-bord');
    // The welcome bubble, as a first visitor sees it (after the change), then closed.
    await shot(page, '01-accueil');
    const close = page.getByRole('button', { name: 'Fermer la bulle d’accueil' });
    if (await close.isVisible().catch(() => false)) await close.click();

    const started = await page.request.post(`${BASE}/popilot/api/live-test`, {
      headers: { origin: BASE },
      data: { scenarioId: 'S1' },
    });
    console.log(`S1 : ${started.status()}`);
    const t0 = Date.now();
    while (Date.now() - t0 < 8 * 60_000) {
      const t = (
        (await (await page.request.get(`${BASE}/popilot/api/live-test`)).json()) as LiveTest
      ).test;
      if (t?.state === 'done') break;
      await page.waitForTimeout(2000);
    }
    console.log(`S1 joué en ${Math.round((Date.now() - t0) / 1000)} s`);
    await page.waitForTimeout(4000);

    const review = (await (await page.request.get(`${BASE}/popilot/api/review`)).json()) as {
      groups: Group[];
    };
    const audit = review.groups.find((g) => g.items.some((i) => i.ticketId === 'JAL-135'));
    const jal135 = audit?.items.find((i) => i.ticketId === 'JAL-135');

    const pages: Array<[string, string]> = [
      ['02-tableau-de-bord', 'popilot.app/tableau-de-bord'],
      ['03-a-valider', 'popilot.app/a-valider'],
      ['04-a-valider-groupe', `popilot.app/a-valider/${audit?.id ?? ''}`],
      ['05-a-valider-element', `popilot.app/a-valider/${audit?.id ?? ''}/${jal135?.id ?? ''}`],
      ['06-demandes', 'popilot.app/demandes'],
      ['07-groupes', 'popilot.app/groupes'],
      ['08-priorisation', 'popilot.app/priorisation'],
      ['09-tickets', 'popilot.app/tickets'],
      ['10-ticket', 'popilot.app/tickets/JAL-135'],
      ['11-copilote', 'popilot.app/copilote'],
      ['12-reglages', 'popilot.app/reglages'],
    ];
    for (const [name, hash] of pages) {
      await open(page, hash);
      await shot(page, name);
    }
    // The ticket's cost (euros via Claude Code, dollars via the API), scrolled into view.
    await open(page, 'popilot.app/tickets/JAL-135');
    const cost = page
      .frameLocator('iframe:not(.invisible)')
      .first()
      .locator('[data-testid="ticket-cost"]');
    if (await cost.count()) {
      await cost.scrollIntoViewIfNeeded();
      await shot(page, '10b-ticket-cout');
    }

    // The smaller window: the sidebar and the screens that were tight.
    // The same visitor (its world's cookie, the bubble closed), in a smaller window.
    const small = await context(browser, 1280, 720, await big.storageState());
    const p2 = await small.newPage();
    p2.on('pageerror', (e) => errors.push(e.message));
    for (const [name, hash] of [
      ['20-tableau-de-bord-1280', 'popilot.app/tableau-de-bord'],
      ['21-a-valider-element-1280', `popilot.app/a-valider/${audit?.id ?? ''}/${jal135?.id ?? ''}`],
      ['22-priorisation-1280', 'popilot.app/priorisation'],
      ['23-copilote-1280', 'popilot.app/copilote'],
    ] as const) {
      await open(p2, hash);
      const close2 = p2.getByRole('button', { name: 'Fermer la bulle d’accueil' });
      if (await close2.isVisible().catch(() => false)) await close2.click();
      await shot(p2, name);
    }
    // The style guide in the new color: the identity, then the colors and the charts.
    await page.goto(`${BASE}/guide`);
    await page.waitForTimeout(1500);
    await shot(page, '13-guide-identite');
    for (const [name, section] of [
      ['14-guide-couleurs', 'Couleurs'],
      ['15-guide-graphiques', 'Graphiques'],
    ] as const) {
      // The guide's own table of contents scrolls to the section.
      const link = page.locator('nav').getByRole('button', { name: section, exact: true }).first();
      if (await link.count()) {
        await link.click();
        await shot(page, name);
      }
    }

    // A phone (390 px): the welcome bubble as a first visitor sees it, then Priorisation.
    const phone = await context(browser, 390, 844);
    const p3 = await phone.newPage();
    p3.on('pageerror', (e) => errors.push(e.message));
    await p3.goto(`${BASE}/`);
    await open(p3, 'popilot.app/tableau-de-bord');
    await shot(p3, '40-telephone-accueil');
    await open(p3, 'popilot.app/priorisation');
    await shot(p3, '41-telephone-priorisation');
    console.log(errors.length ? `erreurs : ${errors.join(' | ')}` : 'aucune erreur JavaScript');
  } finally {
    await browser.close();
  }
}

await main();
