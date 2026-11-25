import { expect, test } from '@playwright/test';

// Without any model call (replay mode, no recording needed): import, inbox, filters, detail.
// The state may already hold the feedbacks (imported by another test, or a pre-analyzed demo
// state): the tests only rely on the 159 sources of data/demo being there or importable.
test('les retours de démo s’importent sans appel au modèle et se filtrent', async ({ page }) => {
  await page.goto('/feedbacks');
  await expect(page.getByRole('heading', { level: 1, name: 'Feedbacks' })).toBeVisible();
  const importButton = page.getByTestId('import-sources');
  await expect(importButton.or(page.getByTestId('feedback-row').first())).toBeVisible();
  if (await importButton.isVisible()) await importButton.click();
  await expect(page.getByText(/^1\d\d retours$/)).toBeVisible();

  const search = page.getByRole('textbox', { name: 'Chercher dans les retours' });
  await search.fill('nacelle');
  await expect(page.getByText(/^0 retour sur 1\d\d$/)).toBeVisible();
  // One left, in the singular (the ticket 48228 of Datavera).
  await search.fill('48228');
  await expect(page.getByText(/^1 retour sur 1\d\d$/)).toBeVisible();
  await search.fill('Gantt v2');
  await expect(page.getByTestId('feedback-row').first()).toBeVisible();
  await page.getByTestId('feedback-row').first().click();
  await expect(page).toHaveURL(/fb=FB-\d{4}/);
  await expect(page.getByRole('dialog').getByText('Ce qu’a écrit l’auteur')).toBeVisible();
});

test('le détail montre ce qui part chez le modèle : l’IBAN est masqué', async ({ page }) => {
  // mail-028.eml (changement de RIB) is FB-0126: ids are stable across imports.
  await page.goto('/feedbacks?fb=FB-0126');
  const panel = page.getByRole('dialog');
  await expect(panel).toContainText('mail-028.eml');
  await expect(panel).toContainText('FR76 1234 5678 9012 3456 7890 104');
  // The model of the analysis is named as people read it, never by its id.
  await expect(panel).toContainText('Claude Haiku 5.5');
  await expect(panel).not.toContainText('claude-haiku');
  await panel.getByText(/Version masquée/).click();
  await expect(panel.getByText('[IBAN_1]').first()).toBeVisible();
  await expect(panel.getByText(/seul le texte masqué part chez le fournisseur/)).toBeVisible();
});

test('la page des besoins s’ouvre', async ({ page }) => {
  await page.goto('/besoins');
  await expect(page.getByRole('heading', { level: 1, name: 'Besoins' })).toBeVisible();
  await expect(
    page.getByText('Aucun besoin pour l’instant').or(page.getByTestId('need-row').first()),
  ).toBeVisible();
});
