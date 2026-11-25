/**
 * The links between the tabs of the fake browser (cahier V2, § 2: « une preuve de POpilot ouvre le
 * ticket dans l'onglet Support »). From each tool, a link to another one opens the right element
 * in the right tab; from POpilot (Priorisation, Copilote), a proof opens its source. Each time:
 * the active tab, the address shown (and the window's hash, the demo's deep link), the element
 * open. Then back, forward, reload, the address bar, and the « introuvable » pages.
 *
 * Against `scripts/lourd.sh pnpm v2:dev` (tests/v2/liens.config.ts). No model call (the copilot
 * answers from its recordings), no sound.
 */
import { expect, type FrameLocator, type Page, test } from '@playwright/test';

const CAPTURES = process.env.LIENS_CAPTURES === '1';

async function shot(page: Page, name: string) {
  if (CAPTURES) await page.screenshot({ path: `docs/v2/captures-liens/${name}.png` });
}

/** The fake browser's tabs mount each tool at `/<id>/`: the visible frame of a tool. */
function tool(page: Page, mount: string): FrameLocator {
  return page.frameLocator(`iframe[src^="${mount}"]:not(.invisible)`);
}

/** Where the fake browser says we are: the address bar, the window's hash, the active tab. */
async function expectAt(page: Page, url: string, tab: string | RegExp) {
  await expect(page.getByTestId('adresse')).toHaveAttribute('title', url, { timeout: 15_000 });
  await expect
    .poll(() => decodeURIComponent(new URL(page.url()).hash.slice(1)))
    .toBe(decodeURIComponent(url));
  await expect(page.getByRole('tab', { selected: true })).toContainText(tab);
}

/** Types an address in the address bar, as a visitor would. */
async function typeAddress(page: Page, url: string) {
  await page.getByTestId('adresse').click();
  const input = page.getByRole('textbox', { name: 'Adresse' });
  await input.fill(url);
  await input.press('Enter');
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ request, baseURL }) => {
  // A fresh world: the « avant » state of every tool.
  await request.get('/');
  await request.post('/_world/reset', { headers: { origin: baseURL ?? '' } });
});

test('Support → Back-office → Analytics → Back-office, puis précédente, suivante, rechargement', async ({
  page,
}) => {
  await page.goto('/#support.app/jalon/tickets/48249');
  const support = tool(page, '/support/');
  await expect(
    support.getByRole('heading', { name: 'Journal des connexions pour audit ISO 27001' }),
  ).toBeVisible();
  await expectAt(page, 'support.app/jalon/tickets/48249', '#48249');

  await support.getByRole('link', { name: 'Fiche dans le back-office' }).click();
  await expectAt(page, 'admin.jalon.app/comptes/ACC-004', 'ACC-004');
  const backoffice = tool(page, '/backoffice/');
  await expect(backoffice.getByRole('heading', { name: 'Néréis Ingénierie' })).toBeVisible();
  await shot(page, '01-support-vers-back-office');

  await backoffice.getByRole('link', { name: 'Usage détaillé dans Analytics' }).click();
  await expectAt(page, 'analytics.app/jalon/comptes/ACC-004', 'Comptes · Analytics');
  const analytics = tool(page, '/analytics/');
  await expect(analytics.getByRole('heading', { name: 'Néréis Ingénierie' })).toBeVisible();
  await shot(page, '02-back-office-vers-analytics');

  await analytics.getByRole('link', { name: 'Fiche dans le Back-office' }).click();
  await expectAt(page, 'admin.jalon.app/comptes/ACC-004', 'ACC-004');

  // The Back-office tab's own history: its home, then the account.
  await page.getByRole('button', { name: 'Précédente' }).click();
  await expectAt(page, 'admin.jalon.app/comptes', 'Comptes');
  await expect(backoffice.getByRole('heading', { name: 'Néréis Ingénierie' })).toBeHidden();
  await page.getByRole('button', { name: 'Suivante' }).click();
  await expectAt(page, 'admin.jalon.app/comptes/ACC-004', 'ACC-004');
  await expect(backoffice.getByRole('heading', { name: 'Néréis Ingénierie' })).toBeVisible();

  // Reloading the demo gives back the same page (the window's hash is the deep link).
  await page.reload();
  await expectAt(page, 'admin.jalon.app/comptes/ACC-004', 'ACC-004');
  await expect(
    tool(page, '/backoffice/').getByRole('heading', { name: 'Néréis Ingénierie' }),
  ).toBeVisible();
});

