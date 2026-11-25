/**
 * Blaise's feedback on the screens (25/11/2026), in the real fake browser.
 *
 * 1. The bug: a test, then « Démo › Réinitialiser la démo » in the fake browser, then a second
 *    test. The reset kept POpilot's frame (same React key as before: its old page, its WebSocket
 *    on the old generation), so the second test stayed at « 1 sur 6 ». Every frame must be a new
 *    page after a reset, from either button, and a page that sees a new generation reloads itself.
 * 2. The welcome bubble and the order of the tabs.
 * 4. POpilot's navigation (« Votre travail : À valider », one section for the three blocks, Groupes
 *    a view of Demandes with the old addresses redirected, Réglages at the bottom), Priorisation
 *    as an arbitration, Tickets for the developers.
 * 5, 6, 7. The copilot's header on one line; the sidebar folded by hand and by a side panel; a
 *    ticket's cost in euros via Claude Code and dollars via the API.
 *
 * Against `pnpm v2:dev` (tests/v2/retours-front.config.ts). No model call, no sound.
 */
import { expect, type Frame, type FrameLocator, type Page, test } from '@playwright/test';

const CAPTURES = process.env.RETOURS_CAPTURES === '1';

async function shot(page: Page, name: string) {
  if (!CAPTURES) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: `docs/v2/captures-retours-front/${name}.png` });
}

/** The visible frame of a tool (the fake browser mounts each one at `/<id>/`). */
function tool(page: Page, mount: string): FrameLocator {
  return page.frameLocator(`iframe[src^="${mount}"]:not(.invisible)`);
}

/** The live frame (a page, not a locator) of a tool, to mark its document. */
function frameOf(page: Page, mount: string): Frame | undefined {
  return page.frames().find((f) => {
    try {
      return new URL(f.url()).pathname.startsWith(mount);
    } catch {
      return false; // a frame still without an address
    }
  });
}

/** Marks the current document of a tool's frame: a new page after a reset has no mark. */
async function mark(page: Page, mount: string): Promise<void> {
  const frame = frameOf(page, mount);
  expect(frame, `frame ${mount}`).toBeDefined();
  // In the frame (the tests are typed without the DOM): its global object, marked.
  await frame?.evaluate(() => {
    (globalThis as unknown as { __before?: boolean }).__before = true;
  });
}

async function isFresh(page: Page, mount: string): Promise<boolean> {
  const frame = frameOf(page, mount);
  if (!frame) return true;
  return frame
    .evaluate(() => (globalThis as unknown as { __before?: boolean }).__before !== true)
    .catch(() => true);
}

async function playPetit(page: Page) {
  const popilot = tool(page, '/popilot/');
  await expect(popilot.getByTestId('launch')).toBeEnabled({ timeout: 30_000 });
  await popilot.getByTestId('launch').click();
  await expect(popilot.getByTestId('cockpit')).toContainText('Test en direct', { timeout: 20_000 });
  await expect(popilot.getByTestId('stage-review')).toHaveAttribute('data-state', 'done', {
    timeout: 240_000,
  });
  await expect(popilot.getByTestId('progress')).toContainText('6 sur 6');
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request, baseURL }) => {
  await request.get('/');
  await request.post('/_world/reset', { headers: { origin: baseURL ?? '' } });
});

