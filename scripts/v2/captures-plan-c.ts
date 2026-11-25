/**
 * The screenshots of the deck's plan C (slides 5 to 12, `apps/popilot/src/docs/deck/captures.ts`):
 * in a new world, the live test « Petit » (S1) replayed, the dashboard when four arrivals of six
 * are read, the Support ticket of Néréis, the dashboard at the end, then each screen by its address.
 * The identifiers of « À valider » are read from the API (`GET /popilot/api/review`), not written
 * here. 1440 × 900, one muted Chromium, closed at the end; into docs/v2/captures-plan-c/. The
 * fake browser opens with `?bienvenue=0`, so the welcome bubble of the tabs is not photographed.
 *
 *   node scripts/v2/captures-plan-c.ts [base URL, default http://localhost:8787]
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';

const BASE = (process.argv[2] ?? 'http://localhost:8787').replace(/\/$/, '');
const OUT = path.resolve(import.meta.dirname, '..', '..', 'docs', 'v2', 'captures-plan-c');

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log(`✓ ${name}`);
}

async function open(page: Page, hash: string, ready: string): Promise<void> {
  await page.goto('about:blank');
  await page.goto(`${BASE}/?bienvenue=0#${hash}`);
  const frame = page.frameLocator('iframe:not(.invisible)').first();
  await frame.getByText(ready).first().waitFor({ timeout: 30_000 });
}

interface LiveTest {
  test: { state: string; processed: number; size: number } | null;
}
interface Item {
  id: string;
  kind: string;
  ticketId?: string;
  to?: { name?: string } | null;
  recipient?: { name?: string } | null;
}
interface Group {
  id: string;
  title: string;
  items: Item[];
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
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${BASE}/?bienvenue=0`);
    const reset = await page.request.post(`${BASE}/_world/reset`, { headers: { origin: BASE } });
    console.log(`remise à zéro : ${reset.status()}`);
    await open(page, 'popilot.app/tableau-de-bord', 'Bonjour Camille');
    await page.waitForTimeout(1500);

    const started = await page.request.post(`${BASE}/popilot/api/live-test`, {
      headers: { origin: BASE },
      data: { scenarioId: 'S1' },
    });
    console.log(`S1 : ${started.status()}`);
    const t0 = Date.now();
    const state = async () =>
      ((await (await page.request.get(`${BASE}/popilot/api/live-test`)).json()) as LiveTest).test;
    while (Date.now() - t0 < 5 * 60_000) {
      const t = await state();
      if ((t?.processed ?? 0) >= 4) break;
      await page.waitForTimeout(400);
    }
    await shot(page, '01-en-direct');
    await open(page, 'support.app/jalon/tickets/48279', 'Planning des sous-stations');
    await shot(page, '02-support');
    while (Date.now() - t0 < 8 * 60_000) {
      if ((await state())?.state === 'done') break;
      await page.waitForTimeout(2000);
    }
    console.log(`S1 joué en ${Math.round((Date.now() - t0) / 1000)} s`);
    await open(page, 'popilot.app/tableau-de-bord', 'Bonjour Camille');
    await page
      .frameLocator('iframe[src^="/popilot/"]:not(.invisible)')
      .locator('[data-testid="stage-review"][data-state="done"]')
      .waitFor({ timeout: 120_000 });
    await shot(page, '03-termine');

    const arrivals = (await (await page.request.get(`${BASE}/popilot/api/arrivals`)).json()) as {
      arrivals?: { id: string; title?: string; account?: { name?: string } | null }[];
    };
    const mobiloo = (arrivals.arrivals ?? []).find((a) => JSON.stringify(a).includes('Mobiloo'));
    await open(
      page,
      `popilot.app/nouveaux-retours/${mobiloo?.id ?? 'arr-feedback-rep-005'}`,
      'Consigne cachée',
    );
    await shot(page, '04-nouveaux');

    const review = (await (await page.request.get(`${BASE}/popilot/api/review`)).json()) as {
      groups: Group[];
    };
    const audit = review.groups.find((g) => g.items.some((i) => i.ticketId === 'JAL-135'));
    const jal135 = audit?.items.find((i) => i.ticketId === 'JAL-135');
    const paul = review.groups
      .flatMap((g) => g.items.map((i) => ({ g, i })))
      .find(({ i }) => i.kind === 'draft' && JSON.stringify(i).includes('Paul Berthelot'));
    if (!audit || !jal135 || !paul) throw new Error('« À valider » n’a pas les éléments attendus');
    await open(page, `popilot.app/a-valider/${audit.id}`, 'Journal d’audit');
    await shot(page, '05-groupe');
    await open(page, `popilot.app/a-valider/${audit.id}/${jal135.id}`, 'Ce que l’agent change');
    await shot(page, '06-element');
    await open(page, `popilot.app/a-valider/${paul.g.id}/${paul.i.id}`, 'Bonjour Paul');
    await shot(page, '07-brouillon');
    await open(page, 'popilot.app/tickets/JAL-157', 'JAL-157');
    await shot(page, '08-ticket');
    console.log(errors.length ? `erreurs : ${errors.join(' | ')}` : 'aucune erreur JavaScript');
  } finally {
    await browser.close();
  }
}

await main();
