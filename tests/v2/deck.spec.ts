/**
 * The deck of the restitution (chantier « deck et doc »): it reads in the doc tab, moves with the
 * keyboard (arrows, a number then Enter), its views follow each other (the speaker's view and the
 * slide alone), every slide fits its 16:9 frame at 1920 × 1080 without a word cut or overflowing,
 * and the quotes of the demo's arrivals are exact substrings of the scenario. With
 * `DECK_CAPTURES=1`, it writes `docs/v2/captures-deck/` (each slide at 1920 × 1080; the reader,
 * the speaker's view and the doc's home at 1440 × 900).
 *
 *   scripts/lourd.sh pnpm exec playwright test -c tests/v2/deck.config.ts
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';

const CAPTURES = process.env.DECK_CAPTURES === '1';
const DIR = 'docs/v2/captures-deck';
const DOCS = '/popilot/docs/';

/**
 * In the page (plain JavaScript: the tests are typed without the DOM): does the slide fit its
 * frame? Nothing goes out of the slide's body, and no block cuts its own text.
 */
const FITS = `(() => {
  const body = document.querySelector('[data-slide-body]');
  const slide = document.querySelector('[data-slide]');
  if (!body || !slide) return ['no slide'];
  const id = slide.getAttribute('data-slide');
  const out = [];
  const box = body.getBoundingClientRect();
  if (body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1)
    out.push(id + ': the body overflows');
  for (const el of body.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const style = getComputedStyle(el);
    const ellipsis = style.textOverflow === 'ellipsis';
    const text = (el.textContent || '').slice(0, 40);
    if (!ellipsis && (r.bottom > box.bottom + 1.5 || r.right > box.right + 1.5 ||
        r.left < box.left - 1.5 || r.top < box.top - 1.5)) {
      out.push(id + ': <' + el.tagName.toLowerCase() + '> « ' + text + ' » sort du cadre');
      break;
    }
    const clips = style.overflow === 'hidden' || style.overflowY === 'hidden';
    if (clips && !ellipsis && el.tagName !== 'IMG' && el.scrollHeight > el.clientHeight + 2) {
      out.push(id + ': <' + el.tagName.toLowerCase() + '> « ' + text + ' » est coupé');
      break;
    }
  }
  return out;
})()`;

async function go(page: Page, hash: string) {
  await page.evaluate((h) => {
    (globalThis as unknown as { location: { hash: string } }).location.hash = h;
  }, hash);
}

