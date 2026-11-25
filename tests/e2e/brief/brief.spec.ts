import { expect, test } from '@playwright/test';

// The home page in replay (no model call, no cost), on the state of the e2e run: without any
// analyzed feedback it says how to start; with the demo state it shows the brief (the recorded
// one, or the template when no answer is recorded for these facts), never an error.

test('le brief du jour s’ouvre sans erreur, avec la date de la démo et ses preuves', async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  const view = (await (await request.get('/api/brief')).json()) as { status: string };
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Brief du jour' })).toBeVisible();
  await expect(page.getByTestId('demo-today')).toBeVisible();
  if (view.status === 'empty') {
    await expect(page.getByText('Pas encore de brief : aucun retour n’est analysé')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Aller aux feedbacks' })).toBeVisible();
  } else {
    const points = page.getByTestId('brief-points').locator('> li');
    await expect(points.first()).toBeVisible();
    expect(await points.count()).toBeGreaterThanOrEqual(3);
    await expect(page.getByTestId('brief-decisions')).toContainText('À décider aujourd’hui');
    await expect(page.getByTestId('brief-moves')).toBeVisible();
    const chip = page.getByTestId('evidence-chip').first();
    await expect(chip).toHaveAttribute('href', /^\/(feedbacks|besoins|priorisation|stories)\?/);
  }
  expect(errors).toEqual([]);
});

test('l’API refuse de rédiger un brief sans retour analysé, ou le rédige par une tâche', async ({
  request,
}) => {
  const view = (await (await request.get('/api/brief')).json()) as { status: string };
  const res = await request.post('/api/brief/regenerate', { data: { trigger: 'manual' } });
  if (view.status === 'empty') {
    expect(res.status()).toBe(409);
    expect(((await res.json()) as { error: { message: string } }).error.message).toContain(
      'Aucun retour analysé',
    );
  } else {
    expect(res.status()).toBe(202);
  }
});
