/**
 * The micro-corrections of 25/11 (chantier « micro », `docs/journal/2026-11-25-v2-micro.md`): five
 * small faults seen while playing the demo online, in the real fake browser at 1440 × 900, after
 * « Petit » played in replay:
 *
 * 1. « À valider », tab « Brouillons de réponse »: it counts what waits (3, as the dashboard), the
 *    two internal mails sent on their own shown apart, for information;
 * 2. « Enregistrer » without a change marks nothing (« Retouché par vous » only after a change);
 * 3. after « Valider le brouillon », « Annuler » whole inside its button;
 * 4. the two toasts of a refusal leave the element's panel readable;
 * 5. « Ce qui arrive » writes « 1 920 € », never « 1920 € ».
 *
 * The checks are soft (`expect.soft`): with MICRO_CAPTURES=avant the journey goes to its end on
 * the code before the corrections and writes every « before » picture. Against `pnpm v2:dev`
 * (tests/v2/micro.config.ts). No model call, no sound.
 */
import { expect, type FrameLocator, type Page, test } from '@playwright/test';

const CAPTURES = process.env.MICRO_CAPTURES;

async function shot(page: Page, name: string) {
  if (!CAPTURES) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: `docs/v2/captures-micro/${CAPTURES}-${name}.png` });
}

/** The visible frame of a tool (the fake browser mounts each one at `/<id>/`). */
function tool(page: Page, mount: string): FrameLocator {
  return page.frameLocator(`iframe[src^="${mount}"]:not(.invisible)`);
}

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * In the frame (plain JavaScript: the tests are typed without the DOM): how many pixels the text of
 * the pressed validation button goes past its right border (0 when it fits). A range over the
 * button's contents covers every text box, the hidden label too.
 */
const PRESSED_OVERFLOW = `(() => {
  const b = document.querySelector('.pp-peek-panel[data-level="2"] footer button[aria-pressed="true"]');
  if (!b) return -1;
  const r = document.createRange();
  r.selectNodeContents(b);
  const box = b.getBoundingClientRect();
  return Math.max(0, Math.round(r.getBoundingClientRect().right - (box.right - 1)));
})()`;

interface Item {
  id: string;
  kind: 'request' | 'ticket' | 'draft';
  ticketId?: string;
  draft?: { auto?: boolean; to: { name: string } };
}
interface Group {
  id: string;
  title: string;
  explanation: string;
  items: Item[];
}

test.describe.configure({ mode: 'serial' });