test('Mail → Back-office : l’original d’un transfert, puis la fiche de son client', async ({
  page,
}) => {
  // The address POpilot cites for a forwarded original: its forward's thread opens, the original
  // highlighted.
  await page.goto('/#mail.app/messages/mail-001');
  const mail = tool(page, '/inbox/');
  const original = mail.locator('[data-mail-id="mail-001"][aria-current="true"]');
  await expect(original).toBeVisible();
  await expect(original).toContainText('Karim Belkacem');
  await expectAt(page, 'mail.app/messages/mail-001', 'Intégration Microsoft Teams');
  await shot(page, '03-mail-original-profond');

  await original.getByRole('link', { name: 'Fiche client dans le Back-office' }).click();
  await expectAt(page, 'admin.jalon.app/recherche?q=k.belkacem@hestia-retail.example', 'Recherche');
  await expect(
    tool(page, '/backoffice/').getByRole('heading', { name: 'Hestia Retail' }),
  ).toBeVisible();
  await shot(page, '04-mail-vers-back-office');
});

test('Retours clients → Jalon, puis le widget de Jalon → Retours clients', async ({ page }) => {
  await page.goto('/#retours.app/jalon/commentaires/c-1070');
  const feedback = tool(page, '/feedback/');
  await expect(feedback.getByText('le nouveau gantt met 15 sec').first()).toBeVisible();
  await expectAt(page, 'retours.app/jalon/commentaires/c-1070', 'Commentaire in-app');

  // The page of a customer's own project: not in the demo organisation, said plainly, with a
  // project of the same view one click away.
  await feedback.getByRole('link', { name: 'Ouvrir la page dans Jalon' }).click();
  await expectAt(page, 'jalon.app/projets/4402/gantt', 'Jalon');
  const jalon = tool(page, '/jalon/');
  await expect(
    jalon.getByRole('heading', { name: 'Projet introuvable dans cette organisation' }),
  ).toBeVisible();
  await shot(page, '05-retours-vers-jalon');
  await jalon.getByRole('button', { name: /Ouvrir « Résidence Les Hauts de Vèze/ }).click();
  await expectAt(page, 'jalon.app/projets/9101/gantt', 'Résidence Les Hauts de Vèze');

  // The « Votre avis » widget writes to Retours clients; its link opens the new comment there.
  await jalon.getByTestId('feedback-button').click();
  const panel = jalon.getByTestId('feedback-panel');
  await panel.getByText('Yann Le Goff').click();
  await panel.getByRole('textbox').fill('Les liens entre les outils tombent juste.');
  await panel.getByRole('button', { name: '4 sur 5 : Bien' }).click();
  await panel.getByRole('button', { name: 'Envoyer mon avis' }).click();
  const sent = jalon.getByTestId('feedback-sent');
  await expect(sent).toBeVisible({ timeout: 15_000 });
  const id = /c-\d{4}/.exec((await sent.textContent()) ?? '')?.[0] ?? '';
  expect(id).not.toBe('');
  await sent.getByRole('link', { name: 'Voir dans Retours clients' }).click();
  await expectAt(page, `retours.app/jalon/retours/${id}`, 'Commentaire in-app');
  await expect(
    feedback.getByText('Les liens entre les outils tombent juste.').first(),
  ).toBeVisible();
  await shot(page, '06-jalon-vers-retours');
});

/** Checks that the element a fake URL names is the one open in its tool. */
async function expectOpen(page: Page, url: string) {
  const [host, ...rest] = url.split('/');
  const id = rest.at(-1) ?? '';
  switch (host) {
    case 'support.app':
      await expect(tool(page, '/support/').getByText(`#${id}`).first()).toBeVisible();
      await expect(tool(page, '/support/').locator('[data-not-found]')).toHaveCount(0);
      return;
    case 'mail.app':
      await expect(
        tool(page, '/inbox/').locator(`[data-mail-id="${id}"][aria-current="true"]`),
      ).toBeVisible();
      return;
    case 'retours.app':
      await expect(tool(page, '/feedback/').getByText(id, { exact: true }).first()).toBeVisible();
      await expect(tool(page, '/feedback/').locator('[data-not-found]')).toHaveCount(0);
      return;
    case 'admin.jalon.app':
      await expect(
        tool(page, '/backoffice/').locator(`[data-note="${id}"][aria-current="true"]`),
      ).toBeVisible();
      return;
    default:
      throw new Error(`unexpected source ${url}`);
  }
}

