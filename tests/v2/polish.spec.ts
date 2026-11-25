/**
 * The last pass before the restitution (chantier « polissage », 25/11/2026,
 * `docs/journal/2026-11-25-v2-polish.md`), in the real fake browser, as Blaise plays the demo:
 *
 * - the sidebar of POpilot: every entry whole and clickable at 1440 × 900 and at 1280 × 720;
 * - the clock of the dashboard never goes back at the launch of « Petit »;
 * - the copilot: the footer of its answer (model, cost, checks) above the composer;
 * - « À valider », JAL-135: the priority first, one « why » per reason;
 * - a refusal taken back: the capacity warning goes at once;
 * - Groupes: the exact amount under 10 000 €, never cut at the end of a line.
 *
 * Against `pnpm v2:dev` (tests/v2/polish.config.ts). No model call, no sound.
 */
import { expect, type FrameLocator, type Page, test } from '@playwright/test';

const CAPTURES = process.env.POLISH_CAPTURES === '1';

async function shot(page: Page, name: string) {
  if (!CAPTURES) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: `docs/v2/captures-polish/${name}.png` });
}

/** The visible frame of a tool (the fake browser mounts each one at `/<id>/`). */
function tool(page: Page, mount: string): FrameLocator {
  return page.frameLocator(`iframe[src^="${mount}"]:not(.invisible)`);
}

// The navigation since Blaise's feedback (25/11): « Groupes » is a view of « Demandes » (its
// tab is checked below), Réglages is pinned at the bottom of the sidebar (checked apart).
const NAV = [
  'Tableau de bord',
  'À valider',
  'Nouveaux retours',
  'Copilote',
  'Coûts',
  'Demandes',
  'Priorisation',
  'Tickets',
];

/**
 * In the frame (plain JavaScript: the tests are typed without the DOM): the entries of the
 * sidebar's navigation whose label is not wholly inside the navigation's visible box, or covered
 * at its centre by something else (the autopilot's card).
 */
const HIDDEN_ENTRIES = `(() => {
  const nav = document.querySelector('aside nav');
  if (!nav) return ['no nav'];
  const box = nav.getBoundingClientRect();
  const out = [];
  // Réglages, pinned at the bottom: wholly in the window and not covered either.
  for (const a of document.querySelectorAll('aside a')) {
    if (nav.contains(a)) continue;
    const r = a.getBoundingClientRect();
    const label = (a.textContent || '').trim();
    if (r.top < 0 || r.bottom > window.innerHeight + 0.5) { out.push(label + ' : coupé'); continue; }
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!hit || !a.contains(hit)) out.push(label + ' : recouvert');
  }
  for (const a of nav.querySelectorAll('a')) {
    const label = (a.textContent || '').trim();
    const r = a.getBoundingClientRect();
    if (r.top < box.top - 0.5 || r.bottom > box.bottom + 0.5) { out.push(label + ' : coupé'); continue; }
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!hit || !a.contains(hit)) out.push(label + ' : recouvert');
  }
  return out;
})()`;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request, baseURL }) => {
  await request.get('/');
  await request.post('/_world/reset', { headers: { origin: baseURL ?? '' } });
});