async function settle(page: Page) {
  await page.evaluate(async () => {
    await (globalThis as unknown as { document: { fonts: { ready: Promise<unknown> } } }).document
      .fonts.ready;
  });
  await page.waitForTimeout(250);
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

async function total(page: Page): Promise<number> {
  const text = (await page.getByTestId('deck-position').textContent()) ?? '';
  return Number(text.split('/')[1]?.trim());
}

test.describe.configure({ mode: 'serial' });

test('le deck se lit dans l’onglet Doc, au clavier, notes à part', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`${DOCS}#/`);
  await expect(page.getByTestId('deck-card')).toBeVisible();
  await settle(page);
  if (CAPTURES) await page.screenshot({ path: `${DIR}/00-accueil-doc.png` });

  // The doc's pages of the V2, rendered from the repository.
  for (const [slug, text] of [
    ['demarche', 'de Boussole à POpilot'],
    ['ia', 'Qui fait quoi, à chaque retour'],
    ['depot', 'Lancer en local'],
    ['brief', 'Le faux navigateur et ses onglets'],
    ['architecture', 'Une adresse, une passerelle'],
    ['claude-code', 'Créer un jeton'],
  ] as const) {
    await go(page, `/${slug}`);
    await expect(page.locator('main')).toContainText(text);
    await settle(page);
    if (CAPTURES) await page.screenshot({ path: `${DIR}/00-doc-${slug}.png` });
  }
  await go(page, '/');
  await page.getByRole('button', { name: 'Lire le deck' }).click();
  await expect(page.getByTestId('deck')).toBeVisible();
  const n = await total(page);
  expect(n).toBeGreaterThan(20);
  await expect(page.getByTestId('deck-position')).toHaveText(`1 / ${n}`);
  await expect(page.getByTestId('speaker-notes')).toContainText('Bonjour');

  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('deck-position')).toHaveText(`2 / ${n}`);
  await page.keyboard.press('PageDown');
  await expect(page.getByTestId('deck-position')).toHaveText(`3 / ${n}`);
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('deck-position')).toHaveText(`2 / ${n}`);
  await page.keyboard.type('13');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('deck-position')).toHaveText(`13 / ${n}`);
  await page.keyboard.press('End');
  await expect(page.getByTestId('deck-position')).toHaveText(`${n} / ${n}`);
  await page.keyboard.press('Home');
  await expect(page.getByTestId('deck-position')).toHaveText(`1 / ${n}`);

  // The plan jumps to a slide; the slide shows its own number.
  await page
    .getByRole('navigation', { name: 'Plan de la présentation' })
    .getByRole('button')
    .nth(4)
    .click();
  await expect(page.getByTestId('deck-position')).toHaveText(`5 / ${n}`);
  await expect(page.getByTestId('slide-number').first()).toHaveText(`5 / ${n}`);

  // The notes hide and come back (N).
  await page.keyboard.press('n');
  await expect(page.getByTestId('speaker-notes')).toHaveCount(0);
  await page.keyboard.press('n');
  await expect(page.getByTestId('speaker-notes')).toBeVisible();

  await go(page, '/presentation/3');
  await settle(page);
  if (CAPTURES) {
    await page.evaluate(
      "document.activeElement?.blur(); document.querySelector('main')?.scrollTo({ top: 0 })",
    );
    await page.screenshot({ path: `${DIR}/00-lecteur.png` });
  }

  // « Présenter »: full screen, or (in a frame that may not) the slide covers the tab.
  await page.getByTestId('present').click();
  await expect
    .poll(() =>
      page.evaluate(
        '!!document.fullscreenElement || !!document.querySelector(\'[data-testid="deck-cover"]\')',
      ),
    )
    .toBe(true);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('deck-position')).toHaveText(`4 / ${n}`);
  await page.evaluate('document.fullscreenElement ? document.exitFullscreen() : null');
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});

test('la vue orateur et la diapo seule suivent le lecteur', async ({ page, context }) => {
  const errors = watchErrors(page);
  await page.goto(`${DOCS}#/presentation/2`);
  await expect(page.getByTestId('deck')).toBeVisible();
  const n = await total(page);

  const speaker = await context.newPage();
  const speakerErrors = watchErrors(speaker);
  await speaker.goto(`${DOCS}#/presentation/2?vue=orateur`);
  await expect(speaker.getByTestId('deck-speaker-window')).toBeVisible();
  const slide = await context.newPage();
  await slide.goto(`${DOCS}#/presentation/2?vue=diapo`);
  await expect(slide.getByTestId('deck-slide-window')).toBeVisible();

  await page.bringToFront();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('deck-position')).toHaveText(`3 / ${n}`);
  await expect(speaker.getByTestId('slide-number').first()).toHaveText(`3 / ${n}`);
  await expect(slide.getByTestId('slide-number')).toHaveText(`3 / ${n}`);

  // The speaker moves; the reader and the projector follow.
  await speaker.bringToFront();
  await speaker.keyboard.press('ArrowRight');
  await expect(speaker.getByTestId('slide-number').first()).toHaveText(`4 / ${n}`);
  await expect(page.getByTestId('deck-position')).toHaveText(`4 / ${n}`);
  await expect(slide.getByTestId('slide-number')).toHaveText(`4 / ${n}`);
  await expect(speaker.getByTestId('speaker-notes')).toBeVisible();
  await speaker.getByRole('button', { name: 'Démarrer' }).click();
  await expect(speaker.getByRole('button', { name: 'Pause' })).toBeVisible();

  if (CAPTURES) {
    await speaker.getByRole('button', { name: 'Pause' }).click();
    await speaker.getByRole('button', { name: 'Remettre le chronomètre à zéro' }).click();
    await go(speaker, '/presentation/15?vue=orateur');
    await settle(speaker);
    await speaker.screenshot({ path: `${DIR}/00-orateur.png` });
  }
  expect([...errors, ...speakerErrors]).toEqual([]);
});

