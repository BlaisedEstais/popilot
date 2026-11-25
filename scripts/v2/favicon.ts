/**
 * The favicon of the demo and of POpilot (64 × 64 PNG, transparent corners): the POpilot mark
 * (`LogoMark` of `@popilot/ui`), drawn by the same CSS on the brand's colors, with lucide's
 * « navigation-2 » glyph (its own polygon, read from the installed package), rendered by one muted
 * Chromium. Run again after a change of the brand's color (25/11: magenta → cyan).
 *
 *   node scripts/v2/favicon.ts
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const OUT = [
  path.join(ROOT, 'apps', 'shell', 'public', 'favicon.png'),
  path.join(ROOT, 'apps', 'popilot', 'public', 'favicon.png'),
];

// The brand's ramp, as `packages/ui/src/styles/theme.css` declares it (pilot 400, 600, 800).
const theme = readFileSync(path.join(ROOT, 'packages', 'ui', 'src', 'styles', 'theme.css'), 'utf8');
function pilot(step: number): string {
  const m = new RegExp(`--color-pilot-${step}:\\s*([^;]+);`).exec(theme);
  if (!m?.[1]) throw new Error(`pilot-${step} absent de theme.css`);
  return m[1].trim();
}

// lucide's glyph, from the package the apps use.
const require = createRequire(path.join(ROOT, 'packages', 'ui', 'package.json'));
const pkg = path.dirname(require.resolve('lucide-react/package.json'));
const icon = readFileSync(path.join(pkg, 'dist', 'esm', 'icons', 'navigation-2.mjs'), 'utf8');
const points = /points:\s*"([^"]+)"/.exec(icon)?.[1];
if (!points) throw new Error('navigation-2 : polygone introuvable');

const SIZE = 64;
const html = `<!doctype html><html><head><style>
  html, body { margin: 0; background: transparent; }
  .mark {
    position: relative; width: ${SIZE}px; height: ${SIZE}px; border-radius: 30%; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
    background: linear-gradient(140deg, ${pilot(400)} 0%, ${pilot(600)} 52%, ${pilot(800)} 100%);
    box-shadow: inset 0 1px 0 0 oklch(1 0 0 / 0.35), inset 0 -1px 0 0 oklch(0 0 0 / 0.15);
  }
  .light { position: absolute; inset: 0 0 50% 0; background: linear-gradient(180deg, oklch(1 0 0 / 0.18), transparent); }
  svg { position: relative; width: ${SIZE * 0.5}px; height: ${SIZE * 0.5}px; transform: rotate(45deg);
        margin-left: ${SIZE * -0.02}px; margin-top: ${SIZE * 0.02}px;
        filter: drop-shadow(0 1px 1px oklch(0.24 0.043 212 / 0.45)); }
</style></head><body><div class="mark"><span class="light"></span>
  <svg viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="${points}"/></svg>
</div></body></html>`;

const browser = await chromium.launch({ args: ['--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
  await page.setContent(html);
  for (const file of OUT) {
    await page.locator('.mark').screenshot({ path: file, omitBackground: true });
    console.log(`✓ ${path.relative(ROOT, file)}`);
  }
} finally {
  await browser.close();
}
