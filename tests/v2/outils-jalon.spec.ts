/**
 * The « outils maison » journey, in a real (muted) browser, on the local Workers: Jalon's home,
 * its large planning (the Gantt v2 incident), a detail opened, a bar dragged and its successors
 * pushed, a Kanban card moved, the « Votre avis » widget and its call to the feedback tool, the
 * administration's rights; the back-office's search, an account, a note, a note arriving live;
 * the analytics' usage, a feature and the funnels. Each test opens its own world (a new context).
 */
import { expect, type Page, test } from '@playwright/test';

/** Opens a tool's page directly (each app is a page of its own behind the gateway). */
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('#root')).not.toBeEmpty();
}

test('Jalon: home, projects, incident', async ({ page }) => {
  await open(page, '/jalon/');
  await expect(page.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible();
  await expect(page.locator('[data-testid^="project-"]')).toHaveCount(6);
  await expect(page.getByTestId('incident-banner')).toContainText('Lenteurs du Gantt');
  await expect(
    page.getByRole('link', { name: /Résidence Les Hauts de Vèze/ }).first(),
  ).toBeVisible();
});

test('Jalon: the large planning loads slowly, then shows its 1 240 tasks and their details', async ({
  page,
}) => {
  await open(page, '/jalon/#/projets/9101/gantt');
  await expect(page.getByTestId('gantt-loading')).toBeVisible();
  await expect(page.getByTestId('gantt-ready')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('gantt-stats')).toContainText('1 240');
  await expect(page.getByTestId('incident-banner')).toBeVisible();
  const row = page.locator('[data-task="9101-011"]');
  await row.getByRole('button', { name: 'Déplier' }).click();
  await expect(
    page.locator('[data-task]').filter({ hasText: 'Logement A-01 · Cloisons' }),
  ).toBeVisible();
  // The blocked task is in the last lot, below the screen: only the rows on screen are drawn.
  await page.getByTestId('gantt').hover();
  await page.mouse.wheel(0, 3000);
  await page
    .locator('[data-task="9101-015"]')
    .getByRole('button', { name: 'Commande des menuiseries du bâtiment B' })
    .first()
    .click();
  const drawer = page.getByTestId('task-drawer');
  await expect(drawer).toContainText('Bloquée');
  await drawer.getByRole('button', { name: 'Proposer des sous-tâches' }).click();
  await expect(drawer).toContainText('Passer la commande au fournisseur');
});

test('Jalon: a bar dragged on the Gantt pushes the tasks that depend on it', async ({ page }) => {
  await open(page, '/jalon/#/projets/9102/gantt');
  await expect(page.getByTestId('gantt-ready')).toBeVisible();
  await page.getByRole('tab', { name: 'Semaines' }).click(); // 7 px a day
  const bar = page
    .locator('[data-task="9102-003"] button[aria-label="Démolition partielle"]')
    .last();
  await bar.scrollIntoViewIfNeeded();
  const box = await bar.boundingBox();
  if (!box) throw new Error('no bar');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 7 * 35, box.y + box.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByText(/déplacée de \+35 jours/)).toBeVisible();
  await expect(page.getByText(/Fondations de l’extension/).last()).toBeVisible();
  const start = await page.evaluate(async () => {
    const res = await fetch('/jalon/api/tasks/9102-004');
    return ((await res.json()) as { task: { startDate: string } }).task.startDate;
  });
  expect(start > '2027-01-04').toBe(true);
});

test('Jalon: a Kanban card moved to another column', async ({ page }) => {
  await open(page, '/jalon/#/projets/9103/kanban');
  const card = page.locator('[data-card="9103-006"]');
  await expect(card).toBeVisible();
  const target = page.locator('[data-column="En pose"]').nth(2); // the « Mobilier » lane
  await card.dragTo(target);
  await expect(page.getByText('Déplacée dans « En pose »')).toBeVisible();
  await expect(target.locator('[data-card="9103-006"]')).toBeVisible();
});