test('un test, « Démo › Réinitialiser la démo », puis un second test jusqu’au bout', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/#popilot.app/tableau-de-bord');
  const popilot = tool(page, '/popilot/');
  await expect(popilot.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible({
    timeout: 30_000,
  });
  await playPetit(page);
  // Blaise looked at another tool before resetting.
  await page.getByRole('tab', { name: 'Support' }).click();
  await expect(tool(page, '/support/').locator('body')).toBeVisible();
  await page.getByRole('tab', { name: 'POpilot' }).click();
  await mark(page, '/popilot/');
  await mark(page, '/support/');

  await page.getByRole('button', { name: 'Démo' }).click();
  await page.getByRole('menuitem', { name: 'Réinitialiser la démo' }).click();
  await expect(page.getByText('Démo réinitialisée')).toBeVisible({ timeout: 20_000 });

  // Every frame is a new page: POpilot at once, Support when it is shown again.
  await expect.poll(() => isFresh(page, '/popilot/'), { timeout: 20_000 }).toBe(true);
  await expect(popilot.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible({
    timeout: 30_000,
  });
  await expect(popilot.getByTestId('launch')).toContainText('Lancer un test en direct');
  await page.getByRole('tab', { name: 'Support' }).click();
  await expect.poll(() => isFresh(page, '/support/'), { timeout: 20_000 }).toBe(true);
  await page.getByRole('tab', { name: 'POpilot' }).click();

  // The second test goes to the end.
  await playPetit(page);
  await shot(page, 'apres-30-second-test-termine');
  expect(errors).toEqual([]);
});

/** The cost of a ticket on the plan (`@popilot/popilot-api`, `claude-code.ts`): 180 € HT for 1 920 $ a week. */
const EUR_PER_API_USD = 180 / ((1920 * 52) / 12);
const euros = (n: number) =>
  new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
/** Spaces as the screen writes them (narrow or no-break), for a comparison of the words. */
const flat = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ');

test('la navigation de POpilot, la priorisation, les tickets et leur coût', async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#popilot.app/tableau-de-bord');
  const popilot = tool(page, '/popilot/');
  await expect(popilot.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible({
    timeout: 30_000,
  });
  // This test's visitor has its own world (a new context): « Petit » played by the API, so that
  // « À valider », « Ce qui a bougé » and the tickets are those after the test.
  await page.request.post('/popilot/api/live-test', {
    headers: { origin: baseURL ?? '' },
    data: { scenarioId: 'S1' },
  });
  await expect
    .poll(
      async () =>
        (
          (await (await page.request.get('/popilot/api/live-test')).json()) as {
            test: { state: string } | null;
          }
        ).test?.state,
      { timeout: 300_000, intervals: [2000] },
    )
    .toBe('done');
  await page.reload();
  await expect(popilot.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible({
    timeout: 30_000,
  });
  // The PO's work, said on the dashboard and in the sidebar; the rest is for information.
  await expect(popilot.getByTestId('your-work')).toContainText('Votre travail');
  await expect(popilot.getByTestId('your-work')).toContainText('pour information');
  await expect(popilot.getByTestId('nav-a-valider')).toContainText('Votre travail');
  const nav = popilot.locator('aside nav');
  await expect(nav).toContainText('Comprendre · Arbitrer · Formaliser');
  for (const [label, block] of [
    ['Demandes', 'Comprendre'],
    ['Priorisation', 'Arbitrer'],
    ['Tickets', 'Formaliser'],
  ] as const)
    await expect(nav.getByRole('link', { name: label })).toContainText(block);
  await expect(nav.getByRole('link', { name: 'Groupes' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Réglages' })).toHaveCount(0);
  await expect(popilot.locator('aside').getByRole('link', { name: 'Réglages' })).toBeVisible();
  // The three cards of the dashboard keep the subject's names.
  for (const block of ['Comprendre', 'Arbitrer', 'Formaliser'])
    await expect(popilot.getByTestId('blocks')).toContainText(block);

  // An old address of « Groupes » leads to the view « Groupes » of « Demandes », the group open.
  await page.goto('/#popilot.app/groupes/G-01');
  await expect(popilot.getByText('Demandes par semaine')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('adresse')).toContainText('popilot.app/demandes/groupes/G-01');
  await expect(popilot.getByTestId('demandes-views')).toBeAttached();
  // A side panel folds the sidebar by itself; closing it brings the sidebar back.
  await expect(popilot.locator('aside')).toHaveAttribute('data-collapsed', 'true');
  await shot(page, 'apres-31-groupe-barre-repliee');
  await popilot.locator('button[aria-label="Fermer"]:visible').first().click();
  await expect(popilot.locator('aside')).not.toHaveAttribute('data-collapsed', 'true', {
    timeout: 10_000,
  });
  await popilot.getByRole('tab', { name: /Demandes/ }).click();
  await expect(page.getByTestId('adresse')).toContainText('popilot.app/demandes');

  // By hand: folded with one click, unfolded with another; that choice then wins over a panel.
  await popilot.getByTestId('sidebar-toggle').click();
  await expect(popilot.locator('aside')).toHaveAttribute('data-collapsed', 'true');
  const width = await popilot.locator('aside').evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBeLessThanOrEqual(72);
  await popilot.getByTestId('sidebar-toggle').click();
  await expect(popilot.locator('aside')).not.toHaveAttribute('data-collapsed', 'true');
  await page.goto('/#popilot.app/a-valider');
  await expect(popilot.getByRole('heading', { name: 'À valider' }).first()).toBeVisible({
    timeout: 30_000,
  });
  await popilot
    .locator('[data-testid^="review-group-"]')
    .first()
    .getByRole('button')
    .first()
    .click();
  // Unfolded by hand just before, it stays unfolded although a panel opened: the hand wins.
  await expect(page.getByTestId('adresse')).toContainText(/popilot\.app\/a-valider\/./);
  await expect(popilot.locator('aside')).not.toHaveAttribute('data-collapsed', 'true');
  await shot(page, 'apres-35-choix-a-la-main');

  // Priorisation: the arbitration (capacity, MoSCoW, lines, what moved and why, the lighting).
  await page.goto('/#popilot.app/priorisation');
  await expect(popilot.getByTestId('prio-cycle')).toContainText('Capacité du cycle', {
    timeout: 30_000,
  });
  await expect(popilot.getByTestId('prio-cycle')).toContainText('60 %');
  await expect(popilot.getByTestId('prio-horizon-short')).toContainText('Must');
  await expect(popilot.getByTestId('prio-horizon-short')).toContainText('Cumul du cycle');
  await expect(popilot.getByTestId('prio-moves-aside')).toContainText('Pourquoi');
  await expect(popilot.getByTestId('prio-lighting-aside')).toContainText('pas la décision');
  await expect(popilot.getByTestId('prio-horizon-medium')).toBeVisible();
  await shot(page, 'apres-32-priorisation');

  // Tickets: what is shared with the developers.
  await page.goto('/#popilot.app/tickets');
  await expect(popilot.getByText(/partagé avec les devs/)).toBeVisible({ timeout: 30_000 });

  // A ticket's cost: euros via Claude Code, dollars via the API, the same numbers as the API's.
  const ticket = (await (await page.request.get('/popilot/api/tickets/JAL-135')).json()) as {
    versions: Array<{ label: string; costEstimateUsd: number }>;
  };
  const usd = ticket.versions.reduce((n, v) => n + v.costEstimateUsd, 0);
  await page.goto('/#popilot.app/tickets/JAL-135');
  const cost = popilot.getByTestId('ticket-cost');
  await expect(cost).toBeVisible({ timeout: 30_000 });
  expect(flat((await cost.textContent()) ?? '')).toContain(flat(euros(usd * EUR_PER_API_USD)));
  await expect(cost).toContainText('via Claude Code');
  await expect(
    popilot.getByText(/via l’API Claude\), au barème des tickets livrés/).first(),
  ).toBeVisible();
  await cost.scrollIntoViewIfNeeded();
  await shot(page, 'apres-33-ticket-cout');

  // The copilot's header: one line, not a third of the page.
  await page.goto('/#popilot.app/copilote');
  const head = popilot.getByTestId('copilote').locator('header').first();
  await expect(head).toContainText('Copilote', { timeout: 30_000 });
  const box = await head.boundingBox();
  expect(box?.height ?? 999).toBeLessThanOrEqual(72);
  expect(errors).toEqual([]);
});

test('« Réinitialiser » de POpilot remet aussi chaque onglet à neuf', async ({ page }) => {
  await page.goto('/#popilot.app/tableau-de-bord');
  const popilot = tool(page, '/popilot/');
  await expect(popilot.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole('tab', { name: 'Mail' }).click();
  await expect(tool(page, '/inbox/').locator('body')).toBeVisible();
  await page.getByRole('tab', { name: 'POpilot' }).click();
  await mark(page, '/popilot/');
  await mark(page, '/inbox/');

  await popilot.getByTestId('reset').click();
  await popilot.getByTestId('reset-confirm').click();
  await expect(page.getByText('Démo réinitialisée', { exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await expect.poll(() => isFresh(page, '/popilot/'), { timeout: 20_000 }).toBe(true);
  await expect(popilot.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole('tab', { name: 'Mail' }).click();
  await expect.poll(() => isFresh(page, '/inbox/'), { timeout: 20_000 }).toBe(true);
});

test('une page qui voit une génération plus récente se recale seule', async ({ page, baseURL }) => {
  await page.goto('/#popilot.app/tableau-de-bord');
  const popilot = tool(page, '/popilot/');
  await expect(popilot.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible({
    timeout: 30_000,
  });
  await mark(page, '/popilot/');
  // Reset from elsewhere (another window of the same visitor): this page does not know.
  const res = await page.request.post('/_world/reset', { headers: { origin: baseURL ?? '' } });
  expect(res.ok()).toBe(true);
  // Its next answer carries the new generation (`x-popilot-generation`): every tab is rebuilt.
  await popilot.getByRole('link', { name: /Coûts/ }).first().click();
  await expect(page.getByText('Démo réinitialisée ailleurs')).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => isFresh(page, '/popilot/'), { timeout: 20_000 }).toBe(true);
});

test('la bulle d’accueil, une fois, et l’ordre des onglets', async ({ page }) => {
  await page.goto('/#popilot.app/tableau-de-bord');
  // The tabs: POpilot, Doc, Jalon, Back-office beside it, Support, Mail, Retours clients, Analytics.
  const tabs = page.getByRole('tablist', { name: 'Onglets' }).getByRole('tab');
  await expect(tabs).toHaveCount(8);
  const names = await tabs.evaluateAll((els) => els.map((e) => e.getAttribute('title') ?? ''));
  const order = [
    'POpilot',
    'Doc',
    'Jalon',
    'Back-office',
    'Support',
    'Mail',
    'Retours',
    'Analytics',
  ];
  expect(names.map((n) => order.findIndex((o) => n.includes(o)))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);

  // The bubble at the first visit: who is who, in three groups.
  const bubble = page.getByTestId('bienvenue');
  await expect(bubble).toBeVisible();
  await expect(bubble).toContainText('l’agent IA au service du PO');
  await expect(bubble).toContainText('le produit que gère le PO');
  await expect(bubble).toContainText('Support, Mail, Retours, Analytics');
  // It never covers a tool: it sits above the page, which starts under it.
  const bubbleBox = await bubble.boundingBox();
  const frameBox = await page.locator('main').boundingBox();
  expect((bubbleBox?.y ?? 0) + (bubbleBox?.height ?? 0)).toBeLessThanOrEqual(
    (frameBox?.y ?? 0) + 1,
  );
  await shot(page, 'apres-34-bulle-accueil');

  // Closed in one click, it does not come back, even after a reload.
  await page.getByRole('button', { name: 'Fermer la bulle d’accueil' }).click();
  await expect(bubble).toBeHidden();
  await page.reload();
  await expect(page.getByRole('tablist', { name: 'Onglets' })).toBeVisible();
  await expect(page.getByTestId('bienvenue')).toBeHidden();
  // « Démo » reopens it.
  await page.getByRole('button', { name: 'Démo' }).click();
  await page.getByRole('menuitem', { name: 'Les onglets de la démo' }).click();
  await expect(page.getByTestId('bienvenue')).toBeVisible();
});
