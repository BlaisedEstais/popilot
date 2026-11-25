/**
 * The corrections of POpilot's front after the jury review of 24/11 (vague 3,
 * `docs/revues/2026-11-24-jury-v2.md`), in the real fake browser: the live test « Petit » played in
 * replay, then the screens the review found wrong, and « Réinitialiser » from POpilot.
 *
 * - 🔥 1: the header keeps the demo's date during the test (it jumped to the real one);
 * - 💣 3: a group of « À valider » renders its Markdown (struck « before », lists after a title);
 * - 🔥 8: the drafts' list at 1/5 is a compact list (no button on the titles);
 * - 🔥 11: the tickets' table keeps its last column whole at 1 440 px;
 * - 💣 4: « Réinitialiser » in POpilot reloads the other tabs (Support no longer shows the test).
 *
 * Against `pnpm v2:dev` (tests/v2/fix-front.config.ts). No model call, no sound.
 */
import { expect, type FrameLocator, type Page, test } from '@playwright/test';

const CAPTURES = process.env.FIX_FRONT_CAPTURES === '1';

async function shot(page: Page, name: string) {
  if (!CAPTURES) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `docs/v2/captures-fix-front/${name}.png` });
}

/** The visible frame of a tool (the fake browser mounts each one at `/<id>/`). */
function tool(page: Page, mount: string): FrameLocator {
  return page.frameLocator(`iframe[src^="${mount}"]:not(.invisible)`);
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request, baseURL }) => {
  await request.get('/');
  await request.post('/_world/reset', { headers: { origin: baseURL ?? '' } });
});

test('un test en direct, les écrans corrigés, puis Réinitialiser depuis POpilot', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/#popilot.app/tableau-de-bord');
  const popilot = tool(page, '/popilot/');
  await expect(popilot.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible({
    timeout: 30_000,
  });
  const eyebrow = popilot.getByText(/novembre · \d{2}:\d{2}/).first();
  await expect(eyebrow).toContainText('27 novembre');

  // 🔥 1: during the test, the header keeps the world's day (sampled every second).
  await popilot.getByTestId('launch').click();
  await expect(popilot.getByTestId('cockpit')).toContainText('Test en direct', { timeout: 20_000 });
  for (let i = 0; i < 20; i++) {
    await expect(eyebrow).toContainText('27 novembre');
    await page.waitForTimeout(1000);
  }
  await shot(page, 'apres-01-date-pendant-le-test');
  // The test's end: the cockpit's last stage (« À valider ») done, the date still the world's.
  await expect(popilot.getByTestId('stage-review')).toHaveAttribute('data-state', 'done', {
    timeout: 180_000,
  });
  await page.waitForTimeout(2500);
  await expect(eyebrow).toContainText('27 novembre');

  // The other tools received the test's arrivals: Support shows #48279.
  await page.getByRole('tab', { name: /Support/ }).click();
  await expect(tool(page, '/support/').getByText('#48279').first()).toBeVisible({
    timeout: 20_000,
  });
  await shot(page, 'apres-08a-support-pendant-le-test');
  await page
    .getByRole('tab', { name: /POpilot/ })
    .first()
    .click();

  // 💣 3: the group about SSO, its Markdown rendered.
  await popilot
    .getByRole('link', { name: /À valider/ })
    .first()
    .click();
  const sso = popilot.locator('[data-testid^="review-group-"]').filter({ hasText: 'SSO' }).first();
  await sso.getByRole('button').first().click();
  const panel = popilot.locator('.pp-peek-panel[data-level="1"]');
  await expect(panel.locator('.pp-prose del').first()).toBeVisible({ timeout: 15_000 });
  await expect(panel.locator('.pp-prose')).not.toContainText('~~');
  await expect(panel.locator('.pp-prose ul').first()).toBeVisible();
  await shot(page, 'apres-02-a-valider-markdown');

  // 🔥 8: the drafts at 1/5, an element open beside its group.
  await popilot.getByRole('tab', { name: /Brouillons/ }).click();
  await popilot.locator('[data-testid^="item-"]').first().getByRole('button').first().click();
  await expect(popilot.locator('.pp-peek[data-depth="2"]')).toBeVisible();
  // At 1/5 no « Valider » button sits on the titles.
  await expect(
    popilot.locator('.pp-peek-pane [data-testid^="item-"] button[aria-pressed]').first(),
  ).toBeHidden();
  await shot(page, 'apres-10-brouillons-compacts');

  // 🔥 11: the tickets' table, its last column whole.
  await popilot
    .getByRole('link', { name: /Tickets/ })
    .first()
    .click();
  const lastHead = popilot.getByRole('columnheader', { name: /Clients · ARR/ });
  await expect(lastHead).toBeVisible();
  // The table ends inside its frame: nothing to scroll sideways at 1 440 px.
  const table = popilot.locator('table').first();
  const inner = await table.boundingBox();
  const outer = await table.locator('..').boundingBox();
  expect(inner && outer && inner.x + inner.width <= outer.x + outer.width + 1).toBe(true);
  await shot(page, 'apres-13-tickets-colonnes');

  // 🔥 7: a ticket of the cycle without a story offers « Rédiger la story » (for Claude Code).
  // JAL-151: since the orchestration's merge, JAL-135 gets its story from the agent when it enters
  // the cycle (to validate in « À valider »), so the button is on the tickets still without one.
  await popilot.getByTestId('ticket-JAL-151').getByRole('button').first().click();
  await expect(popilot.getByTestId('write-story')).toBeVisible();
  await popilot.getByTestId('write-story').scrollIntoViewIfNeeded();
  await shot(page, 'apres-15-rediger-la-story');

  // 🔥 2: Coûts tells the guard (the whole demo) from this visit (replay, without the code).
  await popilot.getByRole('link', { name: /Coûts/ }).first().click();
  await expect(popilot.getByTestId('guard')).toContainText('Votre visite');
  await expect(popilot.getByTestId('guard')).toContainText('sans code d’accès');
  await shot(page, 'apres-14-couts');

  // 💣 4: « Réinitialiser » in POpilot; then Support no longer shows the test's ticket.
  await popilot
    .getByRole('link', { name: /Tableau de bord/ })
    .first()
    .click();
  await popilot.getByTestId('reset').click();
  await popilot.getByTestId('reset-confirm').click();
  await expect(popilot.getByTestId('cockpit')).toContainText('En veille', { timeout: 30_000 });
  await page.getByRole('tab', { name: /Support/ }).click();
  const support = tool(page, '/support/');
  await expect(support.getByText(/#4\d{4}/).first()).toBeVisible({ timeout: 30_000 });
  await expect(support.getByText('#48279')).toHaveCount(0);
  await shot(page, 'apres-08b-support-apres-reinitialiser');

  expect(errors).toEqual([]);
});
