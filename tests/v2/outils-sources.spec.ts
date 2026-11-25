/**
 * The source tools in the fake browser, as a visitor of the demo uses them: the Support tab, a
 * reply on a ticket, a live arrival that shows up without a reload; the Mail tab, a forward with its
 * original attached; the Retours clients tab, a comment that arrives and gets a reply; then
 * « Réinitialiser ». The arrivals are posted the way POpilot's requester does (the scenario's
 * record, through the tool's API), with the page's own cookie. No model call, no sound.
 */
import { expect, type FrameLocator, type Page, test } from '@playwright/test';
import { scenario } from '../../packages/world-data/src/scenarios.ts';

function arrival(id: string) {
  const found = scenario('S1').arrivals.find((a) => a.id === id);
  if (!found) throw new Error(`no arrival ${id}`);
  return found;
}

/** Opens the demo on a fake URL (deep link of the fake browser) and gives the tool's frame. */
async function openTool(page: Page, fakeUrl: string, mount: string): Promise<FrameLocator> {
  await page.goto(`/#${fakeUrl}`);
  const frame = page.frameLocator(`iframe[src^="${mount}"]`);
  await expect(frame.locator('#root')).not.toBeEmpty();
  return frame;
}

test.describe.configure({ mode: 'serial' });

test('Support : la file, un ticket, une réponse, une arrivée en direct', async ({ page }) => {
  await page.goto('/');
  await page.request.post('/_world/reset', { headers: { origin: new URL(page.url()).origin } });
  const support = await openTool(page, 'support.app/jalon/tickets', '/support/');
  await expect(support.getByRole('heading', { name: 'Tickets non résolus' })).toBeVisible();
  await expect(page.getByText('support.app', { exact: false }).first()).toBeVisible();

  await support.getByText('Le Gantt plante sous Firefox').first().click();
  await expect(
    support.getByRole('heading', { name: 'Le Gantt plante sous Firefox' }),
  ).toBeVisible();
  await support
    .getByLabel('Réponse au client')
    .fill('Bonjour Julien, nous regardons votre planning.');
  await support.getByRole('button', { name: 'Envoyer' }).click();
  await expect(support.getByText('Réponse ajoutée au ticket')).toBeVisible();
  await expect(
    support.getByText('Bonjour Julien, nous regardons votre planning.', { exact: true }),
  ).toBeVisible();

  await support.getByRole('button', { name: 'Note interne' }).click();
  await support.getByLabel('Note interne').fill('Lié au Gantt v2 (JAL-157).');
  await support.getByRole('button', { name: 'Ajouter la note' }).click();
  await expect(support.getByText('Lié au Gantt v2 (JAL-157).')).toBeVisible();

  const s101 = arrival('S1-01');
  const res = await page.request.post('/support/api/tickets', { data: s101.payload });
  expect(res.status()).toBe(201);
  await expect(support.getByText('#48279').first()).toBeVisible({ timeout: 10_000 });
  await expect(support.getByText('Nouveau', { exact: true }).first()).toBeVisible();
});

test('Boîte mail : un transfert arrive, l’original joint est intact', async ({ page }) => {
  await page.goto('/');
  const mail = await openTool(page, 'mail.app/boite-de-reception', '/inbox/');
  await expect(mail.getByRole('heading', { name: 'Boîte de réception' })).toBeVisible();
  const s103 = arrival('S1-03');
  if (s103.kind !== 'email') throw new Error('S1-03 is a mail');
  const res = await page.request.post('/inbox/api/messages', {
    data: { message: s103.payload, attached: s103.attached },
  });
  expect(res.status()).toBe(201);
  const row = mail.getByText(s103.payload.subject).first();
  await expect(row).toBeVisible({ timeout: 10_000 });
  await row.click();
  await expect(mail.getByText('Message d’origine joint').first()).toBeVisible();
  const original = s103.attached[0];
  if (original) await expect(mail.getByText(original.subject).first()).toBeVisible();
  await mail.getByLabel('Réponse').fill('Merci Julien, je regarde avec l’équipe.');
  await mail.getByRole('button', { name: 'Envoyer' }).last().click();
  await expect(mail.getByText('Merci Julien, je regarde avec l’équipe.').first()).toBeVisible();
});

test('Retours clients : un commentaire arrive et reçoit une réponse, puis Réinitialiser', async ({
  page,
}) => {
  await page.goto('/');
  const fb = await openTool(page, 'retours.app/jalon/retours', '/feedback/');
  await expect(fb.getByRole('heading', { name: 'Tous les retours' })).toBeVisible();
  const s102 = arrival('S1-02');
  if (s102.kind !== 'comment') throw new Error('S1-02 is a comment');
  const res = await page.request.post('/feedback/api/comments', { data: s102.payload });
  expect(res.status()).toBe(201);
  const card = fb.getByText(s102.payload.text.slice(0, 30)).first();
  await expect(card).toBeVisible({ timeout: 10_000 });
  await card.click();
  await fb.getByLabel('Réponse au client').fill('Merci ! Une question pour bien comprendre.');
  await fb.getByRole('button', { name: 'Répondre' }).click();
  await expect(fb.getByText('Merci ! Une question pour bien comprendre.').first()).toBeVisible();

  const reset = await page.request.post('/_world/reset', {
    headers: { origin: new URL(page.url()).origin },
  });
  expect(reset.ok()).toBe(true);
  const items = await (await page.request.get('/feedback/api/items')).json();
  expect(JSON.stringify(items)).not.toContain(s102.payload.id);
  const tickets = await (await page.request.get('/support/api/tickets?view=tous')).json();
  expect(tickets.tickets).toHaveLength(56);
});
