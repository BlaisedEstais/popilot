/**
 * The front of POpilot on the demo dataset, end to end (chantier « Front de POpilot »): every
 * screen, the live test played from start to end (the arrivals, the steps, the consolidation),
 * « À valider » (an element, a group, a comment that becomes a follow-up, a draft edited), and the
 * reset. With `POPILOT_CAPTURES=1`, it also writes the screenshots of `docs/v2/captures-popilot/`
 * at 1440 × 900 and at 390 px.
 *
 *   scripts/lourd.sh pnpm exec playwright test -c tests/v2/popilot-front.config.ts
 */
import { expect, type Page, test } from '@playwright/test';

const CAPTURES = process.env.POPILOT_CAPTURES === '1';
// POPILOT_CAPTURES_DIR writes them elsewhere (the vague 3's « après », docs/v2/captures-fix-front).
const DIR = process.env.POPILOT_CAPTURES_DIR ?? 'docs/v2/captures-popilot';
// The live test eight times faster than real time (its rhythm: one arrival every 10 s).
const APP = '/popilot/?vitesse=8';

async function shot(page: Page, name: string) {
  if (!CAPTURES) return;
  await page.waitForTimeout(400);
  // The toasts of the journey stay out of the pictures.
  const hide = await page.addStyleTag({
    content: '[data-sonner-toaster] { display: none !important; }',
  });
  await page.screenshot({ path: `${DIR}/${name}.png` });
  await hide.evaluate((node) => node.remove());
}

async function open(page: Page, path: string) {
  await page.evaluate((p) => {
    (globalThis as unknown as { location: { hash: string } }).location.hash = p;
  }, path);
}

test.describe.configure({ mode: 'serial' });

test('chaque écran s’affiche, sans erreur', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(`${APP}#/tableau-de-bord`);
  await expect(page.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible();
  await expect(page.getByTestId('cockpit')).toContainText('En veille');
  await expect(page.getByTestId('blocks')).toContainText('Comprendre');
  await expect(page.getByTestId('blocks')).toContainText('Arbitrer');
  await expect(page.getByTestId('blocks')).toContainText('Formaliser');
  await shot(page, '01-tableau-de-bord-veille');

  const screens: [string, string | RegExp][] = [
    ['/a-valider', 'Tout est validé'],
    ['/nouveaux-retours', 'Nouveaux retours'],
    ['/demandes', 'Demandes'],
    ['/groupes', 'Groupes'],
    ['/priorisation', 'Priorisation'],
    ['/tickets', 'Tickets'],
    ['/tickets/JAL-157', 'Gantt v2'],
    ['/copilote', 'Copilote'],
    ['/reglages', 'Brancher Claude Code'],
    ['/couts', 'Coûts'],
  ];
  for (const [path, text] of screens) {
    await open(page, path);
    await expect(page.locator('body')).toContainText(text);
  }
  await open(page, '/demandes/D-0001');
  await expect(page.locator('mark').first()).toBeVisible();
  await open(page, '/groupes/G-01');
  await expect(page.getByText('Demandes par semaine')).toBeVisible();
  await open(page, '/priorisation/JAL-134');
  await expect(page.getByText('Les faits, calculés par le code')).toBeVisible();

  await page.goto('/popilot/docs/#/');
  await expect(page.locator('body')).toContainText('POpilot');
  await shot(page, '12-doc');
  await page.goto('/popilot/docs/#/claude-code');
  await expect(page.locator('body')).toContainText('claude mcp add');
  await shot(page, '13-doc-claude-code');
  expect(errors).toEqual([]);
});

