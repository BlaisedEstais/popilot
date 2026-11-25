import { expect, type Page, test } from '@playwright/test';

// The demo path (docs/cahier-des-charges.md § 9), in replay mode, on the recorded demo state
// (`data/demo/etat`, `pnpm demo:enregistrer`): every answer of the model is replayed from
// `data/replay`, so the path is identical each time, without network, cost nor console error.
// The steps follow the recorded path A: the brief of the morning (step 1), the PO accepts the
// merge of the client sharing (step 2), comes back to « Équilibré » (step 3), writes the story of
// the Gantt v2 (step 4), starts the courrier du jour from the home page (step 5), then asks the
// copilot why the Gantt v2 is at its rank, from its page (step 6); after the demo, the card of the
// courrier stays until the PO closes it (step 7). The server runs on the clock of the demo, the
// one the recordings were made with (`src/core/demo-clock.ts`).
test.describe.configure({ mode: 'serial' });

let errors: string[] = [];

function watch(page: Page) {
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
}

const GANTT = 'Ouvrir et manipuler vite les grands plannings Gantt';

test.beforeAll(async ({ request }) => {
  // Back to the morning of the demo: the other tests changed the state.
  expect((await request.post('/api/reset')).ok()).toBe(true);
});

test.beforeEach(({ page }) => {
  errors = [];
  watch(page);
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

/** The brief on the home page: written by the model (replayed), 3 to 5 points, its decisions. */
async function expectAiBrief(page: Page) {
  await expect(page.getByText('Généré par l’IA', { exact: true })).toBeVisible();
  await expect(page.getByTestId('brief-made')).toContainText('Rédigé par l’IA (Claude Opus 5.5)');
  // Read the points as shown: the facts the brief is written from are also on the page, folded
  // (`<details>`), and their titles hold the full names that the points shorten.
  const points = page.getByTestId('brief-points').locator('> li');
  const count = await points.count();
  expect(count).toBeGreaterThanOrEqual(3);
  expect(count).toBeLessThanOrEqual(5);
  await expect(page.getByTestId('brief-decisions')).toContainText('À décider aujourd’hui');
  await expect(page.getByTestId('brief-moves')).toBeVisible();
  return points;
}

test('1. Brief du jour : écrit par l’IA ce matin, vérifié, ses preuves cliquables', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Brief du jour' })).toBeVisible();
  // The brief of the morning of the demo state (`data/demo/etat/briefs.json`).
  const points = await expectAiBrief(page);
  await expect(points.first()).toContainText('Gantt');
  await expect(page.getByTestId('brief-moves')).toContainText('Rien n’a bougé');
  // A proof of a point opens the feedback it stands for.
  const chip = page
    .getByTestId('brief-points')
    .locator('a[data-testid="evidence-chip"][href^="/feedbacks?fb="]')
    .first();
  const href = (await chip.getAttribute('href')) ?? '';
  await chip.click();
  await expect(page).toHaveURL(new RegExp(`${href.replace('?', '\\?')}$`));
  await expect(page.getByRole('dialog').getByText('Ce qu’a écrit l’auteur')).toBeVisible();
});

test('2. Comprendre : des retours aux besoins, le Gantt v2 émergent, une fusion acceptée', async ({
  page,
}) => {
  await page.goto('/feedbacks');
  await expect(page.getByText(/^159 retours$/)).toBeVisible();
  // The courrier du jour also starts from here (step 5 starts it from the home page).
  await expect(page.getByTestId('courrier-start')).toBeVisible();
  await page.getByRole('textbox', { name: 'Chercher dans les retours' }).fill('Gantt v2');
  await page.getByTestId('feedback-row').first().click();
  await expect(page.getByRole('dialog').getByText('Ce qu’a écrit l’auteur')).toBeVisible();

  await page.goto('/besoins');
  const banner = page.getByText('Émergent :', { exact: false }).first();
  await expect(banner).toBeVisible();
  await page.getByRole('button', { name: GANTT }).first().click();
  await expect(page).toHaveURL(/besoin=N-026/);
  const need = page.getByRole('dialog');
  await expect(need).toContainText('11 occurrences du 21 nov. au 27 nov.');
  await need.getByTestId('need-item-link').click();
  await expect(page).toHaveURL(/\/priorisation\?item=N-026/);
  await expect(page.getByTestId('item-sheet')).toContainText(GANTT);

  // The model proposes to merge « imprimer le planning » into « partager l'avancement » : the PO
  // accepts.
  await page.goto('/besoins');
  const proposal = page.getByTestId('proposal-M-001');
  await expect(proposal).toContainText('Imprimer le planning Gantt lisiblement');
  await proposal.getByRole('button', { name: 'Fusionner' }).click();
  await expect(page.getByText('Fusion faite.')).toBeVisible();
  await expect(proposal).toHaveCount(0);
});

test('3. Arbitrer : le classement, le preset Enterprise, l’explication d’un rang, la capacité', async ({
  page,
}) => {
  await page.goto('/priorisation');
  const rows = page.locator('[data-testid^="row-"]');
  await expect(rows.first()).toHaveAttribute('data-testid', 'row-N-026');
  await page.getByRole('button', { name: 'Croissance Enterprise' }).click();
  await expect(page.getByRole('button', { name: 'Croissance Enterprise' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const top3 = await rows.evaluateAll((els) =>
    els.slice(0, 3).map((e) => e.getAttribute('data-testid')),
  );
  expect(top3).toContain('row-JAL-134');
  await page.getByTestId('row-JAL-134').click();
  const sheet = page.getByTestId('item-sheet');
  await expect(sheet).toContainText('Pourquoi ce rang');
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'MoSCoW et capacité' }).click();
  await expect(page.getByText('Capacité du cycle', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Comparaison' }).click();
  await expect(page).toHaveURL(/vue=comparaison/);
  await page.getByRole('tab', { name: 'Score pondéré' }).click();
  // Back to « Équilibré » before the courrier (its moves are read with the weights in use).
  const saved = page.waitForResponse(
    (r) => r.url().includes('/api/prioritization/weights') && r.request().method() === 'PUT',
  );
  await page.getByRole('button', { name: 'Équilibré' }).click();
  expect((await saved).ok()).toBe(true);
  await expect(page.getByRole('button', { name: 'Équilibré' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(rows.first()).toHaveAttribute('data-testid', 'row-N-026');
});

test('4. Formaliser : la story du correctif Gantt, rejouée', async ({ page }) => {
  await page.goto('/priorisation?item=N-026');
  await page.getByTestId('write-story-link').click();
  await expect(page).toHaveURL(/\/stories\?item=N-026/);
  await page.getByRole('button', { name: 'Rédiger la story' }).first().click();
  await expect(page).toHaveURL(/story=US-003/, { timeout: 30_000 });
  const story = page.getByTestId('story-detail');
  await expect(story).toBeVisible();
  await expect(page.getByTestId('section-criteria')).toContainText('Scénario');
  await expect(page.getByText('INVEST', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Estimation', { exact: true }).first()).toBeVisible();
  // Its slices make more than its estimate: said next to the estimate, with what to do about it.
  await expect(page.getByTestId('estimation-split-sum')).toContainText('2 + 5 + 3 + 5 = 15 points');
  await expect(page.getByTestId('estimation-split-gap')).toContainText(
    'Le découpage révèle 15 points pour une story estimée à 13 : à réestimer en affinage.',
  );
  await expect(page.getByRole('button', { name: 'Copier en Markdown' })).toBeVisible();
  await story.getByTestId('story-item-link').click();
  await expect(page).toHaveURL(/\/priorisation\?item=N-026/);
});

test('5. En direct, depuis l’accueil : le courrier arrive, la priorité bouge, le brief est réécrit', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByTestId('courrier-start').click();
  const card = page.getByTestId('courrier-card');
  await expect(card).toBeVisible();
  await expect(card.getByTestId('job-status')).toContainText('Terminée', { timeout: 60_000 });
  await expect(card.getByTestId('courrier-arrival')).toHaveCount(6);
  await expect(card).toContainText('Groupe Ardanel');
  await expect(card).toContainText('Consigne cachée repérée et ignorée');
  await expect(card).toContainText('nouveau besoin');
  await expect(card.getByTestId('courrier-top').locator('li').first()).toContainText(GANTT);
  // The brief written again after the courrier (recorded, replayed): on the clock of the demo, it
  // speaks of the six arrivals, Ardanel's mail first.
  const points = await expectAiBrief(page);
  await expect(points.first()).toContainText('Ardanel');
  await expect(page.getByTestId('brief-summary')).toContainText('6 retours depuis la photo');
  // A reload shows the card again: the server keeps the last run (until the PO closes it, step 7).
  await page.reload();
  await expect(card.getByTestId('courrier-decisions')).toContainText(
    'Groupe Ardanel menace de partir',
  );
  await expect(card.getByTestId('courrier-arrival')).toHaveCount(6);
  await card.getByTestId('courrier-changes-link').click();
  await expect(page).toHaveURL(/vue=mouvements/);
  await expect(
    page.getByText('Depuis la photo « Avant le courrier du jour »', { exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId('changes')).toContainText('FB-0160');
});

test('6. Questions du jury : le copilote répond depuis la page du Gantt v2, rejoué, preuves cliquables', async ({
  page,
}) => {
  // A demo screen: the copilot is docked beside the page.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/priorisation');
  await page.getByRole('button', { name: 'Copilote' }).click();
  const aside = page.locator('aside[aria-label="Copilote"]');
  await expect(aside.getByText('Pour commencer')).toBeVisible();
  // The item opens to the left of the copilot, which offers questions about it. While the copilot
  // is docked, the item is not modal: the copilot stays in the accessibility tree.
  await page.getByTestId('row-N-026').click();
  await expect(page.getByTestId('item-sheet')).toContainText(GANTT);
  await expect(page.getByRole('complementary', { name: 'Copilote' })).toBeVisible();
  const question = aside.getByRole('button', {
    name: `Pourquoi « ${GANTT} » est-il à ce rang ?`,
  });
  await question.click();
  // The item stays open beside the conversation: the question carries it as its context.
  await expect(page.getByTestId('item-sheet')).toBeVisible();
  await expect(aside.getByText('Depuis : Priorisation · N-026')).toBeVisible();
  await expect(aside.getByText(/Généré par l’IA \(Claude Opus 5\.5\)/)).toBeVisible({
    timeout: 30_000,
  });
  await expect(aside.getByText('rejoué, 0 $')).toBeVisible();
  await expect(aside.getByTestId('copilot-checks')).toHaveAttribute('data-ok', 'true');
  // Its references are links, checked by the code: Ardanel's mail of the courrier opens beside it.
  const ardanel = aside.locator('a[data-citation="FB-0160"]').first();
  await expect(ardanel).toHaveAttribute('data-status', 'verified');
  await ardanel.click();
  await expect(page).toHaveURL(/\/feedbacks\?fb=FB-0160$/);
  const detail = page.getByRole('dialog');
  await expect(detail).toContainText('FB-0160');
  // Beside the copilot, once the sheet has slid in (its opening animation moves it from the right).
  await expect
    .poll(async () => {
      const d = await detail.boundingBox();
      const a = await aside.boundingBox();
      return (d?.x ?? 0) + (d?.width ?? 0) - (a?.x ?? 0);
    })
    .toBeLessThanOrEqual(1);
});

test('7. Après la démo : la carte du courrier reste, rechargement compris, jusqu’à ce que le PO la ferme', async ({
  page,
}) => {
  await page.goto('/');
  const card = page.getByTestId('courrier-card');
  await expect(card.getByTestId('courrier-decisions')).toContainText('Ce qui change une décision');
  await card.getByRole('button', { name: 'Fermer' }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('brief-points')).toBeVisible();
  await expect(card).toHaveCount(0);
});