test('POpilot, Priorisation : une preuve ouvre sa source dans l’onglet de son outil', async ({
  page,
}) => {
  // The first need of the ranking (the large Gantt plannings): its proofs come from every tool.
  await page.goto('/#popilot.app/priorisation/N-026');
  const popilot = tool(page, '/popilot/');
  const evidence = popilot.getByTestId('evidence');
  await expect(evidence).toBeVisible({ timeout: 20_000 });
  await evidence.scrollIntoViewIfNeeded();
  await shot(page, '07-priorisation-preuves');
  const links = evidence.getByRole('link');
  const count = Math.min(await links.count(), 6);
  expect(count).toBeGreaterThan(0);
  // The first proofs (a ticket, a comment, an NPS answer, a CRM note, a mail), one after the
  // other, each in its tool's tab, then back to POpilot.
  for (let i = 0; i < count; i++) {
    const link = links.nth(i);
    const url = ((await link.getAttribute('title')) ?? '').replace(/^Ouvrir /, '');
    await link.click();
    await expectAt(page, url, /./);
    await expectOpen(page, url);
    if (i === 0) await shot(page, '08-priorisation-vers-source');
    await page.getByRole('tab', { name: /Priorisation/ }).click();
  }
});

/**
 * The copilot's answer, as its route streams it (AI SDK UI message stream). Stood in for, so that
 * the test does not depend on what the model wrote (the recorded answers replay in
 * `scripts/v2/smoke-copilote.ts`): the suggested question is the world's, the links are the front's.
 */
function copilotStream(text: string): string {
  const chunks = [
    { type: 'start', messageId: 'liens-1' },
    { type: 'start-step' },
    { type: 'text-start', id: 't1' },
    { type: 'text-delta', id: 't1', delta: text },
    { type: 'text-end', id: 't1' },
    { type: 'finish-step' },
    { type: 'finish' },
  ];
  return `${chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join('')}data: [DONE]\n\n`;
}

test('POpilot, Copilote : une référence de la réponse ouvre sa source', async ({ page }) => {
  await page.route('**/popilot/api/copilot**', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    await route.fulfill({
      status: 200,
      headers: {
        'content-type': 'text/event-stream',
        'x-vercel-ai-ui-message-stream': 'v1',
      },
      body: copilotStream(
        '**Le Gantt v2** est en tête du cycle : une régression bloquante qui touche des comptes Enterprise [#48276, note-11]. Le ticket de suivi est [JAL-157].',
      ),
    });
  });
  await page.goto('/#popilot.app/copilote');
  const popilot = tool(page, '/popilot/');
  await popilot
    .getByText(/en tête du cycle/)
    .first()
    .click();
  const answer = popilot.getByTestId('copilot-answer').last();
  // A cited record opens in its tool (a ticket of POpilot stays in POpilot).
  await expect(answer.getByRole('link', { name: 'JAL-157' })).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(800); // the answer's entrance animation, for the capture
  const source = answer.getByRole('link', { name: '#48276' });
  await expect(source).toHaveAttribute('title', 'Ouvrir support.app/jalon/tickets/48276');
  await shot(page, '09-copilote-reference');
  await source.click();
  await expectAt(page, 'support.app/jalon/tickets/48276', '#48276');
  await expectOpen(page, 'support.app/jalon/tickets/48276');
  await shot(page, '10-copilote-vers-source');
  // The CRM note cited next opens in the Back-office's tab.
  await page.getByRole('tab', { name: /Copilote/ }).click();
  await answer.getByRole('link', { name: 'note-11' }).click();
  await expectAt(page, 'admin.jalon.app/notes/note-11', 'Notes CRM');
  await expectOpen(page, 'admin.jalon.app/notes/note-11');
});