test('test en direct simulé de bout en bout, puis validation, commentaire et réinitialisation', async ({
  page,
}) => {
  await page.goto(`${APP}#/tableau-de-bord`);
  await page.getByTestId('launch').click();
  await expect(page.getByTestId('cockpit')).toContainText('Test en direct');
  // The arrivals land one by one, each run appears in the live feed.
  await expect(page.getByTestId('progress')).toHaveText(/[1-6] sur 6/, { timeout: 20_000 });
  await page.waitForTimeout(3500);
  await shot(page, '02-tableau-de-bord-en-direct');
  await expect(page.getByTestId('current')).toContainText('Test terminé', { timeout: 60_000 });
  await expect(page.getByTestId('progress')).toHaveText('6 sur 6');
  await expect(page.getByTestId('stage-review')).toHaveAttribute('data-state', 'done');
  await expect(page.getByTestId('stage-review')).toContainText('15');
  await expect(page.getByTestId('live-feed')).toContainText('Consolidation des 6 éléments');
  await expect(page.getByTestId('live-feed')).toContainText('Aucune demande');
  await expect(page.getByTestId('live-feed')).toContainText('Consigne cachée ignorée');
  // The lists read again after the last events (the three blocks).
  await expect(page.getByTestId('blocks')).toContainText('37');
  await shot(page, '03-tableau-de-bord-termine');

  // Nouveaux retours: the noise and the injection.
  await open(page, '/nouveaux-retours/arr-S1-06');
  await expect(page.getByText('Consigne cachée signalée, sans effet')).toBeVisible();
  await shot(page, '04-nouveaux-retours');
  await open(page, '/demandes/D-0127');
  await expect(page.locator('mark').first()).toContainText('25 à 30 secondes');
  await shot(page, '05-demandes');
  await open(page, '/groupes/G-01');
  // Customers and prospects apart (revue du 24/11, 🔥 4).
  await expect(page.getByText(/^16 demandes\s:\s\d+ clients?/)).toBeVisible();
  await shot(page, '06-groupes');
  // Priorisation: the decision on the V2 roadmap (💣 1), the V1's scores as a lighting.
  await open(page, '/priorisation');
  await expect(page.getByTestId('prio-cycle')).toBeVisible();
  await expect(page.getByTestId('prio-horizon-short')).toContainText('JAL-135');
  await expect(page.getByTestId('weights')).toHaveCount(0);
  await shot(page, '07-priorisation');
  await open(page, '/priorisation?vue=bouge');
  // The demo dataset does not list the moves (`moves: []`); the Worker does.
  await expect(
    page.getByTestId('prio-moves').or(page.getByRole('heading', { name: 'Rien n’a bougé' })),
  ).toBeVisible();
  await shot(page, '07d-priorisation-bouge');
  await open(page, '/priorisation?vue=eclairage');
  await expect(page.getByTestId('weights')).toBeVisible();
  await expect(page.getByTestId('lighting')).toBeVisible();
  await shot(page, '07c-priorisation-eclairage');
  await open(page, '/priorisation/JAL-134');
  await shot(page, '07b-priorisation-item');
  await open(page, '/tickets?horizon=agent');
  await expect(page.getByTestId('ticket-JAL-165')).toBeVisible();
  await shot(page, '08-tickets');
  await open(page, '/tickets/JAL-157');
  await expect(page.getByText('En attente de votre validation')).toBeVisible();
  await shot(page, '08b-ticket');

  // À valider: the groups, one opened beside the list, an element beside it.
  await open(page, '/a-valider');
  await expect(page.locator('[data-testid^="review-group-"]')).toHaveCount(5);
  await shot(page, '14-a-valider');
  await page.getByTestId('review-group-rg-audit-varenne').getByRole('button').first().click();
  await expect(page.getByText('Nouvelles demandes')).toBeVisible();
  await shot(page, '15-a-valider-groupe');

  // Validate one element from the group's list.
  const draft = page.getByTestId('item-di-S1-03');
  await draft.getByRole('button', { name: 'Valider', exact: true }).click();
  // Validated: pressed (its label reads « Annuler » under the mouse).
  await expect(draft.locator('button[aria-pressed]')).toHaveAttribute('aria-pressed', 'true');

  // Open an element (1/5, 2/5, 2/5), comment it: the comment becomes a follow-up.
  await page.getByTestId('item-ti-JAL-135').getByRole('button').first().click();
  await expect(page.getByText('Ce que l’agent change, et pourquoi')).toBeVisible();
  await shot(page, '16-a-valider-element');
  const box = page.getByPlaceholder(
    'Une remarque : elle devient une suite, sans bloquer la validation',
  );
  await box.fill('Garder le masquage des temps au cycle si Néréis le redemande.');
  await box.press('ControlOrMeta+Enter');
  await expect(page.getByText(/Suite notée\s:\sJAL-16\d/).first()).toBeVisible();

  // Refuse an element (m19), then take the refusal back.
  await open(page, '/a-valider/rg-recurrentes/di-S1-06');
  // The comment's toast sits over the panel's footer, and stays while the mouse is over it (25/11:
  // the click on « Refuser » waited two minutes under it): mouse away, toasts gone, then refuse.
  await page.mouse.move(0, 0);
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0, { timeout: 20_000 });
  await page.getByTestId('refuse-item').click();
  await page.getByLabel('Pourquoi refuser').fill('Le client a déjà sa réponse.');
  await page.getByTestId('refuse-item-form').getByRole('button', { name: 'Refuser' }).click();
  await expect(page.getByTestId('item-di-S1-06')).toContainText('Refusé');
  await shot(page, '16b-a-valider-refuse');
  // « Reprendre » from the toast (it sits over the panel's footer for a few seconds).
  await page.locator('[data-sonner-toast]').getByRole('button', { name: 'Reprendre' }).click();
  await expect(page.getByTestId('refuse-item')).toBeVisible();
  await open(page, '/a-valider/rg-audit-varenne/ti-JAL-135');

  // Validate the whole group: one of its five is already validated, and the mail to Julien Morel
  // left on its own (envoi d'office, 25/11); the button says what is left (seconde revue, n3).
  await page.getByRole('button', { name: /Valider les 3 restants/ }).click();
  await expect(page.getByText('Groupe validé').first()).toBeVisible();
  await expect(page.getByTestId('review-group-rg-audit-varenne')).toContainText('5 sur 5');

  // A draft, edited then validated (the question to the customer).
  await open(page, '/a-valider/rg-droits-planning/di-S1-02');
  await expect(page.getByTestId('draft-body')).toContainText('Une réponse courte suffit');
  await shot(page, '17-a-valider-brouillon');
  await page.getByRole('button', { name: 'Modifier' }).click();
  await page.getByLabel('Objet').fill('Votre message sur le planning');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Retouché par vous')).toBeVisible();
  await page.getByRole('button', { name: 'Valider le brouillon' }).click();
  await expect(page.getByText(/Posé\s:\sRéponse par mail/).first()).toBeVisible();

  // The other screens, after the test (calls to cost, a token to create).
  await open(page, '/couts');
  await expect(page.getByTestId('guard')).toBeVisible();
  await shot(page, '10-couts');
  await open(page, '/reglages');
  await expect(page.getByTestId('triggers')).toBeVisible();
  await shot(page, '09-reglages');

  // A second test asks for a reset first (the same arrivals from the same state).
  await open(page, '/tableau-de-bord');
  await page.getByTestId('launch').click();
  await expect(page.getByText('Ce monde a déjà servi', { exact: true })).toBeVisible();

  // Phone width: the list, then a level over it with « ← ».
  if (CAPTURES) {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, '/tableau-de-bord');
    await shot(page, 'm-01-tableau-de-bord');
    await open(page, '/a-valider');
    await shot(page, 'm-14-a-valider');
    await open(page, '/a-valider/rg-audit-varenne/ti-JAL-135');
    await shot(page, 'm-16-a-valider-element');
    await open(page, '/tickets/JAL-157');
    await shot(page, 'm-08-ticket');
    await open(page, '/tickets');
    await shot(page, 'm-08b-tickets');
    await open(page, '/nouveaux-retours');
    await shot(page, 'm-04-nouveaux-retours');
    await open(page, '/reglages');
    await shot(page, 'm-09-reglages');
    await page.setViewportSize({ width: 1440, height: 900 });
  }

  // Réinitialiser: everything back to the state « avant ».
  await open(page, '/tableau-de-bord');
  await page.getByTestId('reset').click();
  await page.getByTestId('reset-confirm').click();
  await page.waitForLoadState('load');
  await expect(page.getByTestId('cockpit')).toContainText('En veille', { timeout: 15_000 });
  await open(page, '/a-valider');
  await expect(page.getByText('Tout est validé')).toBeVisible();
  await open(page, '/tickets/JAL-135');
  await expect(page.getByText('2 ✢ Important').first()).toBeVisible();
});

test('le copilote répond à une question proposée', async ({ page }) => {
  await page.goto(`${APP}#/copilote`);
  await page
    .getByText(/Pourquoi JAL-157 est-il en tête/)
    .first()
    .click();
  await expect(page.getByTestId('copilot-answer').last()).toContainText('coût Claude', {
    timeout: 30_000,
  });
  await shot(page, '11-copilote');
});
