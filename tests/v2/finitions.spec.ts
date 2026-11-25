/**
 * The finishing touches after the jury's second review (25/11/2026,
 * `docs/revues/2026-11-25-jury-v2-bis.md`), in the real fake browser: the live test « Petit »
 * played in replay, then the screens the review found wrong.
 *
 * - N1: in « À valider », moving from JAL-135 to JAL-147 shows JAL-147's changes only (duplicate
 *   keys kept JAL-135's four « question ouverte » on screen): the test that would have seen it;
 * - N2: the neutralized hidden instruction (Mobiloo, 0 €) neither flags its card nor raises it;
 *   a card « à regarder » says why;
 * - n3, n1: the group's button counts what is left; a refusal that overflows the cycle says so and
 *   offers to refuse the ticket that entered;
 * - Coûts (🔥 2, m3): the calls at their cost and duration of origin, at the world's time, in French;
 * - « Réinitialiser » (🔥 13 b): 10 a minute per world, then 429 in French.
 *
 * Against `pnpm v2:dev` (tests/v2/finitions.config.ts). No model call, no sound.
 */
import { expect, type FrameLocator, type Page, test } from '@playwright/test';

const CAPTURES = process.env.FINITIONS_CAPTURES === '1';

async function shot(page: Page, name: string) {
  if (!CAPTURES) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: `docs/v2/captures-finitions/${name}.png` });
}

/** The visible frame of a tool (the fake browser mounts each one at `/<id>/`). */
function tool(page: Page, mount: string): FrameLocator {
  return page.frameLocator(`iframe[src^="${mount}"]:not(.invisible)`);
}

interface Item {
  id: string;
  kind: 'request' | 'ticket' | 'draft';
  ticketId?: string;
  flag: string | null;
  changes?: Array<{ field: string }>;
}
interface Group {
  id: string;
  title: string;
  items: Item[];
  stake: { lookAt: boolean; reason: string } | null;
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request, baseURL }) => {
  await request.get('/');
  await request.post('/_world/reset', { headers: { origin: baseURL ?? '' } });
});

