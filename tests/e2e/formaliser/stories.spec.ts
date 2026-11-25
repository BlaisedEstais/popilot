import { expect, test } from '@playwright/test';

// On the demo state of the e2e run (data/demo/etat): the stories of the SSO (US-001) and of the
// client sharing (US-002) are written; the others are to write.
test('Stories : les stories du matin, et les items à formaliser avec leur recherche', async ({
  page,
}) => {
  await page.goto('/stories');
  await expect(page.getByRole('heading', { level: 1, name: 'Stories' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'US-001' }).or(page.getByText('US-001')).first(),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Rédiger une story' }).click();
  const picker = page.getByRole('dialog', { name: 'Rédiger une story' });
  await expect(picker).toBeVisible();
  await picker.getByRole('textbox', { name: 'Chercher un item à formaliser' }).fill('sso');
  await expect(picker.getByText('SSO SAML 2.0 (Entra ID, Okta, Google Workspace)')).toBeVisible();
  await expect(picker.getByText('estimé à 13 points')).toBeVisible();
  await expect(picker.getByRole('link', { name: 'voir US-001' })).toBeVisible();
});

test('Stories : une story mène à son item dans la priorisation', async ({ page }) => {
  await page.goto('/stories?story=US-001');
  await expect(page.getByTestId('story-detail')).toContainText('SSO');
  await page.getByTestId('story-item-link').click();
  await expect(page).toHaveURL(/\/priorisation\?item=JAL-134/);
});

test('Stories : une story inconnue mène à une erreur claire', async ({ page }) => {
  await page.goto('/stories?story=US-404');
  await expect(page.getByText('Story introuvable : US-404.')).toBeVisible();
});