for (const size of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
]) {
  test(`la barre latérale entière et cliquable à ${size.width} × ${size.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto('/#popilot.app/tableau-de-bord');
    const popilot = tool(page, '/popilot/');
    await expect(popilot.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible({
      timeout: 30_000,
    });
    const frame = page.frame({ url: /\/popilot\/(?!docs)/ });
    expect(frame).toBeTruthy();
    const hidden = (await frame?.evaluate(HIDDEN_ENTRIES)) as string[];
    expect(hidden).toEqual([]);
    for (const label of NAV)
      await expect(popilot.locator('aside nav').getByRole('link', { name: label })).toBeVisible();
    await expect(popilot.locator('aside').getByRole('link', { name: 'Réglages' })).toBeVisible();
    await shot(page, `apres-01-barre-${size.width}x${size.height}`);
    // « Copilote » opens with one click, as the script says.
    await popilot.locator('aside nav').getByRole('link', { name: 'Copilote' }).click();
    await expect(popilot.getByTestId('copilote')).toBeVisible();
  });
}

test('le copilote : le pied de la réponse au-dessus de la zone de saisie', async ({ page }) => {
  await page.goto('/#popilot.app/copilote');
  const popilot = tool(page, '/popilot/');
  const first = popilot.getByTestId('copilot-suggestions').getByRole('button').first();
  await expect(first).toBeVisible({ timeout: 30_000 });
  await first.click();
  const cost = popilot.getByTestId('copilot-cost').last();
  await expect(cost).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(800);
  const footer = await cost.boundingBox();
  const input = await popilot.getByTestId('copilot-input').boundingBox();
  expect(footer && input).toBeTruthy();
  if (footer && input) expect(footer.y + footer.height).toBeLessThanOrEqual(input.y - 8);
  await shot(page, 'apres-02-copilote-pied');
});

interface Item {
  id: string;
  kind: 'request' | 'ticket' | 'draft';
  ticketId?: string;
  changes?: Array<{ field: string; why: string }>;
}
interface Group {
  id: string;
  title: string;
  items: Item[];
}

test('« Petit » : l’horloge, JAL-135, un refus repris, Groupes', async ({ page, baseURL }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.request.post('/_world/reset', { headers: { origin: baseURL ?? '' } });

  await page.goto('/#popilot.app/tableau-de-bord');
  const popilot = tool(page, '/popilot/');
  await expect(popilot.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible({
    timeout: 30_000,
  });
  // The clock waits at 10:59 at most before the first test, then « Petit » starts at 11:00.
  const before = (
    (await (await page.request.get('/popilot/api/dashboard')).json()) as {
      now: string;
    }
  ).now;
  expect(before <= '2026-11-27T10:59:59+01:00').toBe(true);
  await popilot.getByTestId('launch').click();
  await expect(popilot.getByTestId('cockpit')).toContainText('Test en direct', { timeout: 20_000 });
  const after = (
    (await (await page.request.get('/popilot/api/dashboard')).json()) as {
      now: string;
    }
  ).now;
  expect(Date.parse(after)).toBeGreaterThanOrEqual(Date.parse(before));
  await expect(popilot.getByTestId('stage-review')).toHaveAttribute('data-state', 'done', {
    timeout: 240_000,
  });
  await page.waitForTimeout(2000);

  // JAL-135: the priority first, the arbitration's changes before the additions, each reason once.
  const review = (await (await page.request.get('/popilot/api/review')).json()) as {
    groups: Group[];
  };
  const audit = review.groups.find((g) => g.items.some((i) => i.ticketId === 'JAL-135'));
  const jal135 = audit?.items.find((i) => i.ticketId === 'JAL-135');
  const jal147 = audit?.items.find((i) => i.ticketId === 'JAL-147');
  expect(audit && jal135 && jal147).toBeTruthy();
  if (!audit || !jal135 || !jal147) return;
  await popilot
    .getByRole('link', { name: /À valider/ })
    .first()
    .click();
  await popilot.getByTestId(`review-group-${audit.id}`).getByRole('button').first().click();
  const panel = popilot.locator('.pp-peek-panel[data-level="2"]');
  await popilot.getByTestId(`item-${jal135.id}`).getByRole('button').first().click();
  await expect(panel).toContainText('JAL-135');
  const heads = (await panel.locator('article h4').allTextContents()).map((t) =>
    t.trim().toLowerCase(),
  );
  expect(heads[0]).toBe('priorité');
  expect(heads.indexOf('question ouverte')).toBeGreaterThan(heads.indexOf('rang de la version'));
  // A « why » repeated in the record shows once on screen.
  const repeated = [
    ...new Set(
      (jal135.changes ?? [])
        .map((c) => c.why)
        .filter((w, _, all) => all.filter((x) => x === w).length > 1),
    ),
  ];
  expect(repeated.length).toBeGreaterThan(0);
  const text = (await panel.textContent()) ?? '';
  for (const why of repeated) {
    const probe = why.slice(0, 50);
    expect(text.split(probe).length - 1, probe).toBeLessThanOrEqual(1);
  }
  await shot(page, 'apres-03-jal135-priorite-dabord');

  // A refusal that overflows the cycle, taken back: the warning goes at once.
  await popilot.getByTestId(`item-${jal147.id}`).getByRole('button').first().click();
  await expect(panel).toContainText('JAL-147');
  await popilot.getByTestId('refuse-item').click();
  await popilot.getByTestId('refuse-item-form').getByRole('button', { name: 'Refuser' }).click();
  const warning = popilot.getByText('Le cycle dépasse sa capacité');
  await expect(warning).toBeVisible({ timeout: 15_000 });
  // « Reprendre », in the « Refusé » bubble of the panel, as the script says.
  await popilot.getByTestId('refuse-item-undo').click();
  await expect(warning).toBeHidden({ timeout: 3_000 });
  await expect(popilot.getByText('Le changement est défait')).toBeHidden({ timeout: 3_000 });
  await shot(page, 'apres-04-refus-repris-sans-alerte');

  // Groupes (a view of « Demandes » since 25/11): no « 2 k€ » for 1 920 €; the amounts never cut.
  await popilot
    .locator('aside nav')
    .getByRole('link', { name: /Demandes/ })
    .click();
  await popilot.getByRole('tab', { name: /Groupes/ }).click();
  const cards = popilot.locator('[data-testid^="group-"]');
  await expect(cards.first()).toBeVisible({ timeout: 15_000 });
  await expect(popilot.getByText(/^[1-9] k€$/)).toHaveCount(0);
  await shot(page, 'apres-05-groupes-montants');

  expect(errors).toEqual([]);
});