test('« Petit », puis À valider, un refus qui déborde et Coûts', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/#popilot.app/tableau-de-bord');
  const popilot = tool(page, '/popilot/');
  await expect(popilot.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible({
    timeout: 30_000,
  });
  await popilot.getByTestId('launch').click();
  await expect(popilot.getByTestId('cockpit')).toContainText('Test en direct', { timeout: 20_000 });
  await expect(popilot.getByTestId('stage-review')).toHaveAttribute('data-state', 'done', {
    timeout: 240_000,
  });
  await page.waitForTimeout(2000);

  // What the API says (same visitor, same world).
  const review = (await (await page.request.get('/popilot/api/review')).json()) as {
    groups: Group[];
  };
  const titles = review.groups.map((g) => g.title);
  const recurring = titles.findIndex((t) => t.startsWith('Tâches récurrentes'));
  const gantt = titles.findIndex((t) => /gantt/i.test(t));
  expect(recurring).toBeGreaterThan(gantt);
  expect(review.groups[recurring]?.stake?.lookAt).toBe(false);

  // N2 on screen: the card of Mobiloo says the instruction was neutralized, nothing « à regarder ».
  await popilot
    .getByRole('link', { name: /À valider/ })
    .first()
    .click();
  const cards = popilot.locator('[data-testid^="review-group-"]');
  const recurringCard = cards.filter({ hasText: /Tâches récurrentes/ }).first();
  await expect(recurringCard).toContainText('Consigne cachée neutralisée');
  await expect(recurringCard).not.toContainText('à regarder');
  const first = review.groups[0];
  if (first?.stake?.lookAt)
    await expect(popilot.getByTestId('stake').first()).toContainText('À regarder : ');
  await shot(page, 'apres-02-a-valider-ordre');

  // N1: JAL-135, then JAL-147 in the same group: each shows its own changes, nothing else.
  const audit = review.groups.find((g) =>
    g.items.some((i) => i.kind === 'ticket' && i.ticketId === 'JAL-147'),
  );
  const jal135 = audit?.items.find((i) => i.ticketId === 'JAL-135');
  const jal147 = audit?.items.find((i) => i.ticketId === 'JAL-147');
  expect(jal135 && jal147).toBeTruthy();
  if (!audit || !jal135 || !jal147) return;
  await popilot.getByTestId(`review-group-${audit.id}`).getByRole('button').first().click();
  const panel = popilot.locator('.pp-peek-panel[data-level="2"]');
  const heads = panel.locator('article h4');
  const fields = (i: Item) => (i.changes ?? []).map((c) => c.field.toLowerCase());
  await popilot.getByTestId(`item-${jal135.id}`).getByRole('button').first().click();
  await expect(panel).toContainText('JAL-135');
  await expect(heads).toHaveCount(fields(jal135).length);
  await popilot.getByTestId(`item-${jal147.id}`).getByRole('button').first().click();
  await expect(panel).toContainText('JAL-147');
  await page.waitForTimeout(1500);
  // The same fields; the screen shows the arbitration's first (polish, 25/11).
  expect((await heads.allTextContents()).map((t) => t.trim().toLowerCase()).sort()).toEqual(
    fields(jal147).sort(),
  );
  expect(fields(jal147)).not.toContain('question ouverte');
  await shot(page, 'apres-01-element-jal147-ses-champs');

  // n3: JAL-135 validated, the group's button says what is left.
  await popilot.getByTestId(`item-${jal135.id}`).getByRole('button').first().click();
  await expect(panel).toContainText('JAL-135');
  await panel.getByRole('button', { name: 'Valider la mise à jour' }).click();
  const groupPanel = popilot.locator('.pp-peek-panel[data-level="1"]');
  await expect(groupPanel.getByRole('button', { name: /Valider les 2 restants/ })).toBeVisible({
    timeout: 10_000,
  });

  // n1: refusing JAL-147's move overflows the cycle: said at once, with a way out.
  await popilot.getByTestId(`item-${jal147.id}`).getByRole('button').first().click();
  await expect(panel).toContainText('JAL-147');
  await popilot.getByTestId('refuse-item').click();
  await popilot.getByTestId('refuse-item-form').getByRole('button', { name: 'Refuser' }).click();
  const warning = popilot.getByText('Le cycle dépasse sa capacité');
  await expect(warning).toBeVisible({ timeout: 15_000 });
  await shot(page, 'apres-04-refus-capacite-alerte');
  await popilot.getByRole('button', { name: 'Refuser aussi JAL-135' }).click();
  await expect(popilot.getByTestId(`item-${jal135.id}`)).toContainText('Refusé', {
    timeout: 15_000,
  });
  const priorities = (await (await page.request.get('/popilot/api/priorities')).json()) as {
    cycle: { fits: boolean };
  };
  expect(priorities.cycle.fits).toBe(true);

  // Coûts: the calls at their origin, at the world's time, in French.
  await popilot.getByRole('link', { name: /Coûts/ }).first().click();
  const calls = popilot.getByTestId('calls');
  await expect(calls).toContainText('Lecture d’une arrivée', { timeout: 15_000 });
  await expect(calls).toContainText('Coût d’origine');
  await expect(calls).not.toContainText('read_arrival');
  await expect(calls).not.toContainText('write_draft');
  await expect(calls.getByRole('cell', { name: '0 ms', exact: true })).toHaveCount(0);
  const hour = (await calls.locator('tbody tr td').first().textContent())?.trim() ?? '';
  expect(hour).toMatch(/^1[01]:\d{2}:\d{2}$/);
  await expect(popilot.getByText(/0 ms en moyenne/)).toHaveCount(0);
  await popilot.getByText('Coût par tâche').scrollIntoViewIfNeeded();
  await shot(page, 'apres-03-couts-origine');
  await calls.scrollIntoViewIfNeeded();
  await shot(page, 'apres-03b-couts-appels');

  expect(errors).toEqual([]);
});

test('« Réinitialiser » : 10 par minute et par monde, puis 429 en français', async ({
  playwright,
  baseURL,
}) => {
  // A world of its own (a new visitor), so that the other journeys keep resetting theirs.
  const visitor = await playwright.request.newContext({ baseURL });
  await visitor.get('/');
  const statuses: number[] = [];
  let message = '';
  for (let n = 0; n < 12; n++) {
    const r = await visitor.post('/_world/reset', { headers: { origin: baseURL ?? '' } });
    statuses.push(r.status());
    if (r.status() === 429)
      message = ((await r.json()) as { error: { message: string } }).error.message;
  }
  expect(statuses.filter((s) => s === 200).length).toBeLessThanOrEqual(10);
  expect(statuses).toContain(429);
  expect(message).toMatch(/^Trop de réinitialisations/);
  await visitor.dispose();
});
