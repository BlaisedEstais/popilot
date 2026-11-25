import { expect, test } from '@playwright/test';

// On the demo state of the e2e run (no feedback analysed yet): the backlog items are ranked
// without the model, a correction of the PO re-ranks at once, and the diff since a photo says why.

test('la priorisation classe le backlog et les presets changent le classement', async ({
  page,
}) => {
  await page.goto('/priorisation');
  await expect(page.getByRole('heading', { level: 1, name: 'Priorisation' })).toBeVisible();
  const rows = page.locator('[data-testid^="row-"]');
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeGreaterThan(5);
  await page.getByRole('button', { name: 'Quick wins' }).click();
  await expect(page.getByRole('button', { name: 'Quick wins' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('tab', { name: 'RICE' }).click();
  await expect(page).toHaveURL(/vue=rice/);
  await page.getByRole('tab', { name: 'MoSCoW et capacité' }).click();
  await expect(page.getByText('Capacité du cycle', { exact: true })).toBeVisible();
});

test('une correction du PO, avec sa note, apparaît dans « Ce qui a bougé »', async ({
  page,
  request,
}) => {
  const photo = await request.post('/api/prioritization/snapshots', {
    data: { label: 'Avant la correction', trigger: 'manual' },
  });
  expect(photo.ok()).toBe(true);
  const corrected = await request.put('/api/prioritization/items/JAL-144/inputs', {
    data: {
      input: 'reach',
      value: 20,
      note: 'Les 20 comptes créés cette semaine en profiteraient.',
    },
  });
  expect(corrected.ok()).toBe(true);
  await page.goto('/priorisation?vue=mouvements');
  await expect(
    page.getByText('Depuis la photo « Avant la correction »', { exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId('changes')).toContainText('portée 0 → 20 comptes');
  await page.goto('/priorisation?item=JAL-144');
  const sheet = page.getByTestId('item-sheet');
  await expect(sheet).toContainText('Pourquoi ce rang');
  await expect(sheet).toContainText('Les 20 comptes créés cette semaine en profiteraient.');
  await expect(sheet.getByRole('button', { name: 'Revenir à la proposition' })).toBeVisible();
});

test('le nom proposé pour la photo suivante suit les photos prises, sans recharger', async ({
  page,
  request,
}) => {
  const view = (await (await request.get('/api/prioritization')).json()) as {
    snapshots: unknown[];
  };
  const next = view.snapshots.length + 1;
  await page.goto('/priorisation?vue=mouvements');
  const name = page.getByRole('textbox', { name: 'Nom de la photo' });
  await expect(name).toHaveValue(`Photo n° ${next}`);
  await page
    .locator('form')
    .filter({ has: name })
    .getByRole('button', { name: 'Prendre une photo' })
    .click();
  await expect(page.getByText(`Photo prise : « Photo n° ${next} ».`)).toBeVisible();
  await expect(name).toHaveValue(`Photo n° ${next + 1}`);
});