test('La barre d’adresse : les adresses profondes de chaque outil', async ({ page }) => {
  await page.goto('/#popilot.app/tableau-de-bord');
  const cases: [string, string, (p: Page) => Promise<void>][] = [
    [
      'retours.app/jalon/nps/nps-0201',
      'NPS',
      (p) => expectOpen(p, 'retours.app/jalon/nps/nps-0201'),
    ],
    [
      'retours.app/jalon/formulaires/rep-004',
      'Formulaire',
      (p) => expectOpen(p, 'retours.app/jalon/formulaires/rep-004'),
    ],
    [
      'retours.app/jalon/mentions/men-001',
      'Réseaux et avis',
      (p) => expectOpen(p, 'retours.app/jalon/mentions/men-001'),
    ],
    [
      'admin.jalon.app/notes/note-01',
      'Notes CRM',
      (p) => expectOpen(p, 'admin.jalon.app/notes/note-01'),
    ],
    [
      'admin.jalon.app/prospects/PRO-01',
      'Prospects',
      async (p) => {
        await expect(tool(p, '/backoffice/').getByText('Mutuelle Varenne').first()).toBeVisible();
      },
    ],
    [
      'jalon.app/projets/9101/gantt/9101-003',
      'Résidence Les Hauts de Vèze',
      async (p) => {
        await expect(tool(p, '/jalon/').getByText('Fondations du bâtiment A').first()).toBeVisible({
          timeout: 20_000,
        });
      },
    ],
    [
      'analytics.app/jalon/usage/gantt',
      'Analytics',
      async (p) => {
        await expect(
          tool(p, '/analytics/').getByRole('heading', { name: 'Planning Gantt', exact: true }),
        ).toBeVisible();
      },
    ],
  ];
  for (const [url, tab, check] of cases) {
    await typeAddress(page, url);
    await expectAt(page, url, tab);
    await check(page);
    if (url.startsWith('jalon.app')) await shot(page, '11-adresse-tache-jalon');
  }
});

test('Une adresse inconnue d’un outil connu : une page « introuvable » propre', async ({
  page,
}) => {
  await page.goto('/#support.app/jalon/tickets');
  const cases: [string, string, string][] = [
    ['support.app/jalon/tickets/99999', '/support/', 'Ticket #99999 introuvable'],
    ['support.app/nulle-part', '/support/', 'Page introuvable'],
    ['mail.app/messages/mail-999', '/inbox/', 'Mail mail-999 introuvable'],
    ['mail.app/nulle-part', '/inbox/', 'Page introuvable'],
    ['retours.app/jalon/retours/c-9999', '/feedback/', 'Retour c-9999 introuvable'],
    ['retours.app/jalon/nulle-part', '/feedback/', 'Page introuvable'],
    ['admin.jalon.app/comptes/ACC-999', '/backoffice/', 'Compte ACC-999 introuvable'],
    ['admin.jalon.app/nulle-part', '/backoffice/', 'Page introuvable'],
    ['jalon.app/nulle-part', '/jalon/', 'Page introuvable'],
    ['analytics.app/jalon/usage/teleportation', '/analytics/', 'Fonction introuvable'],
    ['analytics.app/nulle-part', '/analytics/', 'Page introuvable'],
    ['popilot.app/nulle-part', '/popilot/', 'Page introuvable'],
    ['docs.popilot.app/nulle-part', '/popilot/docs/', 'Cette page n’existe pas'],
  ];
  for (const [url, mount, heading] of cases) {
    await typeAddress(page, url);
    await expect(page.getByTestId('adresse')).toHaveAttribute('title', url);
    await expect(tool(page, mount).getByRole('heading', { name: heading })).toBeVisible({
      timeout: 15_000,
    });
    if (url === 'support.app/jalon/tickets/99999') await shot(page, '12-ticket-introuvable');
    if (url === 'jalon.app/nulle-part') await shot(page, '13-page-introuvable');
  }
  // A host outside the demo: the browser's own page.
  await typeAddress(page, 'ailleurs.example/page');
  await expect(
    page.getByRole('heading', { name: 'Cette adresse n’est pas dans la démo' }),
  ).toBeVisible();
});