test('« Petit » rejoué : les cinq micro-corrections', async ({ page, baseURL }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.request.post('/_world/reset', { headers: { origin: baseURL ?? '' } });

  await page.goto('/#popilot.app/tableau-de-bord');
  const popilot = tool(page, '/popilot/');
  await expect(popilot.getByRole('heading', { name: 'Bonjour Camille' })).toBeVisible({
    timeout: 30_000,
  });
  await popilot.getByTestId('launch').click();
  await expect(popilot.getByTestId('cockpit')).toContainText('Test en direct', { timeout: 20_000 });
  await expect(popilot.getByTestId('stage-review')).toHaveAttribute('data-state', 'done', {
    timeout: 240_000,
  });
  await page.waitForTimeout(2000);

  const review = (await (await page.request.get('/popilot/api/review')).json()) as {
    groups: Group[];
  };
  const dashboard = (await (await page.request.get('/popilot/api/dashboard')).json()) as {
    review: { drafts: number; autoSent: number };
  };
  const drafts = review.groups.flatMap((g) => g.items).filter((i) => i.kind === 'draft');
  const sent = drafts.filter((i) => i.draft?.auto);
  expect(dashboard.review.drafts).toBe(3);
  expect(sent.length).toBe(2);

  // 5. The amounts of « Ce qui arrive »: the Worker writes « 1 920 € » (a plain space)…
  for (const g of review.groups)
    expect.soft(g.explanation, `${g.id} ${g.title}`).not.toMatch(/\d{4,}\s€/);
  const berthelot = review.groups.find((g) => g.explanation.includes('Ateliers Berthelot'));
  expect(berthelot).toBeTruthy();
  if (!berthelot) return;
  expect.soft(berthelot.explanation).toContain('Ateliers Berthelot (Pro, 1 920 €');

  await popilot
    .getByRole('link', { name: /À valider/ })
    .first()
    .click();
  await popilot.getByTestId(`review-group-${berthelot.id}`).getByRole('button').first().click();
  const panel1 = popilot.locator('.pp-peek-panel[data-level="1"]');
  await expect(panel1.locator('.pp-prose').first()).toContainText('Ce qui arrive');
  // … and the screen keeps a space of a normal width between the thousands, not the narrow one
  // (U+202F) that Instrument Sans draws about 1 px wide: « 1920 € » on screen (25/11).
  const panelText = (await panel1.textContent()) ?? '';
  expect.soft(panelText).toContain('Berthelot (Pro, 1\u00a0920\u00a0€)');
  expect.soft(panelText, 'espace fine entre des chiffres').not.toMatch(/\d\u202f\d/);
  await shot(page, '05-ce-qui-arrive');

  // 1. The tab counts what waits, as the dashboard; the mails sent on their own apart.
  const tab = popilot.getByRole('tab', { name: /Brouillons/ });
  await expect.soft(tab).toContainText(String(dashboard.review.drafts));
  await expect.soft(tab).not.toContainText(String(drafts.length));
  await tab.click();
  await expect.soft(popilot.getByTestId('auto-sent-list')).toContainText('Envoyés d’office');
  await expect
    .soft(popilot.getByTestId('auto-sent-list').locator('[data-testid^="item-"]'))
    .toHaveCount(sent.length);
  await shot(page, '01-onglet-brouillons');

  // 2. « Enregistrer » without a change: no « Retouché par vous », no « Brouillon retouché ».
  const justine = drafts.find((d) => !d.draft?.auto && d.draft?.to.name === 'Justine Robert');
  expect(justine).toBeTruthy();
  if (!justine) return;
  await popilot.getByTestId(`item-${justine.id}`).getByRole('button').first().click();
  const panel2 = popilot.locator('.pp-peek-panel[data-level="2"]');
  await expect(panel2.getByTestId('draft-body')).toBeVisible();
  await panel2.getByRole('button', { name: 'Modifier' }).click();
  await panel2.getByRole('button', { name: 'Enregistrer' }).click();
  await page.waitForTimeout(1500);
  await expect.soft(panel2.getByText('Retouché par vous')).toBeHidden();
  await expect.soft(popilot.getByText('Brouillon retouché')).toBeHidden();
  await shot(page, '02-enregistrer-sans-changement');
  // A real change still marks it.
  await panel2.getByRole('button', { name: 'Modifier' }).click();
  await panel2.getByLabel('Objet').fill('Export CSV : les sous-tâches');
  await panel2.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(panel2.getByText('Retouché par vous')).toBeVisible();

  // 3. « Valider le brouillon », the mouse still on it: « Annuler » whole inside its button.
  const validate = panel2.getByRole('button', { name: 'Valider le brouillon' });
  await validate.click();
  const pressed = panel2.locator('footer button[aria-pressed="true"]');
  await expect(pressed).toBeVisible();
  await pressed.hover();
  await expect(pressed.getByText('Annuler')).toBeVisible();
  const frame = page.frame({ url: /\/popilot\/(?!docs)/ });
  expect(frame).toBeTruthy();
  expect.soft(await frame?.evaluate(PRESSED_OVERFLOW)).toBe(0);
  await shot(page, '03-valide-annuler');
  await pressed.click();
  await expect(panel2.getByRole('button', { name: 'Valider le brouillon' })).toBeVisible();

  // 4. A refusal that overflows the cycle (JAL-147): its two toasts beside the element's panel.
  const audit = review.groups.find((g) => g.items.some((i) => i.ticketId === 'JAL-147'));
  const jal147 = audit?.items.find((i) => i.ticketId === 'JAL-147');
  expect(audit && jal147).toBeTruthy();
  if (!audit || !jal147) return;
  // Back to the list (the tabs hide while two panels are open), then the updates.
  await popilot
    .getByRole('link', { name: /À valider/ })
    .first()
    .click();
  await popilot.getByRole('tab', { name: /Mises à jour/ }).click();
  await popilot.getByTestId(`review-group-${audit.id}`).getByRole('button').first().click();
  await popilot.getByTestId(`item-${jal147.id}`).getByRole('button').first().click();
  await expect(panel2).toContainText('JAL-147');
  await popilot.getByTestId('refuse-item').click();
  await popilot.getByTestId('refuse-item-form').getByRole('button', { name: 'Refuser' }).click();
  const warning = popilot.locator('[data-sonner-toast]').filter({
    hasText: 'Le cycle dépasse sa capacité',
  });
  const refused = popilot.locator('[data-sonner-toast]').filter({ hasText: 'Refusé' });
  await expect(warning).toBeVisible({ timeout: 15_000 });
  await expect(refused).toBeVisible();
  await page.waitForTimeout(800);
  const panelBox = await panel2.boundingBox();
  expect(panelBox).toBeTruthy();
  for (const toast of [refused, warning]) {
    const box = await toast.boundingBox();
    expect(box).toBeTruthy();
    if (box && panelBox) expect.soft(overlaps(box, panelBox), 'bulle sur le panneau').toBe(false);
  }
  await shot(page, '04-refus-bulles');
  // « Reprendre », in the panel: the warning goes.
  await popilot.getByTestId('refuse-item-undo').click();
  await expect(warning).toBeHidden({ timeout: 5_000 });

  expect(errors).toEqual([]);
});
