import { expect, test } from '@playwright/test';

test('l’appli s’ouvre sur le brief du jour, en mode rejeu, avec les données chargées', async ({
  page,
  request,
}) => {
  const workspace = (await (await request.get('/api/workspace')).json()) as { demoToday: string };
  // The one date format of the app (src/core/dates.ts): « vendredi 27 nov. ».
  const day = new Date(`${workspace.demoToday}T12:00:00Z`);
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('fr-FR', { ...options, timeZone: 'Europe/Paris' }).format(day);
  const demoToday = `${format({ weekday: 'long' })} ${format({ day: 'numeric', month: 'short' }).replace(/^1 /, '1er ')}`;
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Brief du jour' })).toBeVisible();
  await expect(page.getByTestId('mode-badge')).toHaveText(/Rejeu/);
  // En rejeu, rien n'est facturé.
  await expect(page.getByTestId('total-cost')).toHaveText(/^0,00\s\$US$/);
  await expect(page.getByTestId('demo-today')).toHaveText(demoToday);
});

test('la barre latérale mène à chaque page', async ({ page }) => {
  await page.goto('/');
  const pages = ['Feedbacks', 'Besoins', 'Priorisation', 'Stories', 'Réglages', 'Brief du jour'];
  for (const title of pages) {
    await page.getByRole('link', { name: title, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  }
  await expect(page).toHaveURL(/\/$/);
});

test('Réglages affiche le mode et le journal des coûts', async ({ page }) => {
  await page.goto('/reglages');
  await expect(page.getByTestId('settings-mode')).toHaveText('Rejeu');
  await expect(page.getByText('Coût total')).toBeVisible();
  // The journal of the calls (the demo path made some) names the models as people read them,
  // never by their id.
  await expect(
    page.getByText('Journal des appels').or(page.getByText('Aucun appel au modèle pour l’instant')),
  ).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/claude-[a-z]+-\d/);
});

test('le copilote s’ouvre dans un panneau latéral', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Copilote' }).click();
  await expect(page.getByRole('dialog', { name: 'Copilote' })).toBeVisible();
});

test('une adresse inconnue mène à une page claire', async ({ page }) => {
  await page.goto('/nulle-part');
  await expect(page.getByRole('heading', { level: 1, name: 'Page introuvable' })).toBeVisible();
});
