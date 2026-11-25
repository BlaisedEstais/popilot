/**
 * Screenshots of the « envoi d'office » (Blaise, 25/11/2026) on the real Worker: S1 played in replay
 * in a new world, then « À valider » with the group of Julien Morel open and his mail, sent on its
 * own, opened (badge « Envoyé », flag « Envoyé d’office à … », nothing to validate). 1440 × 900, one
 * muted Chromium, closed at the end; into docs/v2/captures-envoi-office/.
 *
 *   scripts/lourd.sh node scripts/v2/captures-envoi-office.ts <base URL, default http://localhost:8797>
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium, type FrameLocator, type Page } from '@playwright/test';
import { sansBienvenue } from '../../tests/v2/bienvenue.ts';

const BASE = (process.argv[2] ?? 'http://localhost:8797').replace(/\/$/, '');
const OUT = path.resolve(import.meta.dirname, '..', '..', 'docs', 'v2', 'captures-envoi-office');

function popilot(page: Page): FrameLocator {
  return page.frameLocator('iframe[src^="/popilot/"]:not(.invisible)');
}

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log(`✓ ${name}`);
}

interface Item {
  id: string;
  kind: string;
  validated: boolean;
  flag: string | null;
  draft?: { auto?: boolean; to: { name: string }; delivery: { label: string | null } };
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
      storageState: sansBienvenue(BASE),
    });
    const page = await context.newPage();
    await page.goto(`${BASE}/`);
    await page.request.post(`${BASE}/_world/reset`, { headers: { origin: BASE } });
    const started = await page.request.post(`${BASE}/popilot/api/live-test`, {
      headers: { origin: BASE },
      data: { scenarioId: 'S1' },
    });
    console.log(`S1 : ${started.status()}`);
    for (let i = 0; i < 150; i++) {
      const s = (await (await page.request.get(`${BASE}/popilot/api/live-test`)).json()) as {
        test: { state: string } | null;
      };
      if (s.test?.state === 'done') break;
      await page.waitForTimeout(2000);
    }
    const review = (await (await page.request.get(`${BASE}/popilot/api/review`)).json()) as {
      groups: Array<{ id: string; items: Item[] }>;
    };
    const sent = review.groups.flatMap((g) =>
      g.items.filter((i) => i.draft?.auto).map((i) => ({ group: g.id, item: i })),
    );
    for (const s of sent)
      console.log(`envoyé d’office : ${s.item.flag} · ${s.item.draft?.delivery.label}`);
    const julien = sent.find((s) => s.item.draft?.to.name === 'Julien Morel') ?? sent[0];
    if (!julien) throw new Error('aucun mail envoyé d’office');

    await page.goto(`${BASE}/#popilot.app/a-valider`);
    await popilot(page).locator('body').waitFor();
    await page.waitForTimeout(2500);
    await shot(page, '01-a-valider');
    await page.goto('about:blank');
    await page.goto(`${BASE}/#popilot.app/a-valider/${julien.group}/${julien.item.id}`);
    const f = popilot(page);
    await f.locator('body').waitFor();
    await page.waitForTimeout(3000);
    const note = f.getByTestId('auto-sent');
    console.log(
      `panneau : ${(await note.count()) > 0 ? await note.first().textContent() : 'pas de note'}`,
    );
    await shot(page, '02-mail-envoye-d-office');
    await context.close();
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error('✗ captures stopped:', error instanceof Error ? error.message : error);
  process.exit(1);
});