test('le plan C se montre sans réseau : les captures sont chargées à l’ouverture', async ({
  page,
  context,
}) => {
  const errors = watchErrors(page);
  await page.goto(`${DOCS}#/presentation/1`);
  await expect(page.getByTestId('deck')).toBeVisible();
  // Every capture of plan C, fetched while slide 1 is shown.
  await expect
    .poll(() => page.evaluate('document.documentElement.dataset.capturesLoaded'))
    .toBe('8');
  await context.setOffline(true);
  try {
    // Slides 5 to 12, never shown before the network went: each image is there.
    for (let n = 5; n <= 12; n++) {
      await go(page, `/presentation/${n}`);
      await expect(page.getByTestId('deck-position')).toContainText(`${n} /`);
      const images = page.getByTestId('deck').locator('[data-slide] img');
      const count = await images.count();
      for (let i = 0; i < count; i++) {
        await expect
          .poll(() =>
            images.nth(i).evaluate((img) => (img as { naturalWidth: number }).naturalWidth),
          )
          .toBeGreaterThan(0);
      }
    }
  } finally {
    await context.setOffline(false);
  }
  expect(errors).toEqual([]);
});

test('chaque diapositive tient dans son cadre, à 1920 × 1080', async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${DOCS}#/presentation/1?vue=diapo`);
  await expect(page.getByTestId('deck-slide-window')).toBeVisible();
  await settle(page);
  const count = Number(
    ((await page.getByTestId('slide-number').textContent()) ?? '').split('/')[1]?.trim(),
  );
  expect(count).toBeGreaterThan(20);
  const problems: string[] = [];
  for (let n = 1; n <= count; n++) {
    await go(page, `/presentation/${n}?vue=diapo`);
    await expect(page.getByTestId('slide-number')).toHaveText(`${n} / ${count}`);
    await settle(page);
    const found = (await page.evaluate(FITS)) as string[];
    problems.push(...found);
    if (CAPTURES) {
      const id = await page.locator('[data-slide]').getAttribute('data-slide');
      await page.screenshot({ path: `${DIR}/${String(n).padStart(2, '0')}-${id}.png` });
    }
  }
  expect(problems).toEqual([]);
  expect(errors).toEqual([]);
});

test('les citations des six arrivées sont mot pour mot dans le scénario', async ({ page }) => {
  const scenarios = JSON.parse(
    readFileSync('packages/world-data/data/live/scenarios.json', 'utf8'),
  ) as { scenarios?: { id: string; arrivals: { payload: unknown }[] }[] };
  const list =
    scenarios.scenarios ??
    (scenarios as unknown as { id: string; arrivals: { payload: unknown }[] }[]);
  const s1 = list.find((s) => s.id === 'S1');
  expect(s1).toBeTruthy();
  const source = JSON.stringify(s1?.arrivals.map((a) => a.payload)).replace(/\\n/g, ' ');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${DOCS}#/presentation/3?vue=diapo`);
  await expect(page.locator('[data-slide="a-voir"]')).toBeVisible();
  const quotes = await page.locator('[data-slide="a-voir"] p').allTextContents();
  const cited = quotes
    .map((q) => q.trim())
    .filter((q) => q.startsWith('«'))
    .map((q) => q.replace(/^«\s*/, '').replace(/\s*»$/, '').replace(/[  ]/g, ' '));
  expect(cited).toHaveLength(6);
  for (const q of cited) {
    expect(source.replace(/[  ]/g, ' ')).toContain(q);
  }
});

test('l’onglet Doc ne publie ni adresse personnelle, ni chemin local, ni note des agents', () => {
  // The files the Worker serves for POpilot and its doc tab, as built for this run.
  const dist = 'apps/popilot/dist';
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.(js|html|css|json|txt)$/.test(entry.name)) files.push(path);
    }
  };
  walk(dist);
  expect(files.length).toBeGreaterThan(2);
  const leaks: string[] = [];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const re of [
      /@gmail\.com/i,
      /~\/Documents/,
      /\/Users\//,
      /_SECRETS/,
      /Mémoire des agents/,
    ]) {
      if (re.test(text)) leaks.push(`${file}: ${re}`);
    }
  }
  expect(leaks).toEqual([]);
});