test('Jalon: « Votre avis » writes an in-app comment through the feedback tool’s API', async ({
  page,
}) => {
  let sent: Record<string, unknown> | null = null;
  // The feedback tool is another chantier's: its API is stood in for, the contract is checked.
  await page.route('**/feedback/api/comments', async (route) => {
    sent = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        record: { id: 'c-5001', createdAt: '2026-11-27T10:01:00+01:00', status: 'new', ...sent },
      }),
    });
  });
  await open(page, '/jalon/#/projets/9102/gantt');
  await page.getByTestId('feedback-button').click();
  const panel = page.getByTestId('feedback-panel');
  await panel.getByText('Yann Le Goff').click();
  await panel.getByRole('textbox').fill('Il nous faudrait les jours fériés dans le planning.');
  await panel.getByRole('button', { name: '4 sur 5 : Bien' }).click();
  await panel.getByRole('button', { name: 'Envoyer mon avis' }).click();
  await expect(page.getByTestId('feedback-sent')).toContainText('c-5001');
  // The opinion is the session's user's: choosing the customer signs in as that customer (m17).
  await expect(page.getByTestId('session-user').first()).toContainText('Yann Le Goff');
  expect(sent).toEqual({
    user: { name: 'Yann Le Goff', email: 'yann@boisbrut.example' },
    accountId: 'ACC-047',
    platform: 'web',
    page: '/projets/9102/gantt',
    projectId: null,
    text: 'Il nous faudrait les jours fériés dans le planning.',
    rating: 4,
  });
});

test('Jalon: administration, rights and what does not exist yet', async ({ page }) => {
  await open(page, '/jalon/#/admin/droits');
  await expect(page.getByText('Modifier le planning (dates, dépendances)')).toBeVisible();
  await expect(page.getByText('Rôles personnalisés : pas encore disponibles.')).toBeVisible();
  await page.getByRole('tab', { name: 'Sécurité' }).click();
  await expect(page.getByText('Connexion unique (SSO SAML)')).toBeVisible();
  await expect(page.getByTestId('world')).toContainText('génération 1');
});

test('Back-office: find an account by a contact’s e-mail, read it, add a note', async ({
  page,
}) => {
  await open(page, '/backoffice/');
  await expect(page.getByRole('heading', { name: 'Comptes' })).toBeVisible();
  await page.getByLabel('Retrouver un compte').fill('nathalie.brun@ardanel.example');
  await page.getByLabel('Retrouver un compte').press('Enter');
  const account = page.getByTestId('account');
  await expect(account.getByRole('heading', { name: 'Groupe Ardanel' })).toBeVisible();
  await expect(account).toContainText('Sarah Benali');
  await expect(account).toContainText('Gantt v2 inutilisable');
  await account
    .getByLabel('Texte de la note')
    .fill('Appel avec Nathalie Brun : test du correctif prévu lundi.');
  await account.getByRole('button', { name: 'Ajouter' }).click();
  await expect(page.getByTestId('account-notes')).toContainText('Appel avec Nathalie Brun');
});

test('Back-office: a CRM note that arrives shows at once', async ({ page }) => {
  await open(page, '/backoffice/#/notes');
  await expect(page.getByTestId('notes')).toBeVisible();
  await page.waitForTimeout(500); // the live channel connects
  // Written from elsewhere in the same world (another tab, the requester): the page did not ask for it.
  const status = await page.evaluate(async () => {
    const res = await fetch('/backoffice/api/notes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        authorId: 'EMP-05',
        prospectId: 'PRO-05',
        text: 'Navéo relance : date du SSO avant l’appel d’offres de février ?',
      }),
    });
    return res.status;
  });
  expect(status).toBe(201);
  await expect(page.getByText('Nouvelle note de Julien Morel')).toBeVisible();
  await expect(page.locator('[data-note="note-50"]')).toContainText('nouvelle');
});

test('Analytics: usage by feature, the Gantt, the funnels', async ({ page }) => {
  await open(page, '/analytics/');
  await expect(page.getByRole('heading', { name: 'Usage par fonction' })).toBeVisible();
  await page.getByRole('link', { name: 'Planning Gantt' }).click();
  await expect(
    page
      .locator('h3')
      .filter({ hasText: /plus de 1.000 tâches/ })
      .first(),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Entonnoirs' }).click();
  await expect(page.locator('[data-funnel="FUN-ACTIVATION"]')).toContainText('38,1');
});
